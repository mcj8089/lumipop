import * as THREE from "three";
import { GAME_CONFIG } from "../../config/game.config.js";
import { LEVELS, lumiTarget, worldOf } from "../../config/levels.js";
import { Board } from "./grid.js";
import { Shooter } from "./shooter.js";
import { Boss } from "../art/enemy.js";
import { Mascot } from "../art/mascot.js";
import { Swarm } from "./swarm.js";
import { createBubble, createStone, SPHERE_GEO } from "../art/jelly.js";
import { glowTexture } from "../art/textures.js";

const DANGER_MARGIN_ROWS = 2.2;

export class Game {
  constructor({ scene, fx, audio, ads, save, ui, i18n }) {
    this.scene = scene;
    this.fx = fx;
    this.audio = audio;
    this.ads = ads;
    this.save = save;
    this.ui = ui;
    this.i18n = i18n;
    this.config = GAME_CONFIG;
    this.levels = LEVELS;
    this.input = null;

    this.state = "menu";
    this.levelId = 0;
    this.levelDef = null;
    this.world = null;
    this.worldIndex = 0;
    this.board = new Board(GAME_CONFIG);
    this.views = new Map();
    this.layer = new THREE.Group();
    this.layer.name = "bubbles";
    scene.boardGroup.add(this.layer);
    this.fx = fx;
    this.timers = [];
    this.dropAnim = null;
    this.outcome = null;
    this.time = 0;
    this.playTime = 0;
    this.healthToastShown = false;
    this.healthModalShown = false;
    this.pointerWorld = null;
    this.aimDir = new THREE.Vector2(0, 1);

    this.shooter = new Shooter(scene, GAME_CONFIG, fx, audio);
    this.mascot = new Mascot(GAME_CONFIG);
    scene.boardGroup.add(this.mascot.group);
    this.swarm = new Swarm(scene, 46);
    this._buildDangerLine();
    this._bindShooter();
  }

  _buildDangerLine() {
    const y = GAME_CONFIG.board.topY - GAME_CONFIG.board.dangerRow * GAME_CONFIG.board.rowH;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-this.config.board.wallX - 0.2, y, 0.45),
      new THREE.Vector3(this.config.board.wallX + 0.2, y, 0.45)
    ]);
    this.dangerMat = new THREE.LineDashedMaterial({
      color: new THREE.Color("#cfe4f2"),
      dashSize: 0.28,
      gapSize: 0.26,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    this.dangerLine = new THREE.Line(geo, this.dangerMat);
    this.dangerLine.computeLineDistances();
    this.dangerLine.visible = false;
    this.scene.boardGroup.add(this.dangerLine);
  }

  _bindShooter() {
    this.shooter.callbacks = {
      onImpact: (point, cell, mode) => this.onImpact(point, cell, mode),
      onFireHit: (cell, point) => this.onFireHit(cell, point),
      onFireDone: () => this.onFireDone()
    };
  }

  bindInput(input) {
    this.input = input;
  }

  /* ------------------------------------------------------------------ */
  /* level lifecycle                                                    */
  /* ------------------------------------------------------------------ */

  startLevel(id, opts) {
    const options = opts || {};
    const level = this.levels[id - 1];
    if (!level) return false;
    if (!this.save.isUnlocked(id)) {
      this.ui.toast("toast.locked", { n: id });
      return false;
    }
    this.cleanupLevel();
    this.levelId = id;
    this.levelDef = level;
    this.world = worldOf(level, this.config.worlds);
    this.worldIndex = this.config.worlds.indexOf(this.world);
    this.outcome = null;
    this.finished = false;
    this.score = 0;
    this.rescued = 0;
    this.target = lumiTarget(level);
    this.combo = 0;
    this.lastPopAt = 0;
    this.shotIndex = 0;
    this.revived = false;
    this.turnPops = 0;
    this.armed = null;
    this.boosters = {
      bomb: 1 + this.save.upgradeLevel("bomb"),
      rainbow: 1 + this.save.upgradeLevel("rainbow"),
      fire: 1
    };
    this.totalShots = level.shots + this.save.upgradeLevel("shots") * this.config.economy.upgrades.shots.perLevel;
    this.shotsLeft = this.totalShots;
    this.playTime = 0;
    this.healthToastShown = false;

    this.scene.setWorld(this.worldIndex, this.world);
    this.scene.setMode("game");
    this.scene.setBossMode(!!level.boss);
    this.swarm.setWorld(this.world);
    this.dangerLine.visible = true;

    this.board.reset(level, this.world);
    this.startCount = this.board.count();
    this.layer.position.y = 0;
    this.dropAnim = null;
    this.syncViews();
    this.shooter.reset(this.world, this.save.upgradeLevel("aim"));

    this.bossDef = level.boss ? this.config.bosses[level.boss] : null;
    this.boss = null;
    if (this.bossDef) {
      this.boss = new Boss(this.bossDef, this.world);
      this.scene.boardGroup.add(this.boss.group);
    }

    this.rollAmmo(true);
    this.ads.resetRun();
    this.audio.setPaused(false);
    this.audio.playMusic(this.bossDef ? "bgmBoss" : "bgmPlay");
    this.ui.showGame(level, this.world);
    this.ui.setMuted(this.audio.muted);
    this.ui.hideModals();
    this.updateHud();
    this.track("start", {
      level: id,
      world: this.world.id,
      boss: level.boss || "",
      lang: this.i18n.lang,
      shots: this.totalShots
    });

    if (this.bossDef && !options.quick) {
      this.state = "intro";
      this.input && this.input.setEnabled(false);
      this.shooter.setReady(false);
      const bossInfo = {
        key: level.boss,
        name: this.i18n.t(this.bossDef.nameKey),
        title: this.i18n.t(this.bossDef.titleKey),
        line: this.i18n.t(this.bossDef.lineKey),
        portrait: this.bossDef.portrait,
        worldName: this.i18n.t(this.world.nameKey),
        stage: id
      };
      this.ui.showBossIntro(bossInfo, () => {
        if (this.levelId === id) this.beginPlay();
      });
    } else {
      this.beginPlay();
    }
    return true;
  }

  beginPlay() {
    if (!this.levelDef || this.outcome) return;
    this.state = "playing";
    this.ui.hideModals();
    this.input && this.input.setEnabled(true);
    this.shooter.setReady(true);
    this.shooter._guideDirty = true;
    this.audio.setPaused(false);
    this.ui.showTip(this.levelDef.tipKey);
    this.updateHud();
  }

  cleanupLevel() {
    this.timers.length = 0;
    this.dropAnim = null;
    if (this.layer) this.layer.position.y = 0;
    if (this.input) this.input.setEnabled(false);
    if (this.shooter.flying) this.shooter._removeProjectile();
    this.shooter.setReady(false);
    for (const view of this.views.values()) {
      this.layer.remove(view);
      this._disposeView(view);
    }
    this.views.clear();
    if (this.boss) {
      this.scene.boardGroup.remove(this.boss.group);
      this.boss.dispose();
      this.boss = null;
    }
    this.fx.clearFalling();
    this.dangerLine.visible = false;
    this.levelDef = null;
    this.world = null;
    this.state = "idle";
    this.outcome = null;
    this.armed = null;
    this.levelId = 0;
  }

  quitToMenu() {
    this.cleanupLevel();
    this.state = "menu";
    this.scene.setWorld(0, this.config.worlds[0]);
    this.scene.setMode("menu");
    this.scene.setBossMode(false);
    this.audio.setPaused(false);
    this.audio.playMusic("bgmMenu");
    this.ui.showMenu();
  }

  retry() {
    const id = this.levelId || 1;
    this.startLevel(id, { quick: true });
  }

  restart() {
    const id = this.levelId;
    if (id) this.startLevel(id, { quick: true });
  }

  replay() {
    if (this.levelId) this.startLevel(this.levelId, { quick: true });
  }

  async nextLevel() {
    const next = this.levelId + 1;
    if (next > 16) {
      this.quitToMenu();
      return;
    }
    if (this.ads.canShow("stageClear")) {
      await this.ads.showInterstitial("stageClear", { level: this.levelId });
    }
    this.startLevel(next, { quick: false });
  }

  /* ------------------------------------------------------------------ */
  /* input                                                              */
  /* ------------------------------------------------------------------ */

  aimAtPoint(point) {
    if (!point || this.state !== "playing" || this.outcome) return;
    this.pointerWorld = point;
    this.shooter.aimAtPoint(point);
    if (this.boss) this.boss.setAim(point);
    const m = this.shooter.muzzlePoint();
    const dx = point.x - m.x;
    const dy = point.y - m.y;
    const len = Math.hypot(dx, dy) || 1;
    this.aimDir.set(dx / len, dy / len);
    this.shooter._guideDirty = true;
  }

  nudgeAim(delta) {
    if (this.state !== "playing") return;
    this.shooter.nudge(delta);
    this.shooter._guideDirty = true;
  }

  swapAmmo() {
    if (this.state !== "playing" || this.outcome || this.shooter.flying) return;
    const t = this.currentColor;
    this.currentColor = this.nextColor;
    this.nextColor = t;
    this.shooter.setColors(this.currentColor, this.nextColor);
    this.audio.play("ui", { volume: 0.6 });
    this.ui.toast("toast.swap", null, "mini");
    this.updateHud();
  }

  useBooster(kind) {
    if (this.state !== "playing" || this.outcome || this.shooter.flying) return;
    if (!(kind in this.boosters)) return;
    if (this.boosters[kind] <= 0) {
      this.ui.toast("toast.noBooster");
      return;
    }
    if (this.armed === kind) {
      this.armed = null;
    } else {
      this.armed = kind;
      const key = kind === "bomb" ? "toast.armBomb" : kind === "rainbow" ? "toast.armRainbow" : "toast.armFire";
      this.ui.toast(key);
      this.audio.play("ui", { volume: 0.55 });
    }
    this.updateHud();
  }

  shoot() {
    if (this.state !== "playing" || this.outcome || !this.shooter.ready) return;
    if (this.shotsLeft <= 0) return;
    const mode = this.armed || "normal";
    if (this.armed && this.boosters[this.armed] <= 0) {
      this.armed = null;
      this.updateHud();
      return;
    }
    const color = this.currentColor;
    const projectile = this.shooter.fire(mode, color);
    if (!projectile) return;
    this.shooter.setReady(false);
    this.input && this.input.setEnabled(false);
    this.state = "flying";
    this.shotsLeft -= 1;
    this.shotIndex += 1;
    this.turnPops = 0;
    if (this.armed) {
      this.boosters[this.armed] -= 1;
      this.armed = null;
    }
    this.updateHud();
  }

  async offerExtraShots() {
    if (!this.ads.enabled || !this.ads.canShow("extraShots")) {
      this.ui.toast("toast.noAds");
      return;
    }
    const granted = await this.ads.showRewarded("extraShots");
    if (granted) {
      this.shotsLeft += 5;
      this.ui.toast("toast.shots");
      this.audio.play("rescue", { volume: 0.7 });
      this.updateHud();
    } else {
      this.ui.toast("toast.noAds");
    }
  }

  async revive() {
    if (this.outcome !== "lose" || this.revived) return;
    if (!this.ads.canShow("revive")) {
      this.ui.toast("toast.noAds");
      return;
    }
    const granted = await this.ads.showRewarded("revive");
    if (!granted) {
      this.ui.toast("lose.noAds");
      return;
    }
    this.revived = true;
    this.outcome = null;
    this.shotsLeft += this.config.rules.reviveShots;
    if (this.board.dangerCrossed()) {
      const dangerY = this.config.board.topY - this.config.board.dangerRow * this.config.board.rowH;
      const low = this.board
        .all()
        .filter((cell) => this.board.yFor(cell.ri) <= dangerY + this.config.board.rowH * 1.5);
      if (low.length) {
        this.board.remove(low);
        this.applyRemoval(low, { kind: "blast", combo: false });
      }
      this.board.unsupported();
      this.syncViews();
    }
    this.state = "playing";
    this.ui.hideModals();
    this.input && this.input.setEnabled(true);
    this.shooter.setReady(true);
    this.shooter._guideDirty = true;
    this.audio.setPaused(false);
    this.audio.play("rescue", { volume: 0.9 });
    this.ui.toast("toast.revived");
    this.updateHud();
    this.track("revive", { level: this.levelId });
    if (window.GameSDK) window.GameSDK.trackRevive({ level: this.levelId });
    this.fx.confetti([this.world.accent, this.world.accent2, "#ffffff"]);
    this.mascot.cheer();
  }

  /* ------------------------------------------------------------------ */
  /* turn resolution                                                    */
  /* ------------------------------------------------------------------ */

  onImpact(point, cell, mode) {
    if (this.outcome) return;
    this.state = "resolving";
    this.shooter.setReady(false);
    if (mode === "bomb") {
      this.explodeAt(point, this.config.rules.bombRadius);
    } else if (cell && cell.type === "bomb") {
      const p = this.board.posFor(cell.ri, cell.c);
      this.explodeAt(p, this.config.rules.bombRadius);
    } else if (cell && cell.type === "stone") {
      this.damageStone(cell, point);
    } else {
      this.attachBubble(point, mode);
    }
    this.finishTurn();
  }

  attachBubble(point, mode) {
    const slot = this.board.findAttachCell(point);
    if (!slot) return;
    let color = this.currentColor;
    if (mode === "rainbow") color = this.pickRainbowColor(slot);
    const cell = this.board.addCell(slot.ri, slot.c, { color });
    if (!cell) return;
    this.createView(cell, true);
    this.audio.play("attach", { volume: 0.55 });
    const group = this.board.matchGroup(cell);
    if (group.length >= this.config.rules.matchMin) {
      this.board.remove(group);
      this.applyRemoval(group, { kind: "pop", combo: true });
      this.audio.play("match", { volume: 0.85 });
    } else {
      this.combo = 0;
      this.ui.hideCombo();
      if (mode === "rainbow" && this.shotsLeft > 0) {
        // A rainbow that cannot bridge is still worth a small spark.
        const near = this.board
          .all()
          .filter((c) => {
            const p = this.board.posFor(c.ri, c.c);
            return Math.hypot(p.x - point.x, p.y - point.y) < this.config.rules.rainbowRadius;
          })
          .slice(0, 2);
        if (near.length) {
          this.board.remove(near);
          this.applyRemoval(near, { kind: "pop", combo: true });
        }
      }
    }
    this.shooter._guideDirty = true;
  }

  pickRainbowColor(slot) {
    const colors = this.board.shotColors();
    let best = colors[0] == null ? 0 : colors[0];
    let bestSize = -1;
    for (const color of colors) {
      const size = this.board.virtualMatchSize(slot.ri, slot.c, color);
      if (size > bestSize) {
        bestSize = size;
        best = color;
      }
    }
    return best;
  }

  damageStone(cell, point) {
    cell.hp -= 1;
    const view = this.views.get(cell.id);
    this.audio.play("wall", { volume: 0.8 });
    if (cell.hp > 0) {
      if (view) view.scale.setScalar(0.9);
      this.fx.spawnBurst(point, "#c7d1d8", 5, { speed: 1.4, size: 0.12, gravity: 5 });
      return;
    }
    this.board.remove([cell]);
    this.applyRemoval([cell], { kind: "shatter", combo: false });
  }

  explodeAt(point, radius) {
    const res = this.board.explode(point.x, point.y, radius);
    if (!res.cells.length) {
      this.audio.play("bomb", { volume: 0.8 });
      this.fx.shatter(point, "#ffb24a", "#fff1c2");
      return;
    }
    this.audio.play("bomb", { volume: 0.95 });
    this.applyRemoval(res.cells, { kind: "blast", combo: true, bombs: res.bombs });
    for (const b of res.bombs) this.fx.shatter({ x: b.x, y: b.y, z: 0.2 }, "#ff9b54", "#fff1c2");
  }

  onFireHit(cell, point) {
    if (!this.board.cells.has(this.board.key(cell.ri, cell.c))) return;
    if (cell.type === "bomb") {
      const p = this.board.posFor(cell.ri, cell.c);
      this.explodeAt(p, this.config.rules.bombRadius);
      return;
    }
    this.board.remove([cell]);
    this.applyRemoval([cell], { kind: "fire", combo: this.turnPops === 0 });
    this.turnPops += 1;
    this.fx.spawnBurst(point, "#ffb45e", 4, { speed: 2, size: 0.14, gravity: 2 });
    this.audio.playThrottled("pop", 45, { volume: 0.5 });
  }

  onFireDone() {
    if (this.outcome) return;
    this.finishTurn();
  }

  applyRemoval(cells, opts) {
    if (!cells || !cells.length) return;
    const o = opts || {};
    if (o.combo) this.bumpCombo();
    const mult = this.combo >= 2 ? 1 + (this.combo - 1) * 0.5 : 1;
    const base = o.kind === "drop" ? this.config.economy.dropScore : this.config.economy.popScore;
    let rescued = 0;
    let bossDamage = 0;
    for (const cell of cells) {
      const p = this.board.posFor(cell.ri, cell.c);
      const color = cell.color != null ? this.board.colorHex(cell.color) : "#c7d1d8";
      if (cell.type === "bomb") {
        this.fx.shatter({ x: p.x, y: p.y, z: 0.15 }, "#ff9a52", "#ffe9a8");
        this.audio.playThrottled("bomb", 120, { volume: 0.6 });
      } else if (cell.type === "stone") {
        this.fx.shatter({ x: p.x, y: p.y, z: 0.15 }, "#c7d1d8", "#ffffff");
      } else if (o.kind === "drop") {
        this.fx.drop({ x: p.x, y: p.y, z: 0.1 }, color, this.world.accent2);
      } else {
        this.fx.pop({ x: p.x, y: p.y, z: 0.1 }, color, this.world.accent2, cell.lumi ? 1.5 : 1);
      }
      this.removeView(cell);
      if (cell.lumi) {
        rescued += 1;
        this.rescued += 1;
        this.fx.rescue({ x: p.x, y: p.y + 0.2, z: 0.2 }, this.world.accent2);
      }
      bossDamage += cell.lumi ? 2 : 1;
    }
    this.score += Math.round(base * cells.length * mult) + rescued * this.config.economy.rescueScore;
    const thawed = this.board.thawAround(cells);
    for (const cell of thawed) {
      this.updateCellView(cell);
      const p = this.board.posFor(cell.ri, cell.c);
      this.fx.spawnBurst({ x: p.x, y: p.y, z: 0.2 }, "#c9f6ff", 5, { speed: 1.6, size: 0.12, gravity: 1.5 });
    }
    if (rescued > 0) {
      this.audio.play("rescue", { volume: 0.75 });
      this.ui.rescueFlash();
    } else {
      this.audio.playThrottled(o.kind === "drop" ? "drop" : "pop", 40, { volume: 0.45 });
    }
    this.damageBoss(bossDamage);
    this.ui.updateHudSnapshot(this.snapshot());
    if (this.rescued >= this.target && this.target > 0 && this.levelDef && this.levelDef.goal === "rescue") {
      // The win check happens in finishTurn so all drops resolve first.
    }
  }

  damageBoss(amount) {
    if (!this.boss || this.boss.dead || amount <= 0) return;
    this.boss.takeDamage(amount);
    this.audio.playThrottled("bossHit", 70, { volume: 0.55 });
    if (this.boss.hp <= 0) {
      this.boss.defeat();
      this.audio.play("bossRoar", { volume: 0.7 });
    }
    this.updateHud();
  }

  bumpCombo() {
    const now = performance.now() / 1000;
    if (now - this.lastPopAt <= this.config.rules.comboWindow && this.lastPopAt > 0) {
      this.combo = Math.min(this.config.rules.comboMax, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.lastPopAt = now;
    if (this.combo >= 2) this.ui.combo(this.combo);
    else this.ui.hideCombo();
  }

  finishTurn() {
    if (this.outcome) return;
    const dropped = this.board.unsupported();
    if (dropped.length) {
      this.applyRemoval(dropped, { kind: "drop", combo: false });
    }
    this.syncViews();
    this.updateHud();

    if (this.goalMet()) {
      this.startWin();
      return;
    }
    if (this.board.dangerCrossed()) {
      this.startLose("danger");
      return;
    }

    const bossAttack =
      this.boss &&
      !this.boss.dead &&
      this.bossDef &&
      this.shotIndex > 0 &&
      this.shotIndex % this.bossDef.addEvery === 0;
    const levelDrop =
      this.levelDef.dropEvery && this.shotIndex > 0 && this.shotIndex % this.levelDef.dropEvery === 0;

    if (bossAttack || levelDrop) {
      if (bossAttack && this.boss) {
        this.boss.roar();
        this.audio.play("bossRoar", { volume: 0.6 });
        this.ui.toast("boss.attack");
      }
      this.doCeilingDrop();
      this.updateHud();
      if (this.board.dangerCrossed()) {
        this.startLose("danger");
        return;
      }
      if (this.goalMet()) {
        this.startWin();
        return;
      }
    }

    if (this.shotsLeft <= 0) {
      this.startLose("shots");
      return;
    }
    this.state = "resolving";
    this.setTimer(0.26, () => this.readyNext());
  }

  readyNext() {
    if (this.outcome || !this.levelDef) return;
    if (this.state === "paused" || this.state === "menu") return;
    this.rollAmmo(false);
    this.state = "playing";
    this.input && this.input.setEnabled(true);
    this.shooter.setReady(true);
    this.shooter._guideDirty = true;
    this.mascot.bump();
    this.updateHud();
  }

  doCeilingDrop() {
    const newCells = this.board.addRow();
    for (const cell of newCells) this.createView(cell, false);
    this.syncViews();
    this.layer.position.y = this.config.board.rowH;
    this.dropAnim = { t: 0, dur: 0.34, from: this.config.board.rowH };
    this.audio.play("drop", { volume: 0.85 });
    this.shooter._guideDirty = true;
    this.ui.dangerPulse();
  }

  goalMet() {
    if (!this.levelDef) return false;
    if (this.levelDef.goal === "boss") return !!(this.boss && this.boss.hp <= 0);
    if (this.levelDef.goal === "rescue") return this.rescued >= this.target;
    return this.board.isEmpty();
  }

  /* ------------------------------------------------------------------ */
  /* win / lose / pause                                                 */
  /* ------------------------------------------------------------------ */

  startWin() {
    if (this.outcome) return;
    this.outcome = "win";
    this.state = "ending";
    this.input && this.input.setEnabled(false);
    this.shooter.setReady(false);
    if (this.boss && !this.boss.dead) this.boss.defeat();
    this.audio.play("win", { volume: 0.9 });
    this.audio.setPaused(false);
    this.mascot.cheer();
    this.swarm.celebrate();
    this.fx.confetti([this.world.accent, this.world.accent2, "#ffffff", "#ffd45e"], 7);
    this.ads.onLevelCleared();
    this.setTimer(1.5, () => this.presentWin());
  }

  startLose(reason) {
    if (this.outcome) return;
    this.outcome = "lose";
    this.state = "ending";
    this.input && this.input.setEnabled(false);
    this.shooter.setReady(false);
    this.audio.play("lose", { volume: 0.9 });
    this.mascot.sad();
    this.save.recordFail();
    this.track("fail", {
      level: this.levelId,
      reason,
      score: this.score,
      rescued: this.rescued,
      shots: this.shotsLeft
    });
    if (window.GameSDK) {
      window.GameSDK.trackFail({ level: this.levelId, reason, score: this.score, rescued: this.rescued });
    }
    this.setTimer(1.05, () => this.presentLose(reason));
  }

  presentWin() {
    if (this.outcome !== "win") return;
    this.state = "win";
    const ratio = Math.max(0, Math.min(1, this.shotsLeft / Math.max(1, this.totalShots)));
    let stars = 1;
    if (ratio >= this.config.economy.starTwo) stars = 2;
    if (ratio >= this.config.economy.starThree) stars = 3;
    if (this.levelDef.goal === "boss" && this.shotsLeft <= 0) stars = Math.max(1, stars);
    const firstClearBefore = this.save.starsFor(this.levelId) === 0;
    const coins =
      this.config.economy.coinsBase +
      stars * this.config.economy.coinsPerStar +
      this.rescued * this.config.economy.coinsPerRescue +
      Math.floor(this.score / this.config.economy.coinsPerScore) +
      (firstClearBefore ? this.config.economy.firstClearBonus : 0);
    const saveResult = this.save.completeLevel({
      id: this.levelId,
      stars,
      score: this.score,
      coins,
      rescued: this.rescued
    });
    const final = this.levelId >= 16;
    const bossName = this.bossDef ? this.i18n.t(this.bossDef.nameKey) : "";
    this.lastResult = {
      kind: final ? "final" : this.bossDef ? "boss" : "clear",
      level: this.levelId,
      levelName: this.i18n.t(this.levelDef.nameKey),
      worldName: this.i18n.t(this.world.nameKey),
      bossName,
      stars,
      score: this.score,
      coins,
      rescued: this.rescued,
      target: this.target,
      shotsLeft: this.shotsLeft,
      final,
      firstClear: saveResult.firstClear,
      totalStars: this.save.totalStars
    };
    this.track("win", {
      level: this.levelId,
      world: this.world.id,
      boss: this.levelDef.boss || "",
      stars,
      score: this.score,
      rescued: this.rescued,
      shotsLeft: this.shotsLeft,
      firstClear: saveResult.firstClear
    });
    if (window.GameSDK) {
      window.GameSDK.trackWin({
        level: this.levelId,
        stars,
        score: this.score,
        rescued: this.rescued,
        coins
      });
    }
    if (final) {
      this.audio.playMusic("bgmEnding");
    } else {
      this.audio.setPaused(true);
    }
    this.ui.showWin(Object.assign({}, this.lastResult, { totalStars: this.save.totalStars, unlocked: saveResult.unlocked }));
    this.updateHud();
  }

  presentLose(reason) {
    if (this.outcome !== "lose") return;
    this.state = "lose";
    this.audio.setPaused(true);
    const canRevive = !this.revived && this.ads.canShow("revive");
    const shotsNeeded = Math.max(1, Math.ceil(this.board.count() / 3));
    this.lastResult = {
      kind: "fail",
      level: this.levelId,
      levelName: this.levelDef ? this.i18n.t(this.levelDef.nameKey) : "",
      worldName: this.world ? this.i18n.t(this.world.nameKey) : "",
      stars: this.save.starsFor(this.levelId),
      score: this.score,
      rescued: this.rescued,
      target: this.target,
      reason,
      shotsNeeded,
      canRevive,
      bossName: this.bossDef ? this.i18n.t(this.bossDef.nameKey) : ""
    };
    this.ui.showLose(this.lastResult);
    this.updateHud();
  }

  pause() {
    if (!["playing", "flying", "resolving", "intro"].includes(this.state)) return;
    this._resumeState = this.state;
    this.state = "paused";
    this.input && this.input.setEnabled(false);
    this.audio.setPaused(true);
    this.ui.showPause();
  }

  resume() {
    if (this.state !== "paused") return;
    this.healthModalShown = false;
    this.state = this._resumeState && this._resumeState !== "intro" ? this._resumeState : "playing";
    this.audio.setPaused(false);
    this.ui.hideModals();
    if (this.state === "playing") {
      this.input && this.input.setEnabled(true);
      this.shooter.setReady(true);
      this.shooter._guideDirty = true;
    }
  }

  onAdStart() {
    this._adPauseState = ["playing", "flying", "resolving"].includes(this.state) ? this.state : null;
    if (this._adPauseState) {
      this.state = "paused";
      this.input && this.input.setEnabled(false);
    }
    this.audio.setDucked(true);
  }

  onAdEnd() {
    this.audio.setDucked(false);
    if (this._adPauseState) {
      this.state = this._adPauseState;
      this._adPauseState = null;
      if (this.state === "playing") {
        this.input && this.input.setEnabled(true);
        this.shooter.setReady(true);
      }
    }
  }

  toggleMute() {
    const muted = !this.audio.muted;
    this.audio.setMuted(muted);
    this.save.setMuted(muted);
    this.ui.setMuted(muted);
    if (!muted) this.audio.play("ui", { volume: 0.6 });
    this.ui.toast(muted ? "toast.muted" : "toast.unmuted", null, "mini");
  }

  openHealthReminder() {
    if (!["playing", "flying", "resolving"].includes(this.state)) return;
    this._resumeState = this.state;
    this.state = "paused";
    this.input && this.input.setEnabled(false);
    this.audio.setPaused(true);
    this.save.noteHealthNag();
    this.ui.showHealth({
      onContinue: () => this.resume(),
      onBreak: () => this.quitToMenu()
    });
  }

  /* ------------------------------------------------------------------ */
  /* views                                                              */
  /* ------------------------------------------------------------------ */

  createView(cell, grow) {
    const group = new THREE.Group();
    const p = this.board.posFor(cell.ri, cell.c);
    group.position.set(p.x, p.y, 0.01 * ((cell.ri * 7 + cell.c) % 5));
    if (cell.type === "stone") {
      createStone(group, { radius: this.config.board.radius });
    } else {
      createBubble(group, {
        color: cell.color != null ? this.board.colorHex(cell.color) : "#4a2c52",
        accent: this.world.accent2,
        radius: this.config.board.radius,
        lumi: cell.lumi,
        frozen: cell.special === "frozen",
        bomb: cell.type === "bomb",
        seed: cell.id * 0.73
      });
    }
    if (grow) {
      group.scale.setScalar(0.15);
      group.userData.grow = 0;
    }
    this.layer.add(group);
    this.views.set(cell.id, group);
    return group;
  }

  updateCellView(cell) {
    const view = this.views.get(cell.id);
    if (!view) return;
    if (view.userData.shell) {
      const frozen = cell.special === "frozen";
      view.userData.shell.visible = frozen;
      view.userData.wires.visible = frozen;
      if (view.userData.material && view.userData.material.uniforms) {
        view.userData.material.uniforms.uFrost.value = frozen ? 1 : 0;
      }
    }
  }

  removeView(cell) {
    const view = this.views.get(cell.id);
    if (!view) return;
    this.layer.remove(view);
    this._disposeView(view);
    this.views.delete(cell.id);
  }

  _disposeView(view) {
    view.traverse((obj) => {
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  syncViews() {
    const alive = new Set(this.board.cells.keys());
    for (const [id, view] of Array.from(this.views.entries())) {
      const cell = this.board.all().find((c) => c.id === id);
      if (!cell) {
        this.layer.remove(view);
        this._disposeView(view);
        this.views.delete(id);
        continue;
      }
      const p = this.board.posFor(cell.ri, cell.c);
      view.position.x = p.x;
      view.position.y = p.y;
      this.updateCellView(cell);
    }
    for (const cell of this.board.cells.values()) {
      if (!this.views.has(cell.id)) this.createView(cell, false);
    }
  }

  updateViews(dt) {
    for (const view of this.views.values()) {
      if (view.userData.grow != null && view.userData.grow < 1) {
        view.userData.grow = Math.min(1, view.userData.grow + dt * 5.5);
        const t = view.userData.grow;
        const s = 0.15 + 0.85 * (1 - Math.pow(1 - t, 3));
        view.scale.setScalar(s + Math.sin(t * Math.PI) * 0.08);
      }
      if (view.userData.shell && view.userData.shell.visible) {
        view.userData.shell.rotation.y += dt * 0.18;
        view.userData.wires.rotation.y -= dt * 0.12;
      }
      if (view.userData.star) {
        view.userData.star.material.rotation += dt * 0.6;
        view.userData.star.material.opacity = 0.65 + Math.sin(this.time * 2.4 + view.position.x) * 0.2;
      }
      if (view.userData.bombGlow) {
        const pulse = 0.8 + Math.sin(this.time * 4 + view.position.y) * 0.18;
        view.userData.bombGlow.scale.setScalar(this.config.board.radius * 2.6 * pulse);
      }
    }
  }

  rollAmmo(initial) {
    if (initial) {
      this.currentColor = this.board.pickShotColor();
      this.nextColor = this.board.pickShotColor();
      const colors = this.board.shotColors();
      if (colors.length > 1 && this.currentColor === this.nextColor) {
        this.nextColor = colors[(colors.indexOf(this.currentColor) + 1) % colors.length];
      }
    } else {
      this.currentColor = this.nextColor;
      this.nextColor = this.board.pickShotColor();
    }
    this.shooter.setColors(this.currentColor, this.nextColor);
  }

  /* ------------------------------------------------------------------ */
  /* HUD / timers / update                                              */
  /* ------------------------------------------------------------------ */

  snapshot() {
    const b = this.config.board;
    const dangerY = b.topY - b.dangerRow * b.rowH;
    const lowest = this.board.lowestY();
    const danger = lowest < Infinity && lowest <= dangerY + b.rowH * DANGER_MARGIN_ROWS;
    let goalText = "";
    let goalShort = "";
    if (this.levelDef) {
      if (this.levelDef.goal === "rescue") {
        goalText = this.i18n.t("goal.rescue", { n: this.target });
        goalShort = this.i18n.t("goal.rescueShort", { done: this.rescued, total: this.target });
      } else if (this.levelDef.goal === "boss") {
        goalText = this.i18n.t("goal.boss", { boss: this.bossDef ? this.i18n.t(this.bossDef.nameKey) : "" });
        goalShort = this.i18n.t("goal.bossShort");
      } else {
        goalText = this.i18n.t("goal.clear");
        goalShort = this.i18n.t("goal.clearShort", { n: this.board.count() });
      }
    }
    const currentHex = this.world ? this.world.palette[this.currentColor % this.world.palette.length].hex : "#ffffff";
    const nextHex = this.world ? this.world.palette[this.nextColor % this.world.palette.length].hex : "#ffffff";
    let goalProgress = 0;
    if (this.levelDef) {
      if (this.levelDef.goal === "rescue") {
        goalProgress = this.target > 0 ? this.rescued / this.target : 0;
      } else if (this.levelDef.goal === "boss" && this.boss) {
        goalProgress = 1 - this.boss.hp / Math.max(1, this.boss.maxHp);
      } else if (this.startCount > 0) {
        goalProgress = 1 - this.board.count() / this.startCount;
      }
    }
    const shotRatio = Math.max(0, Math.min(1, this.shotsLeft / Math.max(1, this.totalShots)));
    let starsLive = 1;
    if (shotRatio >= this.config.economy.starTwo) starsLive = 2;
    if (shotRatio >= this.config.economy.starThree) starsLive = 3;
    return {
      level: this.levelId,
      stageLabel: this.i18n.t("hud.stage", { n: this.levelId }),
      levelName: this.levelDef ? this.i18n.t(this.levelDef.nameKey) : "",
      worldName: this.world ? this.i18n.t(this.world.nameKey) : "",
      goalType: this.levelDef ? this.levelDef.goal : "clear",
      goalText,
      goalShort,
      remaining: this.board.count(),
      rescued: this.rescued,
      target: this.target,
      goalProgress,
      starsLive,
      coins: this.save.coins,
      score: this.score,
      shots: this.shotsLeft,
      shotsMax: this.totalShots,
      boss:
        this.bossDef && this.boss
          ? {
              name: this.i18n.t(this.bossDef.nameKey),
              hp: Math.max(0, this.boss.hp),
              max: this.boss.maxHp,
              color: this.bossDef.color,
              accent: this.bossDef.accent
            }
          : null,
      colors: { current: currentHex, next: nextHex },
      boosters: Object.assign({}, this.boosters),
      armed: this.armed,
      muted: this.audio.muted,
      danger,
      lowShots: this.shotsLeft <= 5,
      extraAd: this.ads.enabled && this.ads.canShow("extraShots"),
      state: this.state
    };
  }

  updateHud() {
    if (this.levelDef) this.ui.updateHud(this.snapshot());
  }

  setTimer(seconds, fn) {
    this.timers.push({ t: seconds, fn });
  }

  updateTimers(dt) {
    for (let i = this.timers.length - 1; i >= 0; i -= 1) {
      const timer = this.timers[i];
      timer.t -= dt;
      if (timer.t <= 0) {
        this.timers.splice(i, 1);
        try {
          timer.fn();
        } catch (e) {
          console.warn("[Game] timer failed", e);
        }
      }
    }
  }

  update(dt) {
    this.time += dt;
    const frozen = this.state === "paused" || this.state === "menu" || !this.levelDef;
    if (this.dropAnim && !frozen) {
      this.dropAnim.t += dt;
      const p = Math.min(1, this.dropAnim.t / this.dropAnim.dur);
      this.layer.position.y = this.dropAnim.from * (1 - Math.pow(1 - p, 3));
      if (p >= 1) {
        this.layer.position.y = 0;
        this.dropAnim = null;
      }
    }
    if (frozen) {
      this._pulseDanger();
      return;
    }
    this.updateTimers(dt);
    if (this.state === "flying") {
      this.shooter.update(dt, this.board, this.shooter.callbacks);
    }
    if (this.state === "playing" && this.shooter._guideDirty) {
      this.shooter.guideUpdate(this.board);
    }
    this.updateViews(dt);
    if (this.boss) this.boss.update(dt, this.time, this.pointerWorld || { x: 0, y: 6 });
    this.mascot.update(dt, this.time, this.aimDir);
    this._pulseDanger();

    if (["playing", "flying", "resolving"].includes(this.state)) {
      this.playTime += dt;
      if (!this.healthToastShown && this.playTime > 1800) {
        this.healthToastShown = true;
        this.ui.toast("health.toast", null, "health");
      }
      if (!this.healthModalShown && this.playTime > 2700) {
        this.healthModalShown = true;
        this.openHealthReminder();
      }
    }
  }

  _pulseDanger() {
    if (!this.dangerLine.visible) return;
    const low = this.board.lowestY();
    const dangerY = this.config.board.topY - this.config.board.dangerRow * this.config.board.rowH;
    const near = low < Infinity && low <= dangerY + this.config.board.rowH * 2.6;
    this.dangerMat.opacity = near ? 0.55 + Math.sin(this.time * 5) * 0.3 : 0.22;
    this.dangerMat.color.set(near ? "#ff6b7a" : "#cfe4f2");
  }

  setDangerVisible(on) {
    this.dangerLine.visible = !!on;
  }

  track(event, payload) {
    try {
      if (window.GameSDK) window.GameSDK.track(event, payload);
    } catch (e) {
      /* analytics must never break play */
    }
  }

  /* ------------------------------------------------------------------ */
  /* sharing + QA helpers                                               */
  /* ------------------------------------------------------------------ */

  shareContext(kind) {
    if (this.lastResult) {
      return Object.assign({}, this.lastResult, { shareKind: kind || this.lastResult.kind });
    }
    const id = this.save.continueLevel();
    const level = this.levels[id - 1];
    const world = worldOf(level, this.config.worlds);
    return {
      shareKind: kind || "menu",
      kind: "clear",
      level: id,
      levelName: this.i18n.t(level.nameKey),
      worldName: this.i18n.t(world.nameKey),
      stars: this.save.starsFor(id),
      score: this.save.bestFor(id),
      rescued: 0,
      target: lumiTarget(level),
      bossName: level.boss ? this.i18n.t(this.config.bosses[level.boss].nameKey) : "",
      final: false
    };
  }

  qaStart(id) {
    const ok = this.startLevel(id, { quick: true });
    return ok;
  }

  qaAimAndShoot(x, y) {
    this.aimAtPoint({ x, y, z: 0 });
    this.shoot();
  }

  qaWin() {
    if (!this.levelDef) return false;
    const cells = this.board.all();
    if (cells.length) {
      this.board.remove(cells);
      this.applyRemoval(cells, { kind: "drop", combo: false });
    }
    if (this.boss) {
      this.boss.hp = 0;
      this.boss.defeat();
    }
    this.outcome = null;
    this.state = "resolving";
    this.finishTurn();
    return true;
  }

  qaState() {
    return {
      state: this.state,
      level: this.levelId,
      shots: this.shotsLeft,
      score: this.score,
      rescued: this.rescued,
      target: this.target,
      bubbles: this.board.count(),
      bossHp: this.boss ? this.boss.hp : null,
      outcome: this.outcome
    };
  }
}
