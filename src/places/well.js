import * as THREE from 'three';
import { WELL } from '../config.js';
import { V3, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { WORLD, player } from '../game/state.js';
import { gainFragment } from '../game/phase.js';
import { aviso, banner, fade } from '../ui/overlays.js';
import { openScroll } from '../ui/reader.js';
import { interactables } from '../systems/interaction.js';
import { FRAGMENT_SCROLLS } from './scrolls.js';
import { M_dark, M_redLamp, M_wood, box, glowSprite, groundOverride, part, texStone } from './temple.js';
import { prog } from '../game/souls.js';

// ---------------------------------------------------------------- o poço velho e a caverna embaixo dele
// Descer pelo poço leva a uma caverna 40 m abaixo: um salão, um túnel sinuoso e a câmara onde está
// o segundo pedaço do verso. As sombras não descem até lá. A corda leva de volta.
const WY = heightAt(WELL.x, WELL.z);
export const CAVE_Y = WY - 40;
// ---- o poço
{
  const g = new THREE.Group(); g.position.set(WELL.x, WY, WELL.z); scene.add(g);
  const S = new THREE.MeshStandardMaterial({ color: '#4a4a4c', roughness: 1, map: texStone });
  part(new THREE.CylinderGeometry(1.15, 1.25, 0.9, 20, 1, true), S, 0, 0.45, 0, g);
  part(new THREE.CylinderGeometry(0.95, 0.95, 0.9, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#1a1a1b', side: THREE.BackSide, roughness: 1 }), 0, 0.45, 0, g);
  part(new THREE.TorusGeometry(1.06, 0.13, 6, 24).rotateX(Math.PI / 2), S, 0, 0.9, 0, g);
  part(new THREE.CircleGeometry(0.95, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000' }), 0, 0.2, 0, g, false);
  for (const s of [-1, 1]) box(0.14, 2.4, 0.14, M_wood, s * 1.05, 1.2, 0, g);
  box(2.5, 0.12, 0.16, M_wood, 0, 2.35, 0, g);
  const roof = part(new THREE.ConeGeometry(1.7, 0.7, 4), M_dark, 0, 2.75, 0, g); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.65);
  part(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 4), new THREE.MeshStandardMaterial({ color: '#555' }), 0.2, 1.5, 0, g);
  box(0.24, 0.22, 0.24, M_wood, 0.2, 0.65, 0, g);                       // balde
  colliders.push({ x: WELL.x, z: WELL.z, r: 1.3 });
  interactables.push({ pos: new V3(WELL.x + 1.7, WY, WELL.z), r: 1.6, label: 'descer pelo poço', action: () => enterCave() });
}

// ---- a caverna: salão A (sob o poço) → túnel → câmara C (o fragmento)
const P = [[0, 0], [7, 4], [13, -1], [20, 3]].map(([x, z]) => new V3(WELL.x + x, CAVE_Y, WELL.z + z));
const SHAPES = [{ c: P[0], r: 4.6 }, { c: P[3], r: 5.8 }];      // salões (círculos) + túnel (cápsulas entre os pontos)
const TUN = 2.1;
function nearestOnSeg(p, a, b) { const ab = b.clone().sub(a).setY(0), t = Math.max(0, Math.min(1, p.clone().sub(a).setY(0).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t); }
// mantém o andarilho dentro da caverna (chamado por main.js depois de mover)
export function constrainCave(p) {
  let best = null, bestDepth = -1e9;
  const test = (c, r) => { const d = Math.hypot(p.x - c.x, p.z - c.z), depth = r - 0.35 - d; if (depth > bestDepth) { bestDepth = depth; best = { c, r: r - 0.35, d }; } };
  SHAPES.forEach((s) => test(s.c, s.r));
  for (let i = 0; i < P.length - 1; i++) test(nearestOnSeg(p, P[i], P[i + 1]), TUN);
  if (bestDepth >= 0 || !best) return;
  const k = best.r / (best.d || 1); p.x = best.c.x + (p.x - best.c.x) * k; p.z = best.c.z + (p.z - best.c.z) * k;
}
// a câmera também fica do lado de dentro
export const caveCeil = () => CAVE_Y + 3.1;
{
  const rock = new THREE.MeshStandardMaterial({ color: '#77777b', roughness: 1, map: texStone, side: THREE.BackSide });
  const bumpy = (geo) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i), k = 1 + (rand() - 0.5) * 0.12; p.setXYZ(i, v.x * k, v.y * k, v.z * k); } geo.computeVertexNormals(); return geo; };
  for (const s of SHAPES) { const m = new THREE.Mesh(bumpy(new THREE.SphereGeometry(s.r + 0.4, 28, 16)), rock); m.scale.y = 0.75; m.position.set(s.c.x, CAVE_Y + 0.4, s.c.z); scene.add(m); }
  const curve = new THREE.CatmullRomCurve3(P.map((q) => q.clone().setY(CAVE_Y + 1.0)));
  scene.add(new THREE.Mesh(bumpy(new THREE.TubeGeometry(curve, 60, TUN + 0.5, 12)), rock));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5d5d60', roughness: 1, map: texStone }));
  floor.position.set(WELL.x + 10, CAVE_Y, WELL.z + 1); scene.add(floor);
  // luz que cai do poço
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  shaft.position.set(WELL.x, CAVE_Y + 3, WELL.z); scene.add(shaft);
  const shaftLight = new THREE.PointLight('#e8ecf4', 10, 16, 1.6); shaftLight.position.set(WELL.x, CAVE_Y + 3.4, WELL.z); scene.add(shaftLight);
  const midLight = new THREE.PointLight('#cfd6e6', 4, 12, 1.6); midLight.position.set(P[1].x, CAVE_Y + 2.2, P[1].z); scene.add(midLight);
  // a corda de volta
  part(new THREE.CylinderGeometry(0.025, 0.025, 4, 5), new THREE.MeshStandardMaterial({ color: '#6d665c', roughness: 1 }), WELL.x + 0.3, CAVE_Y + 2, WELL.z, scene, false);
  interactables.push({ pos: new V3(WELL.x + 0.3, CAVE_Y, WELL.z), r: 1.6, label: 'subir pela corda', action: () => exitCave() });
  // cogumelos brancos ao longo das paredes
  for (let k = 0; k < 26; k++) {
    const i = Math.floor(rand() * (P.length - 1)), f = rand(), c = P[i].clone().lerp(P[i + 1], f), a = rand() * 6.28;
    const s = glowSprite(new THREE.Color(1.4, 1.45, 1.6), 0.25 + rand() * 0.3); s.position.set(c.x + Math.cos(a) * (TUN - 0.2), CAVE_Y + 0.15 + rand() * 0.5, c.z + Math.sin(a) * (TUN - 0.2)); scene.add(s);
  }
  // câmara C: altarzinho de pedra com o fragmento, velas
  const C = P[3];
  box(1.2, 0.8, 0.7, new THREE.MeshStandardMaterial({ color: '#4a4a4c', roughness: 1, map: texStone }), C.x + 3, CAVE_Y + 0.4, C.z, scene);
  for (const dz of [-0.45, 0.45]) { const fl = glowSprite(new THREE.Color(1.8, 1.5, 1.1), 0.5); fl.position.set(C.x + 3, CAVE_Y + 1.05, C.z + dz); scene.add(fl); }
  const light = new THREE.PointLight('#ffe6c8', 9, 14, 2); light.position.set(C.x + 2, CAVE_Y + 2, C.z); scene.add(light);
  const scrollM = new THREE.MeshStandardMaterial({ color: '#e8e4da', emissive: '#ffffff', emissiveIntensity: 0.4 });
  const sc = part(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 10).rotateX(Math.PI / 2), scrollM, C.x + 3, CAVE_Y + 0.86, C.z, scene, false);
  const tie = part(new THREE.TorusGeometry(0.066, 0.012, 6, 14), M_redLamp, C.x + 3, CAVE_Y + 0.86, C.z, scene, false);
  sc.visible = tie.visible = !prog.frag[1];
  interactables.push({ pos: new V3(C.x + 2.2, CAVE_Y, C.z), r: 1.5, label: 'pegar o fragmento', action: () => {
    if (gainFragment(1)) { sc.visible = tie.visible = false; setTimeout(() => banner('SEGUNDO PEDAÇO', '«…me dominou…»', 4200), 2400); }
    openScroll(FRAGMENT_SCROLLS[1]);
  } });
}

groundOverride.fn = () => (WORLD.cave ? CAVE_Y : null);      // na caverna o chão é sempre o piso dela
let busy = false;
export async function enterCave() {
  if (busy) return; busy = true;
  await fade('#000', 600);
  WORLD.cave = true;
  player.pos.set(P[0].x + 1.6, CAVE_Y, P[0].z + 0.6); player.vel = 0; player.vy = 0; player.air = false; player.yaw = Math.atan2(P[1].x - P[0].x, P[1].z - P[0].z);
  await fade(null, 700);
  if (!prog.frag[1]) aviso('Água pinga em algum lugar à frente…', 3000);
  busy = false;
}
export async function exitCave() {
  if (busy) return; busy = true;
  await fade('#000', 600);
  WORLD.cave = false;
  player.pos.set(WELL.x + 2, WY, WELL.z); player.vel = 0; player.vy = 0; player.air = false;
  await fade(null, 700);
  busy = false;
}
export { P as CAVE_PATH };
