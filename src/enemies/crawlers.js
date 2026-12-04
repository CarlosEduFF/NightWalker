import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { V3, lerp, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, HURT, SPAWN, player, spawnsHere } from '../game/state.js';
import { ATK, HEAVY, KESA } from '../player/combat.js';
import { inSweep } from '../player/skills.js';
import { eyeTex, smokeBurst, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { prog } from '../game/souls.js';
import { keepOutOfTemple } from '../places/temple.js';
import { armGeo, bladeHits, killReward, shadowMaterial, sheltered, spawnPoint, waveFull } from './shadows.js';

// ---------------------------------------------------------------- sombra rastejante
// Arrasta-se rente ao chão, entre as flores, e morde os tornozelos (dano e lentidão).
// O corte horizontal passa por cima: só o kesa-giri (diagonal, que desce até o chão) e o ataque pesado
// a alcançam, ou pular e cair em cima dela. Aparecem depois das primeiras mortes e nas ondas das lanternas.
// Corpo: cabeça com pinças, gomos que ondulam como uma serpente (com espinhos nas costas), patas e cauda.
const N = LOW ? 3 : 5, GATE = 6;   // GATE: sombras mortas antes de elas surgirem pelo mundo
export const crawlers = [];
const SEG = LOW ? 6 : 8, GAP = 0.15, LEGS = [1, 3, 5];
const ball = new THREE.SphereGeometry(1, 18, 12);
const spike = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);           // espinho das costas (base na origem)
const pincer = new THREE.ConeGeometry(0.022, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0, 0.1);
const tailGeo = new THREE.ConeGeometry(0.045, 0.45, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.22);
const segR = (i) => lerp(0.165, 0.06, Math.pow(i / (SEG - 1), 1.15));
for (let i = 0; i < N; i++) {
  const g = new THREE.Group(), seed = rand();
  const mat = shadowMaterial(seed, true), armMat = shadowMaterial(seed + 0.4, true);
  const mesh = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); o.renderOrder = 2; parent.add(o); return o; };
  // cabeça e pinças
  const head = new THREE.Group(); head.position.set(0, 0.16, 0.24); g.add(head);
  mesh(ball, mat, head).scale.set(0.14, 0.105, 0.19);
  const pincers = [-1, 1].map((s) => { const p = mesh(pincer, armMat, head); p.position.set(s * 0.07, -0.03, 0.12); return p; });
  // gomos do corpo, cada um com um espinho
  const segs = Array.from({ length: SEG }, (_, k) => {
    const r = segR(k), sg = new THREE.Group(); g.add(sg);
    mesh(ball, mat, sg).scale.set(r, r * 0.72, r * 1.25);
    const sp = mesh(spike, mat, sg); sp.scale.set(r * 0.32, r * (k < SEG - 2 ? 1.5 : 0.8), r * 0.32); sp.position.set(0, r * 0.55, 0); sp.rotation.x = -0.55;
    return { g: sg, r };
  });
  mesh(tailGeo, mat, segs[SEG - 1].g);
  // braços da frente (puxam o corpo) e patas curtas nos gomos
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.12, 0.17, 0.2); mesh(armGeo, armMat, p).scale.setScalar(0.85); g.add(p); return p; });
  const legs = [];
  for (const k of LEGS) for (const s of [-1, 1]) { const p = new THREE.Group(); mesh(armGeo, armMat, p).scale.set(0.6, 0.6, 0.42); g.add(p); legs.push({ p, k, s }); }
  const eyes = [-1, 1].map((s) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(4, 0.25, 0.18), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sp.scale.set(0.09, 0.06, 1); sp.position.set(s * 0.055, 0.04, 0.15); sp.renderOrder = 3; head.add(sp); return sp;
  });
  g.visible = false; scene.add(g);
  crawlers.push({ g, mats: [mat, armMat], head, pincers, segs, arms, legs, eyes, pos: new V3(), state: 'off', t: 0, cool: 0, ph: rand() * 6, seed: rand() * 100, yaw: 0, sp: 0, bite: 0 });
}
// pose do corpo: os gomos seguem uma onda lateral que corre da cabeça para a cauda
function poseCrawler(c, t) {
  const amp = c.sp > 1 ? 0.13 : 0.05;
  let px = 0, pz = 0.08;
  c.segs.forEach((s, k) => {
    const z = 0.08 - k * GAP, x = Math.sin(c.ph * 0.9 - k * 0.75) * amp * (0.25 + k / SEG);
    s.g.position.set(x, s.r * 0.72 + 0.01 + Math.sin(c.ph * 1.8 - k) * 0.008, z);
    s.g.rotation.y = Math.atan2(px - x, pz - z);
    px = x; pz = z;
  });
  c.head.rotation.set(-0.08 + Math.sin(t * 3 + c.seed) * 0.04 - c.bite * 0.25, Math.sin(c.ph * 0.9 + 0.75) * amp * 0.8, 0);
  const open = 0.35 + 0.25 * Math.sin(t * 7 + c.seed) + c.bite * 0.6;
  c.pincers.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * open; });
  c.arms.forEach((a, i) => {
    const s = i ? 1 : -1, w = Math.sin(c.ph + i * Math.PI);
    a.rotation.set(lerp(0.15, 0.5, 0.5 + 0.5 * w), s * (0.45 + 0.3 * w), 0);      // puxando o corpo pelo chão
  });
  c.legs.forEach((l) => {
    const seg = c.segs[l.k], w = Math.sin(c.ph * 1.4 + l.k * 1.3 + (l.s > 0 ? Math.PI : 0));
    l.p.position.set(seg.g.position.x + l.s * seg.r * 0.8, seg.r * 0.55, seg.g.position.z);
    l.p.rotation.set(0.75 + 0.15 * w, l.s * (1.75 + 0.35 * w), 0);
  });
}
function spawn(c) {
  c.pos.copy(spawnPoint('rastejante', 14, 34, crawlers));
  c.state = 'alive'; c.t = 0; c.cool = 1 + rand(); c.g.visible = true;
  c.mats.forEach((m) => { m.uniforms.uDis.value = 0; }); c.eyes.forEach((s) => s.material.opacity = 1);
}
function kill(c, souls = 1) {
  c.state = 'dying'; c.t = 0;
  const at = c.pos.clone(); at.y += 0.3;
  smokeBurst.emit(at, 50, 3, 1, 1.1); sparks.emit(at, 30, 5, 1.2, 0.45);
  FX.hitStop = 0.07; FX.shake = 0.1;
  killReward(c.pos, souls);
}
let lastWave = 0, wasAir = false;
export function updateCrawlers(dt, t, striking) {
  const active = prog.kills >= GATE || spawnsHere('rastejante');
  const pull = SPAWN.wave !== lastWave; lastWave = SPAWN.wave;
  const air = !!player.air, landed = wasAir && !air; wasAir = air;
  const safe = sheltered();
  for (const c of crawlers) {
    c.mats.forEach((m) => m.uniforms.uTime.value = t);
    if (c.state === 'off') { if (active) spawn(c); else continue; }
    if (c.state === 'dead') { c.t -= dt; if (c.t <= 0) { if (active) spawn(c); else { c.state = 'off'; c.g.visible = false; } } continue; }
    if (pull && spawnsHere('rastejante') && c.pos.distanceTo(SPAWN.center) > 20 && !waveFull('rastejante', crawlers)) spawn(c);
    const to = new V3(player.pos.x - c.pos.x, 0, player.pos.z - c.pos.z), d = to.length(); to.divideScalar(d || 1);
    if (c.state === 'dying') {
      c.t += dt; const k = c.t / 0.5;
      c.mats.forEach((m) => m.uniforms.uDis.value = Math.min(1, k * 1.2));
      c.eyes.forEach((s) => s.material.opacity = Math.max(0, 1 - k * 2.5));
      if (k >= 1) { c.state = 'dead'; c.g.visible = false; c.t = 4 + rand() * 4; }
    } else {
      if (d > 75) { spawn(c); continue; }
      c.cool -= dt;
      let sp = 0;
      if (d < 26 && !GAME.dead && GAME.mode === 'play' && !safe) {
        // serpenteia até os pés do andarilho
        const want = Math.atan2(to.x, to.z) + Math.sin(t * 2.2 + c.seed) * 0.5 * Math.min(1, d / 6);
        let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += dy * Math.min(1, dt * 5);
        sp = d > 1.1 ? 5.2 : 0;
        if (d < 1.25 && c.cool <= 0 && !air) {
          c.cool = 1.6;
          c.bite = 1;
          const r = damage(7, c.pos.clone().setY(player.pos.y + 0.3));
          if (r === 'aparou') { kill(c); continue; }
          if (r === 'dano') HURT.slowT = 1.4;                       // mordida: anda devagar
        }
      } else { c.yaw += Math.sin(t * 0.4 + c.seed) * dt; sp = 0.8; }
      c.pos.x += Math.sin(c.yaw) * sp * dt; c.pos.z += Math.cos(c.yaw) * sp * dt;
      keepOutOfTemple(c.pos);
      c.ph += dt * (2 + sp * 1.6); c.sp = sp;
      // corte: o kesa e o pesado descem até o chão; o yoko passa por cima. Pular em cima também mata.
      const low = ATK.keys === KESA || ATK.keys === HEAVY, fwd = new V3(Math.sin(c.yaw), 0, Math.cos(c.yaw)), mid = c.pos.clone().setY(c.pos.y + 0.2);
      if (striking && low && bladeHits(mid.clone().addScaledVector(fwd, 0.45), mid.clone().addScaledVector(fwd, -1.0), 0.45)) { kill(c); continue; }
      if (landed && d < 1.3) { kill(c); continue; }
      if (inSweep(c.pos)) { kill(c); continue; }
    }
    c.pos.y = heightAt(c.pos.x, c.pos.z);
    c.g.position.set(c.pos.x, c.pos.y + 0.02, c.pos.z);
    c.g.rotation.set(0, c.yaw, 0);
    c.bite = Math.max(0, c.bite - dt * 3);
    poseCrawler(c, t);
  }
}
