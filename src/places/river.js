import * as THREE from 'three';
import { BRIDGE, RIVER, riverX } from '../config.js';
import { V3, lerp } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { baseHeightAt, heightAt, riverDist } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { M_dark, M_wood, groundLayers, part } from './temple.js';

// ---------------------------------------------------------------- o rio negro e a ponte vermelha (taiko-bashi)
// O leito é escavado em world/terrain.js. A água é funda: quem cai é levado de volta à margem (main.js).
export const waterY = (z) => { const x = riverX(z); return Math.min(baseHeightAt(x - RIVER.half, z), baseHeightAt(x + RIVER.half, z)) - RIVER.level; };

// ---- a água: faixa que acompanha o rio, com brilho correndo devagar
const waterU = { uTime: { value: 0 } };
{
  const pos = [], uv = [], idx = [], OFF = [-6.5, -3, 0, 3, 6.5];
  let rows = 0;
  for (let z = -210; z <= 210; z += 1.5, rows++) {
    const x0 = riverX(z), y = waterY(z);
    for (const o of OFF) { pos.push(x0 + o, y, z); uv.push(o, z * 0.08); }
  }
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < OFF.length - 1; i++) { const a = r * OFF.length + i, b = a + 1, c = a + OFF.length, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterU.uTime;
    sh.vertexShader = 'varying vec2 vW;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vW = uv;');
    sh.fragmentShader = 'uniform float uTime; varying vec2 vW;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float s = sin(vW.y * 9.0 - uTime * 2.2 + sin(vW.x * 1.7 + vW.y * 2.0) * 2.5);
      float edge = smoothstep(4.6, 3.6, abs(vW.x));
      totalEmissiveRadiance += vec3(0.07) * smoothstep(0.93, 1.0, s) * edge;`);
  };
  const water = new THREE.Mesh(g, mat); water.receiveShadow = true; scene.add(water);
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
export const inDeepWater = (x, z, y) => riverDist(x, z) < RIVER.half && y < waterY(z) + 0.5 && !onBridge(x, z);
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
export function updateRiver(t) { waterU.uTime.value = t; }
