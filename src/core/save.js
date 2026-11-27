import { GAME_CONFIG } from "../../config/game.config.js";

const UPGRADE_IDS = Object.keys(GAME_CONFIG.economy.upgrades);

function freshData() {
  return {
    v: 1,
    unlocked: 1,
    stars: {},
    best: {},
    coins: 0,
    rescued: 0,
    upgrades: { aim: 0, bomb: 0, rainbow: 0, shots: 0 },
    name: "",
    muted: false,
    plays: 0,
    wins: 0,
    healthNags: 0,
    lastPlayed: 0
  };
}

function toInt(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export class SaveStore {
  constructor(sdk) {
    this.sdk = sdk || null;
    this.data = this._load();
    this._normalise();
  }

  _load() {
    try {
      const raw = localStorage.getItem(GAME_CONFIG.storageKey);
      if (!raw) return freshData();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return freshData();
      return Object.assign(freshData(), parsed);
    } catch (e) {
      console.warn("[Save] could not read:", e);
      return freshData();
    }
  }

  _normalise() {
    const d = this.data;
    d.v = 1;
    d.unlocked = toInt(d.unlocked, 1, 16, 1);
    d.coins = toInt(d.coins, 0, 1e8, 0);
    d.rescued = toInt(d.rescued, 0, 1e6, 0);
    d.plays = toInt(d.plays, 0, 1e6, 0);
    d.wins = toInt(d.wins, 0, 1e6, 0);
    d.healthNags = toInt(d.healthNags, 0, 1e5, 0);
    d.name = String(d.name || "").slice(0, 16);
    d.muted = !!d.muted;
    d.stars = d.stars && typeof d.stars === "object" ? d.stars : {};
    d.best = d.best && typeof d.best === "object" ? d.best : {};
    d.upgrades = d.upgrades && typeof d.upgrades === "object" ? d.upgrades : {};
    for (const id of UPGRADE_IDS) {
      const max = GAME_CONFIG.economy.upgrades[id].max;
      d.upgrades[id] = toInt(d.upgrades[id], 0, max, 0);
    }
    for (const k of Object.keys(d.stars)) {
      const id = toInt(k, 1, 16, 0);
      if (!id) {
        delete d.stars[k];
        continue;
      }
      d.stars[id] = toInt(d.stars[k], 0, 3, 0);
    }
    for (const k of Object.keys(d.best)) {
      const id = toInt(k, 1, 16, 0);
      if (!id) {
        delete d.best[k];
        continue;
      }
      d.best[id] = toInt(d.best[k], 0, 1e9, 0);
    }
  }

  /** Read the save with anti-tamper checks (cheap; SDK absent is fine). */
  verify() {
    if (!this.sdk || !this.sdk.shield) return true;
    try {
      const r = this.sdk.shield.verify(this.data, "lumipop");
      return !r || !r.tampered;
    } catch (e) {
      return true;
    }
  }

  write() {
    try {
      localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify(this.data));
      if (this.sdk && this.sdk.shield) this.sdk.shield.save(this.data, "lumipop");
      return true;
    } catch (e) {
      console.warn("[Save] could not write:", e);
      return false;
    }
  }

  get coins() {
    return this.data.coins;
  }

  get unlocked() {
    return this.data.unlocked;
  }

  get totalStars() {
    let n = 0;
    for (let i = 1; i <= 16; i++) n += this.starsFor(i);
    return n;
  }

  get clearedCount() {
    let n = 0;
    for (let i = 1; i <= 16; i++) if (this.starsFor(i) > 0) n += 1;
    return n;
  }

  get name() {
    return this.data.name || "";
  }

  get muted() {
    return !!this.data.muted;
  }

  starsFor(levelId) {
    return toInt(this.data.stars[levelId], 0, 3, 0);
  }

  bestFor(levelId) {
    return toInt(this.data.best[levelId], 0, 1e9, 0);
  }

  isUnlocked(levelId) {
    return levelId <= this.data.unlocked;
  }

  /** The next stage to nudge the player towards. */
  continueLevel() {
    for (let i = 1; i <= 16; i++) {
      if (!this.isUnlocked(i)) break;
      if (this.starsFor(i) === 0) return i;
    }
    return Math.min(16, this.data.unlocked);
  }

  addCoins(n) {
    const amount = toInt(n, 0, 1e8, 0);
    this.data.coins = Math.min(1e8, this.data.coins + amount);
    this.write();
    return this.data.coins;
  }

  spend(n) {
    const amount = toInt(n, 0, 1e8, 0);
    if (this.data.coins < amount) return false;
    this.data.coins -= amount;
    this.write();
    return true;
  }

  upgradeLevel(id) {
    return this.data.upgrades[id] || 0;
  }

  buyUpgrade(id) {
    const def = GAME_CONFIG.economy.upgrades[id];
    if (!def) return { ok: false, reason: "unknown" };
    const lvl = this.upgradeLevel(id);
    if (lvl >= def.max) return { ok: false, reason: "max" };
    const cost = def.costs[lvl];
    if (this.data.coins < cost) return { ok: false, reason: "coins", cost };
    this.data.coins -= cost;
    this.data.upgrades[id] = lvl + 1;
    this.write();
    return { ok: true, level: lvl + 1, cost };
  }

  completeLevel({ id, stars, score, coins, rescued }) {
    const before = this.starsFor(id);
    const firstClear = before === 0;
    const nextStars = Math.max(before, toInt(stars, 0, 3, 0));
    this.data.stars[id] = nextStars;
    this.data.best[id] = Math.max(this.bestFor(id), toInt(score, 0, 1e9, 0));
    this.data.coins = Math.min(1e8, this.data.coins + toInt(coins, 0, 1e8, 0));
    this.data.rescued = Math.min(1e6, this.data.rescued + toInt(rescued, 0, 1e6, 0));
    this.data.wins += 1;
    this.data.unlocked = Math.max(this.data.unlocked, Math.min(16, id + 1));
    this.data.lastPlayed = Date.now();
    this.write();
    return { firstClear, before, now: nextStars, unlocked: this.data.unlocked };
  }

  recordFail() {
    this.data.plays += 1;
    this.data.lastPlayed = Date.now();
    this.write();
  }

  setName(name) {
    this.data.name = String(name || "").trim().slice(0, 16);
    this.write();
  }

  setMuted(muted) {
    this.data.muted = !!muted;
    this.write();
  }

  noteHealthNag() {
    this.data.healthNags += 1;
    this.write();
  }

  // QA / developer helper. Not exposed in the UI.
  reset() {
    this.data = freshData();
    this.write();
  }
}
