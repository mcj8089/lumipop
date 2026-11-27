import * as THREE from "three";
import { SPHERE_GEO, createJellyMaterial } from "./jelly.js";
import { glowTexture, starTexture } from "./textures.js";

/**
 * The four sky wardens, assembled from primitives and the shared jelly shader.
 * The AI-painted portraits are used in the intro/defeat cards; this is the
 * living 3D creature that hovers over the board during a warden stage.
 */
export class Boss {
  constructor(def, world) {
    this.def = def;
    this.world = world;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.group = new THREE.Group();
    this.group.position.set(0, 6.15, -1.8);
    this.baseY = 6.15;
    this.t = Math.random() * 10;
    this.shake = 0;
    this.flash = 0;
    this.phase = "idle";
    this.phaseTime = 0;
    this.dead = false;
    this.aim = new THREE.Vector2(0, 0);
    this._build();
  }

  _build() {
    const bodyColor = this.def.color;
    const accent = this.def.accent;
    this.bodyMat = createJellyMaterial({
      color: bodyColor,
      accent,
      wobble: 1.6,
      seed: 3.4
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accent),
      emissive: new THREE.Color(accent),
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.15
    });
    this.darkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#2a2333"),
      roughness: 0.6
    });
    this.eyeWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color("#fffdf4") });
    this.pupilMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.eye || "#2c3438") });

    this.aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(accent),
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.aura.scale.setScalar(5.4);
    this.group.add(this.aura);
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);
    this.eyes = [];
    this.extra = [];

    if (this.def.shape === "octopus") this._buildOctopus();
    else if (this.def.shape === "owl") this._buildOwl();
    else if (this.def.shape === "dragon") this._buildDragon();
    else this._buildBlob();

    this.group.scale.setScalar(0.001);
    this._intro = 0;
  }

  _ellipsoid(scale, material, pos, parent) {
    const mesh = new THREE.Mesh(SPHERE_GEO, material);
    mesh.scale.set(scale.x, scale.y, scale.z);
    if (pos) mesh.position.set(pos.x, pos.y, pos.z);
    (parent || this.bodyGroup).add(mesh);
    return mesh;
  }

  _eye(x, y, z, size, parent) {
    const eye = new THREE.Group();
    eye.position.set(x, y, z);
    const white = new THREE.Mesh(SPHERE_GEO, this.eyeWhite);
    white.scale.set(size, size * 1.05, size * 0.5);
    eye.add(white);
    const pupil = new THREE.Mesh(SPHERE_GEO, this.pupilMat);
    pupil.scale.set(size * 0.45, size * 0.55, size * 0.28);
    pupil.position.z = size * 0.42;
    eye.add(pupil);
    const glint = new THREE.Mesh(SPHERE_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.scale.setScalar(size * 0.13);
    glint.position.set(-size * 0.18, size * 0.22, size * 0.58);
    eye.add(glint);
    (parent || this.bodyGroup).add(eye);
    this.eyes.push({ group: eye, pupil });
    return eye;
  }

  _crown(count, radius, y, color) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color || "#ffd45e"),
      emissive: new THREE.Color(color || "#ffd45e"),
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.4
    });
    const crown = new THREE.Group();
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 5), mat);
      spike.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      spike.rotation.z = -Math.cos(a) * 0.25;
      spike.rotation.x = Math.sin(a) * 0.25;
      crown.add(spike);
    }
    this.bodyGroup.add(crown);
    this.extra.push(crown);
    return crown;
  }

  _buildBlob() {
    this._ellipsoid({ x: 1.55, y: 1.28, z: 1.15 }, this.bodyMat, { x: 0, y: 0, z: 0 });
    this._ellipsoid({ x: 0.55, y: 0.42, z: 0.4 }, this.bodyMat, { x: -1.0, y: 0.45, z: 0.2 });
    this._ellipsoid({ x: 0.62, y: 0.48, z: 0.42 }, this.bodyMat, { x: 0.95, y: 0.55, z: 0.1 });
    for (let i = 0; i < 7; i += 1) {
      const a = i * 2.2;
      const moss = this._ellipsoid(
        { x: 0.32, y: 0.2, z: 0.3 },
        this.accentMat,
        { x: Math.cos(a) * 1.05, y: 0.88 + Math.sin(a) * 0.25, z: 0.55 + Math.sin(a * 0.7) * 0.2 }
      );
      moss.rotation.z = a;
      this.extra.push(moss);
    }
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.6, 3, 8), this.darkMat);
      brow.rotation.z = Math.PI / 2 + side * 0.24;
      brow.position.set(side * 0.52, 0.58, 0.92);
      this.bodyGroup.add(brow);
    }
    this._eye(-0.5, 0.24, 0.97, 0.33);
    this._eye(0.5, 0.24, 0.97, 0.33);
    const mouth = this._ellipsoid({ x: 0.6, y: 0.18, z: 0.12 }, this.darkMat, { x: 0, y: -0.45, z: 1.0 });
    mouth.rotation.z = 0.04;
    for (let i = 0; i < 4; i += 1) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), this.eyeWhite);
      tooth.position.set(-0.36 + i * 0.24, -0.35, 1.07);
      tooth.rotation.x = Math.PI;
      this.bodyGroup.add(tooth);
    }
    // hanging vines
    for (let i = 0; i < 4; i += 1) {
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.7 + i * 0.12, 5), this.darkMat);
      vine.position.set(-0.9 + i * 0.55, -1.05 - i * 0.05, 0.4);
      vine.rotation.z = 0.1 * (i - 1.5);
      this.bodyGroup.add(vine);
      const bud = this._ellipsoid({ x: 0.1, y: 0.12, z: 0.1 }, this.accentMat, { x: vine.position.x + 0.02, y: vine.position.y - 0.42, z: 0.4 });
      this.extra.push(bud);
    }
  }

  _buildOctopus() {
    this._ellipsoid({ x: 1.32, y: 1.2, z: 1.1 }, this.bodyMat, { x: 0, y: 0.15, z: 0 });
    this._crown(6, 0.95, 1.16, this.def.accent);
    this._eye(-0.45, 0.28, 0.98, 0.36);
    this._eye(0.45, 0.28, 0.98, 0.36);
    const mouth = this._ellipsoid({ x: 0.28, y: 0.16, z: 0.1 }, this.darkMat, { x: 0, y: -0.32, z: 1.02 });
    mouth.rotation.z = 0.05;
    this.tentacles = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const root = new THREE.Group();
      root.position.set(Math.cos(a) * 0.95, -0.75, Math.sin(a) * 0.35);
      const armMat = createJellyMaterial({ color: this.def.color, accent: this.def.accent, wobble: 1.8, seed: i * 2.2 });
      for (let s = 0; s < 5; s += 1) {
        const seg = new THREE.Mesh(SPHERE_GEO, armMat);
        const t = s / 4;
        seg.scale.setScalar(0.26 - t * 0.14);
        seg.position.set(Math.cos(a) * t * 0.65, -t * 1.25, Math.sin(a) * t * 0.3);
        root.add(seg);
      }
      root.rotation.z = Math.cos(a) * 0.25;
      this.bodyGroup.add(root);
      this.tentacles.push({ root, phase: i * 1.1, shell: this._ellipsoid({ x: 0.14, y: 0.1, z: 0.14 }, this.accentMat, { x: Math.cos(a) * 0.6, y: -1.3, z: 0.2 }, root) });
      this.extra.push(root);
    }
    for (let i = 0; i < 5; i += 1) {
      const pearl = this._ellipsoid(
        { x: 0.16, y: 0.16, z: 0.16 },
        this.accentMat,
        { x: Math.cos(i * 1.5) * 1.0, y: 0.8 + Math.sin(i) * 0.2, z: 0.65 }
      );
      this.extra.push(pearl);
    }
  }

  _buildOwl() {
    this._ellipsoid({ x: 1.3, y: 1.34, z: 1.08 }, this.bodyMat, { x: 0, y: 0.1, z: 0 });
    // ear tufts
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.85, 5), this.bodyMat);
      ear.position.set(side * 0.72, 1.26, 0);
      ear.rotation.z = side * -0.3;
      this.bodyGroup.add(ear);
    }
    // wings
    this.wings = [];
    for (const side of [-1, 1]) {
      const wingMat = createJellyMaterial({ color: this.def.color, accent: this.def.accent, wobble: 0.8 });
      const wing = new THREE.Group();
      const feather = this._ellipsoid({ x: 0.34, y: 0.86, z: 0.18 }, wingMat, { x: 0, y: -0.4, z: 0 }, wing);
      feather.rotation.z = side * 0.22;
      wing.position.set(side * 1.18, 0.15, -0.2);
      wing.rotation.z = side * 0.12;
      this.bodyGroup.add(wing);
      this.wings.push({ wing, side, mat: wingMat });
    }
    // face disc
    const disc = this._ellipsoid({ x: 0.9, y: 0.72, z: 0.14 }, this.accentMat, { x: 0, y: 0.28, z: 0.94 });
    disc.material = this.accentMat;
    this._eye(-0.36, 0.32, 1.0, 0.4);
    this._eye(0.36, 0.32, 1.0, 0.4);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), this.darkMat);
    beak.position.set(0, -0.02, 1.14);
    beak.rotation.x = Math.PI / 2;
    this.bodyGroup.add(beak);
    this._crown(5, 0.55, 1.42, this.def.accent);
    for (let i = 0; i < 6; i += 1) {
      const snow = this._ellipsoid(
        { x: 0.18, y: 0.12, z: 0.14 },
        this.accentMat,
        { x: (Math.random() - 0.5) * 2.1, y: 0.9 + Math.random() * 0.5, z: 0.75 }
      );
      this.extra.push(snow);
    }
  }

  _buildDragon() {
    this._ellipsoid({ x: 1.34, y: 1.18, z: 1.15 }, this.bodyMat, { x: 0, y: 0.1, z: 0 });
    // snout
    const snout = this._ellipsoid({ x: 0.62, y: 0.42, z: 0.52 }, this.bodyMat, { x: 0, y: -0.22, z: 1.02 });
    snout.rotation.x = 0.1;
    const nostrilMat = this.darkMat;
    for (const side of [-1, 1]) {
      const nostril = this._ellipsoid({ x: 0.06, y: 0.05, z: 0.04 }, nostrilMat, { x: side * 0.18, y: -0.06, z: 1.5 });
      this.extra.push(nostril);
    }
    // horns
    const hornMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#f6e4c8"), roughness: 0.5 });
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.9, 5), hornMat);
      horn.position.set(side * 0.62, 1.18, 0.1);
      horn.rotation.z = side * 0.4;
      this.bodyGroup.add(horn);
    }
    // eyes
    this._eye(-0.45, 0.34, 0.98, 0.3);
    this._eye(0.45, 0.34, 0.98, 0.3);
    // brow ridge
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.5, 3, 8), this.darkMat);
      brow.rotation.z = Math.PI / 2 + side * 0.2;
      brow.position.set(side * 0.48, 0.62, 1.0);
      this.bodyGroup.add(brow);
    }
    // wings
    this.wings = [];
    for (const side of [-1, 1]) {
      const wingGroup = new THREE.Group();
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(side * 1.5, 0.8, side * 2.1, -0.2);
      shape.quadraticCurveTo(side * 1.2, -0.3, side * 1.5, -1.15);
      shape.quadraticCurveTo(side * 0.6, -0.7, 0, -0.5);
      shape.lineTo(0, 0);
      const geo = new THREE.ShapeGeometry(shape, 12);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(this.def.color),
        emissive: new THREE.Color(this.def.accent),
        emissiveIntensity: 0.28,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        roughness: 0.35
      });
      const wing = new THREE.Mesh(geo, mat);
      wing.position.set(side * 0.95, 0.35, -0.55);
      wingGroup.add(wing);
      wingGroup.rotation.z = side * 0.1;
      this.bodyGroup.add(wingGroup);
      this.wings.push({ wing: wingGroup, side, mat });
    }
    // tail
    this.tail = new THREE.Group();
    const tailMat = createJellyMaterial({ color: this.def.color, accent: this.def.accent, wobble: 1.5 });
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.Mesh(SPHERE_GEO, tailMat);
      seg.scale.setScalar(0.32 - i * 0.045);
      seg.position.set(0.5 + i * 0.28, -0.9 - i * 0.12, -0.5);
      this.tail.add(seg);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 5), this.accentMat);
    tip.position.set(1.85, -1.55, -0.5);
    tip.rotation.z = -Math.PI / 2.4;
    this.tail.add(tip);
    this.bodyGroup.add(this.tail);
    for (let i = 0; i < 5; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), this.accentMat);
      spike.position.set(-0.2 + i * 0.13, 1.15 - i * 0.06, -0.9);
      this.bodyGroup.add(spike);
    }
    // ember glow
    const ember = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starTexture(),
        color: new THREE.Color(this.def.accent),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    ember.scale.setScalar(1.4);
    ember.position.set(0.9, 0.3, -1.5);
    this.bodyGroup.add(ember);
  }

  setAim(point) {
    if (!point) return;
    this.aim.set(point.x, point.y);
  }

  takeDamage(amount) {
    if (this.dead) return 0;
    const dmg = Math.max(0, Math.min(this.hp, amount));
    this.hp -= dmg;
    this.flash = 0.22;
    this.shake = Math.min(0.28, 0.08 + dmg * 0.01);
    if (this.hp <= 0) this.hp = 0;
    return dmg;
  }

  roar() {
    this.phase = "attack";
    this.phaseTime = 0.7;
  }

  defeat() {
    this.dead = true;
    this.phase = "defeat";
    this.phaseTime = 1.2;
  }

  update(dt, t, point) {
    this.t += dt;
    this._intro = Math.min(1, this._intro + dt * 2.4);
    if (this.phase === "defeat") {
      this.phaseTime -= dt;
      const p = Math.max(0, this.phaseTime / 1.2);
      this.group.scale.setScalar(0.001 + p * (0.7 + Math.sin(t * 20) * 0.05));
      this.group.rotation.z += dt * (1 - p) * 2.2;
      this.group.position.y += dt * 1.4 * (1 - p + 0.2);
      return;
    }
    const introEase = 1 - Math.pow(1 - this._intro, 3);
    const lunge = this.phase === "attack" ? Math.max(0, this.phaseTime / 0.7) : 0;
    if (this.phase === "attack") {
      this.phaseTime -= dt;
      if (this.phaseTime <= 0) this.phase = "idle";
    }
    const scale = introEase * (1 + Math.sin(t * 1.8) * 0.025) * (1 + lunge * 0.12);
    this.group.scale.setScalar(Math.max(0.001, scale));
    this.group.position.y = this.baseY + Math.sin(t * 1.25) * 0.12 - lunge * 0.6;
    const shake = this.shake;
    this.group.position.x = (Math.random() - 0.5) * shake;
    this.group.position.z = -1.8 + (Math.random() - 0.5) * shake * 0.4;
    this.group.rotation.z = Math.sin(t * 0.8) * 0.02 + (Math.random() - 0.5) * shake * 0.3;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt);
      const f = (this.flash / 0.22) * 0.7;
      this.bodyMat.uniforms.uFlash.value = f;
    } else {
      this.bodyMat.uniforms.uFlash.value = 0;
    }
    this.aura.material.opacity = 0.24 + Math.sin(t * 1.6) * 0.06 + lunge * 0.2;

    if (this.tentacles) {
      this.tentacles.forEach((entry, i) => {
        entry.root.rotation.x = Math.sin(t * 1.3 + entry.phase) * 0.16;
        entry.root.rotation.z = Math.cos(t * 1.1 + entry.phase) * 0.16;
      });
    }
    if (this.wings) {
      this.wings.forEach((entry) => {
        const flap = Math.sin(t * 2.2 + (entry.side > 0 ? 0.6 : 0)) * 0.16;
        entry.wing.rotation.z = entry.side * (0.12 + flap + lunge * 0.3);
      });
    }
    if (this.tail) this.tail.rotation.y = Math.sin(t * 1.4) * 0.2;

    if (point) {
      this.aim.set(point.x, point.y);
      this.group.rotation.y = Math.max(-0.22, Math.min(0.22, point.x * 0.02));
    }
    for (const eye of this.eyes) {
      eye.pupil.position.x = Math.max(-0.1, Math.min(0.1, (this.aim.x || 0) * 0.02));
      eye.pupil.position.y = Math.max(-0.08, Math.min(0.08, ((this.aim.y || 0) - 6) * 0.015));
    }
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.geometry && obj.geometry !== SPHERE_GEO) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.bodyMat.dispose();
  }
}
