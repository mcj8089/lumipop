/**
 * Art + audio manifest and loader.
 *
 * Every asset is referenced through this file so the single-file build can
 * swap the URL for an inlined data URI (window.__ASSETS__).
 */
export const IMAGES = {
  keyart: "assets/images/keyart.jpg",
  keyartWide: "assets/images/keyart-wide.jpg",
  worldMeadow: "assets/images/world-meadow.jpg",
  worldCoral: "assets/images/world-coral.jpg",
  worldFrost: "assets/images/world-frost.jpg",
  worldEmber: "assets/images/world-ember.jpg",
  cardMeadow: "assets/images/card-meadow.jpg",
  cardCoral: "assets/images/card-coral.jpg",
  cardFrost: "assets/images/card-frost.jpg",
  cardEmber: "assets/images/card-ember.jpg",
  mascot: "assets/images/mascot.png",
  critterFox: "assets/images/critter-fox.png",
  critterTurtle: "assets/images/critter-turtle.png",
  critterOwl: "assets/images/critter-owl.png",
  critterAxolotl: "assets/images/critter-axolotl.png",
  bossMossjaw: "assets/images/boss-mossjaw.png",
  bossCorallux: "assets/images/boss-corallux.png",
  bossFrostmaw: "assets/images/boss-frostmaw.png",
  bossCinderwing: "assets/images/boss-cinderwing.png"
};

export const AUDIO = {
  shoot: "assets/audio/sfx-shoot.wav",
  wall: "assets/audio/sfx-wall.wav",
  attach: "assets/audio/sfx-attach.wav",
  pop: "assets/audio/sfx-pop.wav",
  match: "assets/audio/sfx-match.wav",
  drop: "assets/audio/sfx-drop.wav",
  rescue: "assets/audio/sfx-rescue.wav",
  bomb: "assets/audio/sfx-bomb.wav",
  rainbow: "assets/audio/sfx-rainbow.wav",
  fire: "assets/audio/sfx-fire.wav",
  bossHit: "assets/audio/sfx-boss-hit.wav",
  bossRoar: "assets/audio/sfx-boss-roar.wav",
  win: "assets/audio/sfx-win.wav",
  lose: "assets/audio/sfx-lose.wav",
  ui: "assets/audio/sfx-ui.wav",
  bgmMenu: "assets/audio/bgm-menu.wav",
  bgmPlay: "assets/audio/bgm-play.wav",
  bgmBoss: "assets/audio/bgm-boss.wav",
  bgmEnding: "assets/audio/bgm-ending.wav"
};

function assetUrl(path) {
  const inline = typeof window !== "undefined" && window.__ASSETS__;
  if (inline && inline[path]) return inline[path];
  return path;
}

export class Assets {
  constructor() {
    this.images = {};
    this.urls = {};
    this.loaded = { images: 0, audio: 0 };
    this.total = { images: Object.keys(IMAGES).length, audio: Object.keys(AUDIO).length };
  }

  url(key) {
    const path = IMAGES[key] || AUDIO[key] || key;
    return assetUrl(path);
  }

  audioUrl(key) {
    return assetUrl(AUDIO[key]);
  }

  get(key) {
    return this.images[key] || null;
  }

  /** Load every image; resolves even if one file is missing. */
  loadImages(onProgress) {
    const entries = Object.entries(IMAGES);
    let done = 0;
    return Promise.all(
      entries.map(
        ([key, path]) =>
          new Promise((resolve) => {
            const img = new Image();
            img.decoding = "async";
            img.onload = () => {
              this.images[key] = img;
              this.urls[key] = assetUrl(path);
              done += 1;
              this.loaded.images = done;
              if (onProgress) onProgress(done / entries.length, key);
              resolve(img);
            };
            img.onerror = () => {
              console.warn("[Assets] image failed:", path);
              done += 1;
              this.loaded.images = done;
              if (onProgress) onProgress(done / entries.length, key);
              resolve(null);
            };
            img.src = assetUrl(path);
          })
      )
    );
  }

  /** Resolve all audio URLs. Decoding is handled by AudioManager. */
  audioMap() {
    const out = {};
    for (const key of Object.keys(AUDIO)) out[key] = assetUrl(AUDIO[key]);
    return out;
  }

  /** Paint an element background from the manifest (no CSS url() needed). */
  applyBackground(el, key) {
    const url = this.urls[key] || this.url(key);
    if (el && url) el.style.backgroundImage = 'url("' + url + '")';
  }

  applyImg(img, key) {
    if (!img || !IMAGES[key]) return;
    img.src = this.url(key);
    img.alt = img.alt || "";
  }
}
