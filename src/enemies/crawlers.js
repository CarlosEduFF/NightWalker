import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { V3, lerp, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, HURT, SPAWN, player, spawnsHere } from '../game/state.js';
import { ATK, KESA } from '../player/combat.js';
import { inSweep } from '../player/skills.js';
import { eyeTex, smokeBurst, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { prog } from '../game/souls.js';
import { keepOutOfTemple } from '../places/temple.js';
import { armGeo, bladeHits, killReward, shadowGeo, shadowMaterial, sheltered, spawnPoint, waveFull } from './shadows.js';

// ---------------------------------------------------------------- sombra rastejante
// Arrasta-se rente ao chão, entre as flores, e morde os tornozelos (dano e lentidão).
// O corte horizontal passa por cima: só o kesa-giri (diagonal, que desce até o chão) a alcança,
// ou pular e cair em cima dela. Aparecem depois das primeiras mortes e nas ondas das lanternas.
const N = LOW ? 3 : 5, GATE = 6;   // GATE: sombras mortas antes de elas surgirem pelo mundo
export const crawlers = [];
const bodyGeo = shadowGeo.clone().scale(1.15, 0.26, 2.0);   // a mesma sombra, achatada e alongada
for (let i = 0; i < N; i++) {
  const g = new THREE.Group(), seed = rand();
  const mat = shadowMaterial(seed, true), armMat = shadowMaterial(seed + 0.4, true);
  const body = new THREE.Mesh(bodyGeo, mat); body.renderOrder = 2; body.position.z = -0.3; g.add(body);
  const arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.25, 0.22, 0.35); const m = new THREE.Mesh(armGeo, armMat); m.renderOrder = 2; p.add(m); g.add(p); return p; });
  const eyes = [-1, 1].map((s) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(4, 0.25, 0.18), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sp.scale.set(0.1, 0.07, 1); sp.position.set(s * 0.05, 0.33, 0.25); sp.renderOrder = 3; g.add(sp); return sp;
  });
  g.visible = false; scene.add(g);
  crawlers.push({ g, mats: [mat, armMat], arms, eyes, pos: new V3(), state: 'off', t: 0, cool: 0, ph: rand() * 6, seed: rand() * 100, yaw: 0 });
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
          const r = damage(7, c.pos.clone().setY(player.pos.y + 0.3));
          if (r === 'aparou') { kill(c); continue; }
          if (r === 'dano') HURT.slowT = 1.4;                       // mordida: anda devagar
        }
      } else { c.yaw += Math.sin(t * 0.4 + c.seed) * dt; sp = 0.8; }
      c.pos.x += Math.sin(c.yaw) * sp * dt; c.pos.z += Math.cos(c.yaw) * sp * dt;
      keepOutOfTemple(c.pos);
      c.ph += dt * (2 + sp * 1.6);
      // corte: o kesa desce até o chão; o yoko passa por cima. Pular em cima também mata.
      const low = ATK.keys === KESA;
      if (striking && low && bladeHits(c.pos.clone().setY(c.pos.y + 0.25).addScaledVector(to, 0.5), c.pos.clone().setY(c.pos.y + 0.25).addScaledVector(to, -0.6), 0.5)) { kill(c); continue; }
      if (landed && d < 1.3) { kill(c); continue; }
      if (inSweep(c.pos)) { kill(c); continue; }
    }
    c.pos.y = heightAt(c.pos.x, c.pos.z);
    c.g.position.set(c.pos.x, c.pos.y + 0.02, c.pos.z);
    c.g.rotation.set(0, c.yaw, 0);
    c.arms.forEach((a, i) => {
      const s = i ? 1 : -1, w = Math.sin(c.ph + i * Math.PI);
      a.rotation.set(lerp(0.12, 0.42, 0.5 + 0.5 * w), s * (0.35 + 0.25 * w), 0);   // braços puxando o corpo pelo chão
    });
  }
}
