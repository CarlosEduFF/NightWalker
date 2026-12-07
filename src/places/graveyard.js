import * as THREE from 'three';
import { LANTERNS, SHRINES, TOMB } from '../config.js';
import { V3, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { interactables } from '../systems/interaction.js';
import { openScroll } from '../ui/reader.js';
import { EPITAPHS } from './scrolls.js';
import { box, part, texStone } from './temple.js';
import { scene } from '../core/renderer.js';
import { smokeBurst, sparks } from '../fx/particles.js';

// ---------------------------------------------------------------- cemitério em volta da lápide de Ikari
// Lápides menores, tortas, algumas com inscrições (falam de outros chefes que ainda dormem).
const front = new V3(Math.sin(-0.6), 0, Math.cos(-0.6));   // a frente da lápide grande (places/tomb.js)
const avoid = [LANTERNS[0], SHRINES[2]].map((p) => new V3(p.x, 0, p.z));
const S = new THREE.MeshStandardMaterial({ color: '#3a3a3c', roughness: 1, map: texStone });
const SM = new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 1, map: texStone });
const inscr = canvasTex(64, 256, (g, w, h) => {
  g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(10,10,10,.85)';
  for (let y = 18; y < h - 18; y += 26) g.fillRect(22 + Math.random() * 6, y, 16 + Math.random() * 6, 18);
});
const inscrMat = new THREE.MeshStandardMaterial({ map: inscr, transparent: true, roughness: 1 });
const spots = [];
for (let k = 0; k < 60 && spots.length < 16; k++) {
  const a = rand() * Math.PI * 2, r = 5.5 + rand() * 7.5, p = new V3(TOMB.x + Math.cos(a) * r, 0, TOMB.z + Math.sin(a) * r);
  const rel = p.clone().sub(new V3(TOMB.x, 0, TOMB.z)).normalize();
  if (rel.dot(front) > 0.75) continue;                                       // caminho livre diante da lápide
  if (avoid.some((q) => q.distanceTo(p) < 3.2) || spots.some((q) => q.distanceTo(p) < 2.2)) continue;
  spots.push(p);
}
spots.forEach((p, k) => {
  const g = new THREE.Group(); g.position.set(p.x, heightAt(p.x, p.z) - 0.05, p.z); scene.add(g);
  g.rotation.set((rand() - 0.5) * 0.18, rand() * 6.28, (rand() - 0.5) * 0.18);
  const h = 0.8 + rand() * 0.7;
  if (k % 3 === 2) {                                   // pedra arredondada (jizō gasto)
    part(new THREE.CapsuleGeometry(0.22, h * 0.5, 4, 10), SM, 0, h * 0.45, 0, g);
  } else {                                             // haka em degraus
    box(0.75, 0.16, 0.6, S, 0, 0.08, 0, g);
    box(0.34, h, 0.3, S, 0, 0.16 + h / 2, 0, g);
    part(new THREE.PlaneGeometry(0.22, h * 0.8), inscrMat, 0, 0.16 + h / 2, 0.152, g, false);
  }
  colliders.push({ x: p.x, z: p.z, r: 0.42, stone: g });   // `stone`: o Ikari derruba (enemies/boss.js)
  if (k < EPITAPHS.length) {
    const fr = new V3(0, 0, 1).applyEuler(g.rotation);
    interactables.push({ pos: new V3(p.x, g.position.y, p.z).addScaledVector(fr, 0.9), r: 1.2, label: 'ler a inscrição', action: () => openScroll(EPITAPHS[k]) });
  }
});

// o Ikari passa por cima: a lápide tomba, vira entulho e deixa de bloquear
export function quebrarLapide(c) {
  const g = c.stone; if (!g) return;
  const dir = Math.random() < 0.5 ? 1 : -1;
  g.rotation.set(1.4 * dir, g.rotation.y, (Math.random() - 0.5) * 0.4);
  g.position.y -= 0.12;
  smokeBurst.emit(new V3(c.x, g.position.y + 0.5, c.z), 22, 2.5, 1, 1);
  sparks.emit(new V3(c.x, g.position.y + 0.4, c.z), 14, 4, 1, 0.4);
}
