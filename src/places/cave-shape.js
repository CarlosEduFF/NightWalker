import * as THREE from 'three';
import { fbm, lerp } from '../core/math.js';

// ---------------------------------------------------------------- a casca de rocha da caverna
// Paredes e teto saem de uma única distância à área caminhável (sd < 0 por dentro), então não há
// peças atravessando os salões nem frestas. Coordenadas relativas ao poço, com o piso em y = 0.
export const CAVE_PTS = [[0, 0], [7, 4], [13, -1], [20, 3]];
export const CAVE_ROOMS = [{ i: 0, r: 4.6 }, { i: 3, r: 5.8 }];   // salões (círculos) nas pontas
export const TUN = 2.1;                                           // meia largura do túnel
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export function caveSD(x, z) {
  let d = 1e9;
  for (const s of CAVE_ROOMS) d = Math.min(d, Math.hypot(x - CAVE_PTS[s.i][0], z - CAVE_PTS[s.i][1]) - s.r);
  for (let i = 0; i < CAVE_PTS.length - 1; i++) d = Math.min(d, segDist(x, z, CAVE_PTS[i], CAVE_PTS[i + 1]) - TUN);
  return d;
}

const CELL = 0.5, WALL_AT = 0.2, ROWS = 8, TOP = 6;
const BOX = { x0: -8, x1: 29, z0: -8, z1: 12 };
// parede: o relevo só empurra para fora, para a rocha nunca invadir o caminho
function wallVertex([x, z], y) {
  const e = 0.05, gx = caveSD(x + e, z) - caveSD(x - e, z), gz = caveSD(x, z + e) - caveSD(x, z - e), L = Math.hypot(gx, gz) || 1;
  const k = fbm(x * 0.9 + y * 0.6, z * 0.9 - y * 0.5) * 0.8;
  return [x + (gx / L) * k, y, z + (gz / L) * k];
}
const ceilVertex = (x, z) => [x, 3.55 + fbm(x * 0.6 + 7, z * 0.6) * 0.7 + Math.min(0.8, Math.max(0, -caveSD(x, z)) * 0.18), z];

export function caveShell() {
  const pos = [], uv = [];
  const tri = (a, b, c, U) => { for (const v of [a, b, c]) { pos.push(...v); uv.push(...U(v)); } };
  const nx = Math.round((BOX.x1 - BOX.x0) / CELL), nz = Math.round((BOX.z1 - BOX.z0) / CELL);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = BOX.x0 + i * CELL, z = BOX.z0 + j * CELL;
    const c = [[x, z], [x + CELL, z], [x + CELL, z + CELL], [x, z + CELL]], d = c.map(([px, pz]) => caveSD(px, pz) - WALL_AT);
    // teto: cobre o interior e uma sobra além das paredes
    if (Math.min(...d) < 1.5) {
      const q = c.map(([px, pz]) => ceilVertex(px, pz)), U = (v) => [v[0] * 0.3, v[2] * 0.3];
      tri(q[0], q[1], q[2], U); tri(q[0], q[2], q[3], U);
    }
    // parede: onde o contorno corta a célula (marching squares)
    const cut = [];
    for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; if ((d[k] < 0) !== (d[m] < 0)) { const t = d[k] / (d[k] - d[m]); cut.push([lerp(c[k][0], c[m][0], t), lerp(c[k][1], c[m][1], t)]); } }
    for (let s = 0; s + 1 < cut.length; s += 2) {
      const a = cut[s], b = cut[s + 1], alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
      const U = (v) => [(alongX ? v[0] : v[2]) * 0.3, v[1] * 0.3];
      for (let r = 0; r < ROWS; r++) {
        const y0 = -0.2 + ((TOP + 0.2) * r) / ROWS, y1 = -0.2 + ((TOP + 0.2) * (r + 1)) / ROWS;
        const a0 = wallVertex(a, y0), b0 = wallVertex(b, y0), a1 = wallVertex(a, y1), b1 = wallVertex(b, y1);
        tri(a0, b0, b1, U); tri(a0, b1, a1, U);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
