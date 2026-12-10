import * as THREE from 'three';
import { params } from '../core/params.js';
import { M4, Q4, V3, clamp, ease, smooth } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { FX, GAME, SKILL, player } from '../game/state.js';
import { smokeBurst, sparks } from '../fx/particles.js';
import { prog } from '../game/souls.js';
import { B, LEFT_REST, REST, hero } from './character.js';
import { _q, blendMat, solveArm } from './ik.js';

// ---------- Empunhadura: onde fica o punho em relação à espada (eixo do cabo passa pelos dedos fechados) ----------
// Espada local: +Z = em direção ao kashira (ponta do cabo), -Z = lâmina, +Y = fio.
export const GRIP_Q = new Q4().setFromAxisAngle(new V3(1, 0, 0), Math.PI);
export const grip = (s, zg) => new M4().compose(new V3(s * 0.033, -0.104, zg), GRIP_Q, new V3(1, 1, 1));
export const GRIP_R = grip(-1, 0.06), GRIP_R_INV = GRIP_R.clone().invert();
export const GRIP_L_TSUKA = grip(1, 0.205), GRIP_L_SAYA = grip(1, -0.065);
export function swordPose(pos, bladeDir, edgeHint) {
  const z = bladeDir.clone().normalize().negate();
  const y = edgeHint.clone().addScaledVector(z, -edgeHint.dot(z)).normalize();
  return new M4().makeBasis(new V3().crossVectors(y, z), y, z).setPosition(pos);
}
export const CHUDAN = swordPose(new V3(0.0, 1.08, 0.4), new V3(-0.03, 0.42, 0.9), new V3(0, -1, 0.2));     // guarda média
export const CHIBURI = swordPose(new V3(-0.4, 1.0, 0.3), new V3(-0.35, -0.32, 0.88), new V3(0.15, -1, 0));  // fim do chiburi

// ---------- Saque (nukitsuke) e embainhar (noto) ----------
export const DRAW = { state: 'sheathed', T: 0, u: 0, phaseA: false };
export const T_END = 1.15;
export function drawParams() {
  const T = DRAW.T, sheath = DRAW.state === 'sheathing';
  const body = smooth(0.08, 0.5, T) * (1 - smooth(0.8, T_END, T));
  return {
    wR: smooth(0, 0.28, T),                                                  // mão direita vai ao cabo
    roll: smooth(0.05, 0.3, T) * (1 - smooth(0.85, T_END, T)),               // saya gira: fio para fora
    sb: smooth(0.3, 0.72, T) * (1 - smooth(0.85, T_END, T)),                 // sayabiki: mão esquerda puxa a saya
    out: 0.03 * smooth(0.27, 0.36, T) + 0.69 * Math.pow(smooth(0.36, 0.74, T), 1.5), // lâmina sai acelerando
    fB: smooth(0.72, T_END, T),                                              // lâmina livre → kamae
    lSaya: smooth(0, 0.25, T),
    lTsuka: sheath ? (DRAW.phaseA ? 1 - smooth(0.05, 0.55, DRAW.u) : 0) : smooth(0.82, 1.12, T),
    grabbed: T >= 0.27,
    turn: 0.42 * body + (sheath && DRAW.phaseA ? -0.18 * Math.sin(Math.PI * DRAW.u) : 0),
    lean: 0.13 * body + 0.04 * smooth(0.8, T_END, T),
    crouch: -0.05 * body - 0.01 * smooth(0.8, T_END, T),
    kamae: smooth(0.8, T_END, T),
  };
}
export function toggleDraw() {
  if (DRAW.state === 'sheathed') DRAW.state = 'drawing';
  else if (DRAW.state === 'drawn') { DRAW.state = 'sheathing'; DRAW.phaseA = true; DRAW.u = 0; }
}
export const FREEZE = params.has('T') ? +params.get('T') : null;   // teste: congela o saque num instante
export function stepDraw(dt) {
  if (FREEZE !== null) { DRAW.T = FREEZE; DRAW.state = FREEZE <= 0 ? 'sheathed' : FREEZE >= T_END ? 'drawn' : 'drawing'; return; }
  if (DRAW.state === 'drawing') { DRAW.T = Math.min(T_END, DRAW.T + dt * (DRAW.fast ? 3.2 : 1.2)); if (DRAW.T >= T_END) { DRAW.state = 'drawn'; DRAW.fast = false; } }
  else if (DRAW.state === 'sheathing') {
    if (DRAW.phaseA) { DRAW.u += dt / 0.6; if (DRAW.u >= 1) { DRAW.u = 1; DRAW.phaseA = false; } }
    else { DRAW.T = Math.max(0, DRAW.T - dt * 0.75); if (DRAW.T <= 0) DRAW.state = 'sheathed'; }
  }
}
export function applyKatana(P) {
  const k = B.Katana;
  k.quaternion.copy(REST.Katana.q)
    .multiply(_q.setFromAxisAngle(new V3(1, 0, 0), 0.14 * P.sb))
    .multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), -1.45 * P.roll));
  k.position.copy(REST.Katana.p).add(new V3(0, 0, -0.38 * P.sb).applyQuaternion(REST.Katana.q));
}
export function armsAndSword(P) {
  const KW = B.Katana.matrixWorld, HW = hero.matrixWorld, hq = hero.quaternion;
  // pose desejada da espada: dentro da saya (deslizando) ou livre (kamae / chiburi)
  const inSaya = KW.clone().multiply(new M4().makeTranslation(0, 0, P.out));
  let sword = inSaya;
  if (P.fB > 0) {
    const freeL = DRAW.state === 'sheathing' ? (DRAW.phaseA ? blendMat(CHUDAN, CHIBURI, ease(DRAW.u), 0.12) : CHIBURI) : (ATK.active ? attackPose() : GUARD);
    sword = blendMat(inSaya, HW.clone().multiply(freeL), ease(P.fB), DRAW.state === 'sheathing' ? 0.05 : 0.14);
  }
  solveArm('R', sword.clone().multiply(GRIP_R), new V3(-0.6, -0.7, -0.35).applyQuaternion(hq), P.wR);
  const esp = B.Espada;
  if (P.grabbed) {
    // a espada segue a mão de verdade (nunca se separa dela)
    const held = B.Hand_R.matrixWorld.clone().multiply(GRIP_R_INV);
    KW.clone().invert().multiply(held).decompose(esp.position, esp.quaternion, esp.scale);
  } else { esp.position.copy(REST.Espada.p); esp.quaternion.copy(REST.Espada.q); esp.scale.set(1, 1, 1); }
  esp.updateMatrixWorld(true);
  let L = KW.clone().multiply(LEFT_REST);
  if (P.lSaya > 0) L = blendMat(L, KW.clone().multiply(GRIP_L_SAYA), ease(P.lSaya));
  if (P.lTsuka > 0) L = blendMat(L, esp.matrixWorld.clone().multiply(GRIP_L_TSUKA), ease(P.lTsuka), 0.04);
  // a mão esquerda só pega a espada ao sacar/lutar/embainhar (smooth sobe com o saque); embainhada, o braço fica solto
  solveArm('L', L, new V3(0.65, -0.55, -0.5).applyQuaternion(hq), (1 - (P.runHold || 0)) * smooth(0, 0.25, DRAW.T));   // correndo sacado: mão esquerda solta
  const fist = P.grabbed || (P.wR > 0.8 && DRAW.state !== 'sheathed');
  if (B.Mao_R) B.Mao_R.visible = !fist;
  if (B.MaoPunho_R) B.MaoPunho_R.visible = fist;
}

// ---------- Golpes (clique / E): kesa-giri diagonal e yoko-giri horizontal, alternados ----------
// Cada golpe: preparação → corte (acelera, depois desacelera) → segura → volta ao chudan.
// Uma pose intermediária à frente garante que a lâmina passe pela frente do corpo, nunca por trás.
export const KESA = (() => {
  const dW = new V3(-0.15, 0.72, -0.68).normalize(), dM = new V3(0.12, 0.5, 0.86).normalize(), dE = new V3(0.55, -0.45, 0.7).normalize();
  const a1 = new V3().crossVectors(dW, dM).normalize(), a2 = new V3().crossVectors(dM, dE).normalize(), aM = a1.clone().add(a2).normalize();
  const fio = (ax, d) => new V3().crossVectors(ax, d);           // o fio aponta para onde a lâmina se move
  return {
    W: swordPose(new V3(-0.12, 1.6, 0.14), dW, fio(a1, dW)),       // sobre o ombro direito
    M: swordPose(new V3(0.0, 1.38, 0.42), dM, fio(aM, dM)),
    E: swordPose(new V3(0.13, 1.0, 0.36), dE, fio(a2, dE)),        // termina embaixo, à esquerda
  };
})();
export const YOKO = (() => {
  const P = (pos, d) => { const v = new V3(...d).normalize(); return swordPose(new V3(...pos), v, new V3(v.z, 0, -v.x)); };
  return { W: P([-0.36, 1.28, 0.14], [-0.62, 0.05, -0.78]), M: P([0.0, 1.25, 0.42], [0, 0.05, 1]), E: P([0.26, 1.2, 0.36], [0.85, 0, 0.45]) };
})();
// Ataque pesado (△ / R): kiriotoshi, corte vertical de cima para baixo. Prepara devagar, corta rápido e,
// no fim do corte, a lâmina bate no chão e solta uma onda curta à frente (usa o golpe em área de SKILL.sweep).
export const HEAVY = (() => {
  const dW = new V3(0, 0.8, -0.6).normalize(), dM = new V3(0, 0.45, 0.89).normalize(), dE = new V3(0, -0.55, 0.83).normalize();
  const a1 = new V3().crossVectors(dW, dM).normalize(), a2 = new V3().crossVectors(dM, dE).normalize(), aM = a1.clone().add(a2).normalize();
  const fio = (ax, d) => new V3().crossVectors(ax, d);
  return {
    W: swordPose(new V3(0.0, 1.66, 0.08), dW, fio(a1, dW)),        // acima da cabeça, ponta para trás
    M: swordPose(new V3(0.0, 1.45, 0.45), dM, fio(aM, dM)),
    E: swordPose(new V3(0.0, 0.84, 0.44), dE, fio(a2, dE)),        // termina baixo, à frente
  };
})();
// Corte rasteiro (agachado): meia-lua rente ao chão, da direita para a esquerda
export const LOWCUT = (() => {
  const P = (pos, d) => { const v = new V3(...d).normalize(); return swordPose(new V3(...pos), v, new V3(v.z, 0, -v.x)); };
  return { W: P([-0.42, 0.62, 0.12], [-0.75, -0.25, -0.6]), M: P([0.0, 0.42, 0.5], [0, -0.3, 1]), E: P([0.45, 0.5, 0.24], [0.85, -0.25, 0.45]) };
})();
// Fincar / mergulho: ergue a lâmina com a ponta para cima e crava no chão à frente
export const PLANT = (() => {
  const P = (pos, d) => swordPose(new V3(...pos), new V3(...d).normalize(), new V3(0, 0, 1));
  return { W: P([0, 1.62, 0.3], [0, 0.9, 0.42]), M: P([0, 1.2, 0.5], [0, -0.55, 0.83]), E: P([0, 0.8, 0.5], [0, -0.98, 0.18]) };
})();
export const HEAVY_R = 2.8, HEAVY_COOL = 0.5;
// Estilos de golpe: light (rápido, alterna kesa/yoko), fin (terceiro corte), heavy (kiriotoshi), low (rasteiro),
// plant (fincar) e plunge (mergulho). ATK.t corre no "tempo do golpe rápido"; cada estilo tem o seu ritmo.
export const ATK = { active: false, t: 0, kind: 1, queued: false, keys: KESA, from: null, heavy: false, hit: false, cool: 0, style: 'light', chain: 0 };
export const TW = 0.085, TM = 0.125, TE = 0.165, TH = 0.22, ATK_DUR = 0.42;   // preparação, meio, fim do corte, segura, volta
// Combos: sequências de □ (L) e △ (H) seguidas (no máximo SEQ_GAP s entre os toques), liberadas pelo nível de vida.
// player/moves.js lê a sequência; o Terceiro Corte (□□□) sai pela corrente de golpes emendados aqui embaixo.
export const COMBOS = [
  { seq: 'LLH', nome: 'Lua Partida', kj: '月', nivel: 1, desc: 'um giro com a lâmina que corta tudo em volta' },
  { seq: 'LLL', nome: 'Terceiro Corte', kj: '三', nivel: 2, desc: 'o terceiro golpe abre um corte largo à frente' },
  { seq: 'LHL', nome: 'Garra da Raposa', kj: '狐', nivel: 3, desc: 'um bote curto e um corte em leque; nada o atinge no bote' },
  { seq: 'LLLH', nome: 'Mil Pétalas', kj: '花', nivel: 4, desc: 'três giros seguidos que desfazem tudo em volta' },
];
export const comboAberto = (seq) => { const c = COMBOS.find((k) => k.seq === seq); return !!c && prog.level >= c.nivel; };
const RATE = {
  light: () => 1,
  fin: (t) => (t < TW ? 0.55 : t < TH ? 0.9 : 0.6),
  lua: (t) => (t < TW ? 0.5 : t < TH ? 0.85 : 0.55),
  heavy: (t) => (t < TW ? 0.25 : t < TH ? 0.9 : 0.45),
  low: (t) => (t < TW ? 0.7 : t < TH ? 1 : 0.6),
  plant: (t) => (t < TW ? 0.3 : t < TE ? 0.9 : t < TH ? 0.1 : 0.4),   // fica cravada um instante
  plunge: (t) => (t < TM ? 1.4 : player.air ? 0 : t < TH ? 1 : 0.5),  // segura a lâmina apontada até tocar o chão
};
const KEYS = { heavy: HEAVY, low: LOWCUT, plant: PLANT, plunge: PLANT, fin: KESA, lua: YOKO };
// Guarda atual: chudan parado/andando; correndo, a espada vai para trás numa mão só (estilo ninja)
export const RUN_HOLD = swordPose(new V3(-0.32, 0.92, -0.35), new V3(-0.15, 0.2, -1), new V3(0, -1, 0));
export let GUARD = CHUDAN.clone();
export function setGuard(m) { GUARD = m; }
// segmentos da lâmina no quadro anterior (o teste de corte acompanha o arco)
export const BLADE = { prev: null };
// pede um golpe: com a katana guardada, saca rápido e guarda o pedido; no meio de outro golpe, emenda
export function request(style = 'light') {
  if (GAME.dead) return;
  if (DRAW.state === 'sheathed') { DRAW.fast = true; toggleDraw(); ATK.queued = style; return; }
  if (DRAW.state !== 'drawn' || ATK.active || (style !== 'light' && ATK.cool > 0)) { ATK.queued = style; return; }
  startAttack(null, style);
}
export const attack = () => request('light');
export const heavyAttack = () => request('heavy');
export function startAttack(from, style = 'light') {
  ATK.active = true; ATK.t = 0; ATK.from = from; ATK.hit = false; BLADE.prev = null;
  if (style === 'light') {
    ATK.chain = from && ATK.style === 'light' ? ATK.chain + 1 : 0;   // golpes emendados
    if (ATK.chain >= 2 && comboAberto('LLL')) { style = 'fin'; ATK.chain = -1; }   // combo □□□
  } else ATK.chain = 0;
  ATK.style = style; ATK.heavy = !['light', 'fin', 'lua'].includes(style);
  if (style === 'light') { ATK.kind ^= 1; ATK.keys = ATK.kind ? YOKO : KESA; } else ATK.keys = KEYS[style];
}
// impactos: cada estilo solta a sua onda (SKILL.sweep), tremor e faíscas
const fwd = () => new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
function burst(at, n, big) {
  sparks.emit(at.clone().setY(at.y + 0.15), n, big ? 7 : 5, 1.2, 0.45);
  smokeBurst.emit(at.clone().setY(at.y + 0.3), Math.round(n * 0.8), big ? 3.2 : 2.4, 0.8, 0.9);
}
function heavyImpact() {
  const dir = fwd();
  SKILL.sweep = { origin: player.pos.clone(), dir, r: HEAVY_R, wait: 0, fire: false, k: 0.5 };
  FX.shake = Math.max(FX.shake, 0.26); FX.hitStop = Math.max(FX.hitStop, 0.06);
  burst(player.pos.clone().addScaledVector(dir, 1.3), 34, false);
}
const IMPACT = {
  lua: () => { SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r: 3.2, full: true, wait: 0, fire: false }; FX.shake = Math.max(FX.shake, 0.22); FX.hitStop = Math.max(FX.hitStop, 0.05); sparks.emit(player.pos.clone().setY(player.pos.y + 1), 40, 7, 1, 0.45); },
  heavy: heavyImpact,
  fin: () => { const dir = fwd(); SKILL.sweep = { origin: player.pos.clone(), dir, r: 2.6, cos: -0.1, wait: 0, fire: false, k: 0.48 }; FX.shake = Math.max(FX.shake, 0.15); sparks.emit(player.pos.clone().addScaledVector(dir, 1.2).setY(player.pos.y + 1), 26, 5, 1.2, 0.4); },
  low: () => { const dir = fwd(); SKILL.sweep = { origin: player.pos.clone(), dir, r: 2.3, cos: -0.35, y: 0.3, wait: 0, fire: false, k: 0.42 }; FX.shake = Math.max(FX.shake, 0.1); smokeBurst.emit(player.pos.clone().addScaledVector(dir, 1).setY(player.pos.y + 0.2), 16, 2, 0.6, 0.7); },
  plant: () => { SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r: 3.6, full: true, wait: 0, fire: false }; FX.shake = Math.max(FX.shake, 0.32); FX.hitStop = Math.max(FX.hitStop, 0.08); burst(player.pos.clone().addScaledVector(fwd(), 0.6), 50, true); },
  plunge: () => { SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r: 3.0, full: true, wait: 0, fire: false }; FX.shake = Math.max(FX.shake, 0.36); FX.hitStop = Math.max(FX.hitStop, 0.08); burst(player.pos.clone(), 56, true); },
};
const COOL = { heavy: HEAVY_COOL, plant: 0.8, plunge: 0.6, lua: 0.45 };
export const FREEZE_A = params.has('A') ? +params.get('A') : null;   // teste: congela o golpe num instante (?A=0.12&k=1)
export function stepAttack(dt) {
  if (FREEZE_A !== null) { ATK.active = true; ATK.t = FREEZE_A; ATK.keys = params.get('k') === '1' ? YOKO : KESA; return; }
  ATK.cool = Math.max(0, ATK.cool - dt);
  const next = () => {
    const st = ATK.queued === true ? 'light' : ATK.queued;
    if (st !== 'light' && (ATK.cool > 0 || (ATK.active && ATK.heavy))) return false;   // pesados não emendam em pesados
    ATK.queued = false; return st;
  };
  if (!ATK.active) { if (ATK.queued && DRAW.state === 'drawn') { const n = next(); if (n) startAttack(null, n); } return; }
  ATK.t += dt * RATE[ATK.style](ATK.t);
  const at = ATK.style === 'plunge' ? (ATK.t >= TM && !player.air) : ATK.t >= TE;
  if (!ATK.hit && at && IMPACT[ATK.style]) { ATK.hit = true; IMPACT[ATK.style](); }
  // emenda: o próximo golpe começa direto de onde o anterior terminou, sem voltar à guarda
  if (ATK.queued && ATK.t >= TH) { const n = next(); if (n) { startAttack(attackPose(), n); return; } }
  if (ATK.t >= ATK_DUR) { ATK.cool = Math.max(ATK.cool, COOL[ATK.style] || 0); ATK.active = false; }
}
export function attackPose() {
  const t = ATK.t, K = ATK.keys, from = ATK.from || GUARD;
  const seg = (a, b, t0, t1, f) => blendMat(a, b, f(clamp((t - t0) / (t1 - t0), 0, 1)));
  if (t < TW) return seg(from, K.W, 0, TW, ease);
  if (t < TM) return seg(K.W, K.M, TW, TM, (x) => x * x);
  if (t < TE) return seg(K.M, K.E, TM, TE, (x) => 1 - (1 - x) * (1 - x));
  if (t < TH) return K.E.clone();
  return seg(K.E, GUARD, TH, ATK_DUR, ease);
}
export function attackBody() {
  if (!ATK.active) return { turn: 0, lean: 0, crouch: 0, lunge: 0 };
  const t = ATK.t;
  const wind = smooth(0, TW, t) * (1 - smooth(TW, TM + 0.03, t));
  const hit = smooth(TW, TE, t) * (1 - smooth(TH, ATK_DUR, t)), cut = t > TW - 0.02 && t < TE + 0.04;
  switch (ATK.style) {
    case 'heavy': return { turn: -0.08 * wind + 0.1 * hit, lean: -0.1 * wind + 0.26 * hit, crouch: -0.1 * hit, lunge: cut ? 6 : 0 };   // inclina para trás e desce o corpo
    case 'lua': return { turn: -1.0 * wind + 1.3 * hit, lean: 0.2 * hit, crouch: -0.12 * hit, lunge: cut ? 2.5 : 0 };   // gira o corpo inteiro
    case 'fin': return { turn: -0.45 * wind + 0.55 * hit, lean: 0.16 * hit, crouch: -0.07 * hit, lunge: cut ? 5.5 : 0 };
    case 'low': return { turn: -0.25 * wind + 0.3 * hit, lean: 0.3 * Math.max(wind, hit), crouch: -0.12 * Math.max(wind, hit), lunge: cut ? 3 : 0 };
    case 'plant': return { turn: 0, lean: -0.12 * wind + 0.4 * hit, crouch: -0.3 * hit, lunge: 0 };
    case 'plunge': return { turn: 0, lean: 0.3 * Math.max(wind, hit), crouch: -0.25 * hit, lunge: 0 };
    default: return { turn: -0.3 * wind + 0.35 * hit, lean: 0.12 * hit, crouch: -0.045 * hit, lunge: cut ? 4.5 : 0 };
  }
}
// Rastro de luz da lâmina durante o corte
export const trail = (() => {
  const MAX = 24, pos = new Float32Array(MAX * 6), col = new Float32Array(MAX * 8), idx = [];
  for (let i = 0; i < MAX - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  mesh.frustumCulled = false; scene.add(mesh);
  const samples = [], base = new V3(0, 0, -0.12), tip = new V3(0, 0, -0.7), LIFE = 0.1;
  return {
    update(t, emit) {
      if (emit && B.Espada) { const m = B.Espada.matrixWorld; samples.unshift({ b: base.clone().applyMatrix4(m), p: tip.clone().applyMatrix4(m), t }); }
      while (samples.length > MAX || (samples.length && t - samples[samples.length - 1].t > LIFE)) samples.pop();
      col.fill(0);
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i], a = Math.max(0, 1 - (t - s.t) / LIFE);
        pos.set([s.b.x, s.b.y, s.b.z, s.p.x, s.p.y, s.p.z], i * 6);
        col.set([1, 1, 1, a * 0.06, 1, 1, 1, a * 0.6], i * 8);
      }
      for (let i = samples.length; i < MAX && samples.length; i++) pos.copyWithin(i * 6, (samples.length - 1) * 6, samples.length * 6);
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
})();
