import * as THREE from 'three';
import { OCEAN } from '../config.js';
import { V3, ease, fbm, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { FX, GAME, WORLD, player } from '../game/state.js';
import { prog, saveProg } from '../game/souls.js';
import { smokeTex } from '../fx/particles.js';
import { aviso, banner, closeUI, fade } from '../ui/overlays.js';
import { interactables } from '../systems/interaction.js';
import { cam } from '../render/camera-rig.js';
import { GATE, TOP_Y } from './sky-stair.js';
import { M_dark, groundOverride, texStone } from './temple.js';

// ---------------------------------------------------------------- Capítulo II: o mar invertido (protótipo)
// Do outro lado do portão, o andarilho cai num oceano de ponta-cabeça: a superfície da água é o chão e o fundo do
// mar fica pendurado lá em cima, sobre a cabeça. B (○ no controle) vira o mar: a câmera gira e o andarilho passa a
// andar no fundo, com a superfície no alto; virar de novo o devolve à superfície. As bolhas sempre sobem para a
// superfície, então de ponta-cabeça elas caem. O mar inteiro é um grupo (pivot) que gira 180° em X; a física do
// andarilho continua a mesma (o chão é sempre "embaixo"). Ideias da fase em docs/fase2.md.
const { x: CX, z: CZ, y: OY, H, R } = OCEAN;
const FLIP_T = 1.4;
export const OC = { inv: true, flipT: -1, swapped: false };
const pivot = new THREE.Group(); pivot.position.set(CX, OY + H / 2, CZ); pivot.rotation.x = Math.PI; pivot.visible = false; scene.add(pivot);

// relevo do fundo (coordenadas locais do mar)
const hb = (x, z) => (fbm(x * 0.04 + 7, z * 0.04) - 0.45) * 7 + Math.max(0, fbm(x * 0.012, z * 0.012 + 3) - 0.55) * 30;

// ---- superfície vista por baixo: luz trêmula (cáusticas) que serve de chão
const caustic = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6d7a80'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(235,245,250,.55)';
  for (let k = 0; k < 70; k++) { g.lineWidth = 1 + Math.random() * 2.5; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let i = 0; i < 5; i++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.quadraticCurveTo(x + 20, y - 20, x, y); } g.stroke(); }
});
caustic.wrapS = caustic.wrapT = THREE.RepeatWrapping; caustic.repeat.set(14, 14);
const caustic2 = caustic.clone(); caustic2.needsUpdate = true; caustic2.repeat.set(9, 9);
const SIZE = R * 2.6;
const surf = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: caustic, side: THREE.DoubleSide }));
surf.position.y = H / 2; pivot.add(surf);
const surf2 = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: caustic2, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
surf2.position.y = H / 2 - 0.02; pivot.add(surf2);

// ---- fundo do mar: areia e rocha, pedras, arcos e algas
{
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, 130, 130).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hb(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const bed = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#57554f', map: texStone, roughness: 1 }));
  bed.position.y = -H / 2; bed.receiveShadow = true; pivot.add(bed);
  const rockGeo = new THREE.IcosahedronGeometry(1, 1), rockMat = new THREE.MeshStandardMaterial({ color: '#3b3a37', roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 70), m4 = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.28, r = 6 + rand() * (R - 8), x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.6 + rand() * 2.4;
    m4.compose(new V3(x, -H / 2 + hb(x, z) + s * 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand() * 6, rand())), new V3(s, s * (0.6 + rand() * 0.8), s));
    rocks.setMatrixAt(i, m4);
  }
  pivot.add(rocks);
  // arcos de rocha: no mar de ponta-cabeça viram pontes penduradas
  for (let k = 0; k < 5; k++) {
    const a = rand() * 6.28, r = 20 + rand() * 40, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(5 + rand() * 3, 1.1, 6, 18, Math.PI), rockMat);
    arc.position.set(x, -H / 2 + hb(x, z) - 0.5, z); arc.rotation.y = rand() * 6.28; pivot.add(arc);
  }
}
const kelpMat = new THREE.MeshStandardMaterial({ color: '#2c302c', roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
const kelpGeo = new THREE.PlaneGeometry(0.5, 1, 1, 6).translate(0, 0.5, 0);
const kelps = Array.from({ length: 90 }, () => {
  const a = rand() * 6.28, r = 4 + rand() * (R - 6), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 5 + rand() * 14;
  const m = new THREE.Mesh(kelpGeo, kelpMat); m.scale.set(1, h, 1); m.position.set(x, -H / 2 + hb(x, z) - 0.2, z); m.rotation.y = rand() * 6.28;
  m.userData.ph = rand() * 6.28; pivot.add(m); return m;
});

// ---- raios de luz que descem da superfície
const rayMat = new THREE.MeshBasicMaterial({ color: '#dfe8ec', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
for (let k = 0; k < 14; k++) {
  const a = rand() * 6.28, r = rand() * R * 0.8, ray = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 3.5, H, 12, 1, true), rayMat);
  ray.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); ray.rotation.z = (rand() - 0.5) * 0.3; pivot.add(ray);
}

// ---- bolhas (sempre para a superfície, em coordenadas do mar) e cardumes de sombra
const BN = 420, bpos = new Float32Array(BN * 3), bsp = new Float32Array(BN);
for (let i = 0; i < BN; i++) { bpos[i * 3] = (rand() - 0.5) * R * 1.6; bpos[i * 3 + 1] = (rand() - 0.5) * H; bpos[i * 3 + 2] = (rand() - 0.5) * R * 1.6; bsp[i] = 0.6 + rand() * 1.6; }
const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({ map: smokeTex, color: '#e8f0f2', size: 0.18, transparent: true, opacity: 0.7, depthWrite: false }));
bubbles.frustumCulled = false; pivot.add(bubbles);
const fishMat = new THREE.MeshBasicMaterial({ color: '#070809' });
const fishes = Array.from({ length: 16 }, () => {
  const f = new THREE.Group(); pivot.add(f);
  f.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.35, 0.22, 1), fishMat));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 4).rotateX(-Math.PI / 2), fishMat); tail.position.z = -1.1; f.add(tail);
  const s = 0.6 + rand() * 1.8; f.scale.setScalar(s);
  return { f, r: 8 + rand() * (R - 15), y: (rand() - 0.5) * H * 0.6, w: (0.05 + rand() * 0.12) * (rand() < 0.5 ? -1 : 1), a: rand() * 6.28 };
});

// ---- torii vermelho na superfície: o caminho de volta ao portão
const torii = new THREE.Group(); torii.position.set(0, H / 2, 12); torii.rotation.x = Math.PI; pivot.add(torii);   // em pé sobre a superfície (de ponta-cabeça)
{
  const red = new THREE.MeshStandardMaterial({ color: '#7d1015', emissive: '#2a0204', roughness: 0.6 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 10), red); p.position.set(s * 2, 2.2, 0); torii.add(p); }
  const k = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 0.4), red); k.position.y = 4.5; torii.add(k);
  const n = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 0.3), M_dark); n.position.y = 3.7; torii.add(n);
}
const toriiIt = { pos: new V3(), r: 2.2, label: 'voltar ao portão', get disabled() { return !WORLD.ocean || !OC.inv; }, action: () => exitOcean() };
interactables.push(toriiIt);

// ---- chão: na superfície é plano; no fundo segue o relevo
const oceanGround = (x, z) => (OC.inv ? OY : OY + hb(x - CX, z - CZ));
let prevGround = null;   // o chão da caverna (well.js) volta ao sair do mar

// ---- entrar, sair e virar
let busy = false;
export async function enterOcean() {
  if (busy) return; busy = true;
  await fade('#000', 700);
  if (groundOverride.fn !== oceanGround) { prevGround = groundOverride.fn; groundOverride.fn = oceanGround; }
  WORLD.ocean = true; pivot.visible = true; OC.inv = true; pivot.rotation.x = Math.PI; OC.flipT = -1; WORLD.roll = 0;
  player.pos.set(CX, OY, CZ + 4); player.vel = 0; player.vy = 0; player.air = false; player.yaw = Math.PI;
  cam.yaw = cam.dYaw = player.yaw + Math.PI;
  if (!prog.fase2) { prog.fase2 = true; saveProg(); }
  await fade(null, 1400);
  banner('CAPÍTULO II', '逆さの海 · o mar invertido', 4500);
  setTimeout(() => aviso('A superfície é o chão. B (○) vira o mar.', 4500), 2500);
  busy = false;
}
export async function exitOcean() {
  if (busy) return; busy = true;
  await fade('#000', 700);
  WORLD.ocean = false; pivot.visible = false; WORLD.roll = 0; groundOverride.fn = prevGround;
  player.pos.set(GATE.x, TOP_Y, GATE.z - 8); player.vel = 0; player.vy = 0; player.air = false; player.yaw = 0;
  await fade(null, 900);
  busy = false;
}
export function flipOcean() {
  if (!WORLD.ocean || OC.flipT >= 0 || GAME.dead || busy) return;
  OC.flipT = 0; OC.swapped = false;
}
function swap() {
  OC.inv = !OC.inv; pivot.rotation.x = OC.inv ? Math.PI : 0;
  // girar o mar 180° em X espelha o z: o andarilho e a câmera vão junto
  player.pos.z = 2 * CZ - player.pos.z; player.pos.y = oceanGround(player.pos.x, player.pos.z); player.vy = 0; player.air = false;
  player.yaw = Math.PI - player.yaw; cam.yaw = Math.PI - cam.yaw; cam.dYaw = Math.PI - cam.dYaw;
  FX.shake = Math.max(FX.shake, 0.2);
}

export function updateOcean(dt, t) {
  document.getElementById('capSeguir').hidden = !prog.fim;
  if (!WORLD.ocean) return;
  // a virada: a câmera dá uma volta inteira; na metade (de cabeça para baixo) o mar troca de lado
  if (OC.flipT >= 0) {
    OC.flipT += dt; const u = Math.min(1, OC.flipT / FLIP_T);
    WORLD.roll = Math.PI * 2 * ease(u);
    if (!OC.swapped && u >= 0.5) { OC.swapped = true; swap(); }
    if (u >= 1) { OC.flipT = -1; WORLD.roll = 0; aviso(OC.inv ? 'De ponta-cabeça, sob a superfície' : 'No fundo do mar', 1800); }
  }
  // borda: a correnteza devolve para dentro
  const dx = player.pos.x - CX, dz = player.pos.z - CZ, d = Math.hypot(dx, dz);
  if (d > R - 3) { player.pos.x = CX + dx / d * (R - 3); player.pos.z = CZ + dz / d * (R - 3); }
  caustic.offset.set(t * 0.012, t * 0.007); caustic2.offset.set(-t * 0.009, t * 0.011);
  for (let i = 0; i < BN; i++) { let y = bpos[i * 3 + 1] + bsp[i] * dt; if (y > H / 2) y = -H / 2; bpos[i * 3 + 1] = y; bpos[i * 3] += Math.sin(t * 2 + i) * 0.004; }
  bgeo.attributes.position.needsUpdate = true;
  for (const k of kelps) k.rotation.z = Math.sin(t * 0.8 + k.userData.ph) * 0.12;
  for (const f of fishes) { f.a += f.w * dt; f.f.position.set(Math.cos(f.a) * f.r, f.y + Math.sin(t * 0.5 + f.r) * 1.5, Math.sin(f.a) * f.r); f.f.rotation.y = -f.a + (f.w > 0 ? 0 : Math.PI); }
  toriiIt.pos.copy(torii.getWorldPosition(new V3())).setY(OY);
}

// tela do Capítulo II (sky-stair.js): seguir para o mar
document.getElementById('capSeguir').addEventListener('click', () => { closeUI(); enterOcean(); });
