import * as THREE from "three";
import { glowTexture } from "../art/textures.js";

/**
 * A drifting swarm of sky-motes behind the board. They lean toward bursts and
 * scatter for a moment when a stage is won.
 */
export class Swarm {
  constructor(scene, count) {
    this.count = count || 46;
    this.scene = scene;
    this.time = 0;
    this.excite = 0;
    this.points = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.count * 3);
    this.col = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i += 1) this._seed(i, true);
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.geo = geo;
    this.material = new THREE.PointsMaterial({
      map: glowTexture(),
      size: 0.17,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      vertexColors: true
    });
    this.object = new THREE.Points(geo, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
    scene.bgGroup.add(this.object);
    this.tmp = new THREE.Color();
  }

  _seed(i, randomY) {
    const x = (Math.random() - 0.5) * 12.5;
    const y = randomY ? (Math.random() - 0.5) * 13.5 : -7.5 + Math.random() * 2;
    const z = -4.2 + Math.random() * 2.4;
    this.points[i] = {
      x,
      y,
      z,
      baseX: x,
      baseY: y,
      phase: Math.random() * Math.PI * 2,
      speed: 0.16 + Math.random() * 0.35,
      drift: 0.35 + Math.random() * 0.6,
      size: 0.6 + Math.random() * 0.8,
      color: new THREE.Color("#bff8e4")
    };
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.col[i * 3] = this.points[i].color.r;
    this.col[i * 3 + 1] = this.points[i].color.g;
    this.col[i * 3 + 2] = this.points[i].color.b;
  }

  setWorld(world) {
    if (!world) return;
    const colors = [world.accent, world.accent2, "#ffffff"];
    for (let i = 0; i < this.count; i += 1) {
      const p = this.points[i];
      p.color.set(colors[i % colors.length]);
      this.col[i * 3] = p.color.r;
      this.col[i * 3 + 1] = p.color.g;
      this.col[i * 3 + 2] = p.color.b;
    }
    this.geo.attributes.color.needsUpdate = true;
  }

  celebrate() {
    this.excite = 1;
  }

  update(dt) {
    this.time += dt;
    this.excite = Math.max(0, this.excite - dt * 0.6);
    const t = this.time;
    for (let i = 0; i < this.count; i += 1) {
      const p = this.points[i];
      const wave = Math.sin(t * p.speed + p.phase);
      p.x = p.baseX + Math.sin(t * p.speed * 0.7 + p.phase) * p.drift + Math.sin(t * 0.4 + i) * this.excite * 0.7;
      p.y = p.baseY + Math.cos(t * p.speed * 0.9 + p.phase * 1.3) * p.drift * 1.3 + this.excite * 0.5;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z + wave * 0.12;
      if (p.y > 7.6) {
        p.baseY = -7.4;
        p.y = -7.4;
        this.pos[i * 3 + 1] = p.y;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.material.opacity = 0.55 + Math.sin(t * 1.7) * 0.1 + this.excite * 0.2;
  }
}
