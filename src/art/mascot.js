import * as THREE from "three";
import { SPHERE_GEO, createJellyMaterial } from "./jelly.js";
import { glowTexture } from "./textures.js";

/**
 * Momo — the little jelly guide that rides beside the cannon.
 * Built from primitives so it can squash, blink and look where you aim.
 */
export class Mascot {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.position.set(-3.55, -6.15, 1.9);
    this.group.scale.setScalar(0.92);
    this.baseY = this.group.position.y;
    this.mood = "idle";
    this.moodTime = 0;
    this.blink = 0;
    this.nextBlink = 2.4;
    this.aim = new THREE.Vector2(0, 1);
    this.cheerGlow = 0;
    this.openAmount = 0;
    this.kick = 0;
    this._build();
  }

  _build() {
    const tint = this.config.mascot.tint;
    const leaf = this.config.mascot.leaf;
    this.bodyMat = createJellyMaterial({ color: tint, accent: "#eafff9", wobble: 1.35, opacity: 1 });
    const body = new THREE.Mesh(SPHERE_GEO, this.bodyMat);
    body.scale.set(0.62, 0.58, 0.56);
    this.group.add(body);
    this.body = body;

    // little arms
    const armMat = createJellyMaterial({ color: tint, accent: "#d9fff5", wobble: 1 });
    this.arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(SPHERE_GEO, armMat);
      arm.scale.set(0.15, 0.24, 0.14);
      arm.position.set(side * 0.56, -0.12, 0.05);
      arm.rotation.z = side * 0.5;
      this.group.add(arm);
      this.arms.push({ mesh: arm, side, baseX: side * 0.56, baseY: -0.12, baseRot: side * 0.5 });
    }
    // feet
    this.feet = [];
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(SPHERE_GEO, armMat);
      foot.scale.set(0.2, 0.11, 0.24);
      foot.position.set(side * 0.25, -0.53, 0.15);
      this.group.add(foot);
      this.feet.push({ mesh: foot, side, baseY: -0.53 });
    }

    // leaf sprout
    const stemMat = new THREE.MeshStandardMaterial({ color: new THREE.Color("#4f9e4d"), roughness: 0.7 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.035, 0.26, 6), stemMat);
    stem.position.set(0.04, 0.62, 0);
    stem.rotation.z = -0.18;
    this.group.add(stem);
    const leafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(leaf),
      emissive: new THREE.Color(leaf),
      emissiveIntensity: 0.18,
      roughness: 0.5
    });
    this.leaves = [];
    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(SPHERE_GEO, leafMat);
      blade.scale.set(0.17, 0.055, 0.1);
      blade.position.set(0.04 + side * 0.13, 0.75 + (side > 0 ? 0.03 : 0), 0.02);
      blade.rotation.z = side * 0.45;
      blade.rotation.y = side * 0.3;
      this.group.add(blade);
      this.leaves.push(blade);
    }

    // eyes
    const whiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff") });
    const darkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#16343a") });
    const shineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff") });
    this.eyes = [];
    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.2, 0.12, 0.5);
      const white = new THREE.Mesh(SPHERE_GEO, whiteMat);
      white.scale.set(0.15, 0.17, 0.07);
      eyeGroup.add(white);
      const pupil = new THREE.Mesh(SPHERE_GEO, darkMat);
      pupil.scale.set(0.075, 0.1, 0.04);
      pupil.position.set(0, -0.01, 0.055);
      eyeGroup.add(pupil);
      const shine = new THREE.Mesh(SPHERE_GEO, shineMat);
      shine.scale.set(0.026, 0.032, 0.015);
      shine.position.set(-0.022, 0.04, 0.09);
      eyeGroup.add(shine);
      this.group.add(eyeGroup);
      this.eyes.push({ group: eyeGroup, pupil, shine });
    }

    // cheeks + smile
    this.cheekMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#ff9fb2"),
      transparent: true,
      opacity: 0.55
    });
    this.cheeks = [];
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(SPHERE_GEO, this.cheekMat);
      cheek.scale.set(0.085, 0.052, 0.02);
      cheek.position.set(side * 0.37, -0.09, 0.48);
      this.group.add(cheek);
      this.cheeks.push(cheek);
    }
    this.smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.014, 6, 14, Math.PI),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#16343a") })
    );
    this.smile.rotation.z = Math.PI;
    this.smile.position.set(0, -0.13, 0.535);
    this.group.add(this.smile);

    this.openMouth = new THREE.Group();
    this.openMouth.position.set(0, -0.155, 0.53);
    const mouthDark = new THREE.Mesh(
      SPHERE_GEO,
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#16343a") })
    );
    mouthDark.scale.set(0.088, 0.108, 0.035);
    this.openMouth.add(mouthDark);
    const tongue = new THREE.Mesh(
      SPHERE_GEO,
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff8fa3") })
    );
    tongue.scale.set(0.046, 0.026, 0.018);
    tongue.position.set(0, -0.048, 0.028);
    this.openMouth.add(tongue);
    this.openMouth.visible = false;
    this.group.add(this.openMouth);

    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(tint),
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    aura.scale.setScalar(2.2);
    aura.position.z = -0.3;
    this.group.add(aura);
    this.aura = aura;

    const starTex = getStarTexture();
    const sparkSpots = [
      [-0.95, 0.5, 0.5, "#ffe27a", 0.3],
      [0.92, 0.74, 0.45, "#ffffff", 0.24],
      [-0.72, 0.9, 0.35, "#bff4ff", 0.2],
      [0.82, -0.22, 0.55, "#ffd0e0", 0.22],
      [-0.98, -0.1, 0.4, "#ffffff", 0.16]
    ];
    this.sparks = [];
    for (const [x, y, z, color, size] of sparkSpots) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: starTex,
          color: new THREE.Color(color),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(0.001);
      sprite.visible = false;
      this.group.add(sprite);
      this.sparks.push({ sprite, x, y, size, phase: this.sparks.length * 1.7 });
    }
  }

  cheer(duration = 3.6) {
    this.mood = "cheer";
    this.moodTime = Math.max(this.moodTime, duration);
    this.kick = 1;
  }

  sad() {
    this.mood = "sad";
    this.moodTime = 2.8;
  }

  bump() {
    this.mood = "bump";
    this.moodTime = 0.5;
  }

  update(dt, t, aimPoint) {
    this.group.visible = window.innerWidth > 560;
    if (this.moodTime > 0) {
      this.moodTime -= dt;
      if (this.moodTime <= 0) this.mood = "idle";
    }
    const cheer = this.mood === "cheer";
    const sad = this.mood === "sad";
    const bump = this.mood === "bump";
    this.cheerGlow += ((cheer ? 1 : 0) - this.cheerGlow) * Math.min(1, dt * 5);
    this.kick = Math.max(0, this.kick - dt * 2.4);
    const glow = this.cheerGlow;

    const hop = cheer ? Math.abs(Math.sin(t * 10.5)) * 0.38 : 0;
    this.group.position.y = this.baseY + Math.sin(t * 1.6) * 0.05 + hop - (sad ? 0.08 : 0) + this.kick * 0.04;
    const squash =
      1 +
      Math.sin(t * 2.1) * 0.035 +
      (bump ? -0.08 : 0) +
      (cheer ? Math.sin(t * 10.5) * 0.08 : 0);
    this.body.scale.set(0.62 / squash, 0.58 * squash, 0.56 / squash);
    this.group.scale.setScalar(0.92 * (1 + this.kick * 0.07 + glow * Math.sin(t * 10.5) * 0.012));
    this.group.rotation.z = cheer
      ? Math.sin(t * 10.5) * 0.15
      : sad
        ? -0.1
        : Math.sin(t * 0.9) * 0.03;
    this.group.rotation.y = Math.sin(t * 0.6) * 0.08 + (cheer ? Math.sin(t * 5.2) * 0.07 : 0);

    for (const arm of this.arms) {
      const wave = Math.sin(t * 11 + (arm.side > 0 ? 0 : Math.PI));
      const targetX = arm.baseX + arm.side * 0.14 * glow;
      const targetY = arm.baseY + (0.42 + wave * 0.06) * glow;
      const targetRot = arm.baseRot - arm.side * 1.15 * glow + wave * 0.1 * glow;
      arm.mesh.position.x += (targetX - arm.mesh.position.x) * Math.min(1, dt * 10);
      arm.mesh.position.y += (targetY - arm.mesh.position.y) * Math.min(1, dt * 10);
      arm.mesh.rotation.z += (targetRot - arm.mesh.rotation.z) * Math.min(1, dt * 10);
      arm.mesh.scale.y = 0.24 * (1 + glow * 0.45);
    }
    for (const foot of this.feet) {
      const kick = cheer ? Math.max(0, Math.sin(t * 10.5 + (foot.side > 0 ? 0 : Math.PI))) * 0.12 : 0;
      foot.mesh.position.y = foot.baseY + kick;
      foot.mesh.position.z = 0.15 + kick * 0.45;
    }

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 0.14;
      this.nextBlink = 2.2 + Math.random() * 3.4;
    }
    if (this.blink > 0) this.blink -= dt;
    const eyeScale = this.blink > 0 ? 0.16 : 1 + glow * (0.14 + Math.sin(t * 10.5) * 0.04);
    this.openAmount += ((cheer ? 1 : 0) - this.openAmount) * Math.min(1, dt * 12);
    this.smile.rotation.z = sad ? 0 : Math.PI;
    this.smile.visible = this.openAmount < 0.4 || sad;
    this.openMouth.visible = this.openAmount > 0.04;
    this.openMouth.scale.setScalar(Math.max(0.001, this.openAmount * (1 + Math.sin(t * 10.5) * 0.08)));
    for (const eye of this.eyes) {
      eye.group.scale.y += (eyeScale - eye.group.scale.y) * Math.min(1, dt * 24);
      const eyeX = 1 + glow * 0.1;
      eye.group.scale.x += (eyeX - eye.group.scale.x) * Math.min(1, dt * 14);
      const pupilScale = 1 + glow * 0.25;
      eye.pupil.scale.x += (0.075 * pupilScale - eye.pupil.scale.x) * Math.min(1, dt * 12);
      eye.pupil.scale.y += (0.1 * pupilScale - eye.pupil.scale.y) * Math.min(1, dt * 12);
      const shineScale = 1 + glow * (0.8 + Math.sin(t * 16 + eye.group.position.x * 10) * 0.25);
      eye.shine.scale.set(0.026 * shineScale, 0.032 * shineScale, 0.015);
    }
    this.cheekMat.opacity = 0.55 + glow * 0.35;
    for (const cheek of this.cheeks) {
      const s = 1 + glow * (0.25 + Math.sin(t * 8) * 0.06);
      cheek.scale.set(0.085 * s, 0.052 * s, 0.02);
    }

    if (aimPoint) {
      this.aim.set(aimPoint.x, aimPoint.y).normalize();
      if (!isFinite(this.aim.x)) this.aim.set(0, 1);
    }
    const lookX = Math.max(-0.03, Math.min(0.03, this.aim.x * 0.035));
    const lookY = Math.max(-0.02, Math.min(0.025, this.aim.y * 0.02));
    for (const eye of this.eyes) {
      eye.pupil.position.x += (lookX - eye.pupil.position.x) * Math.min(1, dt * 8);
      eye.pupil.position.y += (-0.01 + lookY - eye.pupil.position.y) * Math.min(1, dt * 8);
    }
    for (const leafBlade of this.leaves) {
      leafBlade.rotation.z += Math.sin(t * (cheer ? 5.4 : 2.6) + leafBlade.position.x) * (cheer ? 0.0022 : 0.0008);
    }
    for (const spark of this.sparks) {
      const cycle = (t * 0.55 + spark.phase) % 1;
      const fade = Math.sin(cycle * Math.PI);
      spark.sprite.visible = glow > 0.04;
      spark.sprite.position.x = spark.x + Math.sin(t * 1.7 + spark.phase * 3) * 0.08;
      spark.sprite.position.y = spark.y + cycle * 0.34;
      spark.sprite.material.opacity = fade * glow * 0.95;
      spark.sprite.material.rotation = t * 1.8 + spark.phase;
      spark.sprite.scale.setScalar(Math.max(0.001, spark.size * (0.55 + cycle * 0.85) * glow));
    }
    this.aura.material.opacity = 0.22 + glow * (0.2 + Math.sin(t * 8) * 0.05);
    this.aura.scale.setScalar(2.2 + glow * (0.4 + Math.sin(t * 6) * 0.1));
    if (this.bodyMat.uniforms) this.bodyMat.uniforms.uWobble.value = 1.35 + glow * 1.7;
  }
}

let starTexture = null;

function getStarTexture() {
  if (starTexture) return starTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  halo.addColorStop(0, "rgba(255,255,255,0.85)");
  halo.addColorStop(0.4, "rgba(255,255,255,0.22)");
  halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 64, 64);
  ctx.translate(32, 32);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 ? 6 : 19;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  starTexture = new THREE.CanvasTexture(canvas);
  starTexture.colorSpace = THREE.SRGBColorSpace;
  return starTexture;
}
