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
import { ALMAS, atkMult, domMult, prog, saveProg, spawnSoul } from '../game/souls.js';
import { aviso, banner } from '../ui/overlays.js';
import { groundAt, keepOutOfTemple } from '../places/temple.js';
import { dropTerco } from '../player/rosary.js';
import { inSweep, orbHitBoss } from '../player/skills.js';
import { DOM } from '../player/dominio.js';
import { segDist, shadowMaterial } from './shadows.js';
import { quebrarLapide } from '../places/graveyard.js';

// ---------------------------------------------------------------- chefe: Ikari (怒), o gorila da cólera
// Feito da mesma sombra das outras, com corpo de gorila: nasce do chão diante da lápide.
// Como matar: o corpo é duro demais. Cada braço tem vida própria (brilha vermelho, mais forte quando golpeia);
// braço partido pende sem força e leva embora os ataques dele. Com os dois partidos, as brasas do peito ficam
// expostas e Ikari entra em fúria: só então o peito sente a lâmina.
export const ARM_HP = 35, CORE_HP = 50;
export const BOSS = { state: 'none', t: 0, hp: 0, max: ARM_HP * 2 + CORE_HP, pos: new V3(), yaw: 0, inv: 0, flash: 0, cool: 2, ph: 0, dash: new V3(), hitDone: false, kind: '',
  arms: [{ hp: ARM_HP, broken: false }, { hp: ARM_HP, broken: false }], core: CORE_HP, atkArm: 1, target: new V3(), warned: false };
const furia = () => BOSS.arms.every((a) => a.broken);
export const BS = 1.3;                                           // escala do gorila (~3,5 m)
export const gor = (() => {
  const g = new THREE.Group(); g.visible = false; g.scale.setScalar(BS); scene.add(g);
  const mats = [];
  const mk = (geo, seed, parent, x = 0, y = 0, z = 0) => { const m = shadowMaterial(seed, true); mats.push(m); const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.renderOrder = 2; parent.add(me); return me; };
  const sph = (rx, ry, rz) => new THREE.SphereGeometry(1, 22, 16).scale(rx, ry, rz);
  const cone = (r, h) => new THREE.ConeGeometry(r, h, 8).translate(0, h / 2, 0);                 // base na origem, ponta em +y
  const spike = (geo, seed, parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = mk(geo, seed, parent, x, y, z); m.rotation.set(rx, ry, rz); return m; };
  const body = new THREE.Group(); body.position.y = 1.15; g.add(body);
  mk(sph(0.75, 0.85, 0.6), 0.11, body, 0, 0.72, 0.1).rotation.x = 0.55;      // tronco
  mk(sph(1.02, 0.56, 0.64), 0.21, body, 0, 1.25, 0.45).rotation.x = 0.35;    // peito e ombros enormes
  const head = new THREE.Group(); head.position.set(0, 1.45, 0.95); body.add(head);
  mk(sph(0.33, 0.35, 0.36), 0.31, head, 0, 0.05, 0.12);
  mk(sph(0.36, 0.09, 0.14), 0.36, head, 0, 0.22, 0.36);                     // arcada da testa
  mk(sph(0.27, 0.17, 0.23), 0.41, head, 0, -0.17, 0.3);                     // mandíbula
  mk(sph(0.13, 0.08, 0.11), 0.43, head, 0, -0.03, 0.46);                    // focinho
  for (const s of [-1, 1]) {
    spike(cone(0.075, 0.5), 0.45, head, s * 0.2, 0.28, 0.0, -0.5, 0, -s * 0.55);   // chifres, abertos para fora e para trás
    spike(cone(0.045, 0.2), 0.46, head, s * 0.11, -0.2, 0.42, 0.25, 0, -s * 0.15);  // presas
    mk(sph(0.075, 0.1, 0.04), 0.47, head, s * 0.35, 0.05, 0.02);                    // orelhas
    mk(sph(0.11, 0.17, 0.13), 0.48, head, s * 0.27, -0.04, 0.28);                   // maçãs do rosto
    mk(sph(0.1, 0.05, 0.05), 0.49, head, s * 0.13, 0.17, 0.4).rotation.z = -s * 0.35;   // sobrancelha pesada
  }
  const eyes = [-1, 1].map((s) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(5, 0.3, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sp.scale.set(0.16, 0.1, 1); sp.position.set(s * 0.12, 0.12, 0.46); sp.renderOrder = 3; head.add(sp); return sp;
  });
  const arms = [1, -1].map((s) => {
    const m0 = mats.length;
    const sh = new THREE.Group(); sh.position.set(s * 0.98, 1.25, 0.5); sh.rotation.order = 'YXZ'; body.add(sh);
    mk(new THREE.CapsuleGeometry(0.27, 0.85, 4, 10).translate(0, -0.55, 0), 0.5 + s * 0.05, sh);
    const el = new THREE.Group(); el.position.y = -1.1; sh.add(el);
    mk(new THREE.CapsuleGeometry(0.24, 0.8, 4, 10).translate(0, -0.5, 0), 0.6 + s * 0.05, el);
    mk(sph(0.31, 0.27, 0.33), 0.7 + s * 0.05, el, 0, -1.05, 0.05);              // punho
    mk(sph(0.3, 0.3, 0.3), 0.72 + s * 0.05, el, 0, 0.02, 0);                    // cotovelo
    spike(cone(0.07, 0.34), 0.74, el, 0, 0.0, -0.2, -1.6);                      // espinho do cotovelo
    for (let i = -1; i <= 1; i++) spike(cone(0.055, 0.26), 0.76, el, i * 0.13, -1.26, 0.2, Math.PI - 0.35);   // garras do punho
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(4, 0.3, 0.15), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0 }));
    glow.scale.setScalar(0.9); glow.position.set(0, -0.6, 0.15); glow.renderOrder = 3; el.add(glow);              // o ponto fraco: brilha no antebraço
    return { sh, el, s, glow, mats: mats.slice(m0) };
  });
  const legs = [1, -1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.45, 0, -0.2); body.add(hip);
    mk(new THREE.CapsuleGeometry(0.28, 0.4, 4, 10).translate(0, -0.35, 0), 0.8, hip);
    const kn = new THREE.Group(); kn.position.y = -0.6; hip.add(kn);
    mk(new THREE.CapsuleGeometry(0.23, 0.35, 4, 10).translate(0, -0.3, 0), 0.85, kn);
    mk(sph(0.23, 0.12, 0.36), 0.9, kn, 0, -0.55, 0.12);
    for (let i = -1; i <= 1; i++) spike(cone(0.05, 0.22), 0.92, kn, i * 0.1, -0.56, 0.42, Math.PI / 2 - 0.15);   // garras dos pés
    mk(sph(0.27, 0.27, 0.27), 0.93, kn, 0, 0.0, 0.05);                           // joelho
    return { hip, kn };
  });
  // pescoço grosso, espinhos do dorso e dos ombros, e as brasas da cólera no peito
  mk(sph(0.5, 0.38, 0.42), 0.5, body, 0, 1.4, 0.72);
  for (let i = 0; i < 7; i++) { const u = i / 6; spike(cone(0.1 - 0.03 * u, 0.42 - 0.18 * u), 0.52 + u * 0.05, body, 0, 0.95 + u * 0.8, -0.5 + u * 0.82, -0.95 + 0.25 * u); }
  for (const s of [-1, 1]) {
    spike(cone(0.11, 0.46), 0.55, body, s * 0.95, 1.55, 0.35, -0.2, 0, -s * 0.75);    // ombros
    spike(cone(0.07, 0.3), 0.56, body, s * 0.62, 1.7, 0.2, -0.5, 0, -s * 0.4);
  }
  const brasa = new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(4, 0.25, 0.12), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
  const cores = [[0, 1.15, 1.06, 0.55], [-0.38, 1.0, 1.0, 0.3], [0.35, 1.28, 1.0, 0.28], [0.1, 0.8, 0.82, 0.26]].map(([x, y, z, sc]) => {
    const sp = new THREE.Sprite(brasa.clone()); sp.scale.setScalar(sc); sp.position.set(x, y, z); sp.renderOrder = 3; body.add(sp); return sp;
  });
  // fumaça em volta
  const SN = 60, spos = new Float32Array(SN * 3), sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  const smoke = new THREE.Points(sgeo, new THREE.PointsMaterial({ map: smokeTex, color: '#060606', size: 0.9, transparent: true, opacity: 0.55, depthWrite: false }));
  smoke.frustumCulled = false; g.add(smoke);
  const sseed = Array.from({ length: SN }, () => [rand() * 6.28, rand(), 0.4 + rand() * 0.6, 0.4 + rand()]);
  return { g, mats, body, head, eyes, cores, arms, legs, smoke, sgeo, spos, sseed };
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
// alvo do salto (anel vermelho no chão), onda do rugido e a pedra arremessada
const marker = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.4, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.15, 0.1), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
marker.rotation.x = -Math.PI / 2; scene.add(marker);
const shock = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.2, 0.15), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }));
shock.rotation.x = -Math.PI / 2; scene.add(shock);
const SHOCK_R = 11, SHOCK_T = 1.1;
let shockT = 9, shockHit = false;
const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshStandardMaterial({ color: '#2b2a28', roughness: 1, flatShading: true }));
rock.visible = false; rock.castShadow = true; scene.add(rock);
const rockV = new V3();
let rockFly = false;

export function bossUI(show) { document.getElementById('chefe').classList.toggle('on', show); }
export function summonBoss() {
  if (BOSS.state !== 'none' && BOSS.state !== 'dead') return;
  const away = new V3(player.pos.x - TOMB.x, 0, player.pos.z - TOMB.z); if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
  BOSS.pos.set(TOMB.x, 0, TOMB.z).addScaledVector(away, -4.2);   // ergue-se atrás da lápide, diante do andarilho
  BOSS.yaw = Math.atan2(player.pos.x - BOSS.pos.x, player.pos.z - BOSS.pos.z);
  BOSS.state = 'rise'; BOSS.t = 0; BOSS.hp = BOSS.max; BOSS.cool = 2; BOSS.inv = 0; BOSS.core = CORE_HP; BOSS.warned = false;
  BOSS.arms.forEach((a) => { a.hp = ARM_HP; a.broken = false; });
  gor.mats.forEach((m) => { m.uniforms.uDis.value = 0; });
  gor.eyes.forEach((e) => e.material.opacity = 1);
  gor.g.visible = true;
  crack.position.set(BOSS.pos.x, heightAt(BOSS.pos.x, BOSS.pos.z) + 0.03, BOSS.pos.z);
  bossUI(true); aviso('O chão se abre…', 2500);
}
// dano numa parte: 0 / 1 = braço, 'core' = peito (só na fúria)
function hurtPart(part, n) {
  if (BOSS.inv > 0 || BOSS.state === 'dying' || BOSS.state === 'dead') return;
  const dmg = n * atkMult();
  BOSS.inv = 0.16; BOSS.flash = 1; FX.hitStop = Math.max(FX.hitStop, 0.05); FX.shake = Math.max(FX.shake, 0.1);
  if (part === 'core') { BOSS.core -= dmg; if (BOSS.core <= 0) { BOSS.core = 0; bossDie(); } }
  else {
    const a = BOSS.arms[part]; if (a.broken) return;
    a.hp -= dmg;
    if (a.hp <= 0) {
      a.hp = 0; a.broken = true;
      const at = gor.arms[part].el.getWorldPosition(new V3());
      smokeBurst.emit(at, 90, 5, 1.2, 1.6); sparks.emit(at, 60, 8, 1.2, 0.7);
      gor.arms[part].mats.forEach((m) => { m.uniforms.uDis.value = 0.5; });
      FX.shake = 0.45; FX.hitStop = 0.15; BOSS.state = 'stagger'; BOSS.t = 0;
      if (furia()) banner('A CÓLERA ESTÁ EXPOSTA', 'os dois braços se partiram · golpeie as brasas do peito', 4500);
      else aviso('Um braço de Ikari se partiu!', 3000);
    }
  }
  BOSS.hp = BOSS.arms[0].hp + BOSS.arms[1].hp + BOSS.core;
}
// parte preferida para um dano sem ponto (aparar, golpes em área): o braço mais perto do andarilho, ou o peito na fúria
function nearestPart() {
  if (furia()) return 'core';
  let best = -1, bd = 1e9;
  gor.arms.forEach((a, i) => { if (BOSS.arms[i].broken) return; const d = a.el.getWorldPosition(new V3()).distanceTo(player.pos); if (d < bd) { bd = d; best = i; } });
  return best;
}
export function hurtBoss(n) { const p = BOSS.arms[BOSS.atkArm] && !BOSS.arms[BOSS.atkArm].broken ? BOSS.atkArm : nearestPart(); if (p !== -1) hurtPart(p, n); }
export function bossDie() {
  BOSS.state = 'dying'; BOSS.t = 0;
  const c = BOSS.pos.clone(); c.y += 2;
  smokeBurst.emit(c, 160, 6, 1.5, 2.2); sparks.emit(c, 90, 9, 1.5, 0.8);
  FX.shake = 0.5; FX.hitStop = 0.25;
  prog.kills += 10; prog.ikari = true; saveProg();       // o Ikari conta como 10 sombras para as flores
  for (let i = 0; i < ALMAS.ikari; i++) spawnSoul(BOSS.pos.clone().add(new V3((rand() - .5) * 2, 0.5 + rand(), (rand() - .5) * 2)), i * 0.08);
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
  const fu = furia(), rage = fu ? 1.3 : 1;   // na fúria: mais rápido e com menos pausa
  gor.cores.forEach((c, i) => { c.material.opacity = (0.55 + 0.35 * Math.sin(t * (fu ? 9 : 3) + i * 1.7)) * (BOSS.state === 'rise' ? Math.min(1, BOSS.t / 3) : 1); c.scale.setScalar(c.userData.s0 ||= c.scale.x); if (fu) c.scale.multiplyScalar(1.8 + 0.2 * Math.sin(t * 9 + i)); });   // as brasas pulsam
  let armHot = [0, 0];   // brilho do ponto fraco de cada braço (mais forte no golpe)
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
  marker.material.opacity = 0;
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
      const sp = (d > 2.7 ? (d > 10 ? 5.4 : 3.4) : 0) * rage;
      BOSS.pos.addScaledVector(fwd, sp * dt); BOSS.ph += dt * (2.2 + sp * 0.9);
      P = walkPose(BOSS.ph, Math.min(1, sp / 3), t);
      BOSS.cool -= dt;
      if (BOSS.cool <= 0 && !GAME.dead) {
        const vivos = [0, 1].filter((i) => !BOSS.arms[i].broken), pick = (l) => l[Math.floor(rand() * l.length)];
        let next = null;
        if (d < 3.2) next = pick(vivos.length ? ['slam', 'swipe', 'swipe', 'rugido'] : ['rugido', 'charge']);
        else if (d > 5 && d < 17) next = pick(vivos.length ? ['charge', 'salto', 'pedra', 'rugido'] : ['charge', 'salto', 'salto']);
        else if (d >= 17 && vivos.length) next = 'pedra';
        if (next) {
          BOSS.state = next; BOSS.t = 0; BOSS.hitDone = false;
          if (vivos.length) BOSS.atkArm = pick(vivos);
          if (next === 'salto') BOSS.target.set(player.pos.x, 0, player.pos.z);
          BOSS.cool = (1.3 + rand() * 1.2) / rage;
        }
      }
      break;
    }
    case 'slam': {                                       // ergue os dois punhos e esmaga o chão
      armHot = [1, 1];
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
      const sweep = smooth(0.35, 0.6, BOSS.t), sg = BOSS.atkArm === 1 ? 1 : -1;   // varre com o braço que ainda tem
      if (BOSS.t < 0.35) face(5);
      armHot[BOSS.atkArm] = 1;
      const golpe = { x: -1.45, y: lerp(1.1 * sg, -1.4 * sg, sweep), z: -0.1 * sg, el: -0.2 }, outro = { x: -0.5, z: 0.2 * sg, el: -0.3 };
      P = { ...walkPose(0, 0, t), by: lerp(0.5 * sg, -0.6 * sg, sweep), arms: BOSS.atkArm === 1 ? [outro, golpe] : [golpe, outro] };
      k = 1 - Math.exp(-dt * (BOSS.t > 0.35 && BOSS.t < 0.6 ? 25 : 8));
      if (BOSS.t >= 0.47 && !BOSS.hitDone) { BOSS.hitDone = true; if (d < 3.4 && to.dot(fwd) > 0.3 && !airborne) hitPlayer(12, 1.8); }
      if (BOSS.t >= 1.1) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'charge': {                                     // agacha, mira e dispara correndo
      if (BOSS.t < 0.55) { face(6); BOSS.dash.copy(fwd); P = { ...walkPose(0, 0, t), bx: 0.75, bh: 0.92, arms: [{ x: -0.2, z: 0.3, el: -0.3 }, { x: -0.2, z: -0.3, el: -0.3 }] }; }
      else if (BOSS.t < 1.4) {
        BOSS.pos.addScaledVector(BOSS.dash, 15 * rage * dt); BOSS.ph += dt * 16; P = walkPose(BOSS.ph, 1.5, t); P.bx = 0.55;
        if (!BOSS.hitDone && d < 2.1) { BOSS.hitDone = true; hitPlayer(16, 3.2); }
        if (rand() < 0.6) smokeBurst.emit(BOSS.pos.clone(), 2, 1.5, 0.5, 0.8);
      } else P = { ...walkPose(0, 0, t), bx: 0.2, bh: 1.05 };
      if (BOSS.t >= 2.0) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'salto': {                                      // agacha, salta e cai onde o andarilho estava (anel vermelho avisa)
      marker.position.set(BOSS.target.x, heightAt(BOSS.target.x, BOSS.target.z) + 0.06, BOSS.target.z);
      marker.material.opacity = BOSS.t < 1.3 ? 0.35 + 0.35 * Math.sin(t * 14) : 0;
      if (BOSS.t < 0.6) { face(5); P = { ...walkPose(0, 0, t), bx: 0.9, bh: 0.8, arms: [{ x: 0.4, z: 0.3, el: -0.2 }, { x: 0.4, z: -0.3, el: -0.2 }] }; BOSS.from = BOSS.pos.clone(); }
      else if (BOSS.t < 1.3) {
        const u = (BOSS.t - 0.6) / 0.7;
        BOSS.pos.lerpVectors(BOSS.from, BOSS.target, ease(u)); rise = 5 * Math.sin(Math.PI * u);
        P = { bx: -0.1, bh: 1.2, hx: -0.5, arms: [{ x: -2.8, z: 0.4, el: -0.5 }, { x: -2.8, z: -0.4, el: -0.5 }], legs: [{ x: -0.8, kn: 1.4 }, { x: -0.8, kn: 1.4 }] };
        armHot = [1, 1];
      } else {
        if (!BOSS.hitDone) {
          BOSS.hitDone = true;
          const at = BOSS.pos.clone(); at.y = heightAt(at.x, at.z) + 0.05;
          wave.position.copy(at); waveT = 0; FX.shake = 0.6;
          for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.28; smokeBurst.emit(at.clone().add(new V3(Math.cos(a) * 2, 0, Math.sin(a) * 2)), 2, 5, 0.6, 1.1); }
          if (d < 4.2 && !airborne) hitPlayer(22, 3);
        }
        P = { bx: 0.9, bh: 0.85, hx: -0.6, arms: [{ x: -0.9, z: 0.4, el: -0.1 }, { x: -0.9, z: -0.4, el: -0.1 }], legs: [{ x: -0.6, kn: 1.0 }, { x: -0.6, kn: 1.0 }] };   // aterrissa e fica aberto
      }
      if (BOSS.t >= 2.3) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'pedra': {                                      // arranca um bloco do chão e arremessa em arco
      const i = BOSS.atkArm, sg = i === 1 ? 1 : -1; armHot[i] = 1;
      face(5);
      const ergue = { x: lerp(-0.4, -2.9, smooth(0, 0.7, BOSS.t)), z: -0.2 * sg, el: -0.6 }, solta = { x: -1.2, z: -0.2 * sg, el: -0.1 }, outro = { x: -0.5, z: 0.25 * sg, el: -0.3 };
      const golpe = BOSS.t < 0.75 ? ergue : solta;
      P = { ...walkPose(0, 0, t), by: (BOSS.t < 0.75 ? 0.35 : -0.3) * sg, arms: i === 1 ? [outro, golpe] : [golpe, outro] };
      if (BOSS.t < 0.75) { rock.visible = true; gor.arms[i].el.localToWorld(rock.position.set(0, -1.15, 0.1)); }
      else if (!BOSS.hitDone) {
        BOSS.hitDone = true;
        const T = 0.95, aim = player.pos.clone();
        rockV.set((aim.x - rock.position.x) / T, (aim.y + 0.8 - rock.position.y) / T + 10 * T, (aim.z - rock.position.z) / T);   // gravidade 20
        rockFly = true; FX.shake = Math.max(FX.shake, 0.15);
      }
      if (BOSS.t >= 1.5) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'rugido': {                                     // ruge e solta uma onda rente ao chão: pule por cima dela
      face(3);
      const beat = Math.sin(t * 20);
      P = { bx: -0.3, bh: 1.32, hx: -0.6, arms: [{ x: -1.6, z: -0.6 + 0.3 * beat, el: -1.3 }, { x: -1.6, z: 0.6 + 0.3 * beat, el: -1.3 }], legs: [{ x: -0.1, kn: 0.2 }, { x: -0.1, kn: 0.2 }] };
      if (BOSS.t >= 0.55 && !BOSS.hitDone) { BOSS.hitDone = true; shockT = 0; shockHit = false; shock.position.set(BOSS.pos.x, BOSS.pos.y + 0.15, BOSS.pos.z); FX.shake = 0.4; HURT.v = Math.max(HURT.v, 0.2); }
      if (BOSS.t >= 1.5) { BOSS.state = 'chase'; BOSS.t = 0; }
      break;
    }
    case 'stagger': {                                    // braço partido: cambaleia e urra (aberto para golpes)
      const w = Math.sin(BOSS.t * 9) * 0.15;
      P = { ...walkPose(0, 0, t), bx: 0.6 + w, bz: w, bh: 0.95, hx: 0.2 };
      if (BOSS.t >= 1.6) { BOSS.state = 'chase'; BOSS.t = 0; BOSS.cool = 0.8; }
      break;
    }
    case 'dying': {
      const r = Math.min(1, BOSS.t / 2.2);
      P = { bx: 1.3, bh: 0.55, hx: 0.5, arms: [{ x: -0.6, z: 0.6, el: -0.2 }, { x: -0.6, z: -0.6, el: -0.2 }], legs: [{ x: -1.2, kn: 2.0 }, { x: -1.2, kn: 2.0 }] };
      k = 1 - Math.exp(-dt * 3);
      gor.mats.forEach((m) => { m.uniforms.uDis.value = Math.max(0, r * 1.3 - 0.2); });
      gor.eyes.forEach((e) => e.material.opacity = Math.max(0, 1 - r * 2));
      gor.cores.forEach((c) => { c.material.opacity = Math.max(0, 1 - r * 2); });
      if (r >= 1) { BOSS.state = 'dead'; gor.g.visible = false; bossUI(false); rock.visible = false; marker.material.opacity = 0; }
      break;
    }
  }
  // árvores e pedras também bloqueiam o gorila
  // travado (andou quase nada perseguindo de longe): por um instante atravessa tudo para se soltar
  if (BOSS.state === 'chase' && d > 4) {
    BOSS.stuckT = (BOSS.stuckT || 0) + dt;
    if (BOSS.stuckT > 1.2) { if (BOSS.pos.distanceTo(BOSS.lastPos || BOSS.pos) < 0.6) BOSS.ghost = 1.5; BOSS.stuckT = 0; (BOSS.lastPos ||= new V3()).copy(BOSS.pos); }
  } else BOSS.stuckT = 0;
  BOSS.ghost = Math.max(0, (BOSS.ghost || 0) - dt);
  // (lápides do cemitério ele derruba; a lápide grande ele atravessa; colunas finas, grades e bambus não o seguram)
  for (let i = colliders.length - 1; i >= 0; i--) {
    const c = colliders[i]; if (c.temple || c.tomb) continue;
    const dx = BOSS.pos.x - c.x, dz = BOSS.pos.z - c.z, dd = Math.hypot(dx, dz);
    if (c.stone) { if (dd < c.r + 2.2) { quebrarLapide(c); colliders.splice(i, 1); } continue; }
    const r = c.r + 1.2;
    if (!BOSS.ghost && c.r >= 0.3 && dd < r && dd > 1e-4) { BOSS.pos.x = c.x + dx / dd * r; BOSS.pos.z = c.z + dz / dd * r; }
  }
  keepOutOfTemple(BOSS.pos);
  // corpo sólido: empurra o andarilho para fora
  if (BOSS.state !== 'dying' && BOSS.state !== 'rise' && d < 1.5 && !airborne) { player.pos.x = BOSS.pos.x + to.x * 1.5; player.pos.z = BOSS.pos.z + to.z * 1.5; }
  if (P.arms) P.arms = P.arms.map((A, i) => (BOSS.arms[i].broken ? { x: 0.25, y: 0, z: (i === 0 ? 1 : -1) * 0.35, el: -0.05 } : A));   // partido: pende
  gor.arms.forEach((a, i) => { a.glow.material.opacity = BOSS.arms[i].broken || BOSS.state === 'dying' ? 0 : 0.25 + 0.7 * armHot[i] * (0.75 + 0.25 * Math.sin(t * 16)); });
  poseGorilla(P, k);
  BOSS.pos.y = heightAt(BOSS.pos.x, BOSS.pos.z);
  gor.g.position.set(BOSS.pos.x, BOSS.pos.y + rise, BOSS.pos.z);
  gor.g.rotation.y = BOSS.yaw;
  gor.g.updateMatrixWorld(true);
  updateHazards(dt, airborne, hitPlayer);
  // lâmina × braços (o ponto fraco) e × corpo (duro até a fúria)
  const vulnerable = !['none', 'dead', 'dying', 'rise'].includes(BOSS.state);
  if (B.Espada) {
    const m = B.Espada.matrixWorld;
    const cur = [new V3(0, 0, -0.1).applyMatrix4(m), new V3(0, 0, -0.72).applyMatrix4(m)];
    if (striking && BOSS.inv <= 0 && vulnerable) {
      const segs = [[cur[0], cur[1]]]; if (prevBossBlade) segs.push([prevBossBlade[1], cur[1]], [prevBossBlade[0], prevBossBlade[1]]);
      const hits = (p, q, r) => segs.some(([b0, b1]) => segDist(b0, b1, p, q) < r);
      let arm = -1;
      gor.arms.forEach((a, i) => {
        if (arm >= 0 || BOSS.arms[i].broken) return;
        const s0 = a.sh.getWorldPosition(new V3()), e = a.el.getWorldPosition(new V3()), f = a.el.localToWorld(new V3(0, -1.1, 0.05));
        if (hits(s0, e, 0.45 * BS) || hits(e, f, 0.45 * BS)) arm = i;
      });
      const a0 = BOSS.pos.clone().add(new V3(0, 0.8 * BS, 0)), a1 = BOSS.pos.clone().add(new V3(0, 3.0 * BS, 0));
      if (arm >= 0) { hurtPart(arm, 1); sparks.emit(cur[1], 22, 6, 1.2, 0.45); smokeBurst.emit(cur[1], 10, 2, 1, 0.8); }
      else if (hits(a0, a1, 1.15 * BS)) {
        if (furia()) { hurtPart('core', 1); sparks.emit(cur[1], 26, 6, 1.2, 0.5); }
        else {   // a pele da cólera: a lâmina resvala
          BOSS.inv = 0.25; sparks.emit(cur[1], 10, 3, 0.6, 0.25); FX.hitStop = Math.max(FX.hitStop, 0.03);
          if (!BOSS.warned) { BOSS.warned = true; aviso('A pele da cólera é dura demais… mire nos braços que brilham', 3800); }
        }
      }
    }
    prevBossBlade = cur;
  }
  const areaMult = DOM.active ? domMult() : 1;
  if (vulnerable && inSweep(BOSS.pos, 1.5, true)) { BOSS.inv = 0; const p = nearestPart(); if (p !== -1) hurtPart(p, 4 * areaMult); }   // golpes em área cortam fundo
  if (vulnerable && orbHitBoss(BOSS.pos, 1.5)) { BOSS.inv = 0; const p = nearestPart(); if (p !== -1) hurtPart(p, 1); }        // cada conta arremessada
  document.getElementById('chefeFill').style.width = (100 * Math.max(0, BOSS.hp) / BOSS.max) + '%';
  for (let i = 0; i < gor.sseed.length; i++) {
    const [a0, h0, r0, sp] = gor.sseed[i], hh = (h0 + t * 0.1 * sp) % 1, a = a0 + t * sp * 0.5;
    gor.spos[i * 3] = Math.cos(a) * (r0 + hh * 0.4); gor.spos[i * 3 + 1] = hh * 3.0; gor.spos[i * 3 + 2] = Math.sin(a) * (r0 + hh * 0.4);
  }
  gor.sgeo.attributes.position.needsUpdate = true;
}

// a pedra em voo e a onda do rugido
function updateHazards(dt, airborne, hitPlayer) {
  if (!rockFly && BOSS.state !== 'pedra') rock.visible = false;   // interrompido antes de soltar
  if (rockFly) {
    rockV.y -= 20 * dt; rock.position.addScaledVector(rockV, dt); rock.rotation.x += dt * 6; rock.rotation.z += dt * 4;
    const toP = player.pos.clone().setY(player.pos.y + 0.9).sub(rock.position);
    if (toP.length() < 1.1) { rock.visible = false; rockFly = false; smokeBurst.emit(rock.position, 30, 3, 1, 1); hitPlayer(14, 2); }
    else if (rock.position.y < heightAt(rock.position.x, rock.position.z)) { rock.visible = false; rockFly = false; smokeBurst.emit(rock.position, 40, 4, 1, 1.2); sparks.emit(rock.position, 16, 4, 1, 0.4); FX.shake = Math.max(FX.shake, 0.15); }
  }
  shockT += dt;
  if (shockT < SHOCK_T) {
    const r = 1 + (SHOCK_R - 1) * (shockT / SHOCK_T);
    shock.scale.setScalar(r); shock.material.opacity = 0.8 * (1 - shockT / SHOCK_T);
    const dp = Math.hypot(player.pos.x - shock.position.x, player.pos.z - shock.position.z);
    if (!shockHit && Math.abs(dp - r) < 0.7 && !airborne) { shockHit = true; hitPlayer(10, 2); }
  } else shock.material.opacity = 0;
}
