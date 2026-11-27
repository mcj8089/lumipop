/**
 * Lumipop bootstrap.
 *
 * Order matters: the shared SDK owns domain/ads/tracking, the UI shell builds
 * from the DOM, then the 3D scene and game are wired together. The domain
 * guard runs only after every image and sound has resolved so an unlicensed
 * host still finishes loading before the three-second redirect.
 */
import { GAME_CONFIG } from "../config/game.config.js";
import { DOMAIN_CONFIG } from "../config/domains.config.js";
import { ADS_CONFIG } from "../config/ads.config.js";
import { i18n } from "./core/i18n.js";
import { DomainLock } from "./core/domain-lock.js";
import { SaveStore } from "./core/save.js";
import { Assets } from "./core/assets.js";
import { AudioManager } from "./core/audio.js";
import { Ads } from "./core/ads.js";
import { Input } from "./core/input.js";
import { ShareKit } from "./ui/share.js";
import { UI } from "./ui/ui.js";
import { SceneManager } from "./art/scene.js";
import { FX } from "./art/fx.js";
import { Game } from "./game/game.js";

const boot = { ready: false, started: false, locked: false };
let sdk = null;

function initSdk() {
  sdk = typeof window !== "undefined" ? window.GameSDK : null;
  if (!sdk) {
    console.warn("[Boot] shared SDK missing — local domain/ads fallbacks in use");
    return;
  }
  try {
    sdk.init();
  } catch (error) {
    console.warn("[Boot] SDK init failed", error);
  }
}

/**
 * Show the lock card and schedule the redirect when the host is unlicensed.
 * Returns true when the guard took over.
 */
function guardDomain(ui) {
  const callbacks = {
    onLock: (delay) => ui.showDomainLock(delay),
    onTick: (left) => ui.updateDomainLock(left)
  };
  try {
    const domainCfg = sdk && sdk.protect && sdk.protect.config && sdk.protect.config.domain;
    if (domainCfg && domainCfg.enabled) {
      const locked = sdk.protect.guardDomain(callbacks);
      if (!locked) ui.hideDomainLock();
      return !!locked;
    }
  } catch (error) {
    console.warn("[Boot] SDK domain guard failed, using fallback", error);
  }
  try {
    const lock = new DomainLock(DOMAIN_CONFIG);
    const result = lock.inspect();
    if (!result.allowed) {
      lock.enforce(callbacks);
      return true;
    }
    ui.hideDomainLock();
  } catch (error) {
    console.warn("[Boot] domain fallback failed", error);
  }
  return false;
}

function enterGame() {
  if (!boot.ready || boot.started) return false;
  boot.started = true;
  try {
    audio.unlock();
    audio.play("ui", { volume: 0.7 });
    audio.playMusic("bgmMenu");
  } catch (error) {
    console.warn("[Boot] audio unlock failed", error);
  }
  ui.hideSplash();
  ui.showMenu();
  game.state = "menu";
  scene.setMode("menu");
  scene.setBossMode(false);
  if (sdk && sdk.track) sdk.track("enter", { lang: i18n.lang });
  return true;
}

function failBoot(message) {
  console.error("[Boot]", message);
  try {
    if (ui) ui.bootFailed(i18n.t("boot.failedHint"));
  } catch (error) {
    const el = document.getElementById("boot-error");
    if (el) {
      el.textContent = i18n.t("boot.failedHint");
      el.classList.remove("hidden");
    }
  }
}

/* Assigned inside boot(); referenced by handlers created there. */
let ui = null;
let game = null;
let scene = null;
let fx = null;
let audio = null;
let assets = null;
let save = null;

async function bootGame() {
  initSdk();

  const canvas = document.getElementById("game-canvas");
  if (!canvas) throw new Error("game canvas missing");

  save = new SaveStore(sdk);
  assets = new Assets();
  audio = new AudioManager(GAME_CONFIG.audio);
  audio.setMuted(save.muted);

  const share = new ShareKit({ i18n, save, assets });
  ui = new UI({ i18n, save, assets, share });
  ui.init();
  ui.bootProgress(0.05, "boot.stage.engine");

  scene = new SceneManager(canvas, GAME_CONFIG);
  fx = new FX(scene.scene, GAME_CONFIG.boardFx);
  scene.resizeFx(fx);

  const ads = new Ads(ADS_CONFIG, sdk);
  ads.bindOverlay(ui.getAdOverlay());

  game = new Game({ scene, fx, audio, ads, save, ui, i18n });

  const input = new Input({
    canvas,
    camera: scene.camera,
    board: game.board,
    hooks: {
      onAim: (point) => game.aimAtPoint(point),
      onRelease: () => game.shoot(),
      onNudge: (delta) => game.nudgeAim(delta),
      onSwap: () => game.swapAmmo(),
      onBooster: (kind) => game.useBooster(kind),
      onPause: () => game.pause(),
      onMute: () => game.toggleMute()
    }
  });
  game.bindInput(input);
  ui.attach({ game, audio, ads });
  ads.setHandlers(
    () => game.onAdStart(),
    () => game.onAdEnd()
  );

  if (sdk && sdk.protect && sdk.protect.onPauseRequest) {
    sdk.protect.onPauseRequest(() => {
      if (game.state !== "menu") game.pause();
    });
  }

  ui.bootProgress(0.1, "boot.stage.art");
  const startTime = performance.now();
  const images = assets.loadImages((p) => {
    if (!boot.ready) ui.bootProgress(0.1 + p * 0.52, "boot.stage.art");
  });
  const sounds = audio.load(assets.audioMap(), (p) => {
    if (!boot.ready) ui.bootProgress(0.64 + p * 0.3, "boot.stage.audio");
  });
  await Promise.all([images, sounds]);

  boot.locked = guardDomain(ui);
  if (boot.locked) {
    const playBtn = document.getElementById("boot-play");
    if (playBtn) playBtn.disabled = true;
  }

  ui.bootReady();
  boot.ready = true;

  if (sdk && sdk.trackLoad) {
    sdk.trackLoad({
      app: GAME_CONFIG.appId || "lumipop",
      images: assets.loaded.images,
      sounds: Object.keys(audio.buffers).length,
      ms: Math.round(performance.now() - startTime),
      lang: i18n.lang
    });
  }

  const playBtn = document.getElementById("boot-play");
  if (playBtn) playBtn.addEventListener("click", () => enterGame());
  document.addEventListener("keydown", (event) => {
    if (boot.started || !boot.ready) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      enterGame();
    }
  });

  const onResize = () => {
    scene.resize();
    scene.resizeFx(fx);
    syncBoardMetrics();
  };
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", () => setTimeout(onResize, 220));

  let boardW = 0;
  let cannonY = 0;
  let boardBottom = 0;
  function syncBoardMetrics() {
    if (!scene || scene.mode !== "game") return;
    const m = scene.boardScreenMetrics();
    const w = Math.round(m.width);
    const cy = Math.round(m.cannonY);
    const bb = Math.round(m.bottom);
    if (w !== boardW) {
      document.documentElement.style.setProperty("--board-w", w + "px");
      boardW = w;
    }
    if (cy !== cannonY) {
      document.documentElement.style.setProperty("--cannon-y", cy + "px");
      cannonY = cy;
    }
    if (bb !== boardBottom) {
      document.documentElement.style.setProperty("--board-bottom", bb + "px");
      boardBottom = bb;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && boot.started) game.pause();
  });

  window.LUMIPOP = {
    enter: () => enterGame(),
    start: (id) => {
      if (!boot.started) enterGame();
      return game.qaStart(id);
    },
    play: (id) => {
      if (!boot.started) enterGame();
      return game.startLevel(id, { quick: true });
    },
    shoot: (x, y) => game.qaAimAndShoot(x, y),
    win: () => game.qaWin(),
    state: () => game.qaState(),
    snapshot: () => game.snapshot(),
    boot,
    ui,
    game,
    scene,
    fx,
    audio,
    ads,
    save,
    assets,
    i18n
  };

  let last = performance.now();
  let lastErrorAt = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      scene.update(dt);
      fx.update(dt);
      game.update(dt);
      syncBoardMetrics();
      scene.render();
    } catch (error) {
      if (now - lastErrorAt > 2000) {
        lastErrorAt = now;
        console.error("[Loop]", error);
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

bootGame().catch((error) => {
  failBoot(error && error.message ? error.message : String(error));
});
