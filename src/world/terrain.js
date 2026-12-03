import * as THREE from 'three';
import { LANTERNS, MAZE, RIVER, SHRINES, STAIR, TEMPLE, TOMB, WELL, riverX } from '../config.js';
import { LOW } from '../core/params.js';
import { fbm, lerp, smooth } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';

// Altura do terreno (mesma função para o chão, árvores e personagem)
export const rawHeight = (x, z) => (fbm(x * 0.012, z * 0.012) - 0.45) * 14 + (fbm(x * 0.05 + 40, z * 0.05) - 0.45) * 2.2;

// áreas aplainadas: templo, torii, cemitério da lápide, pé da escada, bambuzal, poço, lanternas e santuários
export const FLAT = [
  { x: TEMPLE.x, z: TEMPLE.z + 2, r: 17 }, { x: 4 - 104 * 0.15, z: -104, r: 4.5 }, { x: TOMB.x, z: TOMB.z, r: 14 },
  { x: STAIR.x, z: STAIR.z, r: 8 }, { x: MAZE.x, z: MAZE.z, r: 27 }, { x: WELL.x, z: WELL.z, r: 6 },
  ...[LANTERNS[1], LANTERNS[3], SHRINES[3]].map((p) => ({ x: p.x, z: p.z, r: 4.5 })),
].map((f) => ({ ...f, h: rawHeight(f.x, f.z) }));
export const inFlat = (x, z, m = 2) => FLAT.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + m);
// distância (horizontal, aproximada) até o meio do rio
export const riverDist = (x, z) => Math.abs(x - riverX(z));
// altura sem o leito do rio (o nível da água sai daqui)
export const baseHeightAt = (x, z) => {
  let h = rawHeight(x, z);
  for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + 8) h = lerp(f.h, h, smooth(f.r, f.r + 8, d)); }
  return h;
};
export const heightAt = (x, z) => {
  const h = baseHeightAt(x, z), rd = riverDist(x, z);
  return rd < RIVER.bank ? h - RIVER.depth * smooth(RIVER.bank, RIVER.half * 0.5, rd) : h;
};
// corredor da escada branca (sem árvores no caminho)
export const stairDist = (x, z) => {
  const L = STAIR.steps * STAIR.run + 30, u = Math.max(0, Math.min(L, (x - STAIR.x) * STAIR.dx + (z - STAIR.z) * STAIR.dz));
  return Math.hypot(x - (STAIR.x + STAIR.dx * u), z - (STAIR.z + STAIR.dz * u));
};

// ---------------------------------------------------------------- terreno
export const WORLD = 420;
{
  const seg = LOW ? 160 : 260;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightAt(x, z));
    const n = 0.7 + fbm(x * 0.08, z * 0.08) * 0.6;
    col.push(n, n, n);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const dirt = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5c5c56'; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) { const v = (Math.random() * 60) - 30; img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v; }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 900; k++) {        // folhas e agulhas caídas
      g.strokeStyle = `rgba(${Math.random() < .5 ? '20,20,18' : '90,88,80'},${0.3 + Math.random() * 0.4})`;
      g.lineWidth = 1 + Math.random(); const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7, L = 4 + Math.random() * 10;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
  }, 90);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: dirt, vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
}
