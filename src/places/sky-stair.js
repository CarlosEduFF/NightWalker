import * as THREE from 'three';
import { LANTERNS, STAIR } from '../config.js';
import { V3, ease, rand, smooth } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, WORLD, player } from '../game/state.js';
import { prog, saveProg } from '../game/souls.js';
import { phase } from '../game/phase.js';
import { smokeTex, sparks } from '../fx/particles.js';
import { bell } from '../fx/audio.js';
import { aviso, banner, closeUI, fade, openUI } from '../ui/overlays.js';
import { interactables } from '../systems/interaction.js';
import { M_dark, M_wood, box, glowSprite, groundLayers, hipRoof, part, texStone } from './temple.js';

// ---------------------------------------------------------------- o fim da fase: a escada branca e o grande portão
// Quando a floresta fica em paz (game/phase.js), um sino toca, a névoa se abre num círculo e degraus brancos
// se formam um a um, do campo de flores até acima das nuvens. Lá em cima, sobre um chão de nuvens, um portão
// de dois andares (inspirado no Rashōmon histórico de Quioto) com duas faces de oni nas folhas da porta.
const N = STAIR.steps, RISE = STAIR.rise, RUN = STAIR.run, HALF = STAIR.half;
const dir = new V3(STAIR.dx, 0, STAIR.dz).normalize(), side = new V3(dir.z, 0, -dir.x);
export const BASE = new V3(STAIR.x, heightAt(STAIR.x, STAIR.z), STAIR.z);
export const TOP_Y = BASE.y + RISE * N;
const PLAT_R = 15;
export const PLAT = BASE.clone().addScaledVector(dir, RUN * N + PLAT_R - 2).setY(TOP_Y);
export const GATE = PLAT.clone().addScaledVector(dir, 6);
export const CLOUD_Y = BASE.y + 46;
const S = { formed: prog.escada ? N : 0, forming: false, t: 0, gate: prog.fim ? 'aberto' : 'fechado', gt: 0 };
export const STAIRS = S;

// ---- degraus: sólidos (formados) e fantasmas (trechos revelados pelas lanternas acesas)
const stepGeo = new THREE.BoxGeometry(HALF * 2, 0.16, RUN + 0.02);
const stepMat = new THREE.MeshStandardMaterial({ color: '#8c8a85', map: texStone, roughness: 0.9, emissive: '#ffffff', emissiveIntensity: 0.05 });
// para ler a escada de longe: espelho escuro sob cada degrau, quina clara na frente, bordas laterais e pilaretes com brasa
const riserMat = new THREE.MeshStandardMaterial({ color: '#232325', roughness: 1 });
const noseMat = new THREE.MeshStandardMaterial({ color: '#e4e0d6', roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.22 });
const capMat = new THREE.MeshStandardMaterial({ color: '#3a0a0c', emissive: '#ff2a1f', emissiveIntensity: 0.9 });
const POST_EVERY = 15, postSteps = Array.from({ length: Math.floor(N / POST_EVERY) }, (_, k) => k * POST_EVERY + 7).filter((i) => i < N);
const ghostMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const solid = new THREE.InstancedMesh(stepGeo, stepMat, N), ghost = new THREE.InstancedMesh(stepGeo, ghostMat, N);
const risers = new THREE.InstancedMesh(new THREE.BoxGeometry(HALF * 2 - 0.02, RISE, 0.05), riserMat, N);
const noses = new THREE.InstancedMesh(new THREE.BoxGeometry(HALF * 2 + 0.04, 0.04, 0.08), noseMat, N);
const edges = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.24, RUN + 0.02), riserMat, N * 2);
const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 1.0, 0.24), riserMat, postSteps.length * 2);
const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.14, 0.3), capMat, postSteps.length * 2);
const stepPos = (i) => BASE.clone().addScaledVector(dir, RUN * (i + 0.5)).setY(BASE.y + RISE * (i + 1) - 0.08);
{
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(dir.x, dir.z));
  const one = new V3(1, 1, 1), at = (u, v, y) => BASE.clone().addScaledVector(dir, u).addScaledVector(side, v).setY(y);
  for (let i = 0; i < N; i++) {
    m4.compose(stepPos(i), q, one); solid.setMatrixAt(i, m4); ghost.setMatrixAt(i, m4);
    m4.compose(at(RUN * i + 0.03, 0, BASE.y + RISE * (i + 0.5) - 0.08), q, one); risers.setMatrixAt(i, m4);
    m4.compose(at(RUN * i + 0.04, 0, BASE.y + RISE * (i + 1)), q, one); noses.setMatrixAt(i, m4);
    for (const s of [0, 1]) { m4.compose(at(RUN * (i + 0.5), (s ? 1 : -1) * (HALF + 0.04), BASE.y + RISE * (i + 1) - 0.1), q, one); edges.setMatrixAt(i * 2 + s, m4); }
  }
  postSteps.forEach((i, k) => {
    for (const s of [0, 1]) {
      const v = (s ? 1 : -1) * (HALF + 0.2), y = BASE.y + RISE * (i + 1);
      m4.compose(at(RUN * (i + 0.5), v, y + 0.5), q, one); posts.setMatrixAt(k * 2 + s, m4);
      m4.compose(at(RUN * (i + 0.5), v, y + 1.07), q, one); caps.setMatrixAt(k * 2 + s, m4);
    }
  });
  solid.receiveShadow = true;
  for (const m of [solid, ghost, risers, noses, edges, posts, caps]) { m.frustumCulled = false; scene.add(m); }
}
// chão: degraus formados e a plataforma lá em cima
groundLayers.push((x, z) => {
  if (S.formed <= 0) return null;
  const dx = x - BASE.x, dz = z - BASE.z, u = dx * dir.x + dz * dir.z, v = dx * side.x + dz * side.z;
  if (Math.abs(v) < HALF && u >= 0 && u < RUN * N) { const i = Math.floor(u / RUN); return i < S.formed ? BASE.y + RISE * (i + 1) : null; }
  if (S.formed >= N && Math.hypot(x - PLAT.x, z - PLAT.z) < PLAT_R) {
    const gx = (x - GATE.x) * side.x + (z - GATE.z) * side.z, gz = (x - GATE.x) * dir.x + (z - GATE.z) * dir.z;
    return TOP_Y + (Math.abs(gx) < 11 && Math.abs(gz) < 4.5 ? 0.3 : 0);   // base do portão
  }
  return null;
});
// a escada sem corrimão: fora dos degraus, é queda. Na plataforma, uma borda invisível segura o andarilho.
export function constrainSky(p) {
  if (S.formed < N || p.y < TOP_Y - 0.5) return;
  const dx = p.x - PLAT.x, dz = p.z - PLAT.z, d = Math.hypot(dx, dz), u = (p.x - BASE.x) * dir.x + (p.z - BASE.z) * dir.z;
  if (d > PLAT_R - 0.6 && !(u < RUN * N + 1 && Math.abs((p.x - BASE.x) * side.x + (p.z - BASE.z) * side.z) < HALF)) { p.x = PLAT.x + dx / d * (PLAT_R - 0.6); p.z = PLAT.z + dz / d * (PLAT_R - 0.6); }
}

// ---- feixe de luz sobre o pé da escada e o círculo aberto na névoa
const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 7, 160, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
beam.position.copy(BASE).add(new V3(0, 80, 0)); scene.add(beam);

// ---- mar de nuvens (só aparece quando o andarilho sobe)
const cloudTex = canvasTex(512, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let k = 0; k < 420; k++) {
    const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 46, a = 0.04 + Math.random() * 0.1;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(235,236,240,${a})`); gr.addColorStop(1, 'rgba(235,236,240,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
});
cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping; cloudTex.repeat.set(6, 6);
const clouds = [0, 3.5, 7].map((dy, k) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(330, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, color: k === 2 ? '#a9aab0' : '#86878d' }));
  m.position.set(PLAT.x, CLOUD_Y + dy, PLAT.z); m.rotation.y = k * 1.7; m.renderOrder = -1; scene.add(m); return m;
});

// ---- plataforma de pedra branca, nuvens em volta e o portão
const top = new THREE.Group(); top.position.copy(PLAT); top.visible = S.formed >= N; scene.add(top);
const gateU = { eyes: 0, jaw: 0, doors: 0, red: 0 };
const leaves = [];
{
  const white = new THREE.MeshStandardMaterial({ color: '#6f6d68', map: texStone, roughness: 0.95 });
  part(new THREE.CylinderGeometry(PLAT_R, PLAT_R - 1.5, 1.4, 64), white, 0, -0.7, 0, top);
  part(new THREE.TorusGeometry(PLAT_R - 0.15, 0.16, 6, 72).rotateX(Math.PI / 2), M_dark, 0, 0.05, 0, top);         // meio-fio escuro
  for (let k = 0; k < 40; k++) {
    const a = rand() * 6.28, r = PLAT_R - 1 + rand() * 6;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: '#7c7d82', transparent: true, opacity: 0.3, depthWrite: false }));
    s.scale.setScalar(5 + rand() * 6); s.position.set(Math.cos(a) * (r + 3), -3.5 + rand() * 1.5, Math.sin(a) * (r + 3)); top.add(s);
  }
  // o portão (de frente para a escada): base, pilares, dois andares, telhado duplo
  const G = new THREE.Group(); G.position.copy(dir).multiplyScalar(6); G.rotation.y = Math.atan2(-dir.x, -dir.z); top.add(G);
  const M_red = new THREE.MeshStandardMaterial({ color: '#7d1015', roughness: 0.55, emissive: '#2a0204' });
  const pedra = new THREE.MeshStandardMaterial({ color: '#4d4c49', map: texStone, roughness: 1 });
  box(22, 0.3, 9, pedra, 0, 0.15, 0, G);
  box(5.4, 0.04, 11, M_dark, 0, 0.02, 10, G);                                                        // caminho escuro até a escada
  for (let k = 0; k < 2; k++) box(6.4 - k * 0.6, 0.15, 0.6, pedra, 0, 0.075 + k * 0.15, 4.8 - k * 0.3, G);   // degraus da base
  const XS = [-9.6, -5.8, -2.4, 2.4, 5.8, 9.6];
  for (const x of XS) for (const z of [-3, 3]) {
    box(1.15, 0.55, 1.15, pedra, x, 0.3 + 0.27, z, G);                                               // base de pedra
    part(new THREE.CylinderGeometry(0.42, 0.46, 7.0, 14), M_red, x, 0.85 + 3.5, z, G);               // pilar vermelho
    box(0.95, 0.3, 0.95, M_dark, x, 7.45, z, G);                                                     // capitel
  }
  // balcão do andar de cima: grade vermelha em volta
  for (const z of [-3.1, 3.1]) { box(16.8, 0.14, 0.14, M_red, 0, 9.55, z, G); box(16.8, 0.1, 0.1, M_red, 0, 9.15, z, G); for (let x = -8.2; x <= 8.2; x += 1.17) box(0.1, 0.55, 0.1, M_dark, x, 9.3, z, G); }
  for (const x of [-8.4, 8.4]) box(0.14, 0.14, 6.2, M_red, x, 9.55, 0, G);
  // duas lanternas de pedra diante do portão, com brasa vermelha
  for (const s of [-1, 1]) {
    const L = new THREE.Group(); L.position.set(s * 4.6, 0, 7); L.scale.setScalar(1.6); G.add(L);
    box(0.9, 0.22, 0.9, pedra, 0, 0.11, 0, L); part(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 10), pedra, 0, 0.7, 0, L);
    box(0.75, 0.18, 0.75, pedra, 0, 1.25, 0, L); box(0.62, 0.55, 0.62, M_dark, 0, 1.6, 0, L);
    const rf = part(new THREE.ConeGeometry(0.75, 0.45, 4), pedra, 0, 2.08, 0, L); rf.rotation.y = Math.PI / 4;
    const gl = glowSprite(new THREE.Color(2.2, 0.2, 0.14), 1.1); gl.position.set(0, 1.6, 0); L.add(gl);
  }
  for (const z of [-3, 3]) { box(20.4, 0.45, 0.4, M_red, 0, 6.2, z, G); box(20.4, 0.35, 0.35, M_red, 0, 3.0, z, G); }   // nuki vermelhos
  for (const x of XS) box(0.5, 0.5, 7, M_wood, x, 7.6, 0, G);                                                      // mísulas
  const r1 = hipRoof(12.6, 5.6, 8.1, 1.4, 0.9); G.add(r1);
  box(16, 3.0, 5.6, M_wood, 0, 10.4, 0, G);                                                                          // andar de cima
  for (const x of [-6.8, -3.4, 0, 3.4, 6.8]) box(0.3, 3.0, 0.3, M_dark, x, 10.4, 2.85, G);
  part(new THREE.PlaneGeometry(14, 1.2), new THREE.MeshStandardMaterial({ color: '#0d0d0e', emissive: '#ff2a1f', emissiveIntensity: 0.05 }), 0, 10.6, 2.82, G, false);
  const r2 = hipRoof(10.4, 4.6, 12.3, 3.2, 1.1, 0.34); G.add(r2);
  box(2 * (10.4 - 4.6) + 0.8, 0.5, 0.5, M_dark, 0, 15.6, 0, G);
  for (const s of [-1, 1]) { const sh = box(0.32, 1.1, 0.5, M_dark, s * 5.6, 16.2, 0, G); sh.rotation.z = -s * 0.35; }
  // as portas: duas folhas enormes, cada uma com uma face de oni esculpida
  const oni = (mirror) => canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#1a1716'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2b2624'; g.lineWidth = 6; for (let y = 0; y < h; y += 64) g.strokeRect(10, y + 8, w - 20, 56);   // tábuas
    g.fillStyle = '#3a3533'; for (let y = 30; y < h; y += 64) for (const x of [24, w - 24]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }   // cravos
    g.save(); g.translate(w / 2, 175); if (mirror) g.scale(-1, 1);
    g.fillStyle = '#5c5552'; g.strokeStyle = '#0a0909'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(0, 0, 92, 110, 0, 0, 7); g.fill(); g.stroke();                                   // rosto
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 50, -80); g.quadraticCurveTo(s * 95, -150, s * 70, -200); g.quadraticCurveTo(s * 72, -140, s * 28, -95); g.closePath(); g.fill(); g.stroke(); }   // chifres
    g.fillStyle = '#0a0909';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 12, -30); g.lineTo(s * 78, -55); g.lineTo(s * 70, -30); g.closePath(); g.fill(); }   // sobrancelhas
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 40, -12, 20, 12, s * 0.25, 0, 7); g.fill(); }                                  // olhos (vazios)
    g.beginPath(); g.moveTo(-14, 10); g.lineTo(14, 10); g.lineTo(20, 38); g.lineTo(-20, 38); g.closePath(); g.fill();                     // nariz
    g.restore();
  });
  const jawTex = canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#5c5552'; g.strokeStyle = '#0a0909'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(40, 8); g.lineTo(216, 8); g.quadraticCurveTo(210, 110, 128, 120); g.quadraticCurveTo(46, 110, 40, 8); g.fill(); g.stroke();
    g.fillStyle = '#e8e2d6'; for (const x of [70, 186]) { g.beginPath(); g.moveTo(x - 10, 10); g.lineTo(x + 10, 10); g.lineTo(x, 50); g.closePath(); g.fill(); }   // presas
    g.fillStyle = '#0a0909'; g.fillRect(56, 4, 144, 10);
  });
  const mouthMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.15, 0.1), transparent: true, opacity: 0, fog: false });
  const backLight = part(new THREE.PlaneGeometry(4.6, 6.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.35, 0.25), fog: false }), 0, 0.3 + 3.3, -0.35, G, false);
  backLight.visible = false;
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(s * 2.3, 0.3, 0); G.add(hinge);
    const leaf = new THREE.Group(); leaf.position.x = -s * 1.15; hinge.add(leaf);
    part(new THREE.BoxGeometry(2.3, 6.6, 0.22), new THREE.MeshStandardMaterial({ map: oni(s > 0), roughness: 0.8 }), 0, 3.3, 0, leaf);
    const mouth = part(new THREE.PlaneGeometry(1.1, 0.42), mouthMat, 0, 3.45, 0.115, leaf, false);
    const jawPivot = new THREE.Group(); jawPivot.position.set(0, 3.72, 0.12); leaf.add(jawPivot);
    part(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshStandardMaterial({ map: jawTex, transparent: true, roughness: 0.8 }), 0, -0.35, 0.01, jawPivot, false);
    const eyes = [-1, 1].map((e) => { const sp = glowSprite(new THREE.Color(4, 0.25, 0.18), 0.55); sp.position.set(e * 0.36, 4.5, 0.2); sp.material.opacity = 0; sp.material.fog = false; leaf.add(sp); return sp; });
    leaves.push({ hinge, s, jawPivot, mouth, eyes });
  }
  gateU.backLight = backLight; gateU.mouthMat = mouthMat;
  const redLight = new THREE.PointLight('#ff3020', 0, 30, 2); redLight.position.set(0, 4, -2); G.add(redLight); gateU.light = redLight;
  // colisões do portão: pilares e a parede das folhas fechadas (o vão abre quando as portas abrem)
  const gx = (x, z) => G.localToWorld(new V3(x, 0, z));
  top.updateMatrixWorld(true);
  S.cols = [];
  for (const x of XS) for (const z of [-3, 3]) { const p = gx(x, z); S.cols.push({ x: p.x, z: p.z, r: 0.6 }); }
  for (const s of [-1, 1]) { const p = gx(s * 4.6, 7); S.cols.push({ x: p.x, z: p.z, r: 0.85 }); }   // lanternas
  for (let x = -9.6; x <= 9.6; x += 0.6) if (Math.abs(x) > 2.3) { const p = gx(x, 0); S.cols.push({ x: p.x, z: p.z, r: 0.35 }); }
  S.doorCols = []; for (let x = -2.2; x <= 2.2; x += 0.55) { const p = gx(x, 0); S.doorCols.push({ x: p.x, z: p.z, r: 0.35 }); }
}
const gateFront = GATE.clone().addScaledVector(dir, -2.2);
interactables.push({ pos: gateFront.clone().setY(TOP_Y), r: 2.4, label: 'tocar o portão', get disabled() { return S.gate !== 'fechado' || S.formed < N; }, action: () => openGate() });
// colisões do portão só valem lá em cima (main.js chama isto com a posição do andarilho)
export function gateColliders() {
  if (S.formed < N || player.pos.y < TOP_Y - 1) return null;
  return S.gate === 'aberto' ? S.cols : S.cols.concat(S.doorCols);
}

function openGate() {
  if (S.gate !== 'fechado') return;
  S.gate = 'abrindo'; S.gt = 0; bell(130, 7, 0.28);
  aviso('As faces do portão abrem os olhos…', 2500);
}

// ---- tela do capítulo II
const capEl = document.getElementById('capitulo');
document.getElementById('capVoltar').addEventListener('click', async () => {
  closeUI(); await fade('#000', 500);
  player.pos.copy(BASE).addScaledVector(dir, -4); player.yaw = Math.atan2(-dir.x, -dir.z); player.vel = 0; player.air = false;
  await fade(null, 900);
});
document.getElementById('capFicar').addEventListener('click', () => closeUI());

export function updateSky(dt, t) {
  const ph = phase();
  // a escada se forma (uma vez); depois fica salva
  if (ph.open && S.formed < N && !S.forming && !prog.escada) {
    S.forming = true; S.t = 0; bell(160, 8, 0.3);
    banner('O CÉU SE ABRIU', 'uma escada branca desce sobre o campo de flores, ao sul da clareira', 6000);
  } else if (prog.escada && S.formed < N) S.formed = N;
  if (S.forming) {
    S.t += dt;
    const nf = Math.min(N, Math.floor(N * ease(Math.min(1, S.t / 9))));
    if (nf > S.formed) { sparks.emit(stepPos(nf - 1), 6, 2, 1, 0.5); S.formed = nf; }
    FX.shake = Math.max(FX.shake, 0.02);
    if (S.formed >= N) { S.forming = false; prog.escada = true; saveProg(); aviso('A escada está pronta. Suba.', 3500); }
  }
  solid.count = risers.count = noses.count = S.formed; edges.count = S.formed * 2;
  posts.count = caps.count = postSteps.filter((i) => i < S.formed).length * 2;
  // trechos fantasmas: um quarto da escada por lanterna acesa
  const lit = ph.lit, show = S.formed >= N ? 0 : Math.floor((N * lit) / LANTERNS.length);
  ghost.count = show; ghostMat.opacity = 0.05 + 0.03 * Math.sin(t * 1.5);
  top.visible = S.formed >= N;
  beam.material.opacity = (ph.open || prog.escada) && !prog.fim ? (0.022 + 0.008 * Math.sin(t * 0.8)) * smooth(3, 12, Math.hypot(player.pos.x - BASE.x, player.pos.z - BASE.z)) : 0;   // some quando você entra nele
  // altitude: névoa some, nuvens aparecem, céu clareia (main.js usa WORLD.sky)
  const above = player.pos.y - heightAt(player.pos.x, player.pos.z);
  WORLD.sky = WORLD.cave ? 0 : smooth(10, 42, above);
  clouds.forEach((c, k) => { c.material.opacity = smooth(5, 30, above) * (0.55 - k * 0.12); c.position.x = PLAT.x + Math.sin(t * 0.01 + k) * 6; });
  // os olhos das faces acendem conforme você se aproxima; a sequência de abertura
  const dGate = Math.hypot(player.pos.x - GATE.x, player.pos.z - GATE.z);
  let eyes = top.visible ? smooth(40, 8, dGate) * 0.6 : 0;
  if (S.gate === 'abrindo') {
    S.gt += dt; const g = S.gt;
    eyes = 1; gateU.jaw = smooth(1.2, 2.4, g); gateU.doors = smooth(2.6, 6, g); gateU.red = smooth(2.4, 5, g);
    if (g > 1.2 && g - dt <= 1.2) FX.shake = 0.3;
    if (g > 2.6 && g - dt <= 2.6) { FX.shake = 0.45; bell(98, 8, 0.3); }
    if (g > 6.2 && g - dt <= 6.2) finish();
  } else if (S.gate === 'aberto') { eyes = 1; gateU.jaw = 1; gateU.doors = 1; gateU.red = 1; }
  for (const l of leaves) {
    l.hinge.rotation.y = -l.s * 1.75 * ease(gateU.doors);   // abrem para dentro
    l.jawPivot.rotation.x = -0.75 * gateU.jaw;   // a boca se abre para fora
    l.eyes.forEach((e) => { e.material.opacity = eyes * (0.8 + 0.2 * Math.sin(t * 6)); e.scale.setScalar(0.45 + 0.25 * eyes); });
  }
  gateU.mouthMat.opacity = gateU.jaw;
  gateU.backLight.visible = gateU.red > 0.01;
  gateU.light.intensity = 40 * gateU.red;
}
async function finish() {
  await fade('#fff', 1400);
  S.gate = 'aberto'; prog.fim = true; saveProg();
  openUI('capitulo'); capEl.classList.add('on');
  await fade(null, 1600);
}
