import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { fbm, lerp, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { mergeGeoms } from '../core/geometry.js';
import { scene } from '../core/renderer.js';
import { RIVER } from '../config.js';
import { heightAt, inFlat, riverDist, stairDist } from './terrain.js';
import { colliders } from './colliders.js';

// ---------------------------------------------------------------- árvores (cedros altos)
export const bark = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#4a4744'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 260; k++) {
    const x = Math.random() * w, L = 40 + Math.random() * 200, y = Math.random() * h;
    g.strokeStyle = `rgba(${Math.random() < 0.6 ? '15,14,13' : '120,116,110'},${0.25 + Math.random() * 0.5})`;
    g.lineWidth = 1 + Math.random() * 4;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + (Math.random() - .5) * 10, y + L / 3, x + (Math.random() - .5) * 10, y + 2 * L / 3, x + (Math.random() - .5) * 6, y + L); g.stroke();
  }
});
bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
export const needles = canvasTex(256, 256, (g, w, h) => {
  // galho de pinheiro: haste com agulhas, fundo transparente
  g.clearRect(0, 0, w, h);
  const stem = (x0, y0, x1, y1, n, len, lw) => {
    g.strokeStyle = '#1c1f1a'; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    for (let i = 0; i < n; i++) {
      const t = i / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t), ang = Math.atan2(y1 - y0, x1 - x0);
      const L = len * (1 - t * 0.6) * (0.7 + Math.random() * 0.5);
      for (const s of [-1, 1]) {
        const a = ang + s * (0.9 + Math.random() * 0.4);
        const sh = 25 + Math.random() * 45;
        g.strokeStyle = `rgb(${sh},${sh + 6},${sh})`; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
      }
    }
  };
  stem(4, h / 2, w - 6, h / 2, 90, 52, 4);
  for (let k = 0; k < 7; k++) { const x = 30 + k * 30; const s = k % 2 ? 1 : -1; stem(x, h / 2, x + 50, h / 2 + s * 60, 30, 26, 2); }
});
needles.wrapS = THREE.ClampToEdgeWrapping;

export function makeTreeGeometry(H, variant) {
  const trunk = new THREE.CylinderGeometry(0.12 + H * 0.004, 0.32 + H * 0.012, H, 10, 6, true);
  trunk.translate(0, H / 2, 0);
  { const p = trunk.attributes.position, uv = trunk.attributes.uv;
    for (let i = 0; i < p.count; i++) { uv.setY(i, uv.getY(i) * H / 3); uv.setX(i, uv.getX(i) * 2); }
    // raízes: alarga a base
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + 0.9 * Math.pow(Math.max(0, 1 - y / 1.2), 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    trunk.computeVertexNormals(); }
  const cards = [];
  const start = H * (0.35 + variant * 0.08);
  for (let y = start; y < H - 0.4; y += 0.55 + rand() * 0.35) {
    const t = (y - start) / (H - start);
    const L = lerp(3.4, 0.7, Math.pow(t, 0.8)) * (0.8 + rand() * 0.4);
    const n = 4 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand() * 0.8;
      for (const cross of [0, 1]) {
        const g = new THREE.PlaneGeometry(L, L * 0.62, 3, 1);
        g.translate(L / 2, 0, 0);
        // dobra para baixo (galho caído) ao longo do comprimento
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - Math.pow(x / L, 2) * L * 0.35); }
        if (cross) g.rotateX(Math.PI / 2);
        g.rotateZ(-0.12 - rand() * 0.25);
        g.rotateY(a);
        g.translate(0, y, 0);
        cards.push(g);
      }
    }
  }
  const top = new THREE.PlaneGeometry(0.7, 1.6); top.translate(0, H + 0.4, 0); cards.push(top);
  const fol = mergeGeoms(cards);
  return { trunk, fol };
}

{
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 1, color: '#9a9690' });
  const folMat = new THREE.MeshStandardMaterial({ map: needles, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: '#8a8f88' });
  const variants = [makeTreeGeometry(26, 0), makeTreeGeometry(21, 1), makeTreeGeometry(31, 0.5)];
  const spots = [[], [], []];
  const COUNT = LOW ? 520 : 900;
  let tries = 0;
  while (spots.flat().length < COUNT && tries++ < 20000) {
    const r = Math.sqrt(rand()) * 200, a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 7) continue;                                 // clareira inicial
    if (Math.abs(x - 4 - z * 0.15) < 2.6 && z < 0 && z > -120) continue; // trilha
    if (inFlat(x, z, 5)) continue;
    if (riverDist(x, z) < RIVER.bank + 1.5 || stairDist(x, z) < 6) continue;   // rio e corredor da escada
    if (colliders.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < 9)) continue;
    const v = Math.floor(rand() * 3), s = 0.8 + rand() * 0.45;
    spots[v].push({ x, z, s, ry: rand() * Math.PI * 2 });
    colliders.push({ x, z, r: 0.45 * s + 0.25 });
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  variants.forEach((v, i) => {
    const tr = new THREE.InstancedMesh(v.trunk, barkMat, spots[i].length);
    const fo = new THREE.InstancedMesh(v.fol, folMat, spots[i].length);
    spots[i].forEach((t, k) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.ry); sc.set(t.s, t.s * (0.9 + rand() * 0.25), t.s);
      m4.compose(new THREE.Vector3(t.x, heightAt(t.x, t.z) - 0.3, t.z), q, sc);
      tr.setMatrixAt(k, m4); fo.setMatrixAt(k, m4);
    });
    tr.castShadow = fo.castShadow = true; tr.receiveShadow = fo.receiveShadow = true;
    scene.add(tr, fo);
  });
}

// ---------------------------------------------------------------- pedras e troncos caídos
{
  const rockGeo = new THREE.IcosahedronGeometry(1, 2);
  const p = rockGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const k = 0.75 + fbm(v.x * 2 + 3, v.y * 2 + v.z) * 0.5; v.multiplyScalar(k); v.y *= 0.6; p.setXYZ(i, v.x, v.y, v.z); }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#77756f', roughness: 0.95, flatShading: false });
  const N = 160, rocks = new THREE.InstancedMesh(rockGeo, rockMat, N), m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const r = 8 + rand() * 150, a = rand() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.2 + Math.pow(rand(), 3) * 1.6;
    m4.compose(new THREE.Vector3(x, inFlat(x, z) ? -100 : heightAt(x, z) - s * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand() * 6, rand() * 0.4)), new THREE.Vector3(s * (1 + rand()), s, s * (1 + rand() * 0.5)));
    rocks.setMatrixAt(i, m4);
    if (s > 0.6 && !inFlat(x, z)) colliders.push({ x, z, r: s * 1.1 });
  }
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);

  const logMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 1, color: '#8a8680' });
  for (let i = 0; i < 18; i++) {
    const L = 4 + rand() * 7, R = 0.25 + rand() * 0.25;
    const g = new THREE.CylinderGeometry(R * 0.8, R, L, 10, 1);
    const log = new THREE.Mesh(g, logMat);
    const r = 10 + rand() * 120, a = rand() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (inFlat(x, z, 3) || riverDist(x, z) < RIVER.bank + L / 2) continue;
    log.position.set(x, heightAt(x, z) + R * 0.6, z);
    log.rotation.set(0, rand() * Math.PI, Math.PI / 2 + (rand() - 0.5) * 0.15);
    log.castShadow = log.receiveShadow = true;
    scene.add(log);
    const dir = new THREE.Vector3(0, 1, 0).applyEuler(log.rotation);
    for (let k = -2; k <= 2; k++) colliders.push({ x: x + dir.x * L * k / 5, z: z + dir.z * L * k / 5, r: R + 0.2 });
  }
}
