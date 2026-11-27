import * as THREE from "three";

const cache = {};

function canvas(size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  return c;
}

function finish(c, opts) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  if (opts && opts.wrap) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

export function glowTexture() {
  if (cache.glow) return cache.glow;
  const s = 128;
  const c = canvas(s);
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.72)");
  grad.addColorStop(0.6, "rgba(255,255,255,0.16)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  cache.glow = finish(c);
  return cache.glow;
}

export function starTexture() {
  if (cache.star) return cache.star;
  const s = 128;
  const c = canvas(s);
  const g = c.getContext("2d");
  g.clearRect(0, 0, s, s);
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.16)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  g.translate(s / 2, s / 2);
  g.fillStyle = "rgba(255,255,255,0.95)";
  for (let i = 0; i < 4; i += 1) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.moveTo(0, -s * 0.48);
    g.quadraticCurveTo(s * 0.035, -s * 0.1, 0, 0);
    g.quadraticCurveTo(-s * 0.035, -s * 0.1, 0, -s * 0.48);
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, s * 0.12, 0, Math.PI * 2);
  g.fill();
  cache.star = finish(c);
  return cache.star;
}

export function cloudTexture() {
  if (cache.cloud) return cache.cloud;
  const s = 256;
  const c = canvas(s);
  const g = c.getContext("2d");
  g.clearRect(0, 0, s, s);
  const blobs = [
    [0.5, 0.55, 0.3],
    [0.31, 0.6, 0.2],
    [0.69, 0.6, 0.22],
    [0.44, 0.43, 0.19],
    [0.62, 0.45, 0.16]
  ];
  for (const [x, y, r] of blobs) {
    const grad = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
    grad.addColorStop(0, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.4)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  }
  cache.cloud = finish(c);
  return cache.cloud;
}

export function sparkTexture() {
  if (cache.spark) return cache.spark;
  const s = 64;
  const c = canvas(s);
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  cache.spark = finish(c);
  return cache.spark;
}

/** Soft triangular shadow used under floating props. */
export function shadowTexture() {
  if (cache.shadow) return cache.shadow;
  const s = 128;
  const c = canvas(s);
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(15,40,45,0.42)");
  grad.addColorStop(0.6, "rgba(15,40,45,0.14)");
  grad.addColorStop(1, "rgba(15,40,45,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  cache.shadow = finish(c);
  return cache.shadow;
}

export function disposeTextures() {
  for (const key of Object.keys(cache)) {
    if (cache[key] && cache[key].dispose) cache[key].dispose();
    delete cache[key];
  }
}
