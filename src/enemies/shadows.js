import * as THREE from 'three';
import { LOW, params } from '../core/params.js';
import { clamp, lerp, rand } from '../core/math.js';
import { mergeGeoms } from '../core/geometry.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, HURT, SPAWN, WORLD, player, SHIELD, spawnsHere } from '../game/state.js';
import { B } from '../player/character.js';
import { BLADE } from '../player/combat.js';
import { inSweep } from '../player/skills.js';
import { dominioGain } from '../player/dominio.js';
import { makeEye, smokeBurst, smokeTex, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { ALMAS, prog, saveProg, spawnSoul } from '../game/souls.js';
import { aviso } from '../ui/overlays.js';
import { inSanctuary, keepOutOfTemple } from '../places/temple.js';

// lugares onde as sombras não alcançam o andarilho: templo, caverna, escada do céu
export const sheltered = () => inSanctuary(player.pos.x, player.pos.z) || WORLD.cave || WORLD.sky > 0.15 || WORLD.ocean;
// ondas das lanternas: no máximo estas criaturas de cada tipo em volta da lanterna ao mesmo tempo
export const WAVE_CAP = { sombra: 2, rastejante: 1, arqueira: 1 };
export const nearWave = (list) => (SPAWN.center ? list.filter((o) => o.state === 'alive' && o.pos.distanceTo(SPAWN.center) < 20).length : 0);
export const waveFull = (kind, list) => nearWave(list) >= (WAVE_CAP[kind] ?? 2);
// ponto de nascimento: longe do andarilho, ou perto da lanterna durante uma onda (se ainda couber)
export function spawnPoint(kind, near, far, list = []) {
  const wave = spawnsHere(kind) && !waveFull(kind, list);
  const c = wave ? SPAWN.center : player.pos;
  const [d0, d1] = wave ? [8, 14] : [near, far];
  const a = rand() * Math.PI * 2, d = d0 + rand() * (d1 - d0);
  const p = new THREE.Vector3(c.x + Math.cos(a) * d, 0, c.z + Math.sin(a) * d);
  keepOutOfTemple(p);
  return p;
}
// postura de fantasma: o corpo se curva para a frente girando pela cintura, com a cauda ficando para trás
const WAIST = 1.0;
export function ghostPose(g, pos, yaw, lean, sway = 0) {
  const k = g.scale.y * WAIST, back = Math.sin(lean) * k;
  g.rotation.set(lean, yaw, sway, 'YXZ');
  g.position.set(pos.x - Math.sin(yaw) * back, pos.y + (1 - Math.cos(lean)) * k, pos.z - Math.cos(yaw) * back);
}
// eixo do corpo inclinado (de y0 a y1), para o corte acertar onde a sombra aparece
export function bodyAxis(pos, yaw, lean, y0 = 0.35, y1 = 1.8) {
  return [y0, y1].map((y) => { const f = Math.sin(lean) * (y - WAIST); return new THREE.Vector3(pos.x + Math.sin(yaw) * f, pos.y + y, pos.z + Math.cos(yaw) * f); });
}
// recompensa de uma morte: almas, contagem das flores e as falas do campo
export function killReward(pos, souls = ALMAS.sombra, kills = 1) {
  dominioGain(kills);
  prog.kills += kills; saveProg();
  const fala = { 10: 'As flores começam a sangrar…', 30: 'O campo inteiro está tingido de vermelho', 60: 'Cada flor carrega uma sombra que você cortou' }[prog.kills];
  if (fala) aviso(fala, 3500);
  for (let i = 0; i < souls; i++) spawnSoul(pos, i * 0.08);
}

// ---------------------------------------------------------------- inimigos: sombras de olhos vermelhos

export const shadowGeo = (() => {
  const pr = [[0, 1.86], [0.08, 1.84], [0.125, 1.76], [0.12, 1.66], [0.085, 1.58], [0.1, 1.53], [0.27, 1.44], [0.25, 1.2],
    [0.18, 0.95], [0.21, 0.65], [0.28, 0.32], [0.34, 0.08], [0.2, 0.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pr, 28); g.scale(1, 1, 0.62); return g;
})();
// Braço longo e fino que sai do ombro em +Z: uma massa de ombro que entra no tronco (para o braço não parecer solto),
// braço, cotovelo, antebraço levemente caído e quatro garras na ponta
export const armGeo = (() => {
  const parts = [];
  const ombro = new THREE.SphereGeometry(0.11, 10, 8); ombro.scale(1.15, 1, 1.25); ombro.translate(0, 0, 0.03); parts.push(ombro);
  const up = new THREE.CylinderGeometry(0.052, 0.09, 0.34, 8, 4); up.rotateX(Math.PI / 2); up.translate(0, 0, 0.19); parts.push(up);
  const cot = new THREE.SphereGeometry(0.056, 8, 6); cot.translate(0, 0, 0.36); parts.push(cot);
  const DROOP = 0.32, FL = 0.34, ex = 0.36, ez = ex + FL * Math.cos(DROOP), ey = -FL * Math.sin(DROOP);   // ponta do antebraço
  const fa = new THREE.CylinderGeometry(0.022, 0.052, FL, 8, 4); fa.rotateX(Math.PI / 2); fa.translate(0, 0, FL / 2); fa.rotateX(DROOP); fa.translate(0, 0, ex); parts.push(fa);
  const wrist = new THREE.SphereGeometry(0.04, 8, 6); wrist.scale(1.3, 0.8, 1.2); wrist.translate(0, ey, ez); parts.push(wrist);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.ConeGeometry(0.011, 0.2, 5); f.rotateX(Math.PI / 2); f.translate(0, 0, 0.1);
    f.rotateX(0.2 + (i === 0 ? -0.5 : 0)); f.rotateY((i - 1.5) * 0.32); f.translate((i - 1.5) * 0.02, ey, ez + 0.02);
    parts.push(f);
  }
  return mergeGeoms(parts);
})();
export function shadowMaterial(seed, arm) {
  return new THREE.ShaderMaterial({
    transparent: true, fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSeed: { value: seed }, uDis: { value: 0 }, uArm: { value: arm ? 1 : 0 }, uFlash: { value: 0 } }]),
    vertexShader: `
      uniform float uTime; uniform float uSeed; uniform float uDis; uniform float uArm;
      varying vec3 vN; varying vec3 vV; varying float vY;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position; float t = uTime * 2.2 + uSeed * 10.0;
        float along = mix(p.y, p.z * 2.0, uArm);
        float k = sin(along * 7.0 + t) * 0.035 + sin(along * 13.0 - t * 1.7 + atan(p.x, p.z) * 3.0) * 0.025;
        float low = (1.0 - smoothstep(0.0, 0.7, p.y)) * (1.0 - uArm);   // a base se desfaz em fiapos
        k += low * (sin(atan(p.x, p.z) * 5.0 + t * 1.3) * 0.08 + 0.05);
        k *= mix(1.0, 0.35, uArm);
        p += normal * k * (1.0 + uDis * 3.0);
        p.y += low * sin(atan(p.x, p.z) * 4.0 + t) * 0.06;
        vY = mix(p.y, 1.0, uArm);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uDis; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying float vY;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.4);
        float a = (1.0 - fres * 0.8) * smoothstep(0.0, 0.55, vY);
        float n = h(floor(gl_FragCoord.xy / 3.0) + floor(uTime * 12.0));
        a *= step(uDis, n * 0.9 + 0.05) * (1.0 - uDis * 0.5);      // dissolve em grão ao morrer
        if (a < 0.02) discard;
        gl_FragColor = vec4(mix(vec3(0.012), vec3(0.75, 0.05, 0.04), uFlash), a * 0.96);
        #include <fog_fragment>
      }`,
  });
}
export const enemies = [];
export const APROXIMA = 1.9, BOTE = 7;   // m/s: andar até o andarilho · velocidade do bote
export const ENEMY_N = LOW ? 4 : 7;   // sombras soltas pelo mundo ao mesmo tempo
export function spawnAt(e) {
  e.pos.copy(params.has('perto') ? spawnPoint('sombra', 2.5, 6.5) : spawnPoint('sombra', 16, 42, enemies));   // ?perto: teste
  e.state = 'alive'; e.t = 0; e.lunge = 0; e.grab = 0; e.reach = 0; e.cool = 1 + rand() * 2;
  e.mats.forEach(m => m.uniforms.uDis.value = 0);
  e.group.visible = true; e.group.scale.setScalar(0.9 + rand() * 0.25);
  e.eyes.forEach(s => s.material.opacity = 1);
}
for (let i = 0; i < ENEMY_N; i++) {
  const group = new THREE.Group(), seed = rand();
  const mat = shadowMaterial(seed, false), armMat = shadowMaterial(seed + 0.3, true);
  const body = new THREE.Mesh(shadowGeo, mat); body.renderOrder = 2; group.add(body);
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(s * 0.17, 1.42, 0.02);
    const m = new THREE.Mesh(armGeo, armMat); m.renderOrder = 2; pivot.add(m); group.add(pivot);
    return pivot;
  });
  const eyes = [-1, 1].map((s) => {
    const sp = makeEye(s, 0.15); sp.position.set(s * 0.056, 1.71, 0.095); group.add(sp); return sp;
  });
  const SN = 26, spos = new Float32Array(SN * 3), sgeo = new THREE.BufferGeometry();
  sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const smoke = new THREE.Points(sgeo, new THREE.PointsMaterial({ map: smokeTex, color: '#080808', size: 0.5, transparent: true, opacity: 0.55, depthWrite: false }));
  smoke.frustumCulled = false; group.add(smoke);
  const sseed = Array.from({ length: SN }, () => [rand() * 6.28, rand(), 0.15 + rand() * 0.25, 0.4 + rand()]);
  scene.add(group);
  const e = { group, mats: [mat, armMat], arms, eyes, sgeo, spos, sseed, seed: rand() * 100, pos: new THREE.Vector3(), orbit: rand() < 0.5 ? -1 : 1, yaw: 0, lean: 0.3, state: 'alive', t: 0, lunge: 0, grab: 0, reach: 0, cool: 0 };
  spawnAt(e);
  enemies.push(e);
}
export function hitEnemy(e) {
  e.state = 'dying'; e.t = 0; e.grab = 0;
  const c = e.pos.clone(); c.y += 1.0;
  smokeBurst.emit(c, 70, 3.5, 1.2, 1.4);
  sparks.emit(c, 40, 6, 1.5, 0.5);
  FX.hitStop = 0.07; FX.shake = 0.12; FX.kills++;
  killReward(e.pos);
}
// segmentos da lâmina neste quadro (o corte acompanha o arco); os outros inimigos reaproveitam BLADE.segs
export function bladeSegments(striking) {
  const segs = [];
  if (B.Espada) {
    const m = B.Espada.matrixWorld;
    const cur = [new THREE.Vector3(0, 0, -0.1).applyMatrix4(m), new THREE.Vector3(0, 0, -0.4).applyMatrix4(m), new THREE.Vector3(0, 0, -0.72).applyMatrix4(m)];
    if (striking) {
      segs.push([cur[0], cur[2]]);
      if (BLADE.prev) segs.push([BLADE.prev[0], BLADE.prev[2]], [BLADE.prev[2], cur[2]], [BLADE.prev[1], cur[1]]);
    }
    BLADE.prev = cur;
  }
  BLADE.segs = segs;
  return segs;
}
export const bladeHits = (a0, a1, r) => (BLADE.segs || []).some(([p, q]) => segDist(p, q, a0, a1) < r);
// distância entre dois segmentos (lâmina × eixo do corpo)
export function segDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-8 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}

let lastWave = 0;
export function updateEnemies(dt, t, striking) {
  bladeSegments(striking);
  const airborne = player.pos.y - heightAt(player.pos.x, player.pos.z) > 0.6;
  let grabbing = 0;
  const holding = enemies.filter(o => o.grab > 0).length;   // no máximo 2 agarram ao mesmo tempo
  // onda nova numa lanterna: as sombras distantes surgem em volta dela
  if (SPAWN.wave !== lastWave) {
    lastWave = SPAWN.wave;
    if (spawnsHere('sombra')) for (const e of enemies) if (e.state === 'alive' && e.pos.distanceTo(SPAWN.center) > 20 && !waveFull('sombra', enemies)) { spawnAt(e); smokeBurst.emit(e.pos.clone().setY(heightAt(e.pos.x, e.pos.z) + 1), 25, 2.5, 1.5, 1); }
  }
  const safe = sheltered();
  for (const e of enemies) {
    e.mats.forEach(m => m.uniforms.uTime.value = t);
    if (safe) { e.grab = 0; e.lunge = 0; }                       // no solo sagrado o agarrão se solta
    if (e.state === 'dead') { e.t -= dt; if (e.t <= 0) spawnAt(e); continue; }
    const to = new THREE.Vector3(player.pos.x - e.pos.x, 0, player.pos.z - e.pos.z), d = to.length();
    to.divideScalar(d || 1);
    if (e.state === 'dying') {
      e.t += dt;
      const k = e.t / 0.55;
      e.mats.forEach(m => m.uniforms.uDis.value = Math.min(1, k * 1.2));
      e.group.scale.multiplyScalar(1 + dt * 0.6);
      e.eyes.forEach(s => s.material.opacity = Math.max(0, 1 - k * 2.5));
      if (k >= 1) { e.state = 'dead'; e.group.visible = false; e.t = (SPAWN.center ? 9 : 7) + rand() * 6; }   // na onda, demoram mais a voltar
    } else {
      if (d > 70) { spawnAt(e); continue; }
      const vel = new THREE.Vector3();
      if (e.grab > 0) {
        // agarrando: grudado na frente do andarilho, causando dano contínuo
        e.grab -= dt; grabbing++;
        if (SHIELD.active) { e.grab = 0.001; e.cool = 2.5; e.pos.addScaledVector(to, -1.8); }   // o escudo solta o agarrão
        e.pos.set(player.pos.x - to.x * 0.75, e.pos.y, player.pos.z - to.z * 0.75);
        damage(9 * dt);
        if (e.grab <= 0 || airborne || GAME.dead) { e.grab = 0; e.cool = 2 + rand() * 2; e.pos.addScaledVector(to, -1.4); }
      } else if (d < 30 && !GAME.dead && GAME.mode === 'play' && !safe) {
        e.cool -= dt;
        if (e.lunge > 0) { e.lunge -= dt; vel.copy(to).multiplyScalar(BOTE); }
        else {
          // aproxima e circula a ~1.7 m (ao alcance da lâmina), depois avança para agarrar
          const ang = Math.atan2(-to.x, -to.z) + e.orbit * 0.7;
          const goal = new THREE.Vector3(player.pos.x + Math.sin(ang) * 1.7, 0, player.pos.z + Math.cos(ang) * 1.7);
          vel.copy(goal).sub(e.pos).setY(0);
          const L = vel.length(); vel.multiplyScalar(Math.min(APROXIMA, L * 2) / (L || 1));
          if (e.cool < 0 && d < 2.6) { e.lunge = 0.3; e.cool = 2.2 + rand() * 2.5; }
        }
        if (e.lunge > 0 && d < 0.9 && !airborne && holding < 2) {
          const r = damage(6, e.pos.clone().addScaledVector(to, 0.5).setY(player.pos.y + 1.2));
          if (r === 'aparou') { hitEnemy(e); continue; }                                          // aparada: se desfaz
          e.lunge = 0; e.cool = 2.5;
          if (r === 'escudo') e.pos.addScaledVector(to, -1.8);                                    // bate no escudo e é repelida
          else if (r === 'dano') { e.grab = 1.1; FX.shake = Math.max(FX.shake, 0.12); }           // agarrou
        }
      } else vel.set(Math.sin(t * 0.3 + e.seed), 0, Math.cos(t * 0.27 + e.seed)).multiplyScalar(0.6);
      for (const o of enemies) if (o !== e && o.state === 'alive') {
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, dd = Math.hypot(dx, dz);
        if (dd < 1.1 && dd > 1e-3) { vel.x += dx / dd * 2; vel.z += dz / dd * 2; }
      }
      e.pos.addScaledVector(vel, dt);
      keepOutOfTemple(e.pos);
      if (striking && bladeHits(...bodyAxis(e.pos, e.yaw, e.lean), 0.42)) { hitEnemy(e); continue; }
      if (inSweep(e.pos)) { hitEnemy(e); continue; }
      e.yaw = Math.atan2(to.x, to.z);
      const lean = e.grab > 0 || e.lunge > 0 ? 0.62 : 0.28 + Math.min(1, vel.length() / APROXIMA) * 0.16 + Math.sin(t * 1.3 + e.seed) * 0.05;
      e.lean = lerp(e.lean, lean, 1 - Math.exp(-dt * 5));
      e.eyes.forEach(s => s.scale.setScalar(e.grab > 0 || e.lunge > 0 ? 0.21 : 0.15 + Math.max(0, Math.sin(t * 9 + e.seed * 3)) * 0.012));   // os olhos se abrem no bote
    }
    // braços: pendem e ondulam de longe; esticam e apontam para o peito do andarilho quando perto
    const want = e.grab > 0 || e.lunge > 0 ? 1 : d < 4 ? 0.75 : 0.12;
    e.reach = lerp(e.reach, want, 1 - Math.exp(-dt * 6));
    const pitchToChest = Math.atan2((e.pos.y + 1.42) - (player.pos.y + 1.2), Math.max(0.3, d));
    e.arms.forEach((arm, i) => {
      const s = i ? 1 : -1, wob = Math.sin(t * 3 + e.seed + i * 2) * 0.12;
      arm.rotation.set(lerp(1.35 + wob, pitchToChest + wob * 0.4 + (e.grab > 0 ? Math.sin(t * 12 + i) * 0.08 : 0), e.reach) - e.lean,
        lerp(s * 0.25, -s * 0.22, e.reach), s * 0.1);
      arm.scale.set(1, 1, 1 + 0.35 * e.reach + (e.lunge > 0 || e.grab > 0 ? 0.3 : 0));
    });
    e.pos.y = heightAt(e.pos.x, e.pos.z) + 0.05 + Math.sin(t * 2 + e.seed) * 0.06;
    ghostPose(e.group, e.pos, e.yaw, e.lean, Math.sin(t * 1.1 + e.seed) * 0.07);
    for (let i = 0; i < e.sseed.length; i++) {
      const [a0, h0, r0, sp] = e.sseed[i], hh = (h0 + t * 0.12 * sp) % 1, a = a0 + t * sp * 0.6;
      e.spos[i * 3] = Math.cos(a) * (r0 + hh * 0.15); e.spos[i * 3 + 1] = hh * 1.9; e.spos[i * 3 + 2] = Math.sin(a) * (r0 + hh * 0.15) * 0.7;
    }
    e.sgeo.attributes.position.needsUpdate = true;
  }
  HURT.slowT = Math.max(0, HURT.slowT - dt);
  GAME.slow = grabbing ? Math.max(0.25, 0.55 - 0.15 * (grabbing - 1)) : HURT.slowT > 0 ? 0.5 : 1;     // agarrado ou mordido: anda devagar
  smokeBurst.update(dt, 2.5, 0.8);
  sparks.update(dt, 3, -3);
  HURT.v = Math.max(0, HURT.v - dt * 1.6);
  if (!GAME.dead && GAME.time - GAME.lastHurt > 5) GAME.hp = Math.min(GAME.maxHp, GAME.hp + 3 * dt);   // regenera devagar
}
