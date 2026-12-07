import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { V3, lerp, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, SPAWN, player, spawnsHere } from '../game/state.js';
import { inSweep } from '../player/skills.js';
import { makeEye, smokeBurst, smokeTex, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { ALMAS, prog } from '../game/souls.js';
import { inSanctuary, keepOutOfTemple } from '../places/temple.js';
import { bladeHits, bodyAxis, ghostPose, killReward, shadowGeo, shadowMaterial, sheltered, spawnPoint, waveFull } from './shadows.js';

// ---------------------------------------------------------------- sombra arqueira
// Fica longe (13–20 m), estica um arco de fumaça e dispara uma flecha vermelha.
// A flecha pode ser rebatida com a lâmina (ou aparada): rebatida, volta e desfaz a arqueira.
// Equilíbrio: mira longa e bem visível, flecha mais lenta e só uma arqueira atira por vez.
const N = LOW ? 1 : 2, GATE = 14;
const AIM_T = 1.7, BOLT_SPEED = 13, BOLT_DMG = 6, SHOT_GAP = 2.2;   // mira (s) · velocidade (m/s) · dano · intervalo entre arqueiras (s)
let nextAim = 0;
export const archers = [];
// arco vertical: as pontas para cima e para baixo, a barriga para a frente (+Z depois do giro)
const bowGeo = new THREE.TorusGeometry(0.6, 0.022, 5, 22, Math.PI * 0.85).rotateZ(-Math.PI * 0.425);
const bowMat = new THREE.MeshBasicMaterial({ color: '#050505' });
const redGlow = (s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(4, 0.3, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); sp.scale.setScalar(s); return sp; };
for (let i = 0; i < N; i++) {
  const g = new THREE.Group(), seed = rand();
  const mat = shadowMaterial(seed, false);
  const body = new THREE.Mesh(shadowGeo, mat); body.renderOrder = 2; g.add(body);
  const bow = new THREE.Group(); bow.position.set(-0.12, 1.35, 0.05); g.add(bow);
  const arc = new THREE.Mesh(bowGeo, bowMat); arc.rotation.y = -Math.PI / 2; bow.add(arc);
  const glow = redGlow(0.4); glow.position.set(0, 0, 0.62); bow.add(glow);
  const eyes = [-1, 1].map((s) => {
    const sp = makeEye(s, 0.15); sp.position.set(s * 0.056, 1.71, 0.095); g.add(sp); return sp;
  });
  g.visible = false; scene.add(g);
  archers.push({ yaw: 0, lean: 0.24, g, mat, bow, glow, eyes, pos: new V3(), state: 'off', t: 0, cool: 0, aim: 0, seed: rand() * 100, side: rand() < 0.5 ? -1 : 1 });
}
// flechas
const bolts = Array.from({ length: 10 }, () => {
  const head = redGlow(0.45), tail = redGlow(0.25), tail2 = redGlow(0.15);
  [head, tail, tail2].forEach((s) => { s.visible = false; scene.add(s); });
  return { head, tail, tail2, pos: new V3(), vel: new V3(), life: 0, back: false, owner: null };
});
function fire(a, target) {
  const b = bolts.find((x) => x.life <= 0); if (!b) return;
  b.pos.copy(a.pos).add(new V3(0, 1.4, 0));
  b.vel.copy(target).sub(b.pos).normalize().multiplyScalar(BOLT_SPEED);
  b.life = 3.6; b.back = false; b.owner = a;
}
function spawn(a) {
  a.pos.copy(spawnPoint('arqueira', 20, 38, archers));
  a.state = 'alive'; a.t = 0; a.cool = 3 + rand() * 3; a.aim = 0; a.g.visible = true;
  a.mat.uniforms.uDis.value = 0; a.eyes.forEach((s) => s.material.opacity = 1);
}
function kill(a) {
  a.state = 'dying'; a.t = 0; a.aim = 0;
  const at = a.pos.clone(); at.y += 1;
  smokeBurst.emit(at, 60, 3.5, 1.2, 1.3); sparks.emit(at, 36, 6, 1.4, 0.5);
  FX.hitStop = 0.07; FX.shake = 0.12;
  killReward(a.pos, ALMAS.arqueira);
}
let lastWave = 0;
export function updateArchers(dt, t, striking) {
  const active = prog.kills >= GATE || spawnsHere('arqueira');
  const pull = SPAWN.wave !== lastWave; lastWave = SPAWN.wave;
  const safe = sheltered(), chest = player.pos.clone().add(new V3(0, player.crouch ? 0.65 : 1.2, 0));   // agachado, a flecha passa por cima
  for (const a of archers) {
    a.mat.uniforms.uTime.value = t;
    if (a.state === 'off') { if (active) spawn(a); else continue; }
    if (a.state === 'dead') { a.t -= dt; if (a.t <= 0) { if (active) spawn(a); else { a.state = 'off'; a.g.visible = false; } } continue; }
    if (pull && spawnsHere('arqueira') && a.pos.distanceTo(SPAWN.center) > 22 && !waveFull('arqueira', archers)) spawn(a);
    const to = new V3(player.pos.x - a.pos.x, 0, player.pos.z - a.pos.z), d = to.length(); to.divideScalar(d || 1);
    if (a.state === 'dying') {
      a.t += dt; const k = a.t / 0.55;
      a.mat.uniforms.uDis.value = Math.min(1, k * 1.2); a.eyes.forEach((s) => s.material.opacity = Math.max(0, 1 - k * 2.5));
      if (k >= 1) { a.state = 'dead'; a.g.visible = false; a.t = 12 + rand() * 6; }
    } else {
      if (d > 80) { spawn(a); continue; }
      const vel = new V3();
      if (d < 36 && !GAME.dead && GAME.mode === 'play' && !safe) {
        // mantém distância e anda de lado
        const want = d < 6 ? 6.5 : d < 13 ? 2.5 : d > 20 ? -2.5 : 0;
        vel.copy(to).multiplyScalar(-want).add(new V3(-to.z, 0, to.x).multiplyScalar(a.side * (a.aim > 0 ? 0.3 : 1.6)));
        if (Math.sin(t * 0.5 + a.seed) > 0.97) a.side *= -1;
        a.cool -= dt;
        if (a.cool <= 0 && a.aim <= 0 && d < 28 && GAME.time >= nextAim) { a.aim = 0.001; nextAim = GAME.time + AIM_T + SHOT_GAP; }   // uma de cada vez
        if (a.aim > 0) {
          a.aim += dt;
          if (a.aim >= AIM_T) { fire(a, chest.clone().addScaledVector(new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw)), Math.min(player.vel, 8) * 0.1)); a.aim = 0; a.cool = 5.5 + rand() * 2.5; }
        }
      } else { a.aim = 0; vel.set(Math.sin(t * 0.3 + a.seed), 0, Math.cos(t * 0.27 + a.seed)).multiplyScalar(0.6); }
      a.pos.addScaledVector(vel, dt);
      keepOutOfTemple(a.pos);
      if (striking && bladeHits(...bodyAxis(a.pos, a.yaw, a.lean), 0.42)) { kill(a); continue; }
      if (inSweep(a.pos)) { kill(a); continue; }
      a.yaw = Math.atan2(to.x, to.z);
      a.lean = lerp(a.lean, a.aim > 0 ? 0.12 : 0.28 + Math.sin(t * 1.3 + a.seed) * 0.05, 1 - Math.exp(-dt * 4));
    }
    const ak = Math.min(1, a.aim / AIM_T);
    a.glow.material.opacity = a.aim > 0 ? Math.min(1, ak * 1.4) : 0;
    a.glow.scale.setScalar(0.25 + 0.6 * ak);
    a.bow.rotation.x = a.aim > 0 ? -0.15 : 0.5;
    a.pos.y = heightAt(a.pos.x, a.pos.z) + 0.05 + Math.sin(t * 2 + a.seed) * 0.06;
    ghostPose(a.g, a.pos, a.yaw, a.lean, Math.sin(t * 1.1 + a.seed) * 0.06);
  }
  // flechas: voam reto; rebatidas pela lâmina (ou aparadas), voltam para quem atirou
  for (const b of bolts) {
    const on = b.life > 0;
    b.head.visible = b.tail.visible = b.tail2.visible = on;
    if (!on) continue;
    b.life -= dt;
    b.pos.addScaledVector(b.vel, dt);
    const dir = b.vel.clone().normalize();
    b.tail.position.copy(b.pos).addScaledVector(dir, -0.35); b.tail2.position.copy(b.pos).addScaledVector(dir, -0.7); b.head.position.copy(b.pos);
    if (b.pos.y < heightAt(b.pos.x, b.pos.z)) { b.life = 0; smokeBurst.emit(b.pos, 6, 1, 0.5, 0.5); continue; }
    if (!b.back) {
      if (inSanctuary(b.pos.x, b.pos.z)) { b.life = 0; smokeBurst.emit(b.pos, 8, 1, 0.5, 0.5); continue; }   // o solo sagrado desfaz a flecha
      const deflect = () => { b.back = true; b.life = 2; b.vel.copy(b.owner.pos).add(new V3(0, 1.2, 0)).sub(b.pos).normalize().multiplyScalar(30); sparks.emit(b.pos, 24, 5, 1, 0.4); FX.hitStop = 0.05; };
      if (striking && bladeHits(b.pos, b.pos.clone().addScaledVector(dir, -0.5), 0.45)) { deflect(); continue; }
      if (b.pos.distanceTo(chest) < 0.55) {
        const r = damage(BOLT_DMG, b.pos.clone());
        if (r === 'aparou') { deflect(); continue; }
        if (r !== 'esquiva') { b.life = 0; sparks.emit(b.pos, 12, 3, 1, 0.3); }
      }
    } else if (b.owner && b.owner.state === 'alive' && b.pos.distanceTo(b.owner.pos.clone().add(new V3(0, 1.2, 0))) < 0.8) { b.life = 0; kill(b.owner); }
  }
}
