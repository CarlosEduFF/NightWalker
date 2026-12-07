import * as THREE from 'three';
import { BRIDGE, RIVER, riverX } from '../config.js';
import { V3, lerp } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { baseHeightAt, heightAt, riverDist } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { M_dark, M_wood, groundLayers, part } from './temple.js';
import { player } from '../game/state.js';

// ---------------------------------------------------------------- o rio negro e a ponte vermelha (taiko-bashi)
// O leito é escavado em world/terrain.js. Dá para vadear na beira; no canal fundo a correnteza leva de volta (main.js).
const WADE_MAX = 0.75, CHANNEL = 2;   // fundura que arrasta · meia largura do canal que sempre arrasta
export const waterY = (z) => { const x = riverX(z); return Math.min(baseHeightAt(x - RIVER.half, z), baseHeightAt(x + RIVER.half, z)) - RIVER.level; };

// ---- a água: faixa que acompanha o rio, escura, com correnteza clara e espuma na beira
const waterU = { uTime: { value: 0 } };
{
  const pos = [], uv = [], depth = [], idx = [], COLS = 27, HALF = 6.5;
  let rows = 0;
  for (let z = -210; z <= 210; z += 1.5, rows++) {
    const x0 = riverX(z), y = waterY(z);
    for (let i = 0; i < COLS; i++) { const o = -HALF + (2 * HALF * i) / (COLS - 1); pos.push(x0 + o, y, z); uv.push(o, z); depth.push(y - heightAt(x0 + o, z)); }
  }
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < COLS - 1; i++) { const a = r * COLS + i, b = a + 1, c = a + COLS, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: '#07090d', roughness: 0.12, metalness: 0.6, envMapIntensity: 0.9, transparent: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterU.uTime;
    sh.vertexShader = 'attribute float depth; varying vec2 vW; varying float vD;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vW = uv; vD = depth;');
    sh.fragmentShader = 'uniform float uTime; varying vec2 vW; varying float vD;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float wob = sin(vW.x * 1.9 + vW.y * 0.7) * 1.6 + sin(vW.y * 0.31 - vW.x * 0.8) * 2.0;
      float s1 = sin(vW.y * 2.1 - uTime * 3.0 + wob);
      float s2 = sin(vW.y * 0.9 - uTime * 1.7 - wob * 1.3 + vW.x * 2.6);
      float flow = smoothstep(0.86, 1.0, s1) * smoothstep(-0.2, 0.8, s2) + 0.35 * smoothstep(0.9, 1.0, s2);
      float foam = smoothstep(0.26, 0.04, vD + 0.06 * sin(vW.y * 2.7 + uTime * 1.9 + vW.x * 3.0));
      totalEmissiveRadiance += vec3(0.16) * flow * smoothstep(0.1, 0.5, vD) + vec3(0.3) * foam;
      diffuseColor.a = mix(0.7, 0.96, smoothstep(0.1, 0.8, vD));`);
  };
  const water = new THREE.Mesh(g, mat); water.receiveShadow = true; scene.add(water);
}

// ---- anéis na água em volta de quem está vadeando
const ripples = Array.from({ length: 8 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#c9ced4', transparent: true, depthWrite: false }));
  m.visible = false; scene.add(m); return { m, t0: -9 };
});
let nextRipple = 0, rippleI = 0;
function updateRipples(t) {
  const p = player.pos;
  if (t > nextRipple && waterDepth(p.x, p.z, p.y) > 0.05) {
    const r = ripples[rippleI++ % ripples.length];
    r.t0 = t; r.m.position.set(p.x, waterY(p.z) + 0.02, p.z);
    nextRipple = t + (player.vel > 0.5 ? 0.22 : 0.7);
  }
  for (const r of ripples) {
    const k = (t - r.t0) / 1.2;
    r.m.visible = k < 1;
    if (r.m.visible) { r.m.scale.setScalar(0.25 + k * 1.1); r.m.material.opacity = 0.5 * (1 - k); }
  }
}

// ---- a ponte em arco, com guarda-corpos de laca vermelha
const x0 = riverX(BRIDGE.z), z0 = BRIDGE.z, H = BRIDGE.half;
const slope = (riverX(z0 + 0.5) - riverX(z0 - 0.5));
export const T = new V3(slope, 0, 1).normalize(), A = new V3(1, 0, -slope).normalize();   // ao longo do rio · através
const at = (u, v) => new V3(x0 + A.x * u + T.x * v, 0, z0 + A.z * u + T.z * v);
const endW = heightAt(at(-H, 0).x, at(-H, 0).z), endE = heightAt(at(H, 0).x, at(H, 0).z);
export const deckY = (u) => { const s = (u + H) / (2 * H); return lerp(endW, endE, s) + 1.3 * Math.sin(Math.PI * s); };
groundLayers.push((x, z) => {
  const dx = x - x0, dz = z - z0, u = dx * A.x + dz * A.z, v = dx * T.x + dz * T.z;
  return Math.abs(u) <= H && Math.abs(v) <= BRIDGE.width ? deckY(u) + 0.12 : null;
});
export const onBridge = (x, z) => { const dx = x - x0, dz = z - z0; return Math.abs(dx * A.x + dz * A.z) <= H + 0.5 && Math.abs(dx * T.x + dz * T.z) <= BRIDGE.width + 0.6; };
// quanto de água cobre os pés (0 fora do rio)
export const waterDepth = (x, z, y) => { if (riverDist(x, z) >= RIVER.bank) return 0; const d = waterY(z) - y; return d > 0 && d < 4 ? d : 0; };
export const inDeepWater = (x, z, y) => { const rd = riverDist(x, z), d = waterY(z) - y; return rd < RIVER.half && !onBridge(x, z) && (d > WADE_MAX || (rd < CHANNEL && d > -0.5)); };
{
  const g = new THREE.Group(); scene.add(g);
  const yaw = Math.atan2(A.x, A.z);
  const M_red = new THREE.MeshStandardMaterial({ color: '#7d1015', roughness: 0.55, emissive: '#2a0204' });
  const W = BRIDGE.width;
  // tábuas
  for (let u = -H; u < H; u += 0.42) {
    const p = at(u + 0.21, 0), y0 = deckY(u), y1 = deckY(u + 0.42);
    const b = part(new THREE.BoxGeometry(2 * W + 0.3, 0.1, 0.4), M_wood, p.x, (y0 + y1) / 2, p.z, g);
    b.rotation.set(-Math.atan2(y1 - y0, 0.42), yaw, 0, 'YXZ');   // acompanha a curva do arco
  }
  // vigas em arco por baixo e pilares na água
  for (const v of [-W + 0.2, W - 0.2]) {
    const pts = []; for (let k = 0; k <= 24; k++) { const u = -H + (2 * H * k) / 24, p = at(u, v); pts.push(new V3(p.x, deckY(u) - 0.25, p.z)); }
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.14, 6), M_dark, 0, 0, 0, g);
    for (const u of [-3.6, 3.6]) { const p = at(u, v), top = deckY(u) - 0.25, bot = heightAt(p.x, p.z) - 0.3; part(new THREE.CylinderGeometry(0.14, 0.16, top - bot, 8), M_dark, p.x, (top + bot) / 2, p.z, g); }
  }
  // guarda-corpos: postes vermelhos com giboshi (capitéis em gota) e o corrimão em arco
  for (const v of [-W - 0.1, W + 0.1]) {
    const rail = [];
    for (let k = 0; k <= 10; k++) {
      const u = -H + 0.3 + ((2 * H - 0.6) * k) / 10, p = at(u, v), y = deckY(u);
      part(new THREE.CylinderGeometry(0.07, 0.08, 0.95, 8), M_red, p.x, y + 0.47, p.z, g);
      if (k === 0 || k === 10) part(new THREE.SphereGeometry(0.12, 10, 8).scale(1, 1.5, 1), M_dark, p.x, y + 1.05, p.z, g);
      rail.push(new V3(p.x, y + 0.85, p.z));
    }
    part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 40, 0.05, 6), M_red, 0, 0, 0, g);
    for (let u = -H + 1.2; u <= H - 1.2; u += 0.5) { const p = at(u, v); colliders.push({ x: p.x, z: p.z, r: 0.12 }); }
  }
}
export function updateRiver(t) { waterU.uTime.value = t; updateRipples(t); }
