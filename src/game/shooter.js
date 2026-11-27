import * as THREE from "three";
import { createBubble, createJellyMaterial, SPHERE_GEO } from "../art/jelly.js";
import { glowTexture } from "../art/textures.js";

const GUIDE_MAX = 180;

/**
 * Cannon, aim guide and projectile physics.
 * Collision happens on the z=0 plane; the artwork is fully 3D.
 */
export class Shooter {
  constructor(scene, config, fx, audio) {
    this.config = config;
    this.fx = fx;
    this.audio = audio;
    this.group = new THREE.Group();
    this.group.position.z = 0.2;
    scene.boardGroup.add(this.group);
    this.aimAngle = 0;
    this.aimLimit = config.board.aimLimit;
    this.maxBounces = 1;
    this.flying = null;
    this.ready = false;
    this.world = null;
    this.callbacks = null;
    this._guideDirty = true;
    this._trailClock = 0;
    this._collisionRadius = config.board.radius;
    this.muzzleLength = 0.64;
    this.shotSpeed = config.board.shotSpeed;
    this._build();
    this._buildGuide();
  }

  _build() {
    const accentMat = createJellyMaterial({ color: "#7ff0d0", accent: "#ffffff", wobble: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#23444a"),
      roughness: 0.5,
      metalness: 0.25
    });
    this.baseMats = [accentMat, darkMat];

    this.cannon = new THREE.Group();
    this.cannon.position.set(0, this.config.board.cannonY, 0);
    this.group.add(this.cannon);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 0.38, 24), darkMat);
    plinth.position.y = -0.3;
    plinth.scale.z = 0.7;
    this.cannon.add(plinth);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.085, 10, 34), accentMat);
    ring.position.y = -0.1;
    ring.scale.z = 0.8;
    this.cannon.add(ring);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(SPHERE_GEO, i % 2 ? accentMat : darkMat);
      petal.scale.set(0.22, 0.1, 0.18);
      petal.position.set(Math.cos(a) * 0.84, -0.26, Math.sin(a) * 0.2);
      petal.rotation.z = Math.cos(a) * 0.5;
      this.cannon.add(petal);
    }

    this.barrel = new THREE.Group();
    this.barrel.position.y = 0.04;
    this.cannon.add(this.barrel);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.62, 18), accentMat);
    tube.position.y = 0.31;
    this.barrel.add(tube);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.062, 8, 22), darkMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.63;
    this.barrel.add(lip);
    this.muzzleGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color("#c8fff0"),
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.muzzleGlow.scale.setScalar(1);
    this.muzzleGlow.position.y = 0.66;
    this.barrel.add(this.muzzleGlow);

    this.loaded = new THREE.Group();
    this.group.add(this.loaded);
    this.loaded.userData = { color: -1 };

    this.next = new THREE.Group();
    this.next.position.set(-1.25, this.config.board.cannonY + 0.18, 0.5);
    this.next.scale.setScalar(0.72);
    this.group.add(this.next);
    const nextRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.035, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    );
    nextRing.position.z = -0.2;
    this.next.add(nextRing);
    this.nextRing = nextRing;

    this.aimDot = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color("#ffffff"),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.aimDot.scale.setScalar(0.5);
    this.group.add(this.aimDot);
  }

  _buildGuide() {
    const geo = new THREE.BufferGeometry();
    this.guidePos = new Float32Array(GUIDE_MAX * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(this.guidePos, 3));
    geo.setDrawRange(0, 0);
    this.guideGeo = geo;
    this.guideMat = new THREE.PointsMaterial({
      map: glowTexture(),
      color: new THREE.Color("#eafff8"),
      size: 0.145,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.guide = new THREE.Points(geo, this.guideMat);
    this.guide.frustumCulled = false;
    this.guide.renderOrder = 3;
    this.group.add(this.guide);

    // A soft dark halo behind each dot keeps the aim line readable against
    // both the pale morning sky and the dark ember garden.
    this.guideHaloMat = new THREE.PointsMaterial({
      map: glowTexture(),
      color: new THREE.Color("#073432"),
      size: 0.27,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.guideHalo = new THREE.Points(geo, this.guideHaloMat);
    this.guideHalo.frustumCulled = false;
    this.guideHalo.renderOrder = 2;
    this.group.add(this.guideHalo);
  }

  setWorld(world, aimLevel) {
    this.world = world;
    this.maxBounces = 1 + (aimLevel || 0);
    const [jellyMat] = this.baseMats;
    if (jellyMat && jellyMat.uniforms) {
      jellyMat.uniforms.uColor.value.set(world.accent);
      jellyMat.uniforms.uAccent.value.set(world.accent2);
    }
    this.guideMat.color.set(world.accent2);
    this.nextRing.material.color.set(world.accent);
    this.nextRing.material.opacity = 0.4;
    this._guideDirty = true;
  }

  reset(world, aimLevel) {
    this._removeProjectile();
    this.setWorld(world, aimLevel);
    this.aimAngle = 0;
    this.ready = true;
    this.barrel.rotation.z = 0;
    this.loaded.visible = true;
    this.next.visible = true;
    this.guide.visible = true;
    this.guideHalo.visible = true;
    this._guideDirty = true;
    this._placeAmmo();
  }

  setColors(color, nextColor) {
    this.loaded.userData.color = color;
    this.loaded.userData.nextColor = nextColor;
    if (!this._loadedBubble) {
      this._loadedBubble = new THREE.Group();
      createBubble(this._loadedBubble, { color: "#ffffff", accent: "#ffffff", radius: 0.34, seed: 1.7 });
      this.loaded.add(this._loadedBubble);
    }
    const lm = this._loadedBubble.userData.material;
    if (lm) {
      lm.uniforms.uColor.value.set(this._colorHex(color));
      lm.uniforms.uAccent.value.set(this.world ? this.world.accent2 : "#ffffff");
    }
    if (!this._nextBubble) {
      this._nextBubble = new THREE.Group();
      createBubble(this._nextBubble, { color: "#ffffff", accent: "#ffffff", radius: 0.3, seed: 3.1 });
      this.next.add(this._nextBubble);
    }
    const nm = this._nextBubble.userData.material;
    if (nm) {
      nm.uniforms.uColor.value.set(this._colorHex(nextColor));
      nm.uniforms.uAccent.value.set(this.world ? world2accent(this.world) : "#ffffff");
    }
    this._placeAmmo();
  }

  _colorHex(index) {
    if (!this.world || index == null) return "#ffffff";
    const entry = this.world.palette[index % this.world.palette.length];
    return entry ? entry.hex : "#ffffff";
  }

  _placeAmmo() {
    const muzzle = this.muzzlePoint();
    this.loaded.position.set(muzzle.x, muzzle.y, 0.35);
    this.barrel.rotation.z = -this.aimAngle;
  }

  muzzlePoint() {
    return {
      x: Math.sin(this.aimAngle) * this.muzzleLength,
      y: this.config.board.cannonY + 0.04 + Math.cos(this.aimAngle) * this.muzzleLength
    };
  }

  setAimAngle(angle) {
    this.aimAngle = Math.max(-this.aimLimit, Math.min(this.aimLimit, angle));
    this._placeAmmo();
    this._guideDirty = true;
  }

  aimAtPoint(point) {
    if (!point) return;
    const m = this.muzzlePoint();
    const dx = point.x - m.x;
    const dy = point.y - m.y;
    let angle;
    if (dy <= 0.08) angle = dx >= 0 ? this.aimLimit : -this.aimLimit;
    else angle = Math.atan2(dx, dy);
    this.setAimAngle(angle);
  }

  nudge(delta) {
    this.setAimAngle(this.aimAngle + delta);
  }

  setReady(ready) {
    this.ready = !!ready;
    this.loaded.visible = !!ready;
    this.aimDot.visible = !!ready;
    this.next.visible = true;
    this.guide.visible = !!ready;
    this.guideHalo.visible = !!ready;
    this._guideDirty = true;
  }

  fire(mode, color) {
    if (!this.ready || this.flying) return null;
    const m = this.muzzlePoint();
    const dir = new THREE.Vector3(Math.sin(this.aimAngle), Math.cos(this.aimAngle), 0);
    const group = new THREE.Group();
    group.position.set(m.x, m.y, 0.4);
    const paletteColor = this._colorHex(color);
    const rainbow = mode === "rainbow";
    const bomb = mode === "bomb";
    const fire = mode === "fire";
    createBubble(group, {
      color: rainbow ? "#fff3c4" : bomb ? "#4a2c52" : fire ? "#ff8b4a" : paletteColor,
      accent: rainbow ? "#7fe7ff" : bomb ? "#ffb24a" : fire ? "#ffd45e" : this.world ? this.world.accent2 : "#ffffff",
      radius: this._collisionRadius,
      seed: Math.random() * 8,
      bomb: bomb,
      lumi: false
    });
    group.traverse((obj) => {
      if (obj.material && obj.material.depthWrite != null) obj.material.depthWrite = true;
    });
    this.group.add(group);
    this.flying = {
      group,
      x: m.x,
      y: m.y,
      dx: dir.x,
      dy: dir.y,
      mode,
      color,
      bounces: 0,
      pierce: fire ? this.config.rules.firePierce : 0,
      hitIds: new Set(),
      trail: 0,
      age: 0
    };
    this.loaded.visible = false;
    this.aimDot.visible = false;
    this.guide.visible = false;
    this.guideHalo.visible = false;
    this.fx.muzzle(new THREE.Vector3(m.x, m.y, 0.3), rainbow ? "#bff4ff" : bomb ? "#ffb24a" : paletteColor);
    if (this.audio) this.audio.play(fire ? "fire" : rainbow ? "rainbow" : "shoot", { volume: 0.9 });
    return this.flying;
  }

  guideUpdate(board) {
    if (!this.ready || this.flying) {
      this.guideGeo.setDrawRange(0, 0);
      return;
    }
    const m = this.muzzlePoint();
    let x = m.x;
    let y = m.y;
    let dx = Math.sin(this.aimAngle);
    let dy = Math.cos(this.aimAngle);
    const step = 0.19;
    const wall = this.config.board.wallX - this._collisionRadius;
    let bounces = 0;
    let count = 0;
    const maxLen = GUIDE_MAX * step;
    let travelled = 0;
    while (count < GUIDE_MAX && travelled < maxLen) {
      x += dx * step;
      y += dy * step;
      travelled += step;
      if (x > wall) {
        x = wall;
        dx *= -1;
        bounces += 1;
      } else if (x < -wall) {
        x = -wall;
        dx *= -1;
        bounces += 1;
      }
      if (bounces > this.maxBounces) break;
      if (y >= this.config.board.topY || board.hitTest(x, y, this._collisionRadius)) {
        this.guidePos[count * 3] = x;
        this.guidePos[count * 3 + 1] = y;
        this.guidePos[count * 3 + 2] = 0.3;
        count += 1;
        break;
      }
      this.guidePos[count * 3] = x;
      this.guidePos[count * 3 + 1] = y;
      this.guidePos[count * 3 + 2] = 0.28;
      count += 1;
    }
    this.guideGeo.attributes.position.needsUpdate = true;
    this.guideGeo.setDrawRange(0, count);
    if (count > 0) {
      const last = (count - 1) * 3;
      this.aimDot.position.set(this.guidePos[last], this.guidePos[last + 1], 0.5);
      this.aimDot.visible = true;
    }
    this._guideDirty = false;
  }

  update(dt, board, callbacks) {
    this.callbacks = callbacks || this.callbacks;
    if (!this.flying) return;
    const p = this.flying;
    p.age += dt;
    const speed = p.mode === "fire" ? this.shotSpeed * 1.15 : this.shotSpeed;
    let remaining = speed * dt;
    const step = 0.14;
    const wall = this.config.board.wallX - this._collisionRadius;
    while (remaining > 0) {
      const s = Math.min(step, remaining);
      remaining -= s;
      p.x += p.dx * s;
      p.y += p.dy * s;
      if (p.x > wall || p.x < -wall) {
        p.x = Math.max(-wall, Math.min(wall, p.x));
        p.dx *= -1;
        p.bounces += 1;
        if (this.audio) this.audio.playThrottled("wall", 90, { volume: 0.55 });
      }
      p.group.position.x = p.x;
      p.group.position.y = p.y;
      p.group.rotation.z += dt * 8;
      p.trail += s;
      if (p.trail > 0.22) {
        p.trail = 0;
        this.fx.trail({ x: p.x, y: p.y }, p.mode === "fire" ? "#ff9b54" : this._colorHex(p.color));
      }

      if (p.mode === "fire") {
        for (const cell of board.cells.values()) {
          if (p.hitIds.has(cell.id)) continue;
          const pos = board.posFor(cell.ri, cell.c);
          if (Math.hypot(pos.x - p.x, pos.y - p.y) < 0.78) {
            p.hitIds.add(cell.id);
            p.pierce -= 1;
            if (this.callbacks && this.callbacks.onFireHit) this.callbacks.onFireHit(cell, { x: p.x, y: p.y });
            if (p.pierce <= 0) break;
          }
        }
        if (p.pierce <= 0 || p.y > this.config.board.topY + 0.5) {
          this._finishFire();
          return;
        }
        continue;
      }

      if (p.y >= this.config.board.topY) {
        this._impact({ x: p.x, y: this.config.board.topY }, null);
        return;
      }
      const hit = board.hitTest(p.x, p.y, this._collisionRadius);
      if (hit) {
        this._impact({ x: p.x, y: p.y }, hit);
        return;
      }
      if (p.age > 6) {
        this._impact({ x: p.x, y: p.y }, null);
        return;
      }
    }
  }

  _impact(point, cell) {
    const p = this.flying;
    if (!p) return;
    this._removeProjectile();
    if (this.callbacks && this.callbacks.onImpact) this.callbacks.onImpact(point, cell, p.mode);
  }

  _finishFire() {
    const p = this.flying;
    if (!p) return;
    this._removeProjectile();
    if (this.callbacks && this.callbacks.onFireDone) this.callbacks.onFireDone();
  }

  _removeProjectile() {
    if (!this.flying) return;
    const p = this.flying;
    this.group.remove(p.group);
    p.group.traverse((obj) => {
      if (obj.material) obj.material.dispose();
    });
    this.flying = null;
  }

  setVisible(on) {
    this.group.visible = !!on;
  }

  dispose() {
    this._removeProjectile();
    this.group.traverse((obj) => {
      if (obj.geometry && obj.geometry !== SPHERE_GEO) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

function world2accent(world) {
  return world && world.accent2 ? world.accent2 : "#ffffff";
}
