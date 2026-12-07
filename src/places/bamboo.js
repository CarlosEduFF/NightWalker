import * as THREE from 'three';
import { MAZE } from '../config.js';
import { rand, smooth } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { mergeGeoms } from '../core/geometry.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { WORLD, player } from '../game/state.js';

// ---------------------------------------------------------------- bambuzal-labirinto (além do rio)
// Um labirinto perfeito (backtracker) de C×C células, com paredes de bambu. A entrada fica a leste, de frente
// para o rio; a Lanterna do Bambuzal está na célula do meio. Dentro dele a névoa engrossa e a bússola treme.
const C = MAZE.cells, S = MAZE.cell, OX = MAZE.x - (C * S) / 2, OZ = MAZE.z - (C * S) / 2;
const hW = Array.from({ length: C + 1 }, () => Array(C).fill(true));   // paredes em z = OZ + j·S (cobrem a célula i em x)
const vW = Array.from({ length: C }, () => Array(C + 1).fill(true));   // paredes em x = OX + i·S (cobrem a célula j em z)
{
  const seen = Array.from({ length: C }, () => Array(C).fill(false)), mid = (C - 1) / 2, stack = [[mid, mid]];
  seen[mid][mid] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < C && b < C && !seen[a][b]);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[Math.floor(rand() * nb.length)];
    if (a !== i) vW[j][Math.max(a, i)] = false; else hW[Math.max(b, j)][i] = false;
    seen[a][b] = true; stack.push([a, b]);
  }
  vW[mid][C] = false;   // entrada a leste
}
// segmentos de parede (x0, z0) → (x1, z1)
const walls = [];
for (let j = 0; j <= C; j++) for (let i = 0; i < C; i++) if (hW[j][i]) walls.push([OX + i * S, OZ + j * S, OX + (i + 1) * S, OZ + j * S]);
for (let j = 0; j < C; j++) for (let i = 0; i <= C; i++) if (vW[j][i]) walls.push([OX + i * S, OZ + j * S, OX + i * S, OZ + (j + 1) * S]);

// ---- colmos e folhas
const stalks = [];
for (const [x0, z0, x1, z1] of walls) {
  const L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
  for (let s = 0; s <= L; s += 0.34) for (const row of [-1, 1]) {
    const f = (s + (row > 0 ? 0.17 : 0)) / L; if (f > 1) continue;
    const o = row * 0.2 + (rand() - 0.5) * 0.16;
    stalks.push({ x: x0 + (x1 - x0) * f + nx * o, z: z0 + (z1 - z0) * f + nz * o });
  }
  for (let s = 0; s <= L; s += 0.55) colliders.push({ x: x0 + (x1 - x0) * (s / L), z: z0 + (z1 - z0) * (s / L), r: 0.38 });
}
// bosque solto em volta (deixa livre o corredor da entrada e o interior do labirinto)
for (let k = 0; k < 320; k++) {
  const a = rand() * Math.PI * 2, r = (C * S) / 2 + 1.5 + rand() * 8, x = MAZE.x + Math.cos(a) * r * 1.05, z = MAZE.z + Math.sin(a) * r * 1.05;
  if (x > MAZE.x && Math.abs(z - MAZE.z) < 3.5) continue;
  if (Math.max(Math.abs(x - MAZE.x), Math.abs(z - MAZE.z)) < (C * S) / 2 + 1) continue;   // o labirinto é quadrado
  stalks.push({ x, z }); colliders.push({ x, z, r: 0.18 });
}
{
  const node = canvasTex(16, 256, (g, w, h) => {
    g.fillStyle = '#b5b8ae'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { g.fillStyle = '#3e403b'; g.fillRect(0, y, w, 3); g.fillStyle = '#d7d9d0'; g.fillRect(0, y + 3, w, 2); }
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(40,40,36,${0.1 + Math.random() * 0.2})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 6 + Math.random() * 20); }
  });
  const leafTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 70; k++) {
      const x = 20 + Math.random() * (w - 40), y = 20 + Math.random() * (h - 40), a = Math.random() * Math.PI * 2, L = 30 + Math.random() * 40;
      const sh = 30 + Math.random() * 60; g.fillStyle = `rgb(${sh},${sh + 4},${sh})`;
      g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, 5, L, 0); g.quadraticCurveTo(L * 0.5, -5, 0, 0); g.fill(); g.restore();
    }
  });
  const stalkGeo = new THREE.CylinderGeometry(1, 1.15, 1, 7, 1, true).translate(0, 0.5, 0);
  const leafGeo = mergeGeoms([new THREE.PlaneGeometry(2.6, 1.9), new THREE.PlaneGeometry(2.6, 1.9).rotateY(Math.PI / 2), new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2)]);
  const sMesh = new THREE.InstancedMesh(stalkGeo, new THREE.MeshStandardMaterial({ map: node, roughness: 0.7, color: '#a4a69e' }), stalks.length);
  const lMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: '#8d9289' }), stalks.length * 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  stalks.forEach((st, k) => {
    const h = 7 + rand() * 4.5, r = 0.04 + rand() * 0.035, y0 = heightAt(st.x, st.z) - 0.1;
    e.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08); q.setFromEuler(e);
    m4.compose(p.set(st.x, y0, st.z), q, s.set(r, h, r)); sMesh.setMatrixAt(k, m4);
    for (let n = 0; n < 2; n++) {
      const yy = y0 + h * (0.72 + n * 0.2), sc = 0.9 + rand() * 0.7;
      e.set((rand() - 0.5) * 0.4, rand() * 6.28, (rand() - 0.5) * 0.4); q.setFromEuler(e);
      m4.compose(p.set(st.x + (rand() - 0.5) * 0.6, yy, st.z + (rand() - 0.5) * 0.6), q, s.set(sc, sc * 0.8, sc)); lMesh.setMatrixAt(k * 2 + n, m4);
    }
  });
  sMesh.castShadow = lMesh.castShadow = true; sMesh.receiveShadow = lMesh.receiveShadow = true;
  scene.add(sMesh, lMesh);
}

// caminho [x, z] de um ponto até a lanterna, pela entrada e pelos corredores (usado pelo rastro dev)
export function mazePath(x, z) {
  const half = (C * S) / 2, mid = (C - 1) / 2, path = [[x, z]];
  const inside = Math.max(Math.abs(x - MAZE.x), Math.abs(z - MAZE.z)) < half;
  if (!inside) {   // contorna por fora até a entrada, a leste
    const east = MAZE.x + half + 3, side = MAZE.z + (z < MAZE.z ? -1 : 1) * (half + 3);
    if (x < MAZE.x - half && Math.abs(z - MAZE.z) < half + 3) path.push([MAZE.x - half - 3, side]);
    if (x < MAZE.x + half) path.push([east, side]);
    path.push([east, MAZE.z]);
  }
  const start = inside ? [Math.floor((x - OX) / S), Math.floor((z - OZ) / S)] : [C - 1, mid];
  // busca em largura a partir do centro: cada célula guarda o próximo passo até ele
  const next = new Map([[`${mid},${mid}`, null]]), queue = [[mid, mid]];
  for (const [i, j] of queue) for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
    if (a < 0 || b < 0 || a >= C || b >= C || next.has(`${a},${b}`)) continue;
    if (a !== i ? vW[j][Math.max(a, i)] : hW[Math.max(b, j)][i]) continue;
    next.set(`${a},${b}`, [i, j]); queue.push([a, b]);
  }
  for (let c = start; c; c = next.get(`${c[0]},${c[1]}`)) path.push([OX + (c[0] + 0.5) * S, OZ + (c[1] + 0.5) * S]);
  return path;
}

export function updateBamboo() {
  const d = Math.max(Math.abs(player.pos.x - MAZE.x), Math.abs(player.pos.z - MAZE.z));
  WORLD.maze = player.pos.y > heightAt(player.pos.x, player.pos.z) + 6 ? 0 : 1 - smooth((C * S) / 2 - 1, (C * S) / 2 + 5, d);
}
