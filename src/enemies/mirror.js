import * as THREE from 'three';
import { V3, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, SPAWN, WORLD, player, spawnsHere } from '../game/state.js';
import { B, hero } from '../player/character.js';
import { ATK, TE, TW } from '../player/combat.js';
import { inSweep } from '../player/skills.js';
import { eyeTex, smokeBurst, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { ALMAS, atkMult, prog } from '../game/souls.js';
import { bladeHits, killReward } from './shadows.js';
import { inSanctuary, keepOutOfTemple } from '../places/temple.js';

// ---------------------------------------------------------------- sombra-espelho
// Uma silhueta negra do próprio andarilho. Repete cada movimento seu com DELAY segundos de atraso:
// se você golpeia, ela golpeia logo depois. Golpeie e saia da frente (ou apare). Guarda o bambuzal.
const DELAY = 0.45, HP = 4;
export const MIRROR = { state: 'off', hp: HP, pos: new V3(), t: 0, inv: 0, cool: 0, flash: 0, wasStrike: false };
let clone = null, nodes = null, names = null, mat = null;
const hist = [];   // instantâneos da pose do andarilho: { t, data, strike }
function build() {
  mat = new THREE.MeshBasicMaterial({ color: '#030303', transparent: true, opacity: 0.94 });
  clone = hero.clone(true);
  nodes = {}; clone.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } if (o.name) nodes[o.name] = o; });
  names = Object.keys(B).filter((n) => nodes[n]);
  const head = nodes.Head || clone;
  for (const s of [-1, 1]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(4, 0.25, 0.18), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sp.scale.set(0.09, 0.06, 1); sp.position.set(s * 0.035, 0.07, 0.11); head.add(sp);
  }
  clone.visible = false; scene.add(clone);
}
function record(t) {
  const data = new Float32Array(names.length * 7);
  names.forEach((n, i) => { const o = B[n]; data.set([o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w], i * 7); });
  hist.push({ t, data, strike: ATK.active && ATK.t > TW - 0.01 && ATK.t < TE + 0.03 });
  while (hist.length > 2 && hist[1].t <= t - DELAY) hist.shift();
}
function appear() {
  const f = new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  MIRROR.pos.copy(player.pos).addScaledVector(f, 6);
  MIRROR.state = 'alive'; MIRROR.hp = HP; MIRROR.t = 0; MIRROR.inv = 0; MIRROR.cool = 1;
  clone.visible = true; mat.opacity = 0.94;
  smokeBurst.emit(MIRROR.pos.clone().add(new V3(0, 1, 0)), 70, 3, 1.5, 1.4);
}
function vanish() { MIRROR.state = 'off'; clone.visible = false; smokeBurst.emit(MIRROR.pos.clone().add(new V3(0, 1, 0)), 40, 2, 1.5, 1.2); }
function hurt(n) {
  if (MIRROR.inv > 0) return;
  MIRROR.hp -= n * atkMult(); MIRROR.inv = 0.35; MIRROR.flash = 1;
  sparks.emit(MIRROR.pos.clone().add(new V3(0, 1.2, 0)), 20, 5, 1.2, 0.4); FX.hitStop = 0.06; FX.shake = Math.max(FX.shake, 0.12);
  if (MIRROR.hp <= 0) {
    MIRROR.state = 'dying'; MIRROR.t = 0;
    smokeBurst.emit(MIRROR.pos.clone().add(new V3(0, 1, 0)), 120, 4.5, 1.5, 1.8);
    killReward(MIRROR.pos, ALMAS.espelho, 3);
  }
}
export function updateMirror(dt, t, striking) {
  if (!hero) return;
  if (!clone) build();
  record(t);
  const wanted = (WORLD.maze > 0.5 && !prog.lanterns[2]) || spawnsHere('espelho');
  MIRROR.inv -= dt; MIRROR.flash = Math.max(0, MIRROR.flash - dt * 4); MIRROR.cool -= dt;
  if (MIRROR.state === 'off') { if (wanted && MIRROR.cool <= 0 && !GAME.dead) appear(); else return; }
  if (MIRROR.state === 'dying') {
    MIRROR.t += dt; mat.opacity = Math.max(0, 0.94 * (1 - MIRROR.t / 1.2));
    if (MIRROR.t >= 1.2) { MIRROR.state = 'off'; clone.visible = false; MIRROR.cool = 25; }
    return;
  }
  if (!wanted && player.pos.distanceTo(MIRROR.pos) > 30) { vanish(); return; }
  if (SPAWN.center && spawnsHere('espelho') && MIRROR.pos.distanceTo(SPAWN.center) > 25) appear();
  // pose atrasada
  const snap = hist[0];
  names.forEach((n, i) => { const o = nodes[n], d = snap.data; o.position.set(d[i * 7], d[i * 7 + 1], d[i * 7 + 2]); o.quaternion.set(d[i * 7 + 3], d[i * 7 + 4], d[i * 7 + 5], d[i * 7 + 6]); });
  // fica a ~2,3 m, de frente, rodeando devagar
  const to = new V3(player.pos.x - MIRROR.pos.x, 0, player.pos.z - MIRROR.pos.z), d = to.length(); to.divideScalar(d || 1);
  if (!GAME.dead && !WORLD.cave) {
    const ang = Math.atan2(-to.x, -to.z) + 0.25 * dt, goal = new V3(player.pos.x + Math.sin(ang) * 2.3, 0, player.pos.z + Math.cos(ang) * 2.3);
    const v = goal.sub(MIRROR.pos).setY(0), L = v.length();
    MIRROR.pos.addScaledVector(v, Math.min(1, dt * (L > 6 ? 1.5 : 3)));
  }
  keepOutOfTemple(MIRROR.pos);
  // o golpe copiado: começa quando o instantâneo atrasado começa a cortar
  if (snap.strike && !MIRROR.wasStrike && d < 2.9 && !GAME.dead && !inSanctuary(player.pos.x, player.pos.z)) {
    const r = damage(12, MIRROR.pos.clone().addScaledVector(to, 1).setY(player.pos.y + 1.2));
    if (r === 'aparou') hurt(1);
    else if (r === 'dano') FX.shake = Math.max(FX.shake, 0.2);
  }
  MIRROR.wasStrike = snap.strike;
  if (striking && bladeHits(MIRROR.pos.clone().setY(MIRROR.pos.y + 0.3), MIRROR.pos.clone().setY(MIRROR.pos.y + 1.7), 0.4)) hurt(1);
  if (inSweep(MIRROR.pos)) { MIRROR.inv = 0; hurt(2); }
  MIRROR.pos.y = heightAt(MIRROR.pos.x, MIRROR.pos.z);
  clone.position.copy(MIRROR.pos);
  clone.rotation.set(0, Math.atan2(to.x, to.z), 0);
  mat.color.setRGB(0.012 + 0.7 * MIRROR.flash, 0.012 + 0.04 * MIRROR.flash, 0.012 + 0.03 * MIRROR.flash);
  if (rand() < dt * 10) smokeBurst.emit(MIRROR.pos.clone().add(new V3(0, 0.3, 0)), 1, 0.4, 1, 0.8);
}
