import * as THREE from "three";
import { timeUniform } from "./jelly.js";
import { createBubble } from "./jelly.js";
import { glowTexture, cloudTexture } from "./textures.js";

/**
 * Renderer, camera, lights and the floating sky-garden set dressing.
 * The gameplay board lives in its own group at z=0.
 */
export class SceneManager {
  constructor(canvas, config) {
    this.config = config;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance"
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, config.render.maxPixelRatio));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(config.render.fov, 1, config.render.near, config.render.far);
    this.camera.position.set(0, config.camera.centerY, 18);

    this.bgGroup = new THREE.Group();
    this.boardGroup = new THREE.Group();
    this.decorGroup = new THREE.Group();
    this.scene.add(this.bgGroup, this.boardGroup, this.decorGroup);

    this.islands = null;
    this.worldIndex = -1;
    this.mode = "menu";
    this.bossMode = false;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camPosTarget = new THREE.Vector3(0, config.camera.centerY, 18);
    this.camLookTarget = new THREE.Vector3(0, config.camera.centerY, 0);
    this._time = 0;
    this._buildLights();
    this._buildClouds();
    this._buildMotes();
    this._buildDecorBubbles();
    this._buildFrame();
    this._buildBoardBackdrop();
    this.boardGroup.visible = false;
    this.resize();
    this.camPos.copy(this.camPosTarget);
    this.camLook.copy(this.camLookTarget);
    this._applyCamera();
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xe6fbff, 0x6d8f7a, 2.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
    this.sun.position.set(-5, 9, 12);
    this.scene.add(this.sun);
    this.rim = new THREE.PointLight(0xffc7d9, 20, 30, 2);
    this.rim.position.set(4.5, -4.5, 5);
    this.scene.add(this.rim);
    this.fill = new THREE.PointLight(0x8ee9ff, 14, 26, 2);
    this.fill.position.set(-4.5, 3.5, 6);
    this.scene.add(this.fill);
  }

  _buildClouds() {
    this.clouds = [];
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTexture(),
        color: 0xffffff,
        transparent: true,
        opacity: 0.28 + Math.random() * 0.18,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const scale = 7 + Math.random() * 7;
      sprite.scale.set(scale, scale * 0.55, 1);
      sprite.position.set(-10 + Math.random() * 20, -3 + Math.random() * 11, -16 - Math.random() * 5);
      this.bgGroup.add(sprite);
      this.clouds.push({ sprite, drift: (Math.random() - 0.5) * 0.12, base: sprite.position.x });
    }
  }

  _buildMotes() {
    this.moteCount = 70;
    const positions = new Float32Array(this.moteCount * 3);
    this.moteSeed = [];
    for (let i = 0; i < this.moteCount; i += 1) {
      const x = -6.5 + Math.random() * 13;
      const y = -7 + Math.random() * 13;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = -6 + Math.random() * 5;
      this.moteSeed.push({ x, y, speed: 0.12 + Math.random() * 0.28, phase: Math.random() * 10 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.moteGeo = geo;
    this.moteMat = new THREE.PointsMaterial({
      map: glowTexture(),
      color: 0xa9ffe4,
      size: 0.16,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false;
    this.bgGroup.add(this.motes);
  }

  _buildDecorBubbles() {
    this.decorBubbles = [];
    const spots = [
      [-5.4, 4.8, -3.2, 0.5],
      [5.5, 2.9, -3.8, 0.62],
      [-5.8, -2.1, -4.4, 0.4],
      [5.9, -4.8, -3.1, 0.52],
      [4.7, 6.1, -5.2, 0.34],
      [-4.8, 6.4, -6.2, 0.3]
    ];
    for (let i = 0; i < spots.length; i += 1) {
      const [x, y, z, r] = spots[i];
      const group = new THREE.Group();
      group.position.set(x, y, z);
      createBubble(group, { color: "#9ff4d8", accent: "#ffffff", radius: r, seed: i * 1.7, opacity: 0.55 });
      this.decorGroup.add(group);
      this.decorBubbles.push({ group, baseY: y, phase: i * 1.3, r });
    }
  }

  _buildFrame() {
    this.frameGroup = new THREE.Group();
    this.frameGroup.position.z = 0.1;    const railMat = new THREE.MeshStandardMaterial({
      color: 0x2c5f55,
      emissive: new THREE.Color("#8ff0d0"),
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.08
    });
    this.railMat = railMat;
    const radius = 0.075;
    const width = this.config.board.wallX * 2 + 0.35;
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(radius, width, 4, 10), railMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, this.config.board.topY + 0.55, 0);
    this.frameGroup.add(bar);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CapsuleGeometry(radius * 0.55, this.config.board.topY - this.config.board.cannonY + 0.4, 3, 8), railMat);
      rail.position.set(side * (this.config.board.wallX + 0.16), (this.config.board.topY + this.config.board.cannonY) / 2, 0);
      this.frameGroup.add(rail);
    }
    this.boardGroup.add(this.frameGroup);
  }

  _buildBoardBackdrop() {
    const b = this.config.board;
    const padX = 0.52;
    const top = b.topY + 0.82;
    const bottom = b.cannonY - 1.1;
    const width = (b.wallX + padX) * 2;
    const height = top - bottom;

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = Math.round((256 * height) / width);
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const radius = 20;

    ctx.beginPath();
    ctx.moveTo(radius, 0);
    ctx.arcTo(w, 0, w, h, radius);
    ctx.arcTo(w, h, 0, h, radius);
    ctx.arcTo(0, h, 0, 0, radius);
    ctx.arcTo(0, 0, w, 0, radius);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(21, 64, 114, 0.92)");
    grad.addColorStop(0.55, "rgba(10, 38, 76, 0.84)");
    grad.addColorStop(1, "rgba(4, 19, 43, 0.78)");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(186, 226, 255, 0.3)";
    ctx.stroke();

    const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.22);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.2)");
    sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = sheen;
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    panel.position.set(0, (top + bottom) / 2, -0.55);
    panel.renderOrder = -2;
    this.boardGroup.add(panel);
    this.boardBackdrop = panel;
  }

  _screenPoint(x, y) {
    const v = new THREE.Vector3(x, y, 0).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  /** Board bounds in CSS pixels for aligning the DOM HUD with the 3D column. */
  boardScreenMetrics() {
    const b = this.config.board;
    const left = this._screenPoint(-b.wallX, 0).x;
    const right = this._screenPoint(b.wallX, 0).x;
    const cannon = this._screenPoint(0, b.cannonY);
    const bottom = this._screenPoint(0, b.cannonY - 1.1).y;
    return {
      left,
      right,
      width: Math.max(0, right - left),
      cannonY: cannon.y,
      bottom
    };
  }

  setWorld(index, world) {
    if (this.worldIndex === index) {
      this.moteMat.color.set(world.accent);
      return;
    }
    this.worldIndex = index;
    this.moteMat.color.set(world.accent);
    this.hemi.color.set(world.sky[0]);
    this.hemi.groundColor.set(world.island[1]);
    this.rim.color.set(world.accent);
    this.fill.color.set(world.accent2);
    this.railMat.emissive.set(world.accent);

    if (this.islands) {
      this.bgGroup.remove(this.islands);
      this._disposeGroup(this.islands);
    }
    const islands = new THREE.Group();
    const spots = [
      [-6.8, 4.2, -9, 1.5, 1],
      [6.9, 0.2, -10, 1.9, 2],
      [3.9, 7.1, -13, 1.1, 3],
      [-4.4, -8.2, -8.5, 1.35, 4]
    ];
    for (const [x, y, z, r, seed] of spots) {
      const islet = this._makeIslet(world, r, seed);
      islet.position.set(x, y, z);
      islands.add(islet);
    }
    this.bgGroup.add(islands);
    this.islands = islands;

    const palette = world.palette;
    this.decorBubbles.forEach((entry, i) => {
      const swatch = palette[i % palette.length];
      const mat = entry.group.userData.material;
      if (mat) {
        mat.uniforms.uColor.value.set(swatch.hex);
        mat.uniforms.uAccent.value.set(world.accent2);
      }
    });
  }

  _makeIslet(world, r, seed) {
    const group = new THREE.Group();
    const rockMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(world.island[1]) });
    const rock = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 1.9, 7), rockMat);
    rock.rotation.x = Math.PI;
    rock.position.y = -r * 0.92;
    group.add(rock);
    const topMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(world.island[0]) });
    const top = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10), topMat);
    top.scale.y = 0.42;
    group.add(top);
    const grassMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(world.island[0]) });
    const trunkMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(world.island[2]) });
    for (let i = 0; i < 3; i += 1) {
      const a = seed * 1.3 + i * 2.1;
      const d = r * (0.28 + i * 0.14);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, r * 0.42, 5), trunkMat);
      trunk.position.set(Math.cos(a) * d, r * 0.24, Math.sin(a) * d * 0.6);
      group.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(r * (0.2 - i * 0.025), r * 0.5, 6), grassMat);
      crown.position.set(trunk.position.x, r * 0.48 + r * (0.1 - i * 0.02), trunk.position.z);
      group.add(crown);
    }
    const crystalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(world.accent),
      emissive: new THREE.Color(world.accent),
      emissiveIntensity: 0.8,
      roughness: 0.2,
      metalness: 0.3
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.15, 0), crystalMat);
    crystal.position.set(r * 0.45, r * 0.32, r * 0.2);
    group.add(crystal);
    group.userData.crystal = crystal;
    group.userData.phase = seed * 1.1;
    return group;
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  setMode(mode) {
    this.mode = mode;
    this.boardGroup.visible = mode === "game";
    this.decorGroup.visible = mode !== "game";
  }

  setBossMode(boss) {
    this.bossMode = !!boss;
    this._updateCameraTarget();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.config.render.maxPixelRatio);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewport = { w, h, dpr };
    this._updateCameraTarget();
    this.camPos.copy(this.camPosTarget);
    this.camLook.copy(this.camLookTarget);
    this._applyCamera();
    this.canvas.dispatchEvent(new CustomEvent("lumipop:resize", { detail: this.viewport }));
  }

  _updateCameraTarget() {
    const c = this.config.camera;
    const aspect = Math.max(0.3, this.camera.aspect || 1);
    const height = this.bossMode ? c.bossViewHeight : c.viewHeight;
    const centerY = this.bossMode ? c.bossCenterY : c.centerY;
    const neededH = Math.max(height, c.viewWidth / aspect) / c.fit;
    const dist = neededH / 2 / Math.tan((this.config.render.fov * Math.PI) / 360);
    this.camPosTarget.set(0, centerY, dist);
    this.camLookTarget.set(0, centerY, 0);
  }

  _applyCamera() {
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  update(dt) {
    this._time += dt;
    const t = this._time;
    timeUniform.value = t;
    const k = 1 - Math.exp(-dt * 5.5);
    this.camPos.lerp(this.camPosTarget, k);
    this.camLook.lerp(this.camLookTarget, k);
    this._applyCamera();

    for (const c of this.clouds) {
      c.sprite.position.x += c.drift * dt;
      if (c.sprite.position.x > 12) c.sprite.position.x = -12;
      if (c.sprite.position.x < -12) c.sprite.position.x = 12;
      c.sprite.position.y += Math.sin(t * 0.12 + c.base) * 0.0008;
    }

    if (this.islands) {
      this.islands.children.forEach((islet, i) => {
        const phase = islet.userData.phase || i;
        islet.position.y += Math.sin(t * 0.5 + phase) * 0.0012;
        islet.rotation.y = Math.sin(t * 0.08 + phase) * 0.06;
        if (islet.userData.crystal) islet.userData.crystal.rotation.y += dt * 0.5;
      });
    }

    const attr = this.moteGeo.attributes.position;
    for (let i = 0; i < this.moteCount; i += 1) {
      const s = this.moteSeed[i];
      let y = attr.getY(i) + s.speed * dt;
      if (y > 7) y = -8;
      attr.setY(i, y);
      attr.setX(i, s.x + Math.sin(t * 0.35 + s.phase) * 0.35);
    }
    attr.needsUpdate = true;

    for (const b of this.decorBubbles) {
      b.group.position.y = b.baseY + Math.sin(t * 0.7 + b.phase) * 0.22;
      b.group.rotation.z = Math.sin(t * 0.45 + b.phase) * 0.08;
    }

    if (this.frameGroup.visible) {
      const glow = 0.35 + Math.sin(t * 1.4) * 0.12;
      this.railMat.emissiveIntensity = glow;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resizeFx(fx) {
    if (!this.viewport) this.resize();
    fx.resize(this.viewport.h, this.config.render.fov, this.viewport.dpr);
  }
}
