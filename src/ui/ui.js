import { GAME_CONFIG } from "../../config/game.config.js";
import { LEVELS, lumiTarget, worldOf } from "../../config/levels.js";

const CARD_ART = {
  meadow: "cardMeadow",
  coral: "cardCoral",
  frost: "cardFrost",
  ember: "cardEmber"
};

const CRITTER_ART = {
  fox: "critterFox",
  turtle: "critterTurtle",
  owl: "critterOwl",
  axolotl: "critterAxolotl"
};

const BOSS_ART = {
  mossjaw: "bossMossjaw",
  corallux: "bossCorallux",
  frostmaw: "bossFrostmaw",
  cinderwing: "bossCinderwing"
};

const SHOP_ICON = {
  aim: "target",
  bomb: "bomb",
  rainbow: "rainbow",
  shots: "plus"
};

const MODAL_KEYS = ["boss", "pause", "win", "lose", "shop", "how", "share", "health"];

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function starMarkup(count) {
  let out = "";
  for (let i = 0; i < count; i += 1) out += '<svg class="ico"><use href="#i-star"></use></svg>';
  return out;
}

/**
 * DOM shell for LUMIPOP.
 *
 * The game talks to this class through a small contract: showGame, showMenu,
 * updateHud, showBossIntro, showWin/showLose, pause modals, tips, toasts and
 * the boot/domain/ad overlays. All copy goes through i18n; all art goes through
 * the asset manifest so the single-file build can inline it.
 */
export class UI {
  constructor({ i18n, save, assets, share }) {
    this.i18n = i18n;
    this.save = save;
    this.assets = assets;
    this.share = share;
    this.game = null;
    this.audio = null;
    this.ads = null;
    this.el = {};
    this.screens = {};
    this.stageButtons = new Map();
    this.worldCards = [];
    this._timers = {};
    this._shareCtx = null;
    this._shareHintTimer = 0;
    this._bossFight = null;
    this._health = null;
    this._howFromPause = false;
    this._tipTimer = 0;
    this._rescueTimer = 0;
    this._comboTimer = 0;
    this._dangerTimer = 0;
    this._hintTimer = 0;
    this._lastHud = null;
    this._domainTotal = 3000;
    this._built = false;
  }

  /* ------------------------------------------------------------------ */
  /* boot                                                              */
  /* ------------------------------------------------------------------ */

  init() {
    if (this._built) return this;
    this._built = true;
    this._cache();
    this.i18n.applyToDom(document);
    this._localizeExtras();
    this._paintArtwork();
    this._buildJourney();
    this._buildShop();
    this._bindEvents();
    this.setMuted(this.save.muted);
    this.renderMenu();
    this.setTheme(GAME_CONFIG.worlds[0]);
    if (this.el.shareName) this.el.shareName.value = this.save.name;
    if (this.el.shareNative && !navigator.share) this.el.shareNative.hidden = true;
    return this;
  }

  attach({ game, audio, ads }) {
    this.game = game;
    this.audio = audio;
    this.ads = ads;
    if (this.el.shareName) this.el.shareName.value = this.save.name;
  }

  _cache() {
    const ids = [
      "splash", "splash-art", "boot-stage", "boot-pct", "boot-fill", "boot-play", "boot-error",
      "app", "menu-screen", "menu-coins", "menu-stars", "menu-sound", "menu-share",
      "menu-continue", "menu-continue-title", "menu-continue-sub", "menu-shop", "menu-how",
      "menu-keyart", "menu-progress", "menu-progress-fill", "menu-stars-total", "world-grid",
      "hud", "hud-pause", "hud-mute", "hud-stage", "hud-level-name", "hud-goal", "hud-score",
      "hud-coins", "hud-avatar-letter", "hud-goal-fill", "hud-stars",
      "hud-shots", "hud-shots-max", "hud-shots-card", "hud-boss", "hud-boss-name", "hud-boss-num",
      "hud-boss-fill", "hud-extra", "btn-swap", "ammo-current", "ammo-next", "hud-tip",
      "hud-tip-text", "combo-pop", "rescue-banner", "danger-vignette",
      "screen-boss", "boss-portrait", "boss-stage", "boss-name", "boss-title", "boss-line", "boss-fight",
      "screen-pause", "pause-resume", "pause-restart", "pause-how", "pause-sound", "pause-quit",
      "screen-win", "win-kicker", "win-title", "win-body", "win-stars", "win-score", "win-coins",
      "win-rescued", "win-star-hint", "win-next", "win-replay", "win-share", "win-map",
      "screen-lose", "lose-kicker", "lose-title", "lose-desc", "lose-stats", "lose-revive",
      "lose-retry", "lose-share", "lose-map",
      "screen-shop", "shop-balance", "shop-list", "shop-earn",
      "screen-how", "screen-share", "share-name", "share-canvas", "share-download", "share-copy",
      "share-native", "share-hint",
      "screen-health", "health-break", "health-continue",
      "domain-lock", "domain-desc", "domain-count", "domain-bar",
      "ad-screen", "ad-label", "toast-stack", "game-canvas"
    ];
    for (const id of ids) {
      const key = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.el[key] = document.getElementById(id);
    }
    this.el.bootFill = document.getElementById("boot-fill");
    this.el.menuKeyart = document.getElementById("menu-keyart");
    this.el.splashArt = document.getElementById("splash-art");
    this.el.shareNetworks = Array.from(document.querySelectorAll(".net[data-net]"));
    this.el.boosters = Array.from(document.querySelectorAll("[data-booster]"));
    this.el.closeButtons = Array.from(document.querySelectorAll("[data-close]"));
    for (const key of MODAL_KEYS) {
      this.screens[key] = document.getElementById("screen-" + key);
    }
    this.screens.splash = this.el.splash;
  }

  _localizeExtras() {
    const t = (k, v) => this.i18n.t(k, v);
    if (this.el.shareName) {
      this.el.shareName.placeholder = t("share.namePlaceholder");
      this.el.shareName.setAttribute("aria-label", t("aria.name"));
    }
    if (this.el.bootStage) this.el.bootStage.textContent = t("boot.stage.engine");
    if (this.el.gameCanvas) this.el.gameCanvas.setAttribute("aria-label", t("aria.canvas"));
    if (this.el.menuSound) this.el.menuSound.setAttribute("aria-label", t("aria.sound"));
    if (this.el.hudMute) this.el.hudMute.setAttribute("aria-label", t("aria.sound"));
    if (this.el.hudPause) this.el.hudPause.setAttribute("aria-label", t("aria.pause"));
    if (this.el.menuShare) this.el.menuShare.setAttribute("aria-label", t("aria.share"));
    if (this.el.menuShop) this.el.menuShop.setAttribute("aria-label", t("aria.shop"));
    if (this.el.menuHow) this.el.menuHow.setAttribute("aria-label", t("aria.howto"));
    if (this.el.btnSwap) this.el.btnSwap.setAttribute("aria-label", t("aria.swap"));
    const boosterAria = { bomb: "aria.bomb", rainbow: "aria.rainbow", fire: "aria.fire" };
    const boosterHints = { bomb: "boost.bombHint", rainbow: "boost.rainbowHint", fire: "boost.fireHint" };
    for (const btn of this.el.boosters) {
      const kind = btn.dataset.booster;
      btn.setAttribute("aria-label", t(boosterAria[kind] || "boost.bomb"));
      btn.title = t(boosterHints[kind] || "boost.bombHint");
    }
    for (const btn of this.el.closeButtons) {
      if (!btn.getAttribute("aria-label")) btn.setAttribute("aria-label", t("aria.close"));
    }
    if (this.el.hudExtra) this.el.hudExtra.title = t("ads.extraShots");
    if (this.el.shareHint) this.el.shareHint.setAttribute("aria-live", "polite");
  }

  _paintArtwork() {
    if (this.el.splashArt && this.assets) {
      const url = this.assets.url("keyartWide");
      this.el.splashArt.style.backgroundImage = 'url("' + url + '")';
    }
    if (this.el.menuKeyart && this.assets) {
      this.el.menuKeyart.src = this.assets.url("keyartWide");
      this.el.menuKeyart.alt = this.i18n.t("brand.sub");
    }
  }

  /* ------------------------------------------------------------------ */
  /* menu                                                              */
  /* ------------------------------------------------------------------ */

  _buildJourney() {
    const grid = this.el.worldGrid;
    if (!grid) return;
    grid.innerHTML = "";
    this.worldCards.length = 0;
    this.stageButtons.clear();

    GAME_CONFIG.worlds.forEach((world, index) => {
      const card = document.createElement("article");
      card.className = "world-card";
      card.dataset.world = world.id;
      card.style.setProperty("--wc", world.accent);
      card.style.setProperty("--wc2", world.accent2);

      const head = document.createElement("header");
      head.className = "world-head";

      const art = document.createElement("img");
      art.className = "world-art";
      art.alt = "";
      art.draggable = false;
      art.loading = "lazy";
      if (this.assets) art.src = this.assets.url(CARD_ART[world.id] || "cardMeadow");
      head.appendChild(art);

      const shade = document.createElement("span");
      shade.className = "world-shade";
      head.appendChild(shade);

      const num = document.createElement("span");
      num.className = "world-number";
      num.textContent = String(index + 1).padStart(2, "0");
      head.appendChild(num);

      if (world.critter && CRITTER_ART[world.critter] && this.assets) {
        const critter = document.createElement("img");
        critter.className = "world-critter";
        critter.alt = this.i18n.t(world.critterKey);
        critter.title = this.i18n.t(world.critterKey);
        critter.draggable = false;
        critter.loading = "lazy";
        critter.src = this.assets.url(CRITTER_ART[world.critter]);
        head.appendChild(critter);
      }

      const copy = document.createElement("div");
      copy.className = "world-copy";
      const title = document.createElement("h3");
      title.textContent = this.i18n.t(world.nameKey);
      const blurb = document.createElement("p");
      blurb.textContent = this.i18n.t(world.blurbKey);
      copy.appendChild(title);
      copy.appendChild(blurb);
      head.appendChild(copy);
      card.appendChild(head);

      const stages = document.createElement("div");
      stages.className = "stage-grid";
      const stageEls = [];
      for (let n = world.levelStart; n < world.levelStart + 4; n += 1) {
        const level = LEVELS[n - 1];
        if (!level) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "stage-btn";
        btn.dataset.level = String(n);

        const idEl = document.createElement("span");
        idEl.className = "stage-id";
        idEl.textContent = String(n).padStart(2, "0");
        const nameEl = document.createElement("span");
        nameEl.className = "stage-name";
        nameEl.textContent = this.i18n.t(level.nameKey);
        const starsEl = document.createElement("span");
        starsEl.className = "stage-stars";
        starsEl.innerHTML = starMarkup(3);
        const lockEl = document.createElement("span");
        lockEl.className = "stage-lock";
        lockEl.innerHTML = '<svg class="ico"><use href="#i-lock"></use></svg>';
        btn.appendChild(idEl);
        btn.appendChild(nameEl);
        btn.appendChild(starsEl);
        btn.appendChild(lockEl);
        btn.addEventListener("click", () => {
          if (!this.game) return;
          this._tap();
          if (!this.game.startLevel(n, { quick: false })) this._tap();
        });
        stages.appendChild(btn);
        this.stageButtons.set(n, btn);
        stageEls.push({ level: n, btn, stars: Array.from(starsEl.querySelectorAll("svg")) });
      }
      card.appendChild(stages);

      const foot = document.createElement("footer");
      foot.className = "world-foot";
      const starCount = document.createElement("span");
      starCount.className = "world-stars";
      starCount.innerHTML = starMarkup(1) + "<b>0</b><small>/ 12</small>";
      const clearCount = document.createElement("span");
      clearCount.className = "world-clear";
      clearCount.textContent = "0 / 4";
      foot.appendChild(starCount);
      foot.appendChild(clearCount);
      card.appendChild(foot);

      grid.appendChild(card);
      this.worldCards.push({
        world,
        card,
        stageEls,
        starValue: starCount.querySelector("b"),
        clearCount
      });
    });
  }

  renderMenu() {
    if (!this.el.menuScreen) return;
    const totalStars = this.save.totalStars;
    const cleared = this.save.clearedCount;
    const coins = this.i18n.num(this.save.coins);
    if (this.el.menuCoins) this.el.menuCoins.textContent = coins;
    if (this.el.menuStars) this.el.menuStars.textContent = this.i18n.num(totalStars);
    if (this.el.menuStarsTotal) this.el.menuStarsTotal.textContent = this.i18n.num(totalStars);
    if (this.el.menuProgress) {
      this.el.menuProgress.textContent = this.i18n.t("menu.progress", { done: cleared });
    }
    if (this.el.menuProgressFill) {
      this.el.menuProgressFill.style.width = ((cleared / 16) * 100).toFixed(1) + "%";
    }

    const cont = this.save.continueLevel();
    const contLevel = LEVELS[cont - 1];
    if (this.el.menuContinueTitle) this.el.menuContinueTitle.textContent = this.i18n.t("menu.stage", { n: cont });
    if (this.el.menuContinueSub) {
      this.el.menuContinueSub.textContent = contLevel ? this.i18n.t(contLevel.nameKey) : "";
    }

    for (const [level, btn] of this.stageButtons) {
      const unlocked = this.save.isUnlocked(level);
      const stars = this.save.starsFor(level);
      btn.classList.toggle("locked", !unlocked);
      btn.classList.toggle("cleared", stars > 0);
      btn.classList.toggle("current", level === cont);
      btn.disabled = !unlocked;
      const levelDef = LEVELS[level - 1];
      const name = levelDef ? this.i18n.t(levelDef.nameKey) : "";
      btn.setAttribute(
        "aria-label",
        this.i18n.t("menu.stage", { n: level }) + " · " + name + (unlocked ? " · " + stars + "/3" : " · " + this.i18n.t("menu.locked"))
      );
      const svgs = btn.querySelectorAll(".stage-stars svg");
      svgs.forEach((svg, i) => svg.classList.toggle("on", i < stars));
    }

    for (const entry of this.worldCards) {
      let stars = 0;
      let clearedStages = 0;
      for (const item of entry.stageEls) {
        stars += this.save.starsFor(item.level);
        if (this.save.starsFor(item.level) > 0) clearedStages += 1;
      }
      if (entry.starValue) entry.starValue.textContent = this.i18n.num(stars);
      if (entry.clearCount) entry.clearCount.textContent = clearedStages + " / 4";
      const first = entry.stageEls[0];
      entry.card.classList.toggle("is-locked", first ? !this.save.isUnlocked(first.level) : false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* shop                                                              */
  /* ------------------------------------------------------------------ */

  _buildShop() {
    const list = this.el.shopList;
    if (!list) return;
    list.innerHTML = "";
    const upgrades = GAME_CONFIG.economy.upgrades;
    for (const id of Object.keys(upgrades)) {
      const def = upgrades[id];
      const row = document.createElement("article");
      row.className = "shop-item";
      row.dataset.upgrade = id;

      const icon = document.createElement("span");
      icon.className = "shop-icon " + id;
      icon.innerHTML = '<svg class="ico"><use href="#i-' + (SHOP_ICON[id] || "plus") + '"></use></svg>';

      const copy = document.createElement("div");
      copy.className = "shop-copy";
      const title = document.createElement("div");
      title.className = "shop-title";
      const name = document.createElement("b");
      name.textContent = this.i18n.t(def.nameKey);
      const lvl = document.createElement("span");
      lvl.className = "shop-level";
      title.appendChild(name);
      title.appendChild(lvl);
      const desc = document.createElement("p");
      desc.textContent = this.i18n.t(def.nameKey + "Desc", { n: def.perLevel || 1 });
      const pips = document.createElement("div");
      pips.className = "shop-pips";
      for (let i = 0; i < def.max; i += 1) {
        const pip = document.createElement("i");
        pips.appendChild(pip);
      }
      copy.appendChild(title);
      copy.appendChild(desc);
      copy.appendChild(pips);

      const buy = document.createElement("button");
      buy.type = "button";
      buy.className = "btn shop-buy";
      buy.addEventListener("click", () => this._buyUpgrade(id));
      row.appendChild(icon);
      row.appendChild(copy);
      row.appendChild(buy);
      list.appendChild(row);
    }
    this.renderShop();
  }

  renderShop() {
    if (!this.el.shopList) return;
    if (this.el.shopBalance) this.el.shopBalance.textContent = this.i18n.num(this.save.coins);
    const upgrades = GAME_CONFIG.economy.upgrades;
    for (const id of Object.keys(upgrades)) {
      const def = upgrades[id];
      const row = this.el.shopList.querySelector('[data-upgrade="' + id + '"]');
      if (!row) continue;
      const level = this.save.upgradeLevel(id);
      const maxed = level >= def.max;
      const cost = maxed ? 0 : def.costs[level];
      const lvlEl = row.querySelector(".shop-level");
      if (lvlEl) lvlEl.textContent = this.i18n.t("shop.level", { n: level, max: def.max });
      const pips = row.querySelectorAll(".shop-pips i");
      pips.forEach((pip, i) => pip.classList.toggle("on", i < level));
      const buy = row.querySelector(".shop-buy");
      if (buy) {
        buy.classList.toggle("is-max", maxed);
        buy.disabled = maxed;
        if (maxed) {
          buy.textContent = this.i18n.t("shop.max");
        } else {
          buy.textContent = this.i18n.t("shop.buy", { n: cost });
          buy.classList.toggle("cant", this.save.coins < cost);
        }
        buy.setAttribute("aria-label", this.i18n.t(def.nameKey) + " · " + buy.textContent);
      }
      row.classList.toggle("maxed", maxed);
    }
  }

  _buyUpgrade(id) {
    const def = GAME_CONFIG.economy.upgrades[id];
    if (!def) return;
    const result = this.save.buyUpgrade(id);
    if (result.ok) {
      this._tap();
      this.audio && this.audio.play("rescue", { volume: 0.55 });
      this.toast("shop.bought", null, "success");
      this.renderShop();
      this.renderMenu();
      this._track("upgrade", { id, level: result.level });
    } else if (result.reason === "coins") {
      this.toast("shop.notEnough");
    }
  }

  /* ------------------------------------------------------------------ */
  /* events                                                            */
  /* ------------------------------------------------------------------ */

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (el) el.addEventListener(evt, fn);
    };

    on(this.el.menuContinue, "click", () => {
      if (!this.game) return;
      this._tap();
      this.game.startLevel(this.save.continueLevel(), { quick: false });
    });
    on(this.el.menuShop, "click", () => {
      this._tap();
      this.showShop();
    });
    on(this.el.menuHow, "click", () => {
      this._tap();
      this.showHow(false);
    });
    on(this.el.menuShare, "click", () => {
      this._tap();
      this.showShare(this._menuShareContext());
    });
    on(this.el.menuSound, "click", () => this._toggleMute());
    on(this.el.hudMute, "click", () => this._toggleMute());
    on(this.el.pauseSound, "click", () => this._toggleMute());

    on(this.el.hudPause, "click", () => this.game && this.game.pause());
    on(this.el.btnSwap, "click", () => this.game && this.game.swapAmmo());
    on(this.el.hudExtra, "click", () => this.game && this.game.offerExtraShots());
    on(this.el.loseRevive, "click", () => this.game && this.game.revive());

    for (const btn of this.el.boosters) {
      btn.addEventListener("click", () => {
        if (this.game) this.game.useBooster(btn.dataset.booster);
      });
    }

    on(this.el.bossFight, "click", () => {
      const cb = this._bossFight;
      this._bossFight = null;
      if (this.screens.boss) this.screens.boss.classList.add("hidden");
      this._syncModalState();
      if (cb) cb();
    });

    on(this.el.pauseResume, "click", () => this.game && this.game.resume());
    on(this.el.pauseRestart, "click", () => {
      this._tap();
      if (this.game) this.game.restart();
    });
    on(this.el.pauseHow, "click", () => this.showHow(true));
    on(this.el.pauseQuit, "click", () => {
      this._tap();
      if (this.game) this.game.quitToMenu();
    });

    on(this.el.winNext, "click", () => this.game && this.game.nextLevel());
    on(this.el.winReplay, "click", () => {
      this._tap();
      if (this.game) this.game.replay();
    });
    on(this.el.winMap, "click", () => {
      this._tap();
      if (this.game) this.game.quitToMenu();
    });
    on(this.el.winShare, "click", () => {
      this._tap();
      this.showShare(this.game ? this.game.shareContext("win") : this._menuShareContext());
    });

    on(this.el.loseRetry, "click", () => {
      this._tap();
      if (this.game) this.game.retry();
    });
    on(this.el.loseMap, "click", () => {
      this._tap();
      if (this.game) this.game.quitToMenu();
    });
    on(this.el.loseShare, "click", () => {
      this._tap();
      this.showShare(this.game ? this.game.shareContext("lose") : this._menuShareContext());
    });

    for (const btn of this.el.closeButtons) {
      const key = btn.dataset.close;
      if (key === "pause") {
        btn.addEventListener("click", () => this.game && this.game.resume());
      } else if (key === "how") {
        btn.addEventListener("click", () => this._closeHow());
      } else if (key === "shop") {
        btn.addEventListener("click", () => this.hideModal("shop"));
      } else if (key === "share") {
        btn.addEventListener("click", () => this.hideModal("share"));
      }
    }

    on(this.el.healthContinue, "click", () => {
      const cb = this._health;
      this._health = null;
      this.hideModal("health");
      if (cb && cb.onContinue) cb.onContinue();
    });
    on(this.el.healthBreak, "click", () => {
      const cb = this._health;
      this._health = null;
      this.hideModal("health");
      if (cb && cb.onBreak) cb.onBreak();
    });

    this._bindShare();
  }

  _bindShare() {
    const on = (el, evt, fn) => {
      if (el) el.addEventListener(evt, fn);
    };
    on(this.el.shareName, "input", () => {
      const raw = this.el.shareName.value.slice(0, 16);
      this.save.setName(raw);
      if (this.share && this._shareCtx) this.share.draw(this.el.shareCanvas, this._shareCtx, raw);
    });
    on(this.el.shareDownload, "click", async () => {
      if (!this.share || !this._shareCtx) return;
      this._tap();
      const ok = await this.share.download(this.el.shareCanvas, this._shareCtx);
      this.toast(ok ? "share.downloaded" : "share.failed");
      this._track("share_action", { kind: "download", level: this._shareCtx.level });
    });
    on(this.el.shareCopy, "click", async () => {
      if (!this.share || !this._shareCtx) return;
      this._tap();
      const text = this.share.caption(this._shareCtx, this.save.name);
      const ok = await this.share.copy(text);
      this._showShareHint(ok ? "share.copied" : "share.failed");
      this._track("share_action", { kind: "copy", level: this._shareCtx.level });
    });
    on(this.el.shareNative, "click", async () => {
      if (!this.share || !this._shareCtx) return;
      const text = this.share.caption(this._shareCtx, this.save.name);
      const result = await this.share.native(text, this._shareCtx, this.el.shareCanvas);
      if (result.unsupported) {
        await this.share.copy(text);
        this._showShareHint("share.copied");
      } else if (!result.ok && !result.cancelled) {
        this._showShareHint("share.failed");
      } else if (result.ok) {
        this._track("share_action", { kind: "native", level: this._shareCtx.level });
      }
    });
    for (const btn of this.el.shareNetworks) {
      btn.addEventListener("click", () => {
        if (!this.share || !this._shareCtx) return;
        const network = btn.dataset.net;
        const text = this.share.caption(this._shareCtx, this.save.name);
        const copied = this.share.copy(text);
        const result = this.share.openNetwork(network, text);
        if (result.hintKey) this._showShareHint(result.hintKey);
        else if (result.url) this._showShareHint("share.copied");
        else this._showShareHint("share.failed");
        copied.catch(() => {});
        this._track("share_action", { kind: network, level: this._shareCtx.level });
      });
    }
  }

  _toggleMute() {
    if (this.game) {
      this.game.toggleMute();
      return;
    }
    const muted = !this.save.muted;
    this.save.setMuted(muted);
    if (this.audio) this.audio.setMuted(muted);
    this.setMuted(muted);
  }

  _tap() {
    if (this.audio) this.audio.play("ui", { volume: 0.5 });
  }

  _track(event, payload) {
    try {
      if (window.GameSDK && window.GameSDK.track) window.GameSDK.track(event, payload);
    } catch (e) {
      /* analytics must never break the UI */
    }
  }

  /* ------------------------------------------------------------------ */
  /* screens                                                            */
  /* ------------------------------------------------------------------ */

  _showModal(key) {
    const screen = this.screens[key];
    if (!screen) return;
    screen.classList.remove("hidden");
    this._syncModalState();
  }

  hideModal(key) {
    const screen = this.screens[key];
    if (!screen) return;
    screen.classList.add("hidden");
    if (key === "share") this._hideShareHint();
    this._syncModalState();
  }

  hideModals() {
    for (const key of MODAL_KEYS) {
      if (this.screens[key]) this.screens[key].classList.add("hidden");
    }
    this._bossFight = null;
    this._health = null;
    this._howFromPause = false;
    this._hideShareHint();
    this._syncModalState();
  }

  _syncModalState() {
    let open = false;
    for (const key of MODAL_KEYS) {
      const screen = this.screens[key];
      if (screen && !screen.classList.contains("hidden")) {
        open = true;
        break;
      }
    }
    document.body.classList.toggle("modal-open", open);
  }

  showGame(level, world) {
    if (this.el.app) this.el.app.classList.remove("hidden");
    if (this.el.menuScreen) this.el.menuScreen.classList.add("hidden");
    if (this.el.hud) this.el.hud.classList.remove("hidden");
    if (this.el.splash) this.el.splash.classList.add("hidden");
    this.hideModals();
    this._clearTransient();
    this.setTheme(world || GAME_CONFIG.worlds[0]);
    document.body.dataset.mode = "game";
    if (this.el.hudAvatarLetter) {
      const name = (this.save.name || "").trim();
      this.el.hudAvatarLetter.textContent = (name.charAt(0) || "P").toUpperCase();
    }
    this.renderMenu();
  }

  showMenu() {
    if (this.el.app) this.el.app.classList.remove("hidden");
    if (this.el.hud) this.el.hud.classList.add("hidden");
    if (this.el.menuScreen) this.el.menuScreen.classList.remove("hidden");
    if (this.el.splash && !this.el.splash.classList.contains("leaving")) {
      this.el.splash.classList.add("hidden");
    }
    this.hideModals();
    this._clearTransient();
    this.renderMenu();
    this.setTheme(GAME_CONFIG.worlds[0]);
    document.body.dataset.mode = "menu";
  }

  showBossIntro(info, onFight) {
    if (!info) {
      if (onFight) onFight();
      return;
    }
    this._bossFight = onFight || null;
    if (this.el.bossPortrait && this.assets) {
      this.el.bossPortrait.src = this.assets.url(BOSS_ART[info.key] || "bossMossjaw");
      this.el.bossPortrait.alt = info.name || "";
    }
    if (this.el.bossStage) this.el.bossStage.textContent = this.i18n.t("hud.stage", { n: info.stage || 1 });
    if (this.el.bossName) this.el.bossName.textContent = info.name || "";
    if (this.el.bossTitle) this.el.bossTitle.textContent = info.title || "";
    if (this.el.bossLine) this.el.bossLine.textContent = info.line || "";
    this._showModal("boss");
    this._track("boss_intro", { boss: info.key, stage: info.stage });
  }

  showWin(data) {
    if (!data) return;
    this._lastResult = data;
    const world = this._worldFor(data.level);
    this.setTheme(world);
    const final = !!data.final;
    const boss = data.kind === "boss";
    if (this.el.winKicker) {
      this.el.winKicker.textContent =
        this.i18n.t("hud.stage", { n: data.level || 1 }) + (data.worldName ? " · " + data.worldName : "");
    }
    if (this.el.winTitle) {
      this.el.winTitle.textContent = final
        ? this.i18n.t("win.finalTitle")
        : boss
          ? this.i18n.t("win.bossTitle")
          : this.i18n.t("win.title");
    }
    if (this.el.winBody) {
      this.el.winBody.textContent = final ? this.i18n.t("win.finalBody") : "";
      this.el.winBody.classList.toggle("hidden", !final);
    }
    this._renderStars(clamp(Number(data.stars) || 0, 0, 3));
    if (this.el.winScore) this.el.winScore.textContent = this.i18n.num(data.score || 0);
    if (this.el.winCoins) this.el.winCoins.textContent = "+" + this.i18n.num(data.coins || 0);
    if (this.el.winRescued) this.el.winRescued.textContent = this.i18n.num(data.rescued || 0);
    if (this.el.winStarHint) {
      const stars = clamp(Number(data.stars) || 0, 0, 3);
      this.el.winStarHint.textContent = stars >= 3 ? this.i18n.t("win.perfect") : this.i18n.t("win.starHint");
      this.el.winStarHint.classList.toggle("perfect", stars >= 3);
    }
    if (this.el.winNext) this.el.winNext.classList.toggle("hidden", final || (data.level || 0) >= 16);
    this._showModal("win");
    this._syncSoundButtons();
    this._track("win_screen", { level: data.level, stars: data.stars, final });
  }

  showLose(data) {
    if (!data) return;
    this._lastResult = data;
    const world = this._worldFor(data.level);
    this.setTheme(world);
    if (this.el.loseKicker) {
      this.el.loseKicker.textContent =
        this.i18n.t("hud.stage", { n: data.level || 1 }) + (data.worldName ? " · " + data.worldName : "");
    }
    const danger = data.reason === "danger";
    if (this.el.loseTitle) {
      this.el.loseTitle.textContent = danger ? this.i18n.t("lose.dangerTitle") : this.i18n.t("lose.title");
    }
    if (this.el.loseDesc) {
      if (danger) this.el.loseDesc.textContent = this.i18n.t("lose.dangerDesc");
      else if (data.reason === "shots" && data.shotsNeeded) {
        this.el.loseDesc.textContent = this.i18n.t("lose.outDesc", { n: data.shotsNeeded });
      } else {
        this.el.loseDesc.textContent = this.i18n.t("lose.desc");
      }
    }
    this._renderLoseStats(data);
    if (this.el.loseRevive) {
      const canRevive = !!data.canRevive;
      this.el.loseRevive.classList.toggle("hidden", !canRevive);
      if (canRevive) {
        const label = this.el.loseRevive.querySelector("span");
        if (label) label.textContent = this.i18n.t("lose.revive", { n: GAME_CONFIG.rules.reviveShots });
      }
    }
    this._showModal("lose");
    this._syncSoundButtons();
    this._track("lose_screen", { level: data.level, reason: data.reason });
  }

  _renderLoseStats(data) {
    const box = this.el.loseStats;
    if (!box) return;
    box.innerHTML = "";
    const rescued = data.target
      ? this.i18n.num(data.rescued || 0) + " / " + this.i18n.num(data.target)
      : this.i18n.num(data.rescued || 0);
    const stats = [
      { label: this.i18n.t("win.score"), value: this.i18n.num(data.score || 0) },
      { label: this.i18n.t("win.rescued"), value: rescued },
      { label: this.i18n.t("menu.bestLabel"), value: this.i18n.num(this.save.bestFor(data.level || 1)) }
    ];
    for (const stat of stats) {
      const cell = document.createElement("div");
      const span = document.createElement("span");
      span.textContent = stat.label;
      const b = document.createElement("b");
      b.textContent = stat.value;
      cell.appendChild(span);
      cell.appendChild(b);
      box.appendChild(cell);
    }
  }

  _renderStars(stars) {
    const box = this.el.winStars;
    if (!box) return;
    box.innerHTML = "";
    for (let i = 0; i < 3; i += 1) {
      const span = document.createElement("span");
      span.className = "big-star" + (i < stars ? " on" : "");
      span.style.animationDelay = (i * 0.13).toFixed(2) + "s";
      span.innerHTML = '<svg class="ico"><use href="#i-star"></use></svg>';
      box.appendChild(span);
    }
    box.setAttribute("aria-label", this.i18n.t("win.stars") + " " + stars + " / 3");
  }

  showPause() {
    this._showModal("pause");
    this._syncSoundButtons();
  }

  showHealth(callbacks) {
    this._health = callbacks || null;
    this._showModal("health");
  }

  showShop() {
    this.renderShop();
    this._showModal("shop");
  }

  showHow(fromPause) {
    this._howFromPause = !!fromPause;
    this._showModal("how");
  }

  _closeHow() {
    const returnToPause = this._howFromPause;
    this._howFromPause = false;
    this.hideModal("how");
    if (returnToPause && this.game) this.showPause();
  }

  showShare(context) {
    if (!this.share) return;
    this._shareCtx = context || this._menuShareContext();
    if (this.el.shareName) this.el.shareName.value = this.save.name;
    this._hideShareHint();
    this.share.draw(this.el.shareCanvas, this._shareCtx, this.save.name);
    this._showModal("share");
    this._track("share_open", {
      level: this._shareCtx.level,
      kind: this._shareCtx.kind || "menu"
    });
  }

  _menuShareContext() {
    const id = this.save.continueLevel();
    const level = LEVELS[id - 1];
    const world = worldOf(level, GAME_CONFIG.worlds);
    const bossName = level.boss ? this.i18n.t(GAME_CONFIG.bosses[level.boss].nameKey) : "";
    return {
      shareKind: "menu",
      kind: "menu",
      level: id,
      levelName: level ? this.i18n.t(level.nameKey) : "",
      worldName: world ? this.i18n.t(world.nameKey) : "",
      stars: this.save.starsFor(id),
      score: this.save.bestFor(id),
      rescued: 0,
      target: level ? lumiTarget(level) : 0,
      bossName,
      totalStars: this.save.totalStars,
      final: id >= 16 && this.save.starsFor(16) > 0
    };
  }

  _showShareHint(key) {
    if (!this.el.shareHint) return;
    this.el.shareHint.textContent = this.i18n.t(key);
    this.el.shareHint.classList.remove("hidden");
    clearTimeout(this._shareHintTimer);
    this._shareHintTimer = setTimeout(() => this._hideShareHint(), 9000);
  }

  _hideShareHint() {
    clearTimeout(this._shareHintTimer);
    if (this.el.shareHint) this.el.shareHint.classList.add("hidden");
  }

  /* ------------------------------------------------------------------ */
  /* HUD                                                               */
  /* ------------------------------------------------------------------ */

  updateHud(snapshot) {
    if (!snapshot) return;
    this._lastHud = snapshot;
    const s = snapshot;
    if (this.el.hudStage) this.el.hudStage.textContent = s.stageLabel || "";
    if (this.el.hudLevelName) this.el.hudLevelName.textContent = s.levelName || "";
    if (this.el.hudGoal) this.el.hudGoal.textContent = s.goalShort || s.goalText || "";
    if (this.el.hudScore) this.el.hudScore.textContent = this.i18n.num(s.score || 0);
    if (this.el.hudCoins) this.el.hudCoins.textContent = this.i18n.num(s.coins || 0);
    if (this.el.hudGoalFill) {
      const pct = clamp(Number(s.goalProgress) || 0, 0, 1) * 100;
      this.el.hudGoalFill.style.width = pct.toFixed(1) + "%";
    }
    if (this.el.hudStars) {
      const stars = clamp(Number(s.starsLive) || 0, 0, 3);
      this.el.hudStars.querySelectorAll(".ico").forEach((svg, i) => {
        svg.classList.toggle("on", i < stars);
      });
      this.el.hudStars.setAttribute("aria-label", stars + " / 3");
    }
    if (this.el.hudShots) this.el.hudShots.textContent = this.i18n.num(s.shots || 0);
    if (this.el.hudShotsMax) this.el.hudShotsMax.textContent = "/ " + this.i18n.num(s.shotsMax || 0);
    if (this.el.hudShotsCard) {
      this.el.hudShotsCard.classList.toggle("low", !!s.lowShots);
      this.el.hudShotsCard.classList.toggle("danger", !!s.danger);
    }

    if (s.boss) {
      if (this.el.hudBoss) this.el.hudBoss.classList.remove("hidden");
      if (this.el.hudBossName) this.el.hudBossName.textContent = s.boss.name;
      if (this.el.hudBossNum) this.el.hudBossNum.textContent = this.i18n.num(s.boss.hp) + " / " + this.i18n.num(s.boss.max);
      if (this.el.hudBossFill) {
        const pct = clamp(s.boss.hp / Math.max(1, s.boss.max), 0, 1) * 100;
        this.el.hudBossFill.style.width = pct.toFixed(1) + "%";
        this.el.hudBossFill.style.setProperty("--boss-a", s.boss.color || "#ff8191");
        this.el.hudBossFill.style.setProperty("--boss-b", s.boss.accent || "#ffe27a");
      }
      if (this.el.hudBoss) this.el.hudBoss.classList.toggle("broken", s.boss.hp <= 0);
    } else if (this.el.hudBoss) {
      this.el.hudBoss.classList.add("hidden");
    }

    if (this.el.ammoCurrent && s.colors) {
      this.el.ammoCurrent.style.background = s.colors.current;
      this.el.ammoCurrent.style.boxShadow = "0 0 14px " + s.colors.current;
    }
    if (this.el.ammoNext && s.colors) {
      this.el.ammoNext.style.background = s.colors.next;
      this.el.ammoNext.style.boxShadow = "0 0 10px " + s.colors.next;
    }

    for (const btn of this.el.boosters) {
      const kind = btn.dataset.booster;
      const count = s.boosters ? s.boosters[kind] || 0 : 0;
      const countEl = btn.querySelector(".booster-count");
      const labelEl = btn.querySelector(".booster-label");
      if (countEl) countEl.textContent = this.i18n.num(count);
      btn.classList.toggle("is-empty", count <= 0);
      btn.classList.toggle("armed", s.armed === kind);
      btn.setAttribute("aria-pressed", s.armed === kind ? "true" : "false");
      if (labelEl) {
        labelEl.textContent = s.armed === kind ? this.i18n.t("boost.armed") : this.i18n.t("boost." + kind);
      }
    }

    if (this.el.hudExtra) this.el.hudExtra.classList.toggle("hidden", !s.extraAd);
    if (this.el.dangerVignette) this.el.dangerVignette.classList.toggle("on", !!s.danger);
    this.setMuted(!!s.muted);
  }

  updateHudSnapshot(snapshot) {
    this.updateHud(snapshot);
  }

  setMuted(muted) {
    this._muted = !!muted;
    document.body.classList.toggle("is-muted", this._muted);
    this._syncSoundButtons();
  }

  _syncSoundButtons() {
    const buttons = [this.el.menuSound, this.el.hudMute, this.el.pauseSound];
    for (const btn of buttons) {
      if (!btn) continue;
      btn.classList.toggle("is-off", !!this._muted);
      btn.setAttribute("aria-pressed", this._muted ? "true" : "false");
    }
  }

  setTheme(world) {
    if (!world) return;
    const root = document.documentElement;
    root.style.setProperty("--accent", world.accent);
    root.style.setProperty("--accent-2", world.accent2);
    root.style.setProperty("--sky-0", world.sky && world.sky[0] ? world.sky[0] : "#bfeaff");
    root.style.setProperty("--sky-1", world.sky && world.sky[1] ? world.sky[1] : "#fff1cf");
    root.style.setProperty("--world-fog", world.fog || "#e8f6e4");
    document.body.dataset.world = world.id;
    const theme = document.querySelector('meta[name="theme-color"]');
    if (theme) theme.setAttribute("content", world.sky && world.sky[0] ? world.sky[0] : "#0a2629");
  }

  _worldFor(levelId) {
    const level = LEVELS[clamp(Number(levelId) || 1, 1, 16) - 1];
    return level ? worldOf(level, GAME_CONFIG.worlds) : GAME_CONFIG.worlds[0];
  }

  /* ------------------------------------------------------------------ */
  /* transient HUD bits                                                */
  /* ------------------------------------------------------------------ */

  _clearTransient() {
    this.hideCombo();
    if (this.el.hudTip) this.el.hudTip.classList.add("hidden");
    if (this.el.rescueBanner) this.el.rescueBanner.classList.add("hidden");
    if (this.el.dangerVignette) this.el.dangerVignette.classList.remove("flash");
    clearTimeout(this._tipTimer);
    clearTimeout(this._rescueTimer);
    clearTimeout(this._dangerTimer);
  }

  showTip(key) {
    if (!key || !this.el.hudTip || !this.el.hudTipText) return;
    this.el.hudTipText.textContent = this.i18n.t(key);
    this.el.hudTip.classList.remove("hidden");
    this.el.hudTip.classList.remove("in");
    void this.el.hudTip.offsetWidth;
    this.el.hudTip.classList.add("in");
    clearTimeout(this._tipTimer);
    this._tipTimer = setTimeout(() => this.el.hudTip.classList.add("hidden"), 7200);
  }

  toast(key, vars, style) {
    const stack = this.el.toastStack;
    if (!stack) return;
    const arm = key.indexOf("toast.arm") === 0;
    if (arm) stack.querySelectorAll('[data-toast="arm"]').forEach((node) => node.remove());
    const node = document.createElement("div");
    node.className = "toast" + (style ? " " + style : "");
    if (arm) node.dataset.toast = "arm";
    node.textContent = this.i18n.t(key, vars);
    stack.appendChild(node);
    while (stack.children.length > 3) stack.removeChild(stack.firstChild);
    requestAnimationFrame(() => node.classList.add("in"));
    setTimeout(() => {
      node.classList.remove("in");
      setTimeout(() => node.remove(), 320);
    }, 3200);
  }

  combo(n) {
    if (!this.el.comboPop) return;
    this.el.comboPop.textContent = this.i18n.t("hud.combo", { n });
    this.el.comboPop.classList.remove("hidden");
    this.el.comboPop.classList.remove("pop");
    void this.el.comboPop.offsetWidth;
    this.el.comboPop.classList.add("pop");
    clearTimeout(this._comboTimer);
    this._comboTimer = setTimeout(() => this.hideCombo(), 1300);
  }

  hideCombo() {
    clearTimeout(this._comboTimer);
    if (this.el.comboPop) this.el.comboPop.classList.add("hidden");
  }

  rescueFlash() {
    const banner = this.el.rescueBanner;
    if (!banner) return;
    banner.classList.remove("hidden");
    banner.classList.remove("show");
    void banner.offsetWidth;
    banner.classList.add("show");
    clearTimeout(this._rescueTimer);
    this._rescueTimer = setTimeout(() => banner.classList.add("hidden"), 1500);
  }

  dangerPulse() {
    const v = this.el.dangerVignette;
    if (!v) return;
    v.classList.remove("flash");
    void v.offsetWidth;
    v.classList.add("flash");
    clearTimeout(this._dangerTimer);
    this._dangerTimer = setTimeout(() => v.classList.remove("flash"), 1200);
  }

  /* ------------------------------------------------------------------ */
  /* boot / domain / ads                                               */
  /* ------------------------------------------------------------------ */

  bootProgress(pct, stageKey) {
    const p = clamp(Number(pct) || 0, 0, 1);
    if (this.el.bootPct) this.el.bootPct.textContent = Math.round(p * 100) + "%";
    if (this.el.bootFill) this.el.bootFill.style.width = (p * 100).toFixed(1) + "%";
    if (stageKey && this.el.bootStage) this.el.bootStage.textContent = this.i18n.t(stageKey);
  }

  bootReady() {
    this.bootProgress(1, "boot.stage.ready");
    if (this.el.bootPlay) this.el.bootPlay.classList.remove("hidden");
    if (this.el.bootError) this.el.bootError.classList.add("hidden");
  }

  bootFailed(message) {
    if (this.el.bootError) {
      this.el.bootError.textContent = message || this.i18n.t("boot.failedHint");
      this.el.bootError.classList.remove("hidden");
    }
    if (this.el.bootStage) this.el.bootStage.textContent = this.i18n.t("boot.failed");
    if (this.el.bootPlay) this.el.bootPlay.classList.add("hidden");
  }

  hideSplash() {
    const splash = this.el.splash;
    if (!splash) return;
    splash.classList.add("leaving");
    setTimeout(() => splash.classList.add("hidden"), 620);
  }

  showDomainLock(delayMs) {
    this._domainTotal = Math.max(1000, Number(delayMs) || 3000);
    if (this.el.domainLock) this.el.domainLock.classList.remove("hidden");
    if (this.el.domainDesc) {
      this.el.domainDesc.textContent = this.i18n.t("domain.desc", { n: Math.round(this._domainTotal / 1000) });
    }
    if (this.el.domainBar) this.el.domainBar.style.width = "0%";
    this.updateDomainLock(this._domainTotal);
  }

  updateDomainLock(leftMs) {
    const left = Math.max(0, Number(leftMs) || 0);
    const ratio = clamp(1 - left / this._domainTotal, 0, 1);
    if (this.el.domainCount) this.el.domainCount.textContent = String(Math.ceil(left / 1000));
    if (this.el.domainBar) this.el.domainBar.style.width = (ratio * 100).toFixed(1) + "%";
    if (left <= 0 && this.el.domainDesc) {
      this.el.domainDesc.textContent = this.i18n.t("domain.redirecting");
    }
  }

  hideDomainLock() {
    if (this.el.domainLock) this.el.domainLock.classList.add("hidden");
  }

  getAdOverlay() {
    const ui = this;
    return {
      get label() {
        return ui.i18n.t("ads.playing");
      },
      show() {
        if (ui.el.adLabel) ui.el.adLabel.textContent = ui.i18n.t("ads.playing");
        if (ui.el.adScreen) ui.el.adScreen.classList.remove("hidden");
      },
      hide() {
        if (ui.el.adScreen) ui.el.adScreen.classList.add("hidden");
      }
    };
  }
}
