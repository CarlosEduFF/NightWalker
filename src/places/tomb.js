import * as THREE from 'three';
import { TOMB } from '../config.js';
import { V3, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { FLAT } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { smokeTex } from '../fx/particles.js';
import { aviso, closeUI, openUI } from '../ui/overlays.js';
import { interactables } from '../systems/interaction.js';
import { M_dark, box, buildToro, glowSprite, kanjiTex, part, texStone } from './temple.js';
import { BOSS, summonBoss } from '../enemies/boss.js';

// ---- a lápide (haka) a leste, no campo de flores
export const tomb = (() => {
  const g = new THREE.Group(); g.position.set(TOMB.x, FLAT[2].h, TOMB.z); g.rotation.y = -0.6; scene.add(g);
  const S = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.95, map: texStone });
  box(1.7, 0.25, 1.3, S, 0, 0.12, 0, g);
  box(1.2, 0.3, 0.9, S, 0, 0.4, 0, g);
  box(0.52, 1.55, 0.52, S, 0, 1.33, 0, g);
  const cap = part(new THREE.ConeGeometry(0.4, 0.22, 4), S, 0, 2.2, 0, g); cap.rotation.y = Math.PI / 4;
  const kMat = new THREE.MeshStandardMaterial({ map: kanjiTex('怒', { color: '#ff2a1f', glow: '#ff2a1f', size: 200 }), transparent: true, emissive: '#ff2a1f', emissiveIntensity: 0.8, emissiveMap: null });
  kMat.emissiveMap = kMat.map;
  part(new THREE.PlaneGeometry(0.46, 0.46), kMat, 0, 1.55, 0.265, g, false);
  const glow = glowSprite(new THREE.Color(1.6, 0.1, 0.08), 0.75); glow.position.set(0, 1.55, 0.35); g.add(glow);
  // incensário com fumaça
  box(0.4, 0.14, 0.2, M_dark, 0, 0.62, 0.55, g);
  for (const ox of [-0.06, 0, 0.07]) part(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), new THREE.MeshBasicMaterial({ color: '#ddd' }), ox, 0.82, 0.55, g, false);
  // sotoba (tábuas memoriais) atrás
  const plank = new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 1, map: canvasTex(32, 256, (c, w, h) => { c.fillStyle = '#8d8a83'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c1c1c'; for (let y = 20; y < h - 20; y += 18) c.fillRect(10 + rand() * 4, y, 8 + rand() * 6, 10); }) });
  for (let i = 0; i < 7; i++) { const h = 1.8 + rand() * 0.6; const p = box(0.13, h, 0.025, plank, -0.6 + i * 0.2, h / 2, -0.8, g); p.rotation.z = (rand() - .5) * 0.12; p.rotation.x = -0.05; }
  // árvore morta torta ao lado
  const tree = new THREE.Group(); tree.position.set(-2.6, 0, -1.6); g.add(tree);
  const tm = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 1 });
  let base = new V3(0, 0, 0), dir = new V3(0.15, 1, 0.05).normalize(), r = 0.22;
  for (let k = 0; k < 6; k++) {
    const L = 0.9, end = base.clone().addScaledVector(dir, L);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r, L, 7), tm); c.position.copy(base).lerp(end, 0.5);
    c.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir); c.castShadow = true; tree.add(c);
    if (k > 1) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, r * 0.5, 1.2, 5), tm); const bd = new V3(rand() - .5, 0.6, rand() - .5).normalize(); b.position.copy(end).addScaledVector(bd, 0.6); b.quaternion.setFromUnitVectors(new V3(0, 1, 0), bd); tree.add(b); }
    base = end; dir.add(new V3((rand() - .5) * 0.5, 0, (rand() - .5) * 0.5)).normalize(); r *= 0.8;
  }
  for (const s of [-1, 1]) buildToro(TOMB.x + Math.cos(-0.6) * s * 2.6, TOMB.z - Math.sin(-0.6) * s * 2.6 + 0.6);
  colliders.push({ x: TOMB.x, z: TOMB.z, r: 0.95, tomb: true });   // `tomb`: o Ikari nasce dela e a atravessa
  const front = new V3(Math.sin(-0.6), 0, Math.cos(-0.6));
  interactables.push({ pos: new V3(TOMB.x, FLAT[2].h, TOMB.z).addScaledVector(front, 1.1), r: 1.5, label: 'tocar a lápide', action: () => openTomb() });
  // fumaça do incenso
  const N = 40, pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const smoke = new THREE.Points(geo, new THREE.PointsMaterial({ map: smokeTex, color: '#bbbbbb', size: 0.18, transparent: true, opacity: 0.35, depthWrite: false })); smoke.frustumCulled = false; g.add(smoke);
  const seeds = Array.from({ length: N }, () => [rand(), rand() * 6.28]);
  return {
    g, kMat, glow, front,
    update(t, awake) {
      for (let i = 0; i < N; i++) { const [s0, ph] = seeds[i], h = (s0 + t * 0.12) % 1; pos[i * 3] = Math.sin(t * 0.8 + ph + h * 6) * 0.08 * h; pos[i * 3 + 1] = 0.95 + h * 1.4; pos[i * 3 + 2] = 0.55 + Math.cos(t * 0.6 + ph) * 0.05 * h; }
      geo.attributes.position.needsUpdate = true;
      const k = awake ? 2.6 + Math.sin(t * 9) * 0.8 : 0.7 + Math.sin(t * 1.5) * 0.25;
      kMat.emissiveIntensity = k; glow.material.opacity = Math.min(1, k * 0.45);
    },
  };
})();


export const normPhrase = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
export const SENHA = 'A cólera me dominou até o fim....';
export function openTomb() {
  if (BOSS.state !== 'none' && BOSS.state !== 'dead') { aviso('A pedra treme. Algo já despertou.'); return; }
  openUI('lapide');
  const inp = document.getElementById('lpInput'); inp.value = '';
  document.getElementById('lpMsg').textContent = '';
  setTimeout(() => inp.focus(), 120);
}
export function submitTomb() {
  const inp = document.getElementById('lpInput');
  if (normPhrase(inp.value) === normPhrase(SENHA)) { closeUI(); summonBoss(); }
  else {
    const m = document.getElementById('lpMsg'); m.textContent = 'A pedra permanece em silêncio.';
    const c = document.querySelector('#lapide .lp-caixa'); c.classList.remove('nega'); void c.offsetWidth; c.classList.add('nega');
  }
}
document.getElementById('lpOk').addEventListener('click', submitTomb);
document.getElementById('lpSair').addEventListener('click', closeUI);
document.getElementById('lpInput').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); submitTomb(); } else if (e.code === 'Escape') closeUI(); e.stopPropagation(); });
