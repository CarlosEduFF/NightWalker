import * as THREE from 'three';
import { TEMPLE } from '../config.js';
import { Q4, V3, clamp, ease, lerp, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { FLAT, heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { INTERACT, player } from '../game/state.js';
import { gainFragment } from '../game/phase.js';
import { SCROLLS, VERSE_SCROLL } from './scrolls.js';
import { interactables } from '../systems/interaction.js';
import { openScroll } from '../ui/reader.js';
import { aviso } from '../ui/overlays.js';

// ---------------------------------------------------------------- templo (詩庫), torii, tōrō e a lápide
// Inspirado no templo do Pohemia: plataforma de pedra, escadaria, seis pilares, portas de papel,
// shoji acesos, paredes caiadas com janela redonda, lanternas vermelhas, dois telhados com beirais curvos.
export const T0 = new V3(TEMPLE.x, FLAT[0].h, TEMPLE.z);
export const PH = 1.05;                                         // altura da plataforma

export function inTempleRect(x, z, m = 0) { const lx = x - T0.x, lz = z - T0.z; return Math.abs(lx) < 10 + m && lz > -7 - m && lz < 8.75 + m; }
export function insideHall(x, z) { const lx = x - T0.x, lz = z - T0.z; return Math.abs(lx) < 7.9 && lz > -5.4 && lz < 4.45; }
// chão caminhável: terreno, plataforma e degraus do templo, mais as superfícies de outros lugares:
// groundLayers: (x, z) => altura ou null (ponte, escada branca, plataforma do portão). Só valem se
//   estiverem abaixo dos pés (y + 0.55): dá para passar por baixo da escada sem subir nela.
// groundOverride.fn: substitui o chão inteiro (a caverna sob o poço).
export const groundLayers = [], groundOverride = { fn: null };
export function groundAt(x, z, y) {
  if (groundOverride.fn) { const o = groundOverride.fn(x, z); if (o !== null) return o; }
  let h = heightAt(x, z);
  const lx = x - T0.x, lz = z - T0.z;
  if (Math.abs(lx) <= 10 && lz >= -7 && lz <= 7) h = Math.max(h, T0.y + PH);
  else if (Math.abs(lx) <= 2.6 && lz > 7 && lz <= 8.75) h = Math.max(h, T0.y + Math.min(5, Math.ceil((8.75 - lz) / 0.35)) * 0.21);
  if (y !== undefined) for (const f of groundLayers) { const s = f(x, z); if (s !== null && s > h && s <= y + 0.55) h = s; }
  return h;
}
// solo sagrado: o monge reza no salão, então nenhuma sombra chega perto do templo
export const SANCTUARY = { x: T0.x, z: T0.z + 2, r: 17 };
export const inSanctuary = (x, z, m = 0) => Math.hypot(x - SANCTUARY.x, z - SANCTUARY.z) < SANCTUARY.r + m;
export function keepOutOfTemple(p) {
  const dx = p.x - SANCTUARY.x, dz = p.z - SANCTUARY.z, d = Math.hypot(dx, dz);
  if (d >= SANCTUARY.r) return;
  const k = SANCTUARY.r / (d || 1);
  p.x = SANCTUARY.x + (d ? dx * k : 0); p.z = SANCTUARY.z + (d ? dz * k : SANCTUARY.r);
}

// ---- texturas
export const texWood = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#18181a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${rand() < .5 ? '0,0,0' : '70,68,66'},${0.2 + rand() * 0.4})`; g.lineWidth = 1 + rand() * 2; const x = rand() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h / 3, x - 6, 2 * h / 3, x + 3, h); g.stroke(); }
}, 1);
export const texPlaster = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, w, h);
  const img = g.getImageData(0, 0, w, h); for (let i = 0; i < img.data.length; i += 4) { const v = (rand() - .5) * 22; img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v; } g.putImageData(img, 0, 0);
  for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(60,58,55,.25)'; g.lineWidth = 1; const x = rand() * w, y = rand() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - .5) * 30, y + rand() * 40); g.stroke(); }
}, 1);
export const shojiDraw = (cols, rows) => (g, w, h) => {
  g.fillStyle = '#e2dfd6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(150,145,135,${rand() * 0.12})`; g.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1); }
  g.strokeStyle = '#16161a'; g.lineWidth = 5;
  const top = h * 0.82;
  for (let i = 0; i <= cols; i++) { const x = (w * i) / cols; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, top); g.stroke(); }
  for (let j = 0; j <= rows; j++) { const y = (top * j) / rows; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#141416'; g.fillRect(0, top, w, h - top);   // koshi-ita (painel de madeira embaixo)
  g.strokeStyle = '#2c2c30'; g.lineWidth = 3; g.strokeRect(6, top + 6, w - 12, h - top - 12);
};
export const texShoji = canvasTex(256, 512, shojiDraw(5, 9));
export const texShojiWide = canvasTex(512, 512, shojiDraw(10, 9));
export const texStone = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#2c2c2f'; g.fillRect(0, 0, w, h);
  const img = g.getImageData(0, 0, w, h); for (let i = 0; i < img.data.length; i += 4) { const v = (rand() - .5) * 30; img.data[i] += v; img.data[i + 1] += v; img.data[i + 2] += v; } g.putImageData(img, 0, 0);
  g.strokeStyle = '#0c0c0d'; g.lineWidth = 3;
  for (let y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 64) % 2 ? 0 : 48; x < w; x += 96) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
}, 1);
export const texTiles = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#121214'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { g.fillStyle = '#26272b'; g.fillRect(x, 0, 5, h); g.fillStyle = '#060607'; g.fillRect(x + 12, 0, 3, h); }
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, y, w, 2); }
});
texTiles.wrapS = texTiles.wrapT = THREE.RepeatWrapping;
export const texFloor = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) { const v = 34 + rand() * 14; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y + 1, w, 30); g.fillStyle = '#111111'; g.fillRect(0, y, w, 1); }
}, 4);
export const kanjiTex = (chars, opts = {}) => canvasTex(256, 256 * chars.length, (g, w, h) => {
  if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, w, h); g.strokeStyle = opts.frame || '#5d6065'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); }
  g.fillStyle = opts.color || '#d6d8da'; g.font = `${opts.size || 180}px 'Shippori Mincho', 'Yu Mincho', 'MS Mincho', serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (opts.glow) { g.shadowColor = opts.glow; g.shadowBlur = 30; }
  [...chars].forEach((c, i) => g.fillText(c, w / 2, 256 * i + 136));
});

export const M_wood = new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.85, color: '#9a9a9a' });
export const M_dark = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.8 });
export const M_plaster = new THREE.MeshStandardMaterial({ map: texPlaster, roughness: 0.95 });
export const M_shoji = new THREE.MeshStandardMaterial({ map: texShoji, emissive: '#ffffff', emissiveMap: texShoji, emissiveIntensity: 0.55, roughness: 0.9 });
export const M_shojiW = new THREE.MeshStandardMaterial({ map: texShojiWide, emissive: '#ffffff', emissiveMap: texShojiWide, emissiveIntensity: 0.45, roughness: 0.9 });
export const M_shojiDim = new THREE.MeshStandardMaterial({ map: texShojiWide, emissive: '#ffffff', emissiveMap: texShojiWide, emissiveIntensity: 0.12, roughness: 0.9 });
export const M_stone = new THREE.MeshStandardMaterial({ map: texStone, roughness: 1, color: '#bbbbbb' });
export const M_tiles = new THREE.MeshStandardMaterial({ map: texTiles, roughness: 0.75, side: THREE.DoubleSide });
export const M_floor = new THREE.MeshStandardMaterial({ map: texFloor, roughness: 0.7 });
export const M_redLamp = new THREE.MeshStandardMaterial({ color: '#8e1418', emissive: '#d3191f', emissiveIntensity: 1.4, roughness: 0.6 });
export const glowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
export const glowSprite = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; };

export const temple = new THREE.Group(); temple.position.copy(T0); scene.add(temple);
export function part(geo, mat, x, y, z, parent = temple, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) { m.castShadow = true; m.receiveShadow = true; } parent.add(m); return m;
}
export const box = (w, h, d, mat, x, y, z, parent) => part(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
// colisores ao longo de uma linha (paredes)
export function wallLine(x0, z0, x1, z1, r = 0.35) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.45));
  for (let i = 0; i <= n; i++) colliders.push({ x: T0.x + lerp(x0, x1, i / n), z: T0.z + lerp(z0, z1, i / n), r, temple: true });
}

// Telhado de quatro águas côncavo, com pontas levantadas (centro x=0, z=0, eixo da cumeeira em x)
export function hipRoof(hw, hd, eaveY, height, upturn, thick = 0.38) {
  const sx = 56, sz = 40, pos = [], uv = [], idx = [];
  const E = Math.min(hw, hd);
  const yAt = (x, z) => {
    const ex = hw - Math.abs(x), ez = hd - Math.abs(z), s = Math.min(1, Math.min(ex, ez) / E);
    return eaveY + height * Math.pow(s, 1.6) + upturn * Math.pow((Math.abs(x) / hw) * (Math.abs(z) / hd), 5);
  };
  for (let j = 0; j <= sz; j++) for (let i = 0; i <= sx; i++) {
    const x = -hw + (2 * hw * i) / sx, z = -hd + (2 * hd * j) / sz;
    pos.push(x, yAt(x, z), z);
    const side = hw - Math.abs(x) < hd - Math.abs(z);
    uv.push((side ? z : x) * 0.55, Math.min(hw - Math.abs(x), hd - Math.abs(z)) * 0.55);
  }
  for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) { const a = j * (sx + 1) + i, b = a + 1, c = a + sx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const grp = new THREE.Group();
  const surf = new THREE.Mesh(g, M_tiles); surf.castShadow = surf.receiveShadow = true; grp.add(surf);
  // fáscia: faixa grossa ao longo de todo o beiral
  const per = [], N = 240;
  for (let k = 0; k <= N; k++) {
    const u = (k / N) * 4, seg = Math.min(3, Math.floor(u)), f = u - seg;
    const P = [[-hw, hd, hw, hd], [hw, hd, hw, -hd], [hw, -hd, -hw, -hd], [-hw, -hd, -hw, hd]][seg];
    const x = lerp(P[0], P[2], f), z = lerp(P[1], P[3], f); per.push([x, yAt(x, z), z]);
  }
  const fp = [], fi = [], fu = [];
  per.forEach(([x, y, z], k) => { fp.push(x, y + 0.02, z, x * 0.985, y - thick, z * 0.985); fu.push(k / 20, 0, k / 20, 1); });
  for (let k = 0; k < N; k++) { const a = k * 2; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi); fg.computeVertexNormals();
  const fascia = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#070708', side: THREE.DoubleSide, roughness: 0.8 })); fascia.castShadow = true; grp.add(fascia);
  // telhas de ponta (nokigawara) ao longo do beiral
  const endsGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10); endsGeo.rotateX(Math.PI / 2);
  const ends = new THREE.InstancedMesh(endsGeo, new THREE.MeshStandardMaterial({ color: '#2c2e31', roughness: 0.6 }), Math.floor(N / 2));
  const m4 = new THREE.Matrix4();
  for (let k = 0; k < Math.floor(N / 2); k++) {
    const [x, y, z] = per[k * 2]; const ang = Math.abs(z) >= hd - 1e-3 ? (z > 0 ? 0 : Math.PI) : (x > 0 ? Math.PI / 2 : -Math.PI / 2);
    m4.compose(new V3(x * 1.004, y - thick * 0.5, z * 1.004), new Q4().setFromAxisAngle(new V3(0, 1, 0), ang), new V3(1, 1, 1)); ends.setMatrixAt(k, m4);
  }
  grp.add(ends);
  grp.userData.top = eaveY + height;
  return grp;
}

{
  // plataforma (kidan) e escadaria
  box(20, PH, 14, M_stone, 0, PH / 2, 0);
  box(20.5, 0.16, 14.5, new THREE.MeshStandardMaterial({ color: '#2d2f33', roughness: 0.9 }), 0, PH - 0.08, 0);
  for (let k = 0; k < 5; k++) { const h = (k + 1) * 0.21; box(5.2, h, 0.35, M_stone, 0, h / 2, 8.75 - (k + 0.5) * 0.35); }
  // piso de madeira do salão e da varanda
  part(new THREE.PlaneGeometry(19.6, 13.6).rotateX(-Math.PI / 2), M_floor, 0, PH + 0.005, 0);
  // paredes
  const H = 5;
  box(16, H, 0.25, M_plaster, 0, PH + H / 2, -5.5);
  for (const s of [-1, 1]) box(0.25, H, 10, M_plaster, s * 8, PH + H / 2, -0.5);
  for (const s of [-1, 1]) {
    // vão externo: parede caiada com janela redonda (marumado)
    box(2.6, H, 0.25, M_plaster, s * 6.7, PH + H / 2, 4.5);
    part(new THREE.TorusGeometry(0.82, 0.08, 8, 40), M_dark, s * 6.7, PH + 2.9, 4.65);
    part(new THREE.CircleGeometry(0.8, 40), s > 0 ? M_shojiW : M_shojiDim, s * 6.7, PH + 2.9, 4.64);
    box(2.6, 0.18, 0.3, M_dark, s * 6.7, PH + 1.5, 4.55);
    // vão lateral: shoji (um aceso, outro apagado, como no original)
    box(3.5, H, 0.12, s > 0 ? M_shojiW : M_shojiDim, s * 3.65, PH + H / 2, 4.5);
  }
  // portas corrediças do vão central + bandeira (ranma) acima
  box(3.8, 1.4, 0.25, M_wood, 0, PH + 4.3, 4.5);
  box(3.8, 0.1, 0.3, M_dark, 0, PH + 0.05, 4.5);
  const doorL = box(1.9, 3.6, 0.08, M_shoji, -0.95, PH + 1.8, 4.66), doorR = box(1.9, 3.6, 0.08, M_shoji, 0.95, PH + 1.8, 4.66);
  temple.userData.doors = [doorL, doorR];
  // pilares (fachada, cantos e salão)
  const colGeo = new THREE.CylinderGeometry(0.26, 0.28, H, 14);
  for (const x of [-8, -5.4, -1.9, 1.9, 5.4, 8]) part(colGeo, M_dark, x, PH + H / 2, 4.62);
  for (const x of [-8, 8]) part(colGeo, M_dark, x, PH + H / 2, -5.5);
  for (const x of [-4.5, 4.5]) part(new THREE.CylinderGeometry(0.22, 0.24, H, 14), M_dark, x, PH + H / 2, -1);
  // friso, viga e mísulas sob o beiral; teto do salão
  box(16.6, 0.35, 0.4, M_dark, 0, PH + 5.17, 4.6);
  box(16.6, 0.35, 0.4, M_dark, 0, PH + 5.17, -5.5);
  for (const s of [-1, 1]) box(0.4, 0.35, 10.5, M_dark, s * 8, PH + 5.17, -0.5);
  for (const x of [-8, -5.4, -1.9, 1.9, 5.4, 8]) box(1.2, 0.3, 0.6, M_wood, x, PH + 4.85, 4.75);
  box(16, 0.1, 10, M_wood, 0, PH + 5.0, -0.5);
  // lanternas vermelhas penduradas (chōchin)
  for (const x of [-3.7, 3.7]) {
    part(new THREE.SphereGeometry(1, 16, 12).scale(0.36, 0.52, 0.36), M_redLamp, x, PH + 3.95, 5.5, temple, false);
    part(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), M_dark, x, PH + 4.5, 5.5); part(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), M_dark, x, PH + 3.42, 5.5);
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), M_dark, x, PH + 4.8, 5.5);
    const gl = glowSprite(new THREE.Color(1.8, 0.15, 0.12), 1.5); gl.position.set(x, PH + 3.95, 5.5); temple.add(gl);
  }
  // telhado inferior, corpo superior, telhado superior, cumeeira e shibi
  const roofLow = hipRoof(10.6, 7.8, 6.1, 2.2, 0.8); roofLow.position.z = -0.5; temple.add(roofLow);
  box(11.6, 1.7, 7.2, M_wood, 0, 7.85, -0.5);
  part(new THREE.PlaneGeometry(10.4, 0.7), M_shojiDim, 0, 7.75, 3.11);
  const roofHigh = hipRoof(8.2, 5.6, 8.65, 3.0, 0.9, 0.34); roofHigh.position.z = -0.5; temple.add(roofHigh);
  box(2 * (8.2 - 5.6) + 0.8, 0.55, 0.55, M_dark, 0, 11.9, -0.5);
  for (const s of [-1, 1]) {
    const sh = box(0.32, 1.0, 0.5, M_dark, s * 3.0, 12.45, -0.5); sh.rotation.z = -s * 0.35;
  }
  // placa (gaku) com o nome do templo
  part(new THREE.PlaneGeometry(0.95, 1.9), new THREE.MeshBasicMaterial({ map: kanjiTex('詩庫', { bg: '#0a0a0b', frame: '#5d6065' }) }), 0, 7.95, 3.13, temple, false);

  // ---- interior: estante de pergaminhos ao fundo
  const COLS = 13, ROWS = 6, cw = 1.0, ch = 0.6, sx0 = -6.5, sy0 = PH + 0.1, sz = -5.05;
  box(13.2, ROWS * ch + 0.2, 0.06, M_dark, 0, sy0 + (ROWS * ch) / 2, sz - 0.3);
  for (let i = 0; i <= COLS; i++) box(0.06, ROWS * ch, 0.62, M_wood, sx0 + i * cw, sy0 + (ROWS * ch) / 2, sz);
  for (let j = 0; j <= ROWS; j++) box(13.06, 0.05, 0.62, M_wood, 0, sy0 + j * ch, sz);
  const capTex = canvasTex(64, 64, (g, w) => { g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, w, w); g.strokeStyle = '#6a665e'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 18, 0, 7); g.stroke(); g.fillStyle = '#3d3a35'; g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill(); });
  const scrollGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.5, 12); scrollGeo.rotateX(Math.PI / 2);
  const capMat = new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.9, emissive: '#ffffff', emissiveMap: capTex, emissiveIntensity: 0.12 });
  const slots = [[-0.3, 0], [0, 0], [0.3, 0], [-0.15, 1], [0.15, 1]];
  // Os pergaminhos de cordão vermelho ficam escondidos entre os outros: um por nicho, cada um numa coluna,
  // nas quatro fileiras ao alcance da mão. É preciso procurar na estante o que tem a senha.
  const cols = Array.from({ length: COLS }, (_, i) => i).sort(() => rand() - 0.5).slice(0, SCROLLS.length);
  const hidden = new Map(cols.map((c, i) => [c * 100 + Math.floor(rand() * 4), i]));   // nicho (coluna*100 + fileira) → pergaminho
  const list = [];
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const n = 2 + Math.floor(rand() * 4), special = hidden.has(i * 100 + j);
    for (let k = 0; k < n; k++) {
      if (special && k === 1) continue;                                     // o lugar do meio é do pergaminho especial
      const [ox, row] = slots[k]; list.push([sx0 + (i + 0.5) * cw + ox + (rand() - .5) * 0.04, sy0 + j * ch + 0.09 + row * 0.125, sz + (rand() - .5) * 0.06]);
    }
  }
  const scrolls = new THREE.InstancedMesh(scrollGeo, [new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 0.9 }), capMat, capMat], list.length);
  const m4 = new THREE.Matrix4();
  list.forEach((p, k) => { m4.makeTranslation(p[0], p[1], p[2]); scrolls.setMatrixAt(k, m4); });
  scrolls.receiveShadow = true;
  temple.add(scrolls);
  const specialGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.52, 14); specialGeo.rotateX(Math.PI / 2);
  const tieGeo = new THREE.TorusGeometry(0.073, 0.013, 6, 16);
  temple.userData.shelfScrolls = [];
  hidden.forEach((idx, key) => {
    const i = Math.floor(key / 100), j = key % 100, x = sx0 + (i + 0.5) * cw, y = sy0 + j * ch + 0.09;
    const mat = new THREE.MeshStandardMaterial({ color: '#d9d5c9', roughness: 0.85, emissive: '#ffffff', emissiveIntensity: 0.05 });
    const mesh = part(specialGeo, mat, x, y, sz + 0.08, temple, false);     // um pouco para fora dos outros
    part(tieGeo, M_redLamp, x, y, sz + 0.25, temple, false);
    const it = { pos: new V3(T0.x + x, T0.y + PH, T0.z - 4.2), r: 0.55, label: 'abrir o pergaminho de cordão vermelho', mesh,
      action: () => { openScroll(idx); if (idx === VERSE_SCROLL && gainFragment(0)) setTimeout(() => aviso('O começo do verso: «A cólera…»', 3500), 2600); } };
    interactables.push(it); temple.userData.shelfScrolls.push(it);
  });
  // luz quente do salão (lanternas de chão, andon)
  for (const x of [-5.6, 5.6]) {
    part(new THREE.BoxGeometry(0.42, 0.8, 0.42), M_shojiW, x, PH + 0.42, -3.6, temple, false);
    const pl = new THREE.PointLight('#fff2e0', 14, 13, 2); pl.position.set(x, PH + 1.4, -3.2); temple.add(pl);
  }
  const plC = new THREE.PointLight('#ffffff', 10, 11, 2); plC.position.set(0, PH + 3.6, -1.5); temple.add(plC);

  // colisões: paredes (vão da porta aberto), estante, pilares internos
  wallLine(-8, 4.5, -2.0, 4.5); wallLine(2.0, 4.5, 8, 4.5);
  wallLine(-8, 4.5, -8, -5.5); wallLine(8, 4.5, 8, -5.5); wallLine(-8, -5.5, 8, -5.5);
  wallLine(-6.5, -4.85, 6.5, -4.85, 0.3);
  for (const x of [-4.5, 4.5]) colliders.push({ x: T0.x + x, z: T0.z - 1, r: 0.35, temple: true });
  for (const x of [-8, -5.4, -1.9, 1.9, 5.4, 8]) colliders.push({ x: T0.x + x, z: T0.z + 4.62, r: 0.35, temple: true });
}

// ---- torii negro no caminho, com shimenawa e shide
export function buildTorii(x, z) {
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); scene.add(g);
  const M = new THREE.MeshStandardMaterial({ color: '#0c0b0b', roughness: 0.8 });
  for (const s of [-1, 1]) {
    part(new THREE.CylinderGeometry(0.24, 0.3, 5.6, 14), M, s * 2.9, 2.8, 0, g);
    part(new THREE.CylinderGeometry(0.4, 0.42, 0.55, 14), M_dark, s * 2.9, 0.27, 0, g);
    colliders.push({ x: x + s * 2.9, z, r: 0.45 });
  }
  box(7.6, 0.32, 0.26, M, 0, 4.7, 0, g);
  box(8.3, 0.3, 0.34, M, 0, 5.5, 0, g);
  const kg = new THREE.BoxGeometry(10.2, 0.36, 0.46, 40, 1, 1), kp = kg.attributes.position;
  for (let i = 0; i < kp.count; i++) { const ax = Math.abs(kp.getX(i)) / 5.1; kp.setY(i, kp.getY(i) + 0.08 * ax * ax + 0.5 * Math.pow(ax, 4)); }
  kg.computeVertexNormals();
  part(kg, M, 0, 5.85, 0, g);
  box(0.26, 0.7, 0.2, M, 0, 5.1, 0, g);
  part(new THREE.PlaneGeometry(0.85, 0.68), new THREE.MeshBasicMaterial({ map: kanjiTex('詩', { bg: '#070707', frame: '#55585d', size: 170 }) }), 0, 5.12, 0.12, g, false);
  const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-2.75, 4.35, 0.22), new V3(0, 3.8, 0.28), new V3(2.75, 4.35, 0.22)]), 40, 0.11, 8);
  part(rope, new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 1 }), 0, 0, 0, g);
  const shideMat = new THREE.MeshStandardMaterial({ color: '#d8d6cf', emissive: '#ffffff', emissiveIntensity: 0.2, side: THREE.DoubleSide });
  for (const sx of [-1.8, -0.6, 0.6, 1.8]) {
    const y = 4.35 - 0.55 * (1 - Math.pow(sx / 2.75, 2));
    for (let k = 0; k < 4; k++) { const p = part(new THREE.PlaneGeometry(0.14, 0.22), shideMat, sx + (k % 2) * 0.08, y - 0.12 - k * 0.2, 0.3, g, false); p.rotation.z = (k % 2 ? 1 : -1) * 0.5; }
  }
}
buildTorii(4 + -104 * 0.15, -104);

// ---- lanternas de pedra (tōrō) com luz vermelha
export function buildToro(x, z) {
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); scene.add(g);
  const S = new THREE.MeshStandardMaterial({ color: '#3a3a3d', roughness: 1 });
  box(0.9, 0.22, 0.9, S, 0, 0.11, 0, g);
  part(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 10), S, 0, 0.7, 0, g);
  box(0.75, 0.18, 0.75, S, 0, 1.25, 0, g);
  box(0.62, 0.55, 0.62, S, 0, 1.6, 0, g);
  for (const [ox, oz, ry] of [[0, 0.315, 0], [0, -0.315, 0], [0.315, 0, Math.PI / 2], [-0.315, 0, Math.PI / 2]]) {
    const w = part(new THREE.PlaneGeometry(0.3, 0.28), M_redLamp, ox, 1.6, oz, g, false); w.rotation.y = ry;
  }
  const roof = part(new THREE.ConeGeometry(0.75, 0.45, 4), S, 0, 2.08, 0, g); roof.rotation.y = Math.PI / 4;
  part(new THREE.SphereGeometry(0.11, 10, 8), S, 0, 2.36, 0, g);
  const gl = glowSprite(new THREE.Color(1.6, 0.15, 0.12), 0.95); gl.position.set(0, 1.6, 0); g.add(gl);
  colliders.push({ x, z, r: 0.55 });
}
for (const z of [-110, -116]) for (const s of [-1, 1]) buildToro(4 + z * 0.15 + s * 3.4, z);


// ---- portas que se abrem quando o andarilho se aproxima
export let doorOpen = 0;
export function updateTemple(dt, t) {
  const lx = player.pos.x - T0.x, lz = player.pos.z - T0.z;
  const near = Math.abs(lx) < 6 && lz > -6 && lz < 13;
  doorOpen = clamp(doorOpen + (near ? dt : -dt) * 1.1, 0, 1);
  const k = ease(doorOpen);
  const [dl, dr] = temple.userData.doors;
  dl.position.x = -0.95 - 1.85 * k; dr.position.x = 0.95 + 1.85 * k;
  // o pergaminho de cordão vermelho à sua frente brilha de leve
  for (const it of temple.userData.shelfScrolls) it.mesh.material.emissiveIntensity = it === INTERACT.current ? 0.5 + 0.2 * Math.sin(t * 6) : 0.05;
}
