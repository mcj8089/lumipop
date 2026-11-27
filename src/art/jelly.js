import * as THREE from "three";
import { starTexture, glowTexture } from "./textures.js";

/** One clock shared by every jelly material (set once per frame). */
export const timeUniform = { value: 0 };
export const dprUniform = { value: 1 };

export const SPHERE_GEO = new THREE.SphereGeometry(1, 30, 22);
const STONE_GEO = new THREE.IcosahedronGeometry(1, 1);
const SHELL_GEO = new THREE.IcosahedronGeometry(1, 1);

const VERT = `
uniform float uTime;
uniform float uSeed;
uniform float uWobble;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vPos;
void main() {
  vec3 pos = position;
  float wob = sin(pos.y * 3.1 + uTime * 2.1 + uSeed) * 0.020
            + sin(pos.x * 4.6 - uTime * 1.7 + uSeed * 1.7) * 0.014
            + sin(pos.z * 3.8 + uTime * 1.3 + uSeed * 2.3) * 0.010;
  pos += normal * wob * uWobble;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  vPos = pos;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = `
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uTime;
uniform float uSeed;
uniform float uLumi;
uniform float uFrost;
uniform float uOpacity;
uniform float uFlash;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vPos;

vec3 toSRGB(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(0.4545));
}

void main() {
  vec3 N = normalize(vNormalV);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(vec3(-0.45, 0.72, 0.92));
  float diff = max(dot(N, L), 0.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);

  float swirl = sin(vPos.x * 4.0 + vPos.y * 3.4 + vPos.z * 2.2 + uTime * 0.85 + uSeed * 3.1);
  vec3 base = mix(uColor, uAccent, 0.12 + 0.12 * swirl);
  vec3 col = base * (0.50 + 0.55 * diff);

  // soft inner shadow near the bottom gives the candy weight
  col *= 0.74 + 0.30 * smoothstep(-1.0, 0.72, vPos.y);

  // wide sheen + tight hot spot make the jelly read as glossy at small sizes
  float sheen = pow(max(dot(reflect(-L, N), V), 0.0), 13.0);
  col += vec3(1.0) * sheen * 0.34;
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 58.0);
  col += vec3(1.0) * spec * 1.3;
  float spec2 = pow(max(dot(reflect(normalize(vec3(0.65, -0.2, 0.7)), N), V), 0.0), 16.0);
  col += uAccent * spec2 * 0.26;

  float facing = max(dot(N, V), 0.0);
  float rim = pow(1.0 - facing, 3.2);
  col *= 0.80 + 0.20 * smoothstep(0.0, 0.75, facing);
  col += uAccent * rim * 0.95;
  col += vec3(1.0) * rim * 0.30;

  float core = smoothstep(0.62, 0.0, distance(vPos.xy, vec2(-0.3, 0.34)));
  col += uAccent * core * 0.22;

  float pulse = 0.5 + 0.5 * sin(uTime * 3.2 + uSeed * 5.0);
  float sparkle = smoothstep(0.24, 0.0, abs(vPos.y - 0.02) + abs(vPos.x) * 0.55);
  col += vec3(1.0, 0.9, 0.5) * uLumi * (0.22 + pulse * 0.34 + sparkle * 0.2);

  col = mix(col, vec3(0.80, 0.92, 1.0), uFrost * 0.42);
  col += vec3(0.55, 0.8, 1.0) * uFrost * fres * 0.3;

  col = mix(col, vec3(1.0), uFlash * 0.55);

  float alpha = uOpacity * (0.9 + fres * 0.1);
  gl_FragColor = vec4(toSRGB(col), alpha);
}
`;

export function createJellyMaterial(opts) {
  const o = opts || {};
  const color = new THREE.Color(o.color || "#7ff0d0");
  const accent = new THREE.Color(o.accent || "#ffffff");
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uColor: { value: color },
      uAccent: { value: accent },
      uSeed: { value: o.seed == null ? Math.random() * 10 : o.seed },
      uWobble: { value: o.wobble == null ? 1 : o.wobble },
      uLumi: { value: o.lumi ? 1 : 0 },
      uFrost: { value: o.frost ? 1 : 0 },
      uOpacity: { value: o.opacity == null ? 1 : o.opacity },
      uFlash: { value: 0 }
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide
  });
}

export function setJellyColor(material, color, accent) {
  if (!material || !material.uniforms) return;
  if (color) material.uniforms.uColor.value.set(color);
  if (accent) material.uniforms.uAccent.value.set(accent);
}

export function setJellyLumi(material, on) {
  if (material && material.uniforms) material.uniforms.uLumi.value = on ? 1 : 0;
}

export function setJellyFrost(material, on) {
  if (material && material.uniforms) material.uniforms.uFrost.value = on ? 1 : 0;
}

/**
 * A candy bubble. Returns a Group so optional decorations (lumi star, bomb
 * fuse, ice shell) travel with it. The mesh material is exposed on userData.
 */
export function createBubble(group, opts) {
  const o = opts || {};
  const radius = o.radius == null ? 0.465 : o.radius;
  const material = createJellyMaterial({
    color: o.color,
    accent: o.accent,
    lumi: o.lumi,
    frost: o.frost,
    seed: o.seed,
    opacity: o.opacity
  });
  const mesh = new THREE.Mesh(SPHERE_GEO, material);
  mesh.scale.setScalar(radius);
  group.add(mesh);
  group.userData.core = mesh;
  group.userData.material = material;
  group.userData.radius = radius;

  // Soft camera-facing glint that sells the gummy surface without relying on
  // a perfectly aligned shader highlight.
  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color("#ffffff"),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  glint.position.set(-radius * 0.3, radius * 0.34, radius * 1.02);
  glint.scale.setScalar(radius * 0.8);
  group.add(glint);
  group.userData.glint = glint;

  if (o.lumi) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starTexture(),
        color: new THREE.Color(o.star || "#fff4bf"),
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sprite.scale.setScalar(radius * 1.7);
    group.add(sprite);
    group.userData.star = sprite;
  }

  if (o.frozen) {
    const shell = new THREE.Mesh(
      SHELL_GEO,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#dff8ff"),
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.NormalBlending
      })
    );
    shell.scale.setScalar(radius * 1.12);
    group.add(shell);
    const wires = new THREE.LineSegments(
      new THREE.EdgesGeometry(SHELL_GEO),
      new THREE.LineBasicMaterial({ color: new THREE.Color("#fcffff"), transparent: true, opacity: 0.45 })
    );
    wires.scale.setScalar(radius * 1.13);
    group.add(wires);
    group.userData.shell = shell;
    group.userData.wires = wires;
  }

  if (o.bomb) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color("#ffb24a"),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glow.scale.setScalar(radius * 2.6);
    group.add(glow);
    group.userData.bombGlow = glow;
  }

  return group;
}

export function createStone(group, opts) {
  const o = opts || {};
  const radius = o.radius == null ? 0.465 : o.radius;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#9aa3ad"),
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true
  });
  const mesh = new THREE.Mesh(STONE_GEO, material);
  mesh.scale.setScalar(radius * 1.02);
  group.add(mesh);
  const capMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#c4ccd3"),
    roughness: 0.8,
    flatShading: true
  });
  const cap = new THREE.Mesh(STONE_GEO, capMat);
  cap.scale.setScalar(radius * 0.52);
  cap.position.set(-0.08, 0.12, 0.18);
  group.add(cap);
  group.userData.core = mesh;
  group.userData.material = material;
  group.userData.capMaterial = capMat;
  group.userData.radius = radius;
  group.userData.stone = true;
  return group;
}
export function makeGlowSprite(color, scale, opacity) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(color || "#ffffff"),
      transparent: true,
      opacity: opacity == null ? 0.8 : opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  sprite.scale.setScalar(scale || 1);
  return sprite;
}
