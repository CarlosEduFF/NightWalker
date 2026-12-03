import * as THREE from 'three';
import { TOMB } from '../config.js';
import { V3, ease, lerp, rand, smooth } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { FX, GAME, HURT, player } from '../game/state.js';
import { B } from '../player/character.js';
import { eyeTex, smokeBurst, smokeTex, sparks } from '../fx/particles.js';
import { damage } from '../game/health.js';
import { prog, saveProg, spawnSoul } from '../game/souls.js';
import { aviso, banner } from '../ui/overlays.js';
import { groundAt, keepOutOfTemple } from '../places/temple.js';
import { dropTerco } from '../player/rosary.js';
import { inSweep } from '../player/skills.js';
import { segDist, shadowMaterial } from './shadows.js';

// ---------------------------------------------------------------- chefe: Ikari (怒), o gorila da cólera
// Feito da mesma sombra das outras, com corpo de gorila: nasce do chão diante da lápide.
export const BOSS = { state: 'none', t: 0, hp: 0, max: 40, pos: new V3(), yaw: 0, inv: 0, flash: 0, cool: 2, ph: 0, dash: new V3(), hitDone: false, kind: '' };
export const BS = 1.3;                                           // escala do gorila (~3,5 m)
export const gor = (() => {
  const g = new THREE.Group(); g.visible = false; g.scale.setScalar(BS); scene.add(g);
  const mats = [];
  const mk = (geo, seed, parent, x = 0, y = 0, z = 0) => { const m = shadowMaterial(seed, true); mats.push(m); const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.renderOrder = 2; parent.add(me); return me; };
  const sph = (rx, ry, rz) => new THREE.SphereGeometry(1, 22, 16).scale(rx, ry, rz);
  const body = new THREE.Group(); body.position.y = 1.15; g.add(body);
  mk(sph(0.75, 0.85, 0.6), 0.11, body, 0, 0.72, 0.1).rotation.x = 0.55;      // tronco
  mk(sph(1.02, 0.56, 0.64), 0.21, body, 0, 1.25, 0.45).rotation.x = 0.35;    // peito e ombros enormes
  const head = new THREE.Group(); head.position.set(0, 1.45, 0.95); body.add(head);
  mk(sph(0.33, 0.35, 0.36), 0.31, head, 0, 0.05, 0.12);
  mk(sph(0.36, 0.09, 0.14), 0.36, head, 0, 0.22, 0.36);                     // arcada da testa
  mk(sph(0.27, 0.17, 0.23), 0.41, head, 0, -0.17, 0.3);                     // mandíbula
  const eyes = [-1, 1].map((s) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(5, 0.3, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sp.scale.set(0.16, 0.1, 1); sp.position.set(s * 0.12, 0.12, 0.46); sp.renderOrder = 3; head.add(sp); return sp;
  });
  const arms = [1, -1].map((s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.98, 1.25, 0.5); sh.rotation.order = 'YXZ'; body.add(sh);
    mk(new THREE.CapsuleGeometry(0.27, 0.85, 4, 10).translate(0, -0.55, 0), 0.5 + s * 0.05, sh);
    const el = new THREE.Group(); el.position.y = -1.1; sh.add(el);
    mk(new THREE.CapsuleGeometry(0.24, 0.8, 4, 10).translate(0, -0.5, 0), 0.6 + s * 0.05, el);
    mk(sph(0.31, 0.27, 0.33), 0.7 + s * 0.05, el, 0, -1.05, 0.05);              // punho
    return { sh, el, s };
  });
  const legs = [1, -1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.45, 0, -0.2); body.add(hip);
    mk(new THREE.CapsuleGeometry(0.28, 0.4, 4, 10).translate(0, -0.35, 0), 0.8, hip);
    const kn = new THREE.Group(); kn.position.y = -0.6; hip.add(kn);
    mk(new THREE.CapsuleGeometry(0.23, 0.35, 4, 10).translate(0, -0.3, 0), 0.85, kn);
    mk(sph(0.23, 0.12, 0.36), 0.9, kn, 0, -0.55, 0.12);
    return { hip, kn };
  });
  // fumaça em volta
  const SN = 60, spos = new Float32Array(SN * 3), sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const smoke = new THREE.Points(sgeo, new THREE.PointsMaterial({ map: smokeTex, color: '#060606', size: 0.9, transparent: true, opacity: 0.55, depthWrite: false }));
  smoke.frustumCulled = false; g.add(smoke);
  const sseed = Array.from({ length: SN }, () => [rand() * 6.28, rand(), 0.4 + rand() * 0.6, 0.4 + rand()]);
  return { g, mats, body, head, eyes, arms, legs, smoke, sgeo, spos, sseed };
})();
// rachadura no chão onde ele nasce + onda de choque do soco
export const crack = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), new THREE.MeshBasicMaterial({
  map: canvasTex(512, 512, (g, w) => {
    const c = w / 2; const gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(0.35, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(0,0,0,.95)';
    for (let i = 0; i < 22; i++) { let x = c, y = c, a = rand() * 6.28; g.lineWidth = 2 + rand() * 5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (rand() - .5) * 0.8; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke(); }
  }), transparent: true, depthWrite: false, opacity: 0,
}));
crack.rotation.x = -Math.PI / 2; crack.renderOrder = 1; scene.add(crack);
export const wave = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 48), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
wave.rotation.x = -Math.PI / 2; scene.add(wave);
export let waveT = 1;

export function bossUI(show) { document.getElementById('chefe').classList.toggle('on', show); }
export function summonBoss() {
  if (BOSS.state !== 'none' && BOSS.state !== 'dead') return;
  const away = new V3(player.pos.x - TOMB.x, 0, player.pos.z - TOMB.z); if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
  BOSS.pos.set(TOMB.x, 0, TOMB.z).addScaledVector(away, -4.2);   // ergue-se atrás da lápide, diante do andarilho
  BOSS.yaw = Math.atan2(player.pos.x - BOSS.pos.x, player.pos.z - BOSS.pos.z);
  BOSS.state = 'rise'; BOSS.t = 0; BOSS.hp = BOSS.max; BOSS.cool = 2; BOSS.inv = 0;
  gor.mats.forEach((m) => { m.uniforms.uDis.value = 0; });
  gor.eyes.forEach((e) => e.material.opacity = 1);
  gor.g.visible = true;
  crack.position.set(BOSS.pos.x, heightAt(BOSS.pos.x, BOSS.pos.z) + 0.03, BOSS.pos.z);
  bossUI(true); aviso('O chão se abre…', 2500);
}
export function hurtBoss(n) {
  if (BOSS.inv > 0 || BOSS.hp <= 0) return;
  BOSS.hp -= n; BOSS.inv = 0.16; BOSS.flash = 1; FX.hitStop = Math.max(FX.hitStop, 0.05); FX.shake = Math.max(FX.shake, 0.1);
  if (BOSS.hp <= 0) bossDie();
}
export function bossDie() {
  BOSS.state = 'dying'; BOSS.t = 0;
  const c = BOSS.pos.clone(); c.y += 2;
  smokeBurst.emit(c, 160, 6, 1.5, 2.2); sparks.emit(c, 90, 9, 1.5, 0.8);
  FX.shake = 0.5; FX.hitStop = 0.25;
  prog.kills += 10; prog.ikari = true; saveProg();       // o Ikari conta como 10 sombras para as flores
  for (let i = 0; i < 25; i++) spawnSoul(BOSS.pos.clone().add(new V3((rand() - .5) * 2, 0.5 + rand(), (rand() - .5) * 2)), i * 0.08);
  banner('IKARI FOI SILENCIADO', 'a cólera volta a dormir sob a pedra · +25 almas');
  setTimeout(() => dropTerco(new V3(BOSS.pos.x, heightAt(BOSS.pos.x, BOSS.pos.z), BOSS.pos.z)), 1800);   // deixa o terço
}
// pose alvo → suaviza até ela (movimentos orgânicos)
export function poseGorilla(P, k) {
  const L = (o, prop, v) => { o[prop] = lerp(o[prop], v, k); };
  L(gor.body.rotation, 'x', P.bx); L(gor.body.rotation, 'y', P.by || 0); L(gor.body.rotation, 'z', P.bz || 0); L(gor.body.position, 'y', P.bh);
  L(gor.head.rotation, 'x', P.hx); L(gor.head.rotation, 'y', P.hy || 0);
  gor.arms.forEach((a, i) => { const A = P.arms[i]; L(a.sh.rotation, 'x', A.x); L(a.sh.rotation, 'y', A.y || 0); L(a.sh.rotation, 'z', A.z); L(a.el.rotation, 'x', A.el); });
  gor.legs.forEach((l, i) => { const G = P.legs[i]; L(l.hip.rotation, 'x', G.x); L(l.kn.rotation, 'x', G.kn); });
}
export function walkPose(ph, amp, t) {
  const s = Math.sin(ph), br = Math.sin(t * 1.8) * 0.03;
  return {
    bx: 0.38, bh: 1.12 + 0.07 * Math.abs(s) * amp + br * 0.5, bz: 0.06 * s * amp, hx: -0.4, hy: 0,
    arms: [{ x: -0.42 + 0.6 * amp * s, z: 0.14, el: -0.25 }, { x: -0.42 - 0.6 * amp * s, z: -0.14, el: -0.25 }],
    legs: [{ x: -0.5 * amp * s - 0.15, kn: 0.35 + 0.35 * Math.max(0, s) * amp }, { x: 0.5 * amp * s - 0.15, kn: 0.35 + 0.35 * Math.max(0, -s) * amp }],
  };
}
export let prevBossBlade = null;
export function updateBoss(dt, t, striking) {
  waveT += dt;
  if (waveT < 0.7) { const k = waveT / 0.7; wave.scale.setScalar(1 + k * 4.5); wave.material.opacity = 0.7 * (1 - k); } else wave.material.opacity = 0;
  if (BOSS.state === 'none' || BOSS.state === 'dead') { crack.material.opacity = Math.max(0, crack.material.opacity - dt * 0.2); return; }
  BOSS.t += dt; BOSS.inv -= dt; BOSS.flash = Math.max(0, BOSS.flash - dt * 5);
  gor.mats.forEach((m) => { m.uniforms.uTime.value = t; m.uniforms.uFlash.value = BOSS.flash; });
  const to = new V3(player.pos.x - BOSS.pos.x, 0, player.pos.z - BOSS.pos.z), d = to.length(); to.divideScalar(d || 1);
  const fwd = new V3(Math.sin(BOSS.yaw), 0, Math.cos(BOSS.yaw));
  const airborne = player.pos.y - groundAt(player.pos.x, player.pos.z) > 0.7;
  const face = (rate) => { let dy = Math.atan2(to.x, to.z) - BOSS.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); BOSS.yaw += dy * Math.min(1, rate * dt); };
  const hitPlayer = (dmg, push) => {
    if (GAME.dead) return;
    const r = damage(dmg, player.pos.clone().addScaledVector(to, -0.4).setY(player.pos.y + 1.3));
    if (r === 'aparou') { hurtBoss(2); return; }                       // aparado: o golpe volta contra ele
    if (r === 'esquiva') return;
    FX.shake = Math.max(FX.shake, 0.3); player.pos.addScaledVector(to, r === 'escudo' ? push * 0.3 : push);
  };
  let P = walkPose(BOSS.ph, 0, t), rise = 0, k = 1 - Math.exp(-dt * 10);
  switch (BOSS.state) {
    case 'rise': {
      const r = Math.min(1, BOSS.t / 3.2); rise = -4.6 * (1 - ease(r));
      crack.material.opacity = Math.min(0.95, BOSS.t);
      FX.shake = Math.max(FX.shake, 0.06);
      if (rand() < 0.5) smokeBurst.emit(BOSS.pos.clone().add(new V3(0, 0.2, 0)), 3, 2.5, 1.5, 1.2);
      P = { ...walkPose(0, 0, t), bx: 0.7, hx: -0.2, arms: [{ x: -2.4, z: 0.4, el: -0.6 }, { x: -2.4, z: -0.4, el: -0.6 }] };   // sai do chão arrastando-se
      if (BOSS.t >= 3.2) { BOSS.state = 'roar'; BOSS.t = 0; }
      break;
    }
    case 'roar': {
      face(3);
      const beat = Math.sin(t * 17);
      P = { bx: -0.25, bh: 1.3, hx: -0.55, arms: [{ x: -1.55, z: -0.55 + 0.3 * beat, el: -1.3 }, { x: -1.55, z: 0.55 + 0.3 * beat, el: -1.3 }], legs: [{ x: -0.1, kn: 0.2 }, { x: -0.1, kn: 0.2 }] };
      if (BOSS.t > 0.3 && BOSS.t - dt <= 0.3) { FX.shake = 0.45; HURT.v = Math.max(HURT.v, 0.25); }
      if (BOSS.t >= 1.7) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'chase': {
      face(4);
      const sp = d > 2.7 ? (d > 10 ? 5.4 : 3.4) : 0;
      BOSS.pos.addScaledVector(fwd, sp * dt); BOSS.ph += dt * (2.2 + sp * 0.9);
      P = walkPose(BOSS.ph, Math.min(1, sp / 3), t);
      BOSS.cool -= dt;
      if (BOSS.cool <= 0 && !GAME.dead) {
        if (d < 3.2) { BOSS.state = rand() < 0.6 ? 'slam' : 'swipe'; BOSS.t = 0; BOSS.hitDone = false; }
        else if (d > 5 && d < 17) { BOSS.state = 'charge'; BOSS.t = 0; BOSS.hitDone = false; }
        if (BOSS.state !== 'chase') BOSS.cool = 1.3 + rand() * 1.2;
      }
      break;
    }
    case 'slam': {                                       // ergue os dois punhos e esmaga o chão
      if (BOSS.t < 0.75) { face(5); P = { bx: -0.2, bh: 1.28, hx: -0.4, arms: [{ x: -2.9, z: 0.25, el: -0.45 }, { x: -2.9, z: -0.25, el: -0.45 }], legs: [{ x: -0.2, kn: 0.3 }, { x: -0.2, kn: 0.3 }] }; k = 1 - Math.exp(-dt * 7); }
      else { P = { bx: 0.8, bh: 0.9, hx: -0.7, arms: [{ x: -0.95, z: 0.2, el: -0.1 }, { x: -0.95, z: -0.2, el: -0.1 }], legs: [{ x: -0.5, kn: 0.8 }, { x: -0.5, kn: 0.8 }] }; k = 1 - Math.exp(-dt * (BOSS.t < 0.9 ? 30 : 6)); }
      if (BOSS.t >= 0.88 && !BOSS.hitDone) {
        BOSS.hitDone = true;
        const at = BOSS.pos.clone().addScaledVector(fwd, 2.3 * BS * 0.8); at.y = heightAt(at.x, at.z) + 0.05;
        wave.position.copy(at); waveT = 0; FX.shake = 0.55;
        for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28; smokeBurst.emit(at.clone().add(new V3(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5)), 2, 4, 0.6, 1.0); }
        if (Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 3.8 && !airborne) hitPlayer(20, 2.5);
      }
      if (BOSS.t >= 1.7) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'swipe': {                                      // varre com o braço direito
      const sweep = smooth(0.35, 0.6, BOSS.t);
      if (BOSS.t < 0.35) face(5);
      P = { ...walkPose(0, 0, t), by: lerp(0.5, -0.6, sweep), arms: [{ x: -0.5, z: 0.2, el: -0.3 }, { x: -1.45, y: lerp(1.1, -1.4, sweep), z: -0.1, el: -0.2 }] };
      k = 1 - Math.exp(-dt * (BOSS.t > 0.35 && BOSS.t < 0.6 ? 25 : 8));
      if (BOSS.t >= 0.47 && !BOSS.hitDone) { BOSS.hitDone = true; if (d < 3.4 && to.dot(fwd) > 0.3 && !airborne) hitPlayer(12, 1.8); }
      if (BOSS.t >= 1.1) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'charge': {                                     // agacha, mira e dispara correndo
      if (BOSS.t < 0.55) { face(6); BOSS.dash.copy(fwd); P = { ...walkPose(0, 0, t), bx: 0.75, bh: 0.92, arms: [{ x: -0.2, z: 0.3, el: -0.3 }, { x: -0.2, z: -0.3, el: -0.3 }] }; }
      else if (BOSS.t < 1.4) {
        BOSS.pos.addScaledVector(BOSS.dash, 15 * dt); BOSS.ph += dt * 16; P = walkPose(BOSS.ph, 1.5, t); P.bx = 0.55;
        if (!BOSS.hitDone && d < 2.1) { BOSS.hitDone = true; hitPlayer(16, 3.2); }
        if (rand() < 0.6) smokeBurst.emit(BOSS.pos.clone(), 2, 1.5, 0.5, 0.8);
      } else P = { ...walkPose(0, 0, t), bx: 0.2, bh: 1.05 };
      if (BOSS.t >= 2.0) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'dying': {
      const r = Math.min(1, BOSS.t / 2.2);
      P = { bx: 1.3, bh: 0.55, hx: 0.5, arms: [{ x: -0.6, z: 0.6, el: -0.2 }, { x: -0.6, z: -0.6, el: -0.2 }], legs: [{ x: -1.2, kn: 2.0 }, { x: -1.2, kn: 2.0 }] };
      k = 1 - Math.exp(-dt * 3);
      gor.mats.forEach((m) => { m.uniforms.uDis.value = Math.max(0, r * 1.3 - 0.2); });
      gor.eyes.forEach((e) => e.material.opacity = Math.max(0, 1 - r * 2));
      if (r >= 1) { BOSS.state = 'dead'; gor.g.visible = false; bossUI(false); }
      break;
    }
  }
  // árvores e pedras também bloqueiam o gorila
  for (const c of colliders) { if (c.temple) continue; const dx = BOSS.pos.x - c.x, dz = BOSS.pos.z - c.z, dd = Math.hypot(dx, dz), r = c.r + 1.2; if (dd < r && dd > 1e-4) { BOSS.pos.x = c.x + dx / dd * r; BOSS.pos.z = c.z + dz / dd * r; } }
  keepOutOfTemple(BOSS.pos);
  // corpo sólido: empurra o andarilho para fora
  if (BOSS.state !== 'dying' && BOSS.state !== 'rise' && d < 1.5 && !airborne) { player.pos.x = BOSS.pos.x + to.x * 1.5; player.pos.z = BOSS.pos.z + to.z * 1.5; }
  poseGorilla(P, k);
  BOSS.pos.y = heightAt(BOSS.pos.x, BOSS.pos.z);
  gor.g.position.set(BOSS.pos.x, BOSS.pos.y + rise, BOSS.pos.z);
  gor.g.rotation.y = BOSS.yaw;
  // lâmina × corpo do gorila
  const vulnerable = BOSS.state === 'chase' || BOSS.state === 'slam' || BOSS.state === 'swipe' || BOSS.state === 'charge' || BOSS.state === 'roar';
  if (B.Espada) {
    const m = B.Espada.matrixWorld;
    const cur = [new V3(0, 0, -0.1).applyMatrix4(m), new V3(0, 0, -0.72).applyMatrix4(m)];
    if (striking && BOSS.inv <= 0 && vulnerable) {
      const a0 = BOSS.pos.clone().add(new V3(0, 0.8 * BS, 0)), a1 = BOSS.pos.clone().add(new V3(0, 3.0 * BS, 0));
      const segs = [[cur[0], cur[1]]]; if (prevBossBlade) segs.push([prevBossBlade[1], cur[1]], [prevBossBlade[0], prevBossBlade[1]]);
      if (segs.some(([p, q]) => segDist(p, q, a0, a1) < 1.15 * BS)) { hurtBoss(1); sparks.emit(cur[1], 18, 5, 1.2, 0.4); smokeBurst.emit(cur[1], 8, 2, 1, 0.8); }
    }
    prevBossBlade = cur;
  }
  if (vulnerable && inSweep(BOSS.pos, 1.5)) { BOSS.inv = 0; hurtBoss(4); }   // o saque carregado corta fundo
  document.getElementById('chefeFill').style.width = (100 * Math.max(0, BOSS.hp) / BOSS.max) + '%';
  for (let i = 0; i < gor.sseed.length; i++) {
    const [a0, h0, r0, sp] = gor.sseed[i], hh = (h0 + t * 0.1 * sp) % 1, a = a0 + t * sp * 0.5;
    gor.spos[i * 3] = Math.cos(a) * (r0 + hh * 0.4); gor.spos[i * 3 + 1] = hh * 3.0; gor.spos[i * 3 + 2] = Math.sin(a) * (r0 + hh * 0.4);
  }
  gor.sgeo.attributes.position.needsUpdate = true;
}
