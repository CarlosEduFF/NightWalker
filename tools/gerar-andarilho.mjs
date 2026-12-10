// Gera o personagem (assets/models/andarilho.glb): andarilho enfaixado com kasa, manto, máscara oni e katana.
// Uso:  npm run modelo            (ou: node tools/gerar-andarilho.mjs [saida.glb])
//
// Mantém o mesmo esqueleto dos modelos originais (Hips, Spine, Chest, Neck, Head, Kasa,
// UpperArm_L/R, Forearm_L/R, Hand_L/R, UpperLeg_L/R, Shin_L/R, Foot_L/R, Katana) com as
// mesmas posições, para que o código de animação existente continue funcionando.
// Roupa e corpo (SKIN abaixo) formam uma malha única com skinning: os vértices seguem os ossos por pesos.
// Manto, trapos, cachecol, cabeça, mãos, pés e katana continuam peças rígidas presas aos ossos.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'fs';

const OUT = process.argv[2] || 'assets/models/andarilho.glb';
const V = THREE.Vector3;
const TAU = Math.PI * 2;

// ---------- RNG determinístico ----------
let seed = 1337;
const rand = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Materiais ----------
const M = {};
function mat(name, hex, rough = 0.9, metal = 0, extra = {}) {
  M[name] = new THREE.MeshStandardMaterial({ name, color: hex, roughness: rough, metalness: metal, side: THREE.DoubleSide, ...extra });
}
mat('Tecido', '#1d1d23');            // quimono
mat('Hakama', '#26272e');
mat('Manto', '#2f2d2b', 0.95);       // manto gasto
mat('Juban', '#8f8c85');             // gola interna
mat('Pele', '#a57f66', 0.75);
mat('Cabelo', '#0b0b0d', 0.8);
mat('Palha', '#0b0b0c', 0.95);         // kasa preto, como nas referências
mat('PalhaFio', '#1a1a1d', 0.85);
mat('Corda', '#5e5139', 0.9);        // waraji, cordões
mat('Kyahan', '#34343b');            // perneiras
mat('Mascara', '#0d0d0f', 0.22, 0.1);  // laca preta da máscara oni
mat('MascaraVermelho', '#b3141a', 0.3, 0.1, { emissive: new THREE.Color('#3a0306') });
mat('Dente', '#dcd8cc', 0.4);
mat('Bandagem', '#1d1d20', 0.95);    // faixas cinza bem escuro, quase preto
mat('Laca', '#0c0c0f', 0.3, 0.2);
mat('Aco', '#c2c6cf', 0.28, 0.9);
mat('Ferro', '#2b2b30', 0.45, 0.75);
mat('Ouro', '#8a6d3b', 0.4, 0.8);
mat('Ito', '#141418', 0.8);
mat('Same', '#d6d0c0', 0.7);
mat('Brasa', '#ff2a1f', 0.4, 0, { emissive: new THREE.Color('#ff1a10'), emissiveIntensity: 1.6 });
mat('Vermelho', '#8e1418', 0.7, 0, { emissive: new THREE.Color('#2a0204') });

// ---------- Geometria utilitária ----------
function makeGeo(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Interpola anéis (Catmull-Rom) para perfis suaves.
function refine(rings, sub) {
  if (!sub || sub < 2) return rings;
  const keys = ['y', 'rx', 'rz', 'dx', 'dz'];
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const p0 = rings[Math.max(0, i - 1)], p1 = rings[i], p2 = rings[i + 1], p3 = rings[Math.min(rings.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t, r = {};
      for (const k of keys) {
        const a = p0[k] || 0, b = p1[k] || 0, c = p2[k] || 0, d = p3[k] || 0;
        r[k] = 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      }
      out.push(r);
    }
  }
  out.push({ ...rings[rings.length - 1] });
  return out;
}

// Superfície de revolução com seção elíptica/superelíptica. Anéis de baixo para cima => normal para fora.
// theta = 0 aponta para +Z (frente), cresce em direção a +X.
function revolve(ringsIn, o = {}) {
  const seg = o.seg || 32, p = o.p || 2;
  const rings = refine(ringsIn, o.sub);
  const pos = [], uv = [], idx = [];
  const R = rings.length;
  rings.forEach((r, i) => {
    for (let k = 0; k < seg; k++) {
      const th = k / seg * TAU, s = Math.sin(th), c = Math.cos(th);
      const ex = Math.sign(s) * Math.pow(Math.abs(s), 2 / p), ez = Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
      const d = o.disp ? o.disp(th, r.y, i, R) : 0;
      const yy = r.y + (o.ydisp ? o.ydisp(th, r.y, i, R) : 0);
      pos.push((r.dx || 0) + ex * r.rx + s * d, yy, (r.dz || 0) + ez * r.rz + c * d);
      uv.push(k / seg, i / (R - 1));
    }
  });
  for (let i = 0; i < R - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + (k + 1) % seg, c = (i + 1) * seg + k, d = (i + 1) * seg + (k + 1) % seg;
    idx.push(a, b, c, b, d, c);
  }
  if (o.capBottom) {
    const r = rings[0], ci = pos.length / 3; pos.push(r.dx || 0, r.y, r.dz || 0); uv.push(0.5, 0);
    for (let k = 0; k < seg; k++) idx.push(ci, (k + 1) % seg, k);
  }
  if (o.capTop) {
    const r = rings[R - 1], ci = pos.length / 3, base = (R - 1) * seg; pos.push(r.dx || 0, r.y, r.dz || 0); uv.push(0.5, 1);
    for (let k = 0; k < seg; k++) idx.push(ci, base + k, base + (k + 1) % seg);
  }
  return makeGeo(pos, uv, idx);
}

const ellipse = (w, h, seg) => Array.from({ length: seg }, (_, k) => { const a = k / seg * TAU; return [Math.cos(a) * w, Math.sin(a) * h]; });

// Varredura de um perfil 2D ao longo de um caminho. prof(t, i) => [[s,u],...] (anti-horário).
function sweep(pts, prof, o = {}) {
  const n = pts.length, pos = [], uv = [], idx = [];
  let seg = 0;
  const upFn = typeof o.up === 'function' ? o.up : () => (o.up || new V(0, 1, 0));
  for (let i = 0; i < n; i++) {
    const T = pts[Math.min(i + 1, n - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    let U = upFn(i, pts[i]).clone();
    U.addScaledVector(T, -U.dot(T));
    if (U.lengthSq() < 1e-8) U.set(1, 0, 0).addScaledVector(T, -T.x);
    U.normalize();
    const S = new V().crossVectors(T, U);
    const pr = prof(i / (n - 1), i);
    seg = pr.length;
    for (let k = 0; k < seg; k++) {
      const [s, u] = pr[k];
      pos.push(pts[i].x + S.x * s + U.x * u, pts[i].y + S.y * s + U.y * u, pts[i].z + S.z * s + U.z * u);
      uv.push(k / seg, i / (n - 1));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = (i + 1) * seg + k, c = i * seg + (k + 1) % seg, d = (i + 1) * seg + (k + 1) % seg;
    idx.push(a, b, c, b, d, c);
  }
  const cap = (ring, start) => {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < seg; k++) { cx += pos[(ring * seg + k) * 3]; cy += pos[(ring * seg + k) * 3 + 1]; cz += pos[(ring * seg + k) * 3 + 2]; }
    const ci = pos.length / 3; pos.push(cx / seg, cy / seg, cz / seg); uv.push(0.5, start ? 0 : 1);
    for (let k = 0; k < seg; k++) {
      const a = ring * seg + k, b = ring * seg + (k + 1) % seg;
      if (start) idx.push(ci, a, b); else idx.push(ci, b, a);
    }
  };
  if (o.capStart !== false) cap(0, true);
  if (o.capEnd !== false) cap(n - 1, false);
  return makeGeo(pos, uv, idx);
}

// Cápsula entre dois pontos.
function capsule(a, b, r, radial = 8) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(L, 1e-4), 2, radial);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
function ellipsoid(c, rx, ry, rz, ws = 16, hs = 12) {
  const g = new THREE.SphereGeometry(1, ws, hs); g.scale(rx, ry, rz); g.translate(c[0], c[1], c[2]); return g;
}
// Relevo de faixas enroladas: desloca os vértices ao longo da normal em listras perpendiculares a `dir`.
function bandify(g, dir, period = 0.016, amp = 0.0012, phase = 0) {
  const p = g.attributes.position, n = g.attributes.normal, d = dir.clone().normalize();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ph = (x * d.x + y * d.y + z * d.z) / period * TAU + phase;
    const w = amp * (Math.pow(Math.abs(Math.sin(ph)), 0.5) - 0.6);
    p.setXYZ(i, x + n.getX(i) * w, y + n.getY(i) * w, z + n.getZ(i) * w);
  }
  g.computeVertexNormals();
  return g;
}
const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map(p => new V(...p))).getPoints(n);

// ---------- Esqueleto (mesmos nomes/pivôs do original) ----------
const B = {}, N = {};
function bone(name, parent, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const g = new THREE.Bone(); g.name = name; g.position.set(...pos); g.rotation.set(...rot);
  (parent || null)?.add(g); B[name] = g; return g;
}
function node(name, parent, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), M.Tecido); m.name = name;
  m.position.set(...pos); m.rotation.set(...rot); parent.add(m); N[name] = m; return m;
}

const root = new THREE.Group(); root.name = 'Andarilho';
const hips = bone('Hips', root, [0, 0.92, 0]);
node('Pelvis', hips, [0, 0.02, 0]);
for (const [S, s] of [['L', 1], ['R', -1]]) {
  const ul = bone('UpperLeg_' + S, hips, [s * 0.09, -0.02, 0]);
  node('Coxa_' + S, ul, [0, -0.22, 0]);
  const sh = bone('Shin_' + S, ul, [0, -0.44, 0]);
  node('Canela_' + S, sh, [0, -0.21, 0]);
  const ft = bone('Foot_' + S, sh, [0, -0.42, 0]);
  node('Pe_' + S, ft, [0, 0, 0.05]);
}
const spine = bone('Spine', hips, [0, 0.08, 0]);
node('Abdomen', spine, [0, 0.13, 0]);
const chest = bone('Chest', spine, [0, 0.26, 0]);
node('Peito', chest, [0, 0.14, 0]);
node('Manto', chest, [0, 0, 0]);
const neck = bone('Neck', chest, [0, 0.28, 0]);
node('Pescoco', neck, [0, 0.04, 0]);
node('Bufanda', neck, [0, 0, 0]);
const head = bone('Head', neck, [0, 0.08, 0], [0.06, -0.05, 0.035]);
node('Cabeca', head, [0, 0.1, 0]);
node('FaixasCabeca', head, [0, 0.1, 0]);
node('Mascara', head, [0, 0.1, 0]);
node('Chifres', head, [0, 0.1, 0]);
const kasa = bone('Kasa', head, [0, 0.165, 0.015], [0.06, 0, 0]);
node('KasaCone', kasa, [0, 0.1, 0]);
node('KasaBorda', kasa);
node('KasaTopo', kasa, [0, 0.2, 0]);
for (const [S, s] of [['L', 1], ['R', -1]]) {
  const ua = bone('UpperArm_' + S, chest, [s * 0.205, 0.24, 0]);
  node('Ombro_' + S, ua);
  node('Braco_' + S, ua, [0, -0.14, 0]);
  const fa = bone('Forearm_' + S, ua, [0, -0.28, 0]);
  node('Manga_' + S, fa, [0, -0.15, 0]);
  const hd = bone('Hand_' + S, fa, [0, -0.3, 0]);
  node('Mao_' + S, hd, [0, -0.02, 0]);
  if (S === 'R') node('MaoPunho_R', hd, [0, -0.02, 0]); // mão fechada para empunhar (esconder quando não segura a espada)
}
node('Faixa', hips, [0, 0.14, 0]);
node('Trapos', hips, [0, 0, 0]);
const katana = bone('Katana', hips, [0.205, 0.14, 0.115], [-0.36, -0.12, 0]);
node('Saya', katana, [0, 0, -0.35]);
node('Kojiri', katana, [0, 0, -0.73]);
node('Kurikata', katana, [0, 0, -0.12]);
node('Sageo', katana, [0, 0, -0.08]);
const espada = bone('Espada', katana); // tsuba + tsuka + lâmina: pode ser destacada para sacar
node('Tsuba', espada, [0, 0, 0.004]);
node('Tsuka', espada, [0, 0, 0.14]);
node('Lamina', espada, [0, 0, -0.35]);

// Pose de descanso: braço direito relaxado; braço esquerdo apoiado na saya (resolvido abaixo).
B.UpperArm_R.rotation.set(0.06, 0, -0.1);
B.Forearm_R.rotation.set(-0.22, 0, 0);

// Pequeno IK numérico: leva a palma esquerda até a saya, logo atrás da tsuba.
root.updateMatrixWorld(true);
{
  const target = new V(0.03, 0.035, 0.19).applyMatrix4(katana.matrixWorld);
  const evalPose = ([a1, c1, b1, a2]) => {
    B.UpperArm_L.rotation.set(a1, c1, b1); B.Forearm_L.rotation.set(a2, 0, 0);
    B.UpperArm_L.updateMatrixWorld(true);
    const palm = new V(0, -0.075, 0).applyMatrix4(B.Hand_L.matrixWorld);
    const elbow = new V().setFromMatrixPosition(B.Forearm_L.matrixWorld);
    // cotovelo para fora e pouco para trás (não atravessa o manto)
    return palm.distanceTo(target) + Math.max(0, 0.215 - elbow.x) * 2 + Math.max(0, elbow.x - 0.265) * 3 + Math.max(0, elbow.z - 0.06) + Math.max(0, -0.05 - elbow.z) * 3;
  };
  const lo = [-0.9, -0.9, -0.2, -2.2], hi = [0.9, 0.9, 0.7, 0];
  let best = null;
  for (let n = 0; n < 40000; n++) {
    const x = lo.map((l, i) => l + rand() * (hi[i] - l)), c = evalPose(x);
    if (!best || c < best.cost) best = { cost: c, x };
  }
  for (let step = 0.05; step > 0.002; step *= 0.6) for (let it = 0; it < 40; it++) for (let i = 0; i < 4; i++) for (const d of [-step, step]) {
    const x = best.x.slice(); x[i] = Math.min(hi[i], Math.max(lo[i], x[i] + d));
    const c = evalPose(x); if (c < best.cost) best = { cost: c, x };
  }
  evalPose(best.x);
  B.Hand_L.rotation.set(0.15, -1.45, 0); // palma para baixo, sobre o cabo
  console.log('IK braço esquerdo:', best);
}
root.updateMatrixWorld(true);


// ---------- Skinning: quais peças viram a malha "Corpo" e quais ossos influenciam cada uma ----------
// sigma: maciez da transição entre ossos (m); quanto maior, mais a roupa "escorre" de um osso para o outro.
const SKIN = {
  Peito: { bones: ['Spine', 'Chest', 'Neck'], sigma: 0.09 },
  Abdomen: { bones: ['Hips', 'Spine', 'Chest'], sigma: 0.09 },
  Pelvis: { bones: ['Hips', 'Spine', 'UpperLeg_L', 'UpperLeg_R'], sigma: 0.08 },
  Faixa: { bones: ['Hips', 'Spine'], sigma: 0.07 },
  Pescoco: { bones: ['Chest', 'Neck', 'Head'], sigma: 0.05 },
  Coxa_L: { bones: ['Hips', 'UpperLeg_L', 'Shin_L'], sigma: 0.07 },
  Coxa_R: { bones: ['Hips', 'UpperLeg_R', 'Shin_R'], sigma: 0.07 },
  Canela_L: { bones: ['UpperLeg_L', 'Shin_L', 'Foot_L'], sigma: 0.06 },
  Canela_R: { bones: ['UpperLeg_R', 'Shin_R', 'Foot_R'], sigma: 0.06 },
  Ombro_L: { bones: ['Chest', 'UpperArm_L'], sigma: 0.05 },
  Ombro_R: { bones: ['Chest', 'UpperArm_R'], sigma: 0.05 },
  Braco_L: { bones: ['Chest', 'UpperArm_L', 'Forearm_L'], sigma: 0.05 },
  Braco_R: { bones: ['Chest', 'UpperArm_R', 'Forearm_R'], sigma: 0.05 },
  Manga_L: { bones: ['UpperArm_L', 'Forearm_L', 'Hand_L'], sigma: 0.045 },
  Manga_R: { bones: ['UpperArm_R', 'Forearm_R', 'Hand_R'], sigma: 0.045 },
};
const JOINTS = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'Forearm_L', 'Hand_L', 'UpperArm_R', 'Forearm_R', 'Hand_R',
  'UpperLeg_L', 'Shin_L', 'Foot_L', 'UpperLeg_R', 'Shin_R', 'Foot_R'];
const skinParts = [];

// Prende geometrias a um nó. space 'world' = autoradas em coordenadas do mundo (pose de descanso);
// 'parent' = coordenadas do osso pai.
function attach(name, parts, space = 'world') {
  const m = N[name];
  if (SKIN[name]) {   // vira parte da malha com skinning: guarda a geometria em coordenadas do mundo (pose de descanso)
    const M4 = space === 'world' ? new THREE.Matrix4() : m.parent.matrixWorld;
    for (const [g, mn] of parts) { if (!M[mn]) throw new Error('material ' + mn); g.applyMatrix4(M4); skinParts.push({ g, mn, name }); }
    m.removeFromParent();
    return;
  }
  const inv = (space === 'world' ? m.matrixWorld : m.matrix).clone().invert();
  const byMat = new Map();
  for (const [g, mn] of parts) {
    if (!M[mn]) throw new Error('material ' + mn);
    g.applyMatrix4(inv);
    if (!byMat.has(mn)) byMat.set(mn, []);
    byMat.get(mn).push(g);
  }
  const names = [...byMat.keys()];
  const merged = mergeGeometries(names.map(n => mergeGeometries(byMat.get(n), false)), true);
  if (!merged) throw new Error('merge falhou em ' + name);
  m.geometry = merged;
  m.material = names.length === 1 ? M[names[0]] : names.map(n => M[n]);
  if (names.length === 1) merged.clearGroups();
}

// =====================================================================
// PERNAS: hakama dividida (segue cada perna) + kyahan + tabi/waraji
// =====================================================================
const pleat = (amt, n) => (th) => amt * (Math.pow(Math.abs(Math.sin(th * n)), 0.6) - 0.5);
for (const [S, s] of [['L', 1], ['R', -1]]) {
  const cx = s * 0.10;
  attach('Coxa_' + S, [[revolve([
    { y: 0.455, rx: 0.1081, rz: 0.1121, dx: cx + s * 0.015 },
    { y: 0.56, rx: 0.1097, rz: 0.1136, dx: cx + s * 0.014 },
    { y: 0.70, rx: 0.1081, rz: 0.1121, dx: cx + s * 0.012 },
    { y: 0.83, rx: 0.1, rz: 0.1041, dx: cx + s * 0.005 },
    { y: 0.94, rx: 0.096, rz: 0.096, dx: cx },
  ], { seg: 40, sub: 3, disp: (th, y) => (pleat(0.02, 5)(th + s * 0.3) + pleat(0.008, 11)(th)) * (1 - smooth(0.85, 0.95, y)) }), 'Hakama']]);

  const hak = revolve([
    { y: 0.285, rx: 0.0594, rz: 0.0634, dx: s * 0.09 },
    { y: 0.31, rx: 0.0832, rz: 0.0792, dx: s * 0.092 },
    { y: 0.345, rx: 0.1013, rz: 0.1053, dx: s * 0.10 },
    { y: 0.40, rx: 0.1109, rz: 0.1148, dx: s * 0.108 },
    { y: 0.47, rx: 0.1093, rz: 0.1132, dx: s * 0.115 },
    { y: 0.50, rx: 0.1085, rz: 0.1125, dx: s * 0.115 },
  ], { seg: 40, sub: 3, disp: (th, y) => (pleat(0.028, 5)(th + s * 0.3) + pleat(0.01, 13)(th + 1)) * smooth(0.29, 0.34, y) });
  const kya = revolve([
    { y: 0.055, rx: 0.04, rz: 0.046, dx: s * 0.09, dz: 0.0 },
    { y: 0.10, rx: 0.043, rz: 0.048, dx: s * 0.09, dz: -0.002 },
    { y: 0.17, rx: 0.051, rz: 0.057, dx: s * 0.09, dz: -0.007 },
    { y: 0.23, rx: 0.057, rz: 0.064, dx: s * 0.09, dz: -0.01 },
    { y: 0.30, rx: 0.06, rz: 0.064, dx: s * 0.09, dz: -0.004 },
  ], { seg: 28, sub: 4, disp: (th, y) => 0.0014 * Math.sin(y * TAU / 0.03 + th * s) });
  const tie = (y, r) => { const t = new THREE.TorusGeometry(r, 0.005, 6, 28); t.rotateX(Math.PI / 2); t.translate(s * 0.09, y, -0.006); return t; };
  attach('Canela_' + S, [[hak, 'Hakama'], [kya, 'Kyahan'], [tie(0.285, 0.064), 'Corda'], [tie(0.12, 0.05), 'Corda']]);

  // Pé: tabi + sandália waraji, levemente virado para fora.
  const foot = [];
  const tabi = ellipsoid([0, 0.045, 0.055], 0.043, 0.036, 0.115, 20, 14);
  { const p = tabi.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0.022, p.getY(i))); tabi.computeVertexNormals(); }
  foot.push([tabi, 'Kyahan'], [ellipsoid([0, 0.075, -0.002], 0.043, 0.045, 0.05, 16, 12), 'Kyahan']);
  const sole = new THREE.CylinderGeometry(1, 1, 0.02, 28); sole.scale(0.055, 1, 0.135); sole.translate(0, 0.012, 0.05);
  foot.push([sole, 'Corda']);
  const cord = (pts) => sweep(curve(pts, 16), () => ellipse(0.004, 0.004, 6), { up: new V(0, 0, 1) });
  foot.push([cord([[0.05, 0.022, 0.055], [0.034, 0.07, 0.07], [0, 0.083, 0.065], [-0.034, 0.07, 0.07], [-0.05, 0.022, 0.055]]), 'Corda']);
  foot.push([cord([[0, 0.022, 0.16], [0, 0.058, 0.13], [0, 0.082, 0.07]]), 'Corda']);
  { const t = new THREE.TorusGeometry(0.047, 0.004, 6, 24); t.rotateX(Math.PI / 2); t.translate(0, 0.095, -0.004); foot.push([t, 'Corda']); }
  const fm = new THREE.Matrix4().makeRotationY(s * 0.12).premultiply(new THREE.Matrix4().makeTranslation(s * 0.09, 0, 0));
  foot.forEach(([g]) => g.applyMatrix4(fm));
  attach('Pe_' + S, foot);
}

// =====================================================================
// QUADRIL / HAKAMA (cintura), OBI
// =====================================================================
{
  const waist = revolve([
    { y: 0.76, rx: 0.1452, rz: 0.1196 },
    { y: 0.86, rx: 0.1672, rz: 0.138, dz: -0.005 },
    { y: 0.95, rx: 0.1716, rz: 0.138, dz: -0.006 },
    { y: 1.0, rx: 0.1602, rz: 0.1288, dz: -0.004 },
    { y: 1.035, rx: 0.1531, rz: 0.1242 },
  ], { seg: 48, sub: 3, p: 2.0, disp: (th, y) => (Math.cos(th) > 0.2 ? pleat(0.02, 6)(th) + pleat(0.006, 15)(th) : 0) * smooth(1.0, 0.9, y) });
  const koshi = new THREE.BoxGeometry(0.16, 0.10, 0.014, 2, 2, 1); koshi.rotateX(0.12); koshi.translate(0, 1.05, -0.148);
  const himo = new THREE.TorusGeometry(1, 0.006, 6, 48); himo.rotateX(Math.PI / 2); himo.scale(0.164, 1, 0.133); himo.translate(0, 1.0, -0.004);
  attach('Pelvis', [[waist, 'Hakama'], [koshi, 'Hakama'], [himo, 'Hakama']]);

  const obi = revolve([
    { y: 1.022, rx: 0.1593, rz: 0.126 }, { y: 1.06, rx: 0.1629, rz: 0.1288 }, { y: 1.10, rx: 0.1584, rz: 0.1233 },
  ], { seg: 48, sub: 3, p: 2.2, capTop: false });
  const knot = [
    [ellipsoid([0, 1.062, -0.152], 0.03, 0.028, 0.02), 'Vermelho'],
    [ellipsoid([0.055, 1.07, -0.15], 0.045, 0.022, 0.016), 'Vermelho'],
    [ellipsoid([-0.055, 1.07, -0.15], 0.045, 0.022, 0.016), 'Vermelho'],
  ];
  const tail = (x0, len, w) => sweep(curve([[x0, 1.06, -0.158], [x0 + 0.01, 1.0, -0.165], [x0 + 0.02, 1.06 - len, -0.17]], 10),
    (t) => [[w * (1 - t * 0.3), 0.004], [-w * (1 - t * 0.3), 0.004], [-w * (1 - t * 0.3), -0.004], [w * (1 - t * 0.3), -0.004]],
    { up: new V(0, 0, -1) });
  attach('Faixa', [[obi, 'Vermelho'], ...knot, [tail(0.015, 0.17, 0.022), 'Vermelho'], [tail(-0.03, 0.12, 0.02), 'Vermelho']]);
}

// =====================================================================
// TRONCO: quimono com gola cruzada (esquerda sobre direita)
// =====================================================================
const torsoRings = [
  { y: 1.24, rx: 0.1478, rz: 0.1141 },
  { y: 1.32, rx: 0.1566, rz: 0.1242, dz: 0.008 },
  { y: 1.40, rx: 0.1672, rz: 0.1288, dz: 0.012 },
  { y: 1.46, rx: 0.1725, rz: 0.1233, dz: 0.008 },
  { y: 1.505, rx: 0.1566, rz: 0.1067 },
  { y: 1.535, rx: 0.1232, rz: 0.0883, dz: -0.005 },
  { y: 1.56, rx: 0.0748, rz: 0.0644, dz: -0.005 },
  { y: 1.575, rx: 0.0528, rz: 0.0506, dz: -0.005 },
];
const TP = 2.0;
const torsoFine = refine(torsoRings, 4);
function torsoAt(y) {
  for (let i = 0; i < torsoFine.length - 1; i++) {
    const a = torsoFine[i], b = torsoFine[i + 1];
    if (y >= a.y && y <= b.y) { const t = (y - a.y) / (b.y - a.y); return { rx: lerp(a.rx, b.rx, t), rz: lerp(a.rz, b.rz, t), dz: lerp(a.dz || 0, b.dz || 0, t) }; }
  }
  return y < torsoFine[0].y ? torsoFine[0] : torsoFine[torsoFine.length - 1];
}
const surfZ = (x, y, off = 0) => { const r = torsoAt(y); const q = Math.min(0.999, Math.abs(x / r.rx)); return r.dz + r.rz * Math.pow(1 - Math.pow(q, TP), 1 / TP) + off; };
// Linhas da gola: painel de cima vai do ombro esquerdo (+x) até a cintura à direita (-x).
const top = (y) => 0.045 - 0.13 * (1.52 - y) / 0.42;
const under = (y) => -0.045 + 0.105 * (1.52 - y) / 0.42;

{
  const fold = (th, y) => (0.0045 * Math.sin(th * 9 + y * 30) + 0.003 * Math.sin(th * 4 - y * 13 + 1)) * (1 - smooth(1.45, 1.5, y))
    + (Math.cos(th) > 0.55 && y > 1.34 && y < 1.56 ? 0.0014 * (Math.pow(Math.abs(Math.sin((y + 0.03 * Math.sin(th)) * TAU / 0.019)), 0.5) - 0.6) : 0);
  const torso = revolve(torsoRings, { seg: 64, sub: 4, p: TP, disp: fold });
  // Separa os triângulos do "V" do peito (pele) do restante (tecido).
  const pos = torso.attributes.position, ix = torso.index.array, skin = [], cloth = [];
  for (let t = 0; t < ix.length; t += 3) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) { cx += pos.getX(ix[t + k]); cy += pos.getY(ix[t + k]); cz += pos.getZ(ix[t + k]); }
    cx /= 3; cy /= 3; cz /= 3;
    const inV = cz > 0 && cy > 1.35 && cy < 1.548 && cx < top(cy) && cx > under(cy);
    (inV ? skin : cloth).push(ix[t], ix[t + 1], ix[t + 2]);
  }
  const part = (list) => { const g = torso.clone(); g.setIndex(list); return g; };

  // Golas como fitas sobre a superfície.
  const neckPath = (from, to, n) => Array.from({ length: n }, (_, i) => { const th = lerp(from, to, i / (n - 1)); return [Math.sin(th) * 0.078, 1.556, Math.cos(th) * 0.07 - 0.008]; });
  const collarPts = (fn, side) => {
    const pts = neckPath(Math.PI, side * 0.55, 9);
    for (let y = 1.52; y >= 1.10; y -= 0.03) pts.push([fn(y), y, surfZ(fn(y), y, 0.005)]);
    return curve(pts, 60);
  };
  const outward = (i, p) => new V(p.x * 0.6, 0.25, p.z).normalize();
  const band = (pts, w, h) => sweep(pts, () => [[w, h], [-w, h], [-w, -h], [w, -h]], { up: outward });
  const colTop = band(collarPts(top, 1), 0.016, 0.0045);
  const underPts = collarPts(under, -1).filter(p => p.y > 1.33);
  const colUnder = band(underPts, 0.016, 0.0035);
  // Gola interna clara (juban), logo por dentro do V.
  const jPts = (fn, d) => curve([[fn(1.53) + d, 1.53, surfZ(fn(1.53) + d, 1.53, 0.003)], [fn(1.45) + d, 1.45, surfZ(fn(1.45) + d, 1.45, 0.003)], [fn(1.37) + d, 1.37, surfZ(fn(1.37) + d, 1.37, 0.003)]], 16);
  const jA = band(jPts(top, -0.018), 0.006, 0.002), jB = band(jPts(under, 0.018), 0.006, 0.002);
  attach('Peito', [[part(cloth), 'Tecido'], [part(skin), 'Bandagem'], [colTop, 'Tecido'], [colUnder, 'Tecido'], [jA, 'Juban'], [jB, 'Juban']]);

  const abd = revolve([
    { y: 0.99, rx: 0.1485, rz: 0.1172 }, { y: 1.12, rx: 0.144, rz: 0.1116 }, { y: 1.26, rx: 0.153, rz: 0.1163, dz: 0.002 },
  ], { seg: 64, sub: 3, p: 2.4, disp: (th, y) => 0.003 * Math.sin(th * 7 + y * 25) });
  // continuação da gola de cima, cruzando até a cintura
  const lowPts = curve([[top(1.30), 1.30, surfZ(top(1.30), 1.30, 0.004)], [top(1.2), 1.2, 0.128], [top(1.1), 1.1, 0.13]], 16);
  attach('Abdomen', [[abd, 'Tecido'], [band(lowPts, 0.016, 0.0045), 'Tecido']]);
}

// =====================================================================
// TRAPOS: tiras de pano soltas da cintura (balançam no jogo)
// =====================================================================
{
  const strip = (x0, z0, yaw, len, w, ph) => {
    const rows = 14, pos = [], uv = [], idx = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, ww = w * (1 - 0.3 * t);
      for (const k of [-1, 0, 1]) {
        const tip = i === rows ? (k === 0 ? rand() * 0.06 + 0.02 : -rand() * 0.015) : 0;
        pos.push(k * ww, 1.0 - len * t - tip, 0.012 * Math.sin(t * 6 + ph + k * 1.2) * t + (k === 0 ? 0.008 * t : 0));
        uv.push((k + 1) / 2, t);
      }
    }
    for (let i = 0; i < rows; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 1, c = a + 3, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = makeGeo(pos, uv, idx); g.rotateY(yaw); g.translate(x0, 0, z0); return g;
  };
  attach('Trapos', [[strip(0.075, 0.172, 0.12, 0.3, 0.032, 0), 'Manto'], [strip(-0.095, 0.175, -0.15, 0.38, 0.036, 2), 'Manto'], [strip(-0.235, 0.05, -1.45, 0.42, 0.04, 4), 'Manto']]);
}

// =====================================================================
// PESCOÇO, CACHECOL, MANTO
// =====================================================================
attach('Pescoco', [
  [revolve([{ y: 1.49, rx: 0.058, rz: 0.058 }, { y: 1.58, rx: 0.051, rz: 0.053, dz: 0.006 }, { y: 1.67, rx: 0.05, rz: 0.053, dz: 0.012 }],
    { seg: 28, sub: 5, disp: (th, y) => 0.0016 * (Math.pow(Math.abs(Math.sin(y * TAU / 0.017 + th * 0.5)), 0.5) - 0.6) }), 'Bandagem'],
]);

{
  const scarf = revolve([
    { y: 1.495, rx: 0.135, rz: 0.1196, dz: -0.008 },
    { y: 1.53, rx: 0.1548, rz: 0.1306, dz: -0.01 },
    { y: 1.556, rx: 0.1458, rz: 0.1224, dz: -0.01 },
    { y: 1.583, rx: 0.108, rz: 0.0957, dz: -0.006 },
    { y: 1.603, rx: 0.072, rz: 0.0708 },
    { y: 1.617, rx: 0.0558, rz: 0.0552, dz: 0.003 },
  ], { seg: 48, sub: 3, disp: (th, y) => 0.009 * Math.sin(th * 3 + y * 55) + 0.004 * Math.sin(th * 7 - y * 80) });
  const backZ = (y) => { const r = cloakR(y); return -(r.rz - r.dz) - 0.012; };
  const tailPts = (x0, y1, ph) => curve(Array.from({ length: 9 }, (_, i) => { const t = i / 8; const y = lerp(1.53, y1, t); return [x0 + 0.06 * t + 0.02 * Math.sin(t * 7 + ph), y, backZ(y) - 0.01 * Math.sin(t * 5)]; }), 40);
  const tail = (pts, w) => sweep(pts, (t) => { const ww = w * (1 - 0.35 * t) * (t > 0.92 ? 0.6 : 1); return [[ww, 0.004], [-ww, 0.004], [-ww, -0.004], [ww, -0.004]]; }, { up: new V(0, 0.2, -1) });
  attach('Bufanda', [[scarf, 'Vermelho'], [tail(tailPts(0.05, 0.98, 0), 0.04), 'Vermelho'], [tail(tailPts(0.0, 1.18, 1.5), 0.03), 'Vermelho']]);
}

function cloakR(y) {
  const T = [
    { y: 0.70, rx: 0.27, rz: 0.2254, dz: -0.04 }, { y: 0.9, rx: 0.27, rz: 0.2162, dz: -0.035 }, { y: 1.10, rx: 0.27, rz: 0.207, dz: -0.03 },
    { y: 1.30, rx: 0.27, rz: 0.1978, dz: -0.025 }, { y: 1.45, rx: 0.25, rz: 0.184, dz: -0.02 }, { y: 1.495, rx: 0.225, rz: 0.1702, dz: -0.015 },
    { y: 1.525, rx: 0.19, rz: 0.1472, dz: -0.012 }, { y: 1.545, rx: 0.15, rz: 0.115, dz: -0.01 }, { y: 1.555, rx: 0.11, rz: 0.092, dz: -0.008 },
  ];
  if (y <= T[0].y) return T[0];
  for (let i = 0; i < T.length - 1; i++) if (y <= T[i + 1].y) {
    const t = smooth(0, 1, (y - T[i].y) / (T[i + 1].y - T[i].y));
    return { rx: lerp(T[i].rx, T[i + 1].rx, t), rz: lerp(T[i].rz, T[i + 1].rz, t), dz: lerp(T[i].dz, T[i + 1].dz, t) };
  }
  return T[T.length - 1];
}
{
  // Manto esfarrapado: aberto na frente, longo atrás, barra irregular, fenda para a saya.
  const COLS = 84, ROWS = 34, yTop = 1.555;
  const open = (y) => lerp(0.55, 0.3, smooth(1.3, 1.555, y));
  const hems = [];
  for (let j = 0; j <= COLS; j++) {
    const u = j / COLS, th = open(1.3) + u * (TAU - 2 * open(1.3));
    const back = Math.abs(th - Math.PI) / (Math.PI - open(1.3));
    let h = 0.80 + 0.40 * Math.pow(back, 1.5);
    h += (rand() - 0.5) * 0.07 + (j % 3 === 0 ? rand() * 0.07 : 0) - (j % 5 === 2 ? rand() * 0.06 : 0);
    if (th > 2.3 && th < 2.8) h = Math.max(h, 1.0 + 0.05 * Math.sin((th - 2.3) * 6)); // fenda da saya
    hems.push(h);
  }
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++) {
    const u = j / COLS, v = i / ROWS;
    const y = lerp(yTop, hems[j], Math.pow(v, 0.85));
    const op = open(y), th = op + u * (TAU - 2 * op);
    const r = cloakR(y);
    const depth = smooth(1.5, 0.9, y);
    const d = (0.024 * Math.sin(th * 7 + 0.6) + 0.012 * Math.sin(th * 15 + y * 9) + 0.012 * Math.sin(th * 4 - y * 3)) * depth + 0.012 * smooth(1.45, 0.8, y);
    const s = Math.sin(th), c = Math.cos(th);
    pos.push(s * (r.rx + d), y, r.dz + c * (r.rz + d));
    uv.push(u, v);
  }
  const W = COLS + 1;
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
    const a = i * W + j, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  attach('Manto', [[makeGeo(pos, uv, idx), 'Manto']]);
}

// =====================================================================
// BRAÇOS E MÃOS (coordenadas locais do osso; o braço desce em -Y)
// =====================================================================
function handParts(s, grip) {
  const parts = [[bandify(ellipsoid([0, 0, 0], 0.029, 0.031, 0.031, 16, 12), new V(0, 1, 0.3), 0.011, 0.0016), 'Bandagem']];
  parts.push([bandify(ellipsoid([s * 0.002, -0.052, 0.002], 0.018, 0.051, 0.042, 20, 16), new V(0, 1, -0.35), 0.012, 0.0016), 'Bandagem']);
  const fingers = [[0.027, 1.0, 0.0095], [0.009, 1.08, 0.0092], [-0.009, 1.0, 0.0088], [-0.026, 0.82, 0.008]];
  const curl = grip ? [0.75, 0.9, 0.6] : [0.4, 0.55, 0.4];
  for (const [z, sc, r] of fingers) {
    let p = new V(s * 0.002, -0.094, z), acc = 0;
    [0.038, 0.025, 0.02].forEach((L, k) => {
      acc += curl[k];
      const d = new V(-s * Math.sin(acc), -Math.cos(acc), 0);
      const q = p.clone().addScaledVector(d, L * sc);
      parts.push([bandify(capsule(p, q, r * (1 - k * 0.1) + 0.0008, 8), d.clone().add(new V(0, 0, 0.3)), 0.0075, 0.0009), 'Bandagem']);
      p = q;
    });
  }
  let p = new V(-s * 0.012, -0.028, 0.03), dir = new V(-s * 0.35, -0.6, 0.72).normalize();
  [0.032, 0.026].forEach((L, k) => {
    const q = p.clone().addScaledVector(dir, L);
    parts.push([bandify(capsule(p, q, 0.0113 - k * 0.001, 8), dir.clone().add(new V(0, 0.3, 0)), 0.0075, 0.0009), 'Bandagem']);
    p = q; dir.applyAxisAngle(new V(0, 1, 0), s * 0.3).add(new V(-s * 0.25, -0.1, 0)).normalize();
  });
  return parts;
}
for (const [S, s] of [['L', 1], ['R', -1]]) {
  const sh = ellipsoid([0, -0.035, 0], 0.052, 0.05, 0.054, 20, 14);
  attach('Ombro_' + S, [[sh, 'Tecido']], 'parent');
  attach('Braco_' + S, [[revolve([
    { y: -0.30, rx: 0.0624, rz: 0.0705 }, { y: -0.2, rx: 0.0592, rz: 0.0656 }, { y: -0.1, rx: 0.056, rz: 0.0615 }, { y: 0.02, rx: 0.0512, rz: 0.0558 },
  ], { seg: 28, sub: 3, disp: (th, y) => 0.004 * Math.sin(th * 3 + y * 22) }), 'Tecido']], 'parent');

  // Antebraço (coords do osso Forearm; Manga_* está em y=-0.15)
  const sleeve = revolve([
    { y: -0.21, rx: 0.1062, rz: 0.1148 }, { y: -0.14, rx: 0.0918, rz: 0.102 }, { y: -0.05, rx: 0.0731, rz: 0.0808 }, { y: 0.04, rx: 0.0663, rz: 0.0723 },
  ], { seg: 32, sub: 3, disp: (th, y) => 0.008 * Math.sin(th * 4 + y * 18) + (y < -0.15 ? 0.006 * Math.sin(th * 7) : 0), ydisp: (th, y, i) => i === 0 ? -0.1 * Math.max(0, -Math.cos(th)) - 0.02 * Math.sin(th * 5) - 0.02 * Math.max(0, Math.sin(th * 3)) : 0 });
  const wrap = revolve([
    { y: -0.305, rx: 0.031, rz: 0.027 }, { y: -0.27, rx: 0.033, rz: 0.029 }, { y: -0.18, rx: 0.041, rz: 0.036 }, { y: -0.08, rx: 0.043, rz: 0.039 },
  ], { seg: 20, sub: 3, disp: (th, y) => 0.0018 * Math.sin(y * TAU / 0.022 + th) });
  attach('Manga_' + S, [[sleeve, 'Tecido'], [wrap, 'Bandagem']], 'parent');
  // Mão (coords do osso Hand; Mao_* está em y=-0.02)
  attach('Mao_' + S, handParts(s, S === 'L'), 'parent');
  if (S === 'R') attach('MaoPunho_R', handParts(s, true), 'parent');
}

// =====================================================================
// CABEÇA esculpida (coords do osso Head; Cabeca em y=0.1)
// =====================================================================
function sculptHead(u, scale = 1) {
  const [ux, uy, uz] = u;
  let x = ux * 0.092, y = uy * 0.105, z = uz * 0.098;
  const lo = smooth(0, -1, uy);
  x *= 1 - 0.22 * lo;
  if (uz < 0) { z *= 1 - 0.42 * lo; if (uy > -0.3) z *= 1.07; }
  else { z *= 1 - 0.08 * lo; z -= 0.012 * Math.pow(uz, 4) * (1 - lo * 0.5); }
  const front = Math.max(uz, 0);
  const g = (dx, dy, sx, sy) => Math.exp(-((dx / sx) ** 2 + (dy / sy) ** 2));
  z += 0.024 * g(ux, uy + 0.12, 0.11, 0.2) * Math.pow(front, 4);                // nariz
  y -= 0.006 * g(ux, uy + 0.28, 0.1, 0.08) * Math.pow(front, 4);                // ponta do nariz
  z += 0.007 * g(ux, uy - 0.24, 0.55, 0.07) * Math.pow(front, 3);               // sobrancelha
  z -= 0.011 * g(Math.abs(ux) - 0.36, uy - 0.1, 0.14, 0.1) * Math.pow(front, 2); // órbitas
  const ck = g(Math.abs(ux) - 0.58, uy + 0.04, 0.16, 0.13) * (uz > 0 ? 1 : 0);  // maçãs
  x += Math.sign(ux) * 0.004 * ck; z += 0.003 * ck;
  z -= 0.003 * g(ux, uy + 0.45, 0.25, 0.03) * front;                             // boca
  z += 0.009 * g(ux, uy + 0.84, 0.22, 0.12) * front;                             // queixo
  x += Math.sign(ux) * 0.004 * g(Math.abs(ux) - 0.75, uy + 0.65, 0.2, 0.2);      // mandíbula
  return [x * scale, y * scale + 0.105, z * scale + 0.006];
}
{
  const ws = 48, hs = 34;
  const sph = new THREE.SphereGeometry(1, ws, hs);
  const p = sph.attributes.position;
  const units = [];
  for (let i = 0; i < p.count; i++) {
    const u = [p.getX(i), p.getY(i), p.getZ(i)]; units.push(u);
    const r = sculptHead(u); p.setXYZ(i, r[0], r[1], r[2]);
  }
  sph.computeVertexNormals();
  // faixas em duas direções cruzadas, como uma cabeça toda enrolada
  bandify(sph, new V(0.25, 1, 0.35), 0.018, 0.0024);
  bandify(sph, new V(-0.35, 1, -0.15), 0.023, 0.0009, 1.3);
  attach('Cabeca', [[sph, 'Bandagem']], 'parent');

  // Nó atrás da cabeça com duas pontas soltas de faixa caindo nas costas.
  const knot = bandify(ellipsoid([0.0, 0.13, -0.106], 0.022, 0.016, 0.014, 14, 10), new V(1, 0.2, 0), 0.008, 0.0008);
  const strip = (dx, len, ph) => sweep(curve(Array.from({ length: 7 }, (_, i) => {
    const t = i / 6; return [dx * (0.3 + t) + 0.006 * Math.sin(t * 5 + ph), 0.13 - len * t, -0.108 - 0.04 * t - 0.012 * Math.sin(t * 4 + ph)];
  }), 30), (t) => { const w = 0.011 * (1 - 0.25 * t) * (t > 0.93 ? 0.6 : 1); return [[w, 0.0022], [-w, 0.0022], [-w, -0.0022], [w, -0.0022]]; }, { up: new V(0, 0.15, -1) });
  attach('FaixasCabeca', [[knot, 'Bandagem'], [strip(0.03, 0.2, 0), 'Bandagem'], [strip(-0.025, 0.15, 2), 'Bandagem']], 'parent');
}

// =====================================================================
// MÁSCARA ONI (coords do osso Head; nós Mascara e Chifres em y=0.1)
// Laca preta com traços vermelhos, boca rosnando com presas, sobrancelhas em espiral.
// =====================================================================
{
  const dirOf = (ux, uy) => new V(ux, uy, Math.sqrt(Math.max(0.02, 1 - ux * ux - uy * uy))).normalize();
  const facePt = (ux, uy, off) => { const d = dirOf(ux, uy); const r = sculptHead([d.x, d.y, d.z]); return new V(r[0], r[1], r[2]).addScaledVector(d, off); };
  const OFF = 0.011; // a máscara fica ~1 cm à frente do rosto
  const g2 = (dx, dy, sx, sy) => Math.exp(-((dx / sx) ** 2 + (dy / sy) ** 2));
  const eyeHole = (u) => ((Math.abs(u[0]) - 0.34) / 0.15) ** 2 + ((u[1] - 0.1 - 0.25 * (Math.abs(u[0]) - 0.34)) / 0.06) ** 2 < 1;
  const mouthHole = (u) => (u[0] / 0.36) ** 4 + ((u[1] + 0.5) / 0.105) ** 2 < 1;
  const relief = (u) => {
    const ax = Math.abs(u[0]);
    return 0.014 * g2(ax - 0.33, u[1] - 0.25, 0.3, 0.07)        // arco das sobrancelhas (mais marcado)
      - 0.004 * g2(ax - 0.3, u[1] + 0.22, 0.05, 0.2)              // sulco nasolabial
      + 0.0006 * Math.sin(u[0] * 40) * Math.sin(u[1] * 36 + u[0] * 14) // marteladas da laca
      + 0.005 * g2(u[0], u[1] - 0.45, 0.06, 0.1)                  // crista da testa        // arco das sobrancelhas
      + 0.011 * g2(ax - 0.42, u[1] + 0.24, 0.16, 0.14)            // bochechas contraídas
      + 0.006 * g2(ax - 0.13, u[1] + 0.13, 0.08, 0.08)            // abas do nariz
      + 0.004 * g2(ax, u[1] - 0.15, 0.07, 0.12)                    // ponte do nariz
      + 0.005 * Math.exp(-(((((u[0] / 0.33) ** 2 + ((u[1] + 0.5) / 0.125) ** 2) - 1.0) / 0.25) ** 2)) // lábios
      + 0.008 * g2(u[0], u[1] + 0.82, 0.35, 0.12);                // queixo
  };

  const ws = 56, hs = 40;
  const shell = new THREE.SphereGeometry(1, ws, hs);
  const sp = shell.attributes.position, U = [];
  for (let i = 0; i < sp.count; i++) {
    const u = [sp.getX(i), sp.getY(i), sp.getZ(i)]; U.push(u);
    const r = sculptHead(u), off = OFF + relief(u);
    sp.setXYZ(i, r[0] + u[0] * off, r[1] + u[1] * off, r[2] + u[2] * off);
  }
  const inMask = (u) => u[2] > 0.12 && u[1] < 0.55 && u[1] > -0.95 && Math.abs(u[0]) < 0.86 - 0.2 * Math.max(0, -u[1]) && !eyeHole(u) && !mouthHole(u);
  const keep = [], ix = shell.index.array;
  for (let t = 0; t < ix.length; t += 3) if (inMask(U[ix[t]]) && inMask(U[ix[t + 1]]) && inMask(U[ix[t + 2]])) keep.push(ix[t], ix[t + 1], ix[t + 2]);
  shell.setIndex(keep); shell.computeVertexNormals();
  const parts = [[shell, 'Mascara']];

  // Traço vermelho que corre sobre a superfície da máscara.
  const onMask = (ux, uy, extra = 0.0015) => { const d = dirOf(ux, uy); return facePt(ux, uy, OFF + relief([d.x, d.y, d.z]) + extra); };
  // Traço pintado à mão: afina nas pontas, oscila de espessura e treme um pouco.
  const trace = (uv, r = 0.0016, n = 40, o = {}) => {
    const jit = o.jit ?? 0.008, tp = o.taper ?? 0.85, ph = rand() * 9;
    const pts = new THREE.CatmullRomCurve3(uv.map(([a, b]) => onMask(a + (rand() - 0.5) * jit, b + (rand() - 0.5) * jit))).getPoints(n);
    const w = (t) => r * (1 - tp + tp * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.6)) * (1 + 0.2 * Math.sin(t * 17 + ph)) + 0.00005;
    return [sweep(pts, (t) => ellipse(w(t), w(t) * 0.8, 6), { up: new V(0, 0, 1) }), o.mat || 'MascaraVermelho'];
  };

  for (const sx of [1, -1]) {
    const L = sx > 0; // o lado esquerdo e o direito não são idênticos
    // Escuridão dentro do furo do olho + brasa vermelha lá no fundo
    const e = facePt(sx * 0.34, 0.1, 0.006);
    const eye = ellipsoid([0, 0, 0], 0.02, 0.011, 0.004, 14, 10); eye.rotateZ(sx * 0.25); eye.translate(e.x, e.y, e.z);
    parts.push([eye, 'Cabelo']);
    const em = facePt(sx * 0.34 + sx * 0.01, 0.1 + 0.003, 0.0098);
    const ember = ellipsoid([0, 0, 0], L ? 0.011 : 0.0095, 0.0042, 0.0012, 10, 8); ember.rotateZ(sx * 0.25); ember.translate(em.x, em.y, em.z);
    parts.push([ember, 'Brasa']);
    // Contorno vermelho do olho: pálpebra de cima mais grossa que a de baixo
    const eyePt = (k, n) => { const a = k / n * TAU; const ox = Math.cos(a) * 0.165; return [sx * (0.34 + ox), 0.1 + Math.sin(a) * 0.075 + 0.25 * ox]; };
    parts.push(trace(Array.from({ length: 12 }, (_, k) => eyePt(k * 0.5, 12)), 0.0027, 40, { taper: 0.6, jit: 0.004 }));
    parts.push(trace(Array.from({ length: 12 }, (_, k) => eyePt(12 + k * 0.5, 12)), 0.0015, 40, { taper: 0.7, jit: 0.004 }));
    // Sobrancelha: friso principal e um segundo mais curto, um pouco assimétricos
    const dy = L ? 0 : 0.02;
    parts.push(trace([[sx * 0.86, 0.36 + dy], [sx * 0.6, 0.3 + dy], [sx * 0.36, 0.24 + dy], [sx * 0.15, 0.15], [sx * 0.04, 0.08]], 0.0026));
    parts.push(trace([[sx * 0.72, 0.43 + dy], [sx * 0.5, 0.37 + dy], [sx * 0.3, 0.31 + dy]], 0.0013, 24));
    // Espiral sobre a sobrancelha (voltas e tamanho diferentes em cada lado)
    const sp2 = [], turns = L ? 2.4 : 2.0, sr = L ? 0.075 : 0.088;
    for (let k = 0; k <= 40; k++) { const t = k / 40, a = t * turns * TAU + (L ? 0 : 1.2), r = 0.012 + t * sr; sp2.push([sx * (0.36 + Math.cos(a) * r * 1.2), 0.335 + dy + Math.sin(a) * r * 0.75]); }
    parts.push(trace(sp2, 0.0017, 90, { taper: 0.5, jit: 0.002 }));
    // Linha da lágrima, do canto do olho até a bochecha
    parts.push(trace([[sx * 0.34, 0.03], [sx * 0.37, -0.06], [sx * 0.36, -0.16], [sx * 0.33, -0.24]], 0.0016, 24));
    // Rugas do rosnado nas bochechas: três de tamanhos diferentes
    parts.push(trace([[sx * 0.16, -0.17], [sx * 0.3, -0.2], [sx * 0.45, -0.3], [sx * 0.5, -0.45]], 0.0028));
    parts.push(trace([[sx * 0.44, -0.36], [sx * 0.48, -0.55], [sx * 0.42, -0.72], [sx * 0.3, -0.82]], 0.0024));
    parts.push(trace([[sx * 0.62, -0.05], [sx * 0.7, -0.25], [sx * 0.66, -0.45]], 0.0016));
    parts.push(trace([[sx * 0.56, -0.5], [sx * 0.6, -0.62], [sx * 0.52, -0.74]], 0.0013, 20));
    // Narina dilatada
    const nn = facePt(sx * 0.075, -0.17, OFF + 0.014);
    parts.push([ellipsoid([nn.x, nn.y, nn.z], 0.0075, 0.0055, 0.005), 'Mascara']);
    parts.push([ellipsoid([nn.x - sx * 0.002, nn.y - 0.004, nn.z + 0.004], 0.004, 0.0025, 0.003), 'Cabelo']);
  }
  // Frisos na ponte do nariz
  for (const y of [0.2, 0.13, 0.06]) parts.push(trace([[-0.07, y - 0.02], [0, y + 0.01], [0.07, y - 0.02]], 0.0018, 12));
  // Testa: marca vertical, rugas e losango
  parts.push(trace([[0, 0.54], [0.005, 0.44], [0, 0.32]], 0.0034, 20));
  parts.push(trace([[-0.4, 0.5], [-0.2, 0.52], [-0.06, 0.5]], 0.0016, 16));
  parts.push(trace([[0.07, 0.49], [0.22, 0.53], [0.42, 0.5]], 0.0016, 16));
  // Queixo: três riscos de comprimentos diferentes
  parts.push(trace([[-0.16, -0.78], [-0.15, -0.88]], 0.0018, 8));
  parts.push(trace([[0.0, -0.76], [0.01, -0.93]], 0.0022, 8));
  parts.push(trace([[0.15, -0.79], [0.17, -0.86]], 0.0016, 8));
  // Riscos de uso na laca (cinza metálico, quase imperceptíveis)
  for (let k = 0; k < 7; k++) {
    const x = (rand() - 0.5) * 1.2, y = -0.7 + rand() * 1.1, a = rand() * TAU, l = 0.07 + rand() * 0.1;
    parts.push(trace([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8]], 0.0008, 10, { mat: 'Ferro', taper: 0.9, jit: 0.002 }));
  }
  // Contorno dos lábios
  parts.push(trace(Array.from({ length: 25 }, (_, k) => { const a = k / 24 * TAU; const c = Math.cos(a), sn = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.5) * 0.38, -0.5 + sn * 0.13]; }), 0.0026, 80, { taper: 0.4, jit: 0.003 }));

  // Boca: cavidade escura, dentes e presas.
  const mc = facePt(0, -0.5, 0.002);
  parts.push([ellipsoid([mc.x, mc.y, mc.z], 0.04, 0.017, 0.006), 'Cabelo']);
  for (const [row, uy, h] of [[1, -0.425, 0.0075], [-1, -0.575, 0.0065]]) {
    for (let k = -4; k <= 4; k++) {
      if (rand() < 0.1) continue; // dente quebrado ou faltando
      const hh = h * (0.7 + rand() * 0.75);
      const p = facePt(k * 0.062 + (rand() - 0.5) * 0.012, uy, OFF - 0.001);
      const tooth = new THREE.BoxGeometry(0.0066 + rand() * 0.0035, hh, 0.005, 1, 1, 1);
      tooth.rotateZ((rand() - 0.5) * 0.3);
      tooth.rotateY(Math.atan2(p.x, p.z)); tooth.translate(p.x, p.y - row * hh * 0.35, p.z);
      parts.push([tooth, 'Dente']);
    }
  }
  const fang = (ux, uy, down, len) => {
    const p = facePt(ux, uy, OFF);
    const g = new THREE.ConeGeometry(0.0055, len, 10); // ponta para +Y
    if (down) g.rotateX(Math.PI);
    g.rotateX(down ? 0.15 : -0.15);
    g.translate(p.x, p.y + (down ? -len / 2 : len / 2), p.z + 0.001);
    return [g, 'Dente'];
  };
  for (const sx of [1, -1]) { parts.push(fang(sx * 0.3, -0.4, true, 0.042)); parts.push(fang(sx * 0.21, -0.6, false, 0.026)); }

  // Cordão que prende a máscara por trás da cabeça
  const strap = new THREE.TorusGeometry(1, 0.0035, 6, 48); strap.rotateX(Math.PI / 2 - 0.12); strap.scale(0.083, 1, 0.105); strap.translate(0, 0.125, 0.0);
  parts.push([strap, 'Bandagem']);
  attach('Mascara', parts, 'parent');

  // Chifres curtos (cabem sob o kasa), com anel vermelho na base. Nó separado: dá para esconder.
  const horns = [];
  for (const sx of [1, -1]) {
    const b = facePt(sx * 0.55, 0.4, OFF + 0.004);
    const pts = curve([[b.x, b.y, b.z - 0.004], [b.x + sx * 0.03, b.y + 0.012, b.z - 0.004], [b.x + sx * 0.065, b.y + 0.022, b.z - 0.012], [b.x + sx * 0.095, b.y + 0.05, b.z - 0.025]], 24);
    horns.push([sweep(pts, (t) => ellipse(lerp(0.013, 0.0012, Math.pow(t, 0.9)), lerp(0.013, 0.0012, Math.pow(t, 0.9)), 12), { up: new V(0, 0, 1) }), 'Mascara']);
    const ring = new THREE.TorusGeometry(0.0135, 0.0028, 6, 18);
    const T = pts[2].clone().sub(pts[0]).normalize();
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), T));
    ring.translate(pts[1].x, pts[1].y, pts[1].z);
    horns.push([ring, 'MascaraVermelho']);
  }
  attach('Chifres', horns, 'parent');
}

// =====================================================================
// KASA (chapéu de palha), coords do osso Kasa
// =====================================================================
{
  const R = 0.41, H = 0.2;
  const prof = (r) => H * Math.pow(1 - r / R, 1.1);
  const topRings = [];
  for (let i = 0; i <= 16; i++) { const r = R * (1 - i / 16); topRings.push({ y: prof(r), rx: r, rz: r }); }
  const cone = revolve(topRings, {
    seg: 96,
    disp: (th, y, i, n) => { return i === 0 ? 0.006 * Math.sin(th * 37) + 0.004 * Math.sin(th * 11) : 0; },
    ydisp: (th, y, i) => { const r = R * (1 - i / 16); return (0.0025 * Math.abs(Math.sin(th * 60)) + 0.0018 * Math.cos(r * 90)) * (i > 0 && i < 16 ? 1 : 0); },
  });
  // Parte de baixo fechada e quase plana, com uma cavidade que encaixa no topo da cabeça
  // (o chapéu assenta direto na cabeça: sem armação nem faixa interna aparecendo por trás).
  const under = [];
  for (let i = 0; i <= 10; i++) {
    const r = 0.09 * (i / 10);
    under.push({ y: 0.0034 + 0.057 * Math.sqrt(Math.max(0, 1 - (r / 0.09) ** 2)), rx: r * 0.86, rz: r, dz: -0.008 * (1 - i / 10) });
  }
  for (let i = 1; i <= 12; i++) {
    const r = lerp(0.09, R * 0.995, i / 12);
    under.push({ y: 0.012 * (1 - r / R) - 0.006, rx: r, rz: r });
  }
  const coneUnder = revolve(under, { seg: 60 });
  attach('KasaCone', [[cone, 'Palha'], [coneUnder, 'Palha']], 'parent');

  const rim = new THREE.TorusGeometry(R + 0.002, 0.006, 6, 120); rim.rotateX(Math.PI / 2); rim.translate(0, -0.003, 0);
  const fr = [];
  for (let k = 0; k < 120; k++) {
    const th = k / 120 * TAU + rand() * 0.03, L = 0.012 + rand() * 0.028;
    const g = new THREE.CylinderGeometry(0.0006, 0.0018, L, 3);
    g.translate(0, L / 2, 0); g.rotateZ(-Math.PI / 2 - 0.35 - rand() * 0.25); g.rotateY(th - Math.PI / 2 + (rand() - 0.5) * 0.2);
    g.translate(Math.sin(th) * (R - 0.004), -0.004, Math.cos(th) * (R - 0.004));
    fr.push(g);
  }
  attach('KasaBorda', [[rim, 'PalhaFio'], [mergeGeometries(fr), 'Palha']], 'parent');

  const knob = new THREE.ConeGeometry(0.02, 0.03, 12); knob.translate(0, H + 0.008, 0);
  const knobRing = new THREE.TorusGeometry(0.018, 0.004, 6, 16); knobRing.rotateX(Math.PI / 2); knobRing.translate(0, H - 0.006, 0);
  attach('KasaTopo', [[knob, 'PalhaFio'], [knobRing, 'Vermelho']], 'parent');

}

// =====================================================================
// KATANA (coords locais: +Z = cabo, origem na tsuba, fio para cima)
// =====================================================================
{
  const sori = (z) => 0.022 * (1 - Math.pow((z + 0.37) / 0.37, 2)); // curvatura (convexa para cima)
  const path = (z0, z1, n) => Array.from({ length: n }, (_, i) => { const z = lerp(z0, z1, i / (n - 1)); return new V(0, z <= 0 ? sori(z) : 0, z); });
  const at = () => (g) => g; // attach('parent') já desconta o deslocamento do nó

  const saya = sweep(path(-0.725, 0, 40), (t) => ellipse(lerp(0.0125, 0.0145, t), lerp(0.018, 0.022, t), 16));
  const koi = sweep(path(-0.025, 0.001, 3), () => ellipse(0.0155, 0.0235, 16));
  attach('Saya', [[at(-0.35)(saya), 'Laca'], [at(-0.35)(koi), 'Ferro']], 'parent');
  attach('Kojiri', [[at(-0.73)(sweep(path(-0.745, -0.715, 4), (t) => ellipse(0.0135, lerp(0.017, 0.0195, t), 16))), 'Ferro']], 'parent');
  const kuri = ellipsoid([0.016, sori(-0.12), -0.12], 0.007, 0.009, 0.012, 10, 8);
  attach('Kurikata', [[at(-0.12)(kuri), 'Laca']], 'parent');
  const sg = curve([[0.02, sori(-0.12), -0.12], [0.032, -0.03, -0.14], [0.03, -0.1, -0.11], [0.024, -0.1, -0.05], [0.018, -0.045, -0.015], [0.014, 0.0, 0.0]], 40);
  const sgEnd = curve([[0.03, -0.1, -0.11], [0.035, -0.16, -0.12], [0.03, -0.2, -0.115]], 14);
  attach('Sageo', [[at(-0.08)(sweep(sg, () => ellipse(0.0035, 0.0028, 6), { up: new V(1, 0, 0) })), 'Vermelho'],
    [at(-0.08)(sweep(sgEnd, (t) => ellipse(0.003 * (1 - t * 0.5), 0.0025, 6), { up: new V(1, 0, 0) })), 'Vermelho']], 'parent');

  const tsuba = sweep(path(0.0, 0.007, 2), () => ellipse(0.038, 0.043, 32));
  const seppa = [sweep(path(-0.002, 0.0, 2), () => ellipse(0.017, 0.023, 16)), sweep(path(0.007, 0.009, 2), () => ellipse(0.017, 0.023, 16))];
  attach('Tsuba', [[at(0.004)(tsuba), 'Ferro'], ...seppa.map(g => [at(0.004)(g), 'Ouro'])], 'parent');

  const TS = 24;
  const tsW = (t) => 0.0125 * (1 - 0.06 * Math.sin(Math.PI * t)), tsH = (t) => 0.0165 * (1 - 0.06 * Math.sin(Math.PI * t));
  const same = sweep(path(0.02, 0.255, 24), (t) => ellipse(tsW(t) + 0.0003, tsH(t) + 0.0003, 20));
  const ito = sweep(path(0.02, 0.255, 64), (t) => Array.from({ length: TS }, (_, k) => {
    const a = k / TS * TAU, ph = t * 9 * Math.PI;
    const f = Math.max(Math.abs(Math.sin(ph + a)), Math.abs(Math.sin(ph - a)));
    const d = 0.0017 * Math.pow(f, 3) - 0.0005;
    return [Math.cos(a) * (tsW(t) + d), Math.sin(a) * (tsH(t) + d)];
  }));
  const fuchi = sweep(path(0.009, 0.022, 3), () => ellipse(0.0135, 0.0175, 20));
  const kashira = sweep(path(0.252, 0.272, 4), (t) => ellipse(0.0132 * (1 - t * t * 0.3), 0.0172 * (1 - t * t * 0.3), 20));
  const menuki = [ellipsoid([0.0135, 0, 0.12], 0.003, 0.006, 0.016, 8, 6), ellipsoid([-0.0135, 0, 0.15], 0.003, 0.006, 0.016, 8, 6)];
  attach('Tsuka', [[at(0.14)(same), 'Same'], [at(0.14)(ito), 'Ito'], [at(0.14)(fuchi), 'Ferro'], [at(0.14)(kashira), 'Ferro'],
    ...menuki.map(g => [at(0.14)(g), 'Ouro'])], 'parent');

  // Lâmina (fica dentro da saya; aparece ao sacar a Espada)
  const blade = sweep(path(-0.70, -0.002, 50), (t) => {
    const k = smooth(0, 0.07, t);              // kissaki
    const h = 0.03 * lerp(0.86, 1, t) * lerp(0.15, 1, k), th = 0.007 * lerp(0.15, 1, k);
    return [[th / 2, -h / 2], [th * 0.55, h * 0.1], [0, h / 2], [-th * 0.55, h * 0.1], [-th / 2, -h / 2]];
  });
  const habaki = sweep(path(-0.03, -0.001, 3), () => ellipse(0.0055, 0.018, 12));
  attach('Lamina', [[at(-0.35)(blade), 'Aco'], [at(-0.35)(habaki), 'Ouro']], 'parent');
}


// ---------- Monta a malha "Corpo" com pesos por distância aos segmentos dos ossos ----------
function buildSkin() {
  root.updateMatrixWorld(true);
  const wp = (n) => new V().setFromMatrixPosition(B[n].matrixWorld);
  const along = (n, loc) => new V(...loc).applyMatrix4(B[n].matrixWorld);
  const SEG = {
    Hips: [wp('Hips'), wp('Spine')], Spine: [wp('Spine'), wp('Chest')], Chest: [wp('Chest'), wp('Neck')], Neck: [wp('Neck'), wp('Head')],
    Head: [wp('Head'), along('Head', [0, 0.2, 0])],
    UpperLeg_L: [wp('UpperLeg_L'), wp('Shin_L')], Shin_L: [wp('Shin_L'), wp('Foot_L')], Foot_L: [wp('Foot_L'), along('Foot_L', [0, 0, 0.12])],
    UpperLeg_R: [wp('UpperLeg_R'), wp('Shin_R')], Shin_R: [wp('Shin_R'), wp('Foot_R')], Foot_R: [wp('Foot_R'), along('Foot_R', [0, 0, 0.12])],
    UpperArm_L: [wp('UpperArm_L'), wp('Forearm_L')], Forearm_L: [wp('Forearm_L'), wp('Hand_L')], Hand_L: [wp('Hand_L'), along('Hand_L', [0, -0.1, 0])],
    UpperArm_R: [wp('UpperArm_R'), wp('Forearm_R')], Forearm_R: [wp('Forearm_R'), wp('Hand_R')], Hand_R: [wp('Hand_R'), along('Hand_R', [0, -0.1, 0])],
  };
  const d2 = (p, [a, b]) => { const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceToSquared(a.clone().addScaledVector(ab, t)); };
  const byMat = new Map();
  for (const { g, mn, name } of skinParts) {
    const cfg = SKIN[name], P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new V();
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(P, i);
      const ds = cfg.bones.map((b) => d2(p, SEG[b])), dm = Math.min(...ds);
      const ws = ds.map((d) => Math.exp(-(d - dm) / (2 * cfg.sigma * cfg.sigma)));
      const order = ws.map((w, k) => k).sort((a, b) => ws[b] - ws[a]).slice(0, 4), sum = order.reduce((a, k) => a + ws[k], 0);
      order.forEach((k, j) => { si[i * 4 + j] = JOINTS.indexOf(cfg.bones[k]); sw[i * 4 + j] = ws[k] / sum; });
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    if (!byMat.has(mn)) byMat.set(mn, []);
    byMat.get(mn).push(g);
  }
  const names = [...byMat.keys()];
  const merged = mergeGeometries(names.map((n) => mergeGeometries(byMat.get(n), false)), true);
  if (!merged) throw new Error('merge falhou no Corpo');
  const mesh = new THREE.SkinnedMesh(merged, names.map((n) => M[n])); mesh.name = 'Corpo';
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(JOINTS.map((n) => B[n])), new THREE.Matrix4());
}
buildSkin();
// Com a máscara vinda do Blender (montar-andarilho.mjs), as peças procedurais dela são descartadas.
if (process.argv[3] === 'sem-mascara') { N.Mascara.removeFromParent(); N.Chifres.removeFromParent(); }

// ---------- Exportação ----------
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then(r => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); }); }
  readAsDataURL(b) { b.arrayBuffer().then(r => { this.result = 'data:' + (b.type || 'application/octet-stream') + ';base64,' + Buffer.from(r).toString('base64'); this.onloadend?.(); this.onload?.({ target: this }); }); }
};
let tris = 0;
root.traverse(o => { if (o.isMesh && o.geometry.index) tris += o.geometry.index.count / 3; });
new GLTFExporter().parse(root, (res) => {
  fs.writeFileSync(OUT, Buffer.from(res));
  console.log(`ok: ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB, ${tris} triângulos)`);
}, (e) => { console.error(e); process.exit(1); }, { binary: true, trs: true });
