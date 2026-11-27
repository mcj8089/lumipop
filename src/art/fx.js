import * as THREE from "three";
import { glowTexture } from "./textures.js";
import { createBubble, createJellyMaterial } from "./jelly.js";

const POINT_VERT = `
uniform float uScale;
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;

const POINT_FRAG = `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  vec3 c = pow(clamp(vColor, 0.0, 1.0), vec3(0.4545));
  gl_FragColor = vec4(c, tex.a * vAlpha);
}
`;

/**
 * Pooled sparks, rings, flashes and falling bubbles.
 * Everything is cosmetic; gameplay never waits on it.
 */
export class FX {
  constructor(scene, config) {
    this.scene = scene;
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = "fx";
    scene.add(this.group);

    this.max = config.maxSparks || 260;
    this.particles = [];
    for (let i = 0; i < this.max; i += 1) {
      this.particles.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, color: new THREE.Color(), alpha: 1, gravity: 0, drag: 0 });
    }
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    this.posArr = new Float32Array(this.max * 3);
    this.colArr = new Float32Array(this.max * 3);
    this.sizeArr = new Float32Array(this.max);
    this.alphaArr = new Float32Array(this.max);
    geo.setAttribute("position", new THREE.BufferAttribute(this.posArr, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(this.colArr, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(this.sizeArr, 1));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alphaArr, 1));
    this.geo = geo;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uScale: { value: 800 },
        uMap: { value: glowTexture() }
      },
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 30;
    this.group.add(this.points);

    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48);
    for (let i = 0; i < 12; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 31;
      this.group.add(mesh);
      this.rings.push({ mesh, life: 0, max: 0.4, start: 0.2, end: 1.4, baseOpacity: 0.8 });
    }
    this.ringCursor = 0;

    this.flashes = [];
    for (let i = 0; i < 10; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(),
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthTest: false,
          depthWrite: false
        })
      );
      sprite.visible = false;
      sprite.renderOrder = 32;
      this.group.add(sprite);
      this.flashes.push({ sprite, life: 0, max: 0.3, start: 0.4, end: 1.4, baseOpacity: 0.7 });
    }
    this.flashCursor = 0;

    this.fallers = [];
    this._tmpColor = new THREE.Color();
  }

  resize(heightPx, fovDeg, dpr) {
    const tan = Math.tan((fovDeg * Math.PI) / 360);
    this.material.uniforms.uScale.value = (heightPx * (dpr || 1)) / (2 * tan);
  }

  _emit(x, y, z, vx, vy, vz, life, size, color, alpha, gravity, drag) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.max;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = life;
    p.max = life;
    p.size = size;
    p.color.set(color);
    p.alpha = alpha == null ? 1 : alpha;
    p.gravity = gravity || 0;
    p.drag = drag || 0.6;
  }

  spawnBurst(pos, color, count, opts) {
    const o = opts || {};
    const n = count || 10;
    const speed = o.speed == null ? 2.4 : o.speed;
    const spread = o.spread == null ? 1 : o.spread;
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.9);
      this._emit(
        pos.x + (Math.random() - 0.5) * 0.2,
        pos.y + (Math.random() - 0.5) * 0.2,
        (pos.z || 0) + 0.25 + Math.random() * 0.2,
        Math.cos(a) * s * spread,
        Math.sin(a) * s * spread + (o.lift || 0.6),
        (Math.random() - 0.5) * 0.8,
        (o.life || 0.55) * (0.6 + Math.random() * 0.7),
        (o.size || 0.17) * (0.6 + Math.random() * 0.8),
        Math.random() < 0.35 ? (o.accent || "#ffffff") : color,
        0.9,
        o.gravity == null ? 4.4 : o.gravity,
        o.drag == null ? 1.4 : o.drag
      );
    }
  }

  pop(pos, color, accent, strength) {
    const s = strength || 1;
    this.spawnBurst(pos, color, Math.round(9 * s), { accent: accent || "#ffffff", speed: 2.2 * s, size: 0.16 * s });
    this.ring(pos, accent || color, 0.15, 0.9 * s, 0.4);
    this.flash(pos, accent || "#ffffff", 0.9 * s, 0.22);
  }

  shatter(pos, color, accent) {
    this.spawnBurst(pos, color, 18, { accent, speed: 3.6, size: 0.2, life: 0.7, gravity: 6.5 });
    this.ring(pos, accent || color, 0.2, 1.5, 0.5);
    this.flash(pos, "#ffffff", 1.6, 0.28);
  }

  rescue(pos, accent) {
    this.ring(pos, "#ffe98a", 0.2, 1.4, 0.65);
    this.flash(pos, "#fff2a8", 1.8, 0.4);
    for (let i = 0; i < 16; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.5;
      this._emit(
        pos.x + Math.cos(a) * r,
        pos.y + Math.sin(a) * r,
        (pos.z || 0) + 0.3,
        Math.cos(a) * 0.5,
        1.4 + Math.random() * 2.2,
        (Math.random() - 0.5) * 0.3,
        0.8 + Math.random() * 0.5,
        0.12 + Math.random() * 0.1,
        Math.random() < 0.5 ? "#fff6c0" : accent || "#ffe066",
        0.95,
        -1.4,
        0.7
      );
    }
  }

  trail(pos, color) {
    this._emit(pos.x, pos.y, (pos.z || 0) + 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, 0, 0.24, 0.1, color, 0.55, 0, 1.5);
  }

  muzzle(pos, color) {
    this.ring(pos, color, 0.1, 0.5, 0.25);
    this.spawnBurst(pos, color, 5, { speed: 1.4, size: 0.1, life: 0.3, gravity: 0 });
  }

  flash(pos, color, scale, life) {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
    f.sprite.position.copy(pos);
    f.sprite.position.z = (pos.z || 0) + 0.4;
    f.sprite.material.color.set(color);
    f.sprite.visible = true;
    f.life = life || 0.3;
    f.max = f.life;
    f.start = (scale || 1) * 0.5;
    f.end = (scale || 1) * 1.5;
    f.baseOpacity = 0.8;
    f.sprite.scale.setScalar(f.start);
    f.sprite.material.opacity = 0;
  }

  ring(pos, color, start, end, life) {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.mesh.position.copy(pos);
    r.mesh.position.z = (pos.z || 0) + 0.35;
    r.mesh.material.color.set(color);
    r.mesh.visible = true;
    r.life = life || 0.4;
    r.max = r.life;
    r.start = start || 0.2;
    r.end = end || 1.3;
    r.baseOpacity = 0.7;
    r.mesh.scale.setScalar(r.start);
    r.mesh.material.opacity = 0.7;
  }

  /** Dropped bubbles tumble off the board instead of blinking out. */
  drop(pos, color, accent, radius) {
    if (this.fallers.length >= 22) {
      this.spawnBurst(pos, color, 4, { speed: 1.4, size: 0.14 });
      return;
    }
    const group = new THREE.Group();
    group.position.copy(pos);
    group.position.z = (pos.z || 0) + 0.15;
    createBubble(group, {
      color,
      accent,
      radius: radius || 0.465,
      seed: Math.random() * 9
    });
    this.group.add(group);
    this.fallers.push({
      group,
      vx: (Math.random() - 0.5) * 2.6,
      vy: -1.2 - Math.random() * 1.6,
      vz: (Math.random() - 0.5) * 0.8,
      spin: (Math.random() - 0.5) * 3.2,
      life: 1.3,
      max: 1.3
    });
  }

  confetti(colors, top) {
    const y = top == null ? 6.6 : top;
    for (let i = 0; i < 70; i += 1) {
      this._emit(
        -5 + Math.random() * 10,
        y + Math.random() * 1.6,
        -1 + Math.random() * 2,
        (Math.random() - 0.5) * 1.6,
        -1.2 - Math.random() * 2.2,
        (Math.random() - 0.5) * 0.4,
        1.6 + Math.random() * 1.4,
        0.1 + Math.random() * 0.12,
        colors[(Math.random() * colors.length) | 0],
        0.9,
        2.2,
        0.5
      );
    }
  }

  clearFalling() {
    for (const f of this.fallers) {
      this.group.remove(f.group);
      f.group.userData.material.dispose();
    }
    this.fallers.length = 0;
    for (const r of this.rings) {
      r.mesh.visible = false;
      r.life = 0;
    }
    for (const f of this.flashes) {
      f.sprite.visible = false;
      f.life = 0;
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i += 1) {
      const p = this.particles[i];
      if (!p.active) {
        this.alphaArr[i] = 0;
        this.sizeArr[i] = 0;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.alphaArr[i] = 0;
        this.sizeArr[i] = 0;
        continue;
      }
      const drag = Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * drag - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.max;
      this.posArr[i * 3] = p.x;
      this.posArr[i * 3 + 1] = p.y;
      this.posArr[i * 3 + 2] = p.z;
      this.colArr[i * 3] = p.color.r;
      this.colArr[i * 3 + 1] = p.color.g;
      this.colArr[i * 3 + 2] = p.color.b;
      this.sizeArr[i] = p.size * (0.5 + t * 0.7);
      this.alphaArr[i] = p.alpha * Math.min(1, t * 2.2);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.max;
      const s = r.start + (r.end - r.start) * (1 - Math.pow(1 - t, 2.4));
      r.mesh.scale.setScalar(s);
      r.mesh.material.opacity = r.baseOpacity * (1 - t);
    }

    for (const f of this.flashes) {
      if (!f.sprite.visible) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.sprite.visible = false;
        continue;
      }
      const t = 1 - f.life / f.max;
      const s = f.start + (f.end - f.start) * Math.sqrt(t);
      f.sprite.scale.setScalar(s);
      f.sprite.material.opacity = f.baseOpacity * (1 - t);
    }

    for (let i = this.fallers.length - 1; i >= 0; i -= 1) {
      const f = this.fallers[i];
      f.life -= dt;
      f.vy -= 9.8 * dt;
      f.group.position.x += f.vx * dt;
      f.group.position.y += f.vy * dt;
      f.group.position.z += f.vz * dt;
      f.group.rotation.z += f.spin * dt;
      const mat = f.group.userData.material;
      if (mat && mat.uniforms) mat.uniforms.uOpacity.value = Math.max(0, Math.min(1, f.life / 0.5));
      if (f.life <= 0) {
        this.group.remove(f.group);
        if (mat) mat.dispose();
        this.fallers.splice(i, 1);
      }
    }
  }
}
