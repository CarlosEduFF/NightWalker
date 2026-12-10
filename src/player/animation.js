import { lerp, smooth } from '../core/math.js';
import { player } from '../game/state.js';
import { B, REST } from './character.js';

// ---------- Ciclo de marcha: curvas por fase (0 = calcanhar toca o chão) ----------
// coxa: + = flexão para frente · joelho: + = dobra · pé: inclinação no mundo (+ = ponta para baixo)
export function loopCurve(keys) {
  return (p) => {
    p = ((p % 1) + 1) % 1;
    const n = keys.length;
    let i = n - 1;
    for (let k = 0; k < n; k++) if (keys[k][0] > p) { i = k - 1; break; }
    if (i < 0) i = n - 1;
    const k0 = keys[(i - 1 + n) % n], k1 = keys[i], k2 = keys[(i + 1) % n], k3 = keys[(i + 2) % n];
    let p1 = k1[0], p2 = k2[0]; if (p2 <= p1) p2 += 1;
    let pp = p; if (pp < p1) pp += 1;
    const t = (pp - p1) / (p2 - p1), t2 = t * t, t3 = t2 * t;
    const a = k0[1], b = k1[1], c = k2[1], d = k3[1];
    return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  };
}
export const GAIT = {
  walk: {
    thigh: loopCurve([[0, 0.42], [0.15, 0.32], [0.5, -0.1], [0.62, -0.24], [0.76, 0.12], [0.9, 0.46]]),
    knee: loopCurve([[0, 0.05], [0.12, 0.26], [0.4, 0.07], [0.6, 0.55], [0.72, 1.0], [0.86, 0.36], [0.96, 0.04]]),
    foot: loopCurve([[0, -0.26], [0.1, 0.0], [0.45, 0.02], [0.6, 0.55], [0.7, 0.28], [0.86, -0.12]]),
  },
  run: {
    thigh: loopCurve([[0, 0.5], [0.28, -0.3], [0.4, -0.45], [0.58, 0.15], [0.78, 0.9], [0.92, 0.66]]),
    knee: loopCurve([[0, 0.35], [0.14, 0.62], [0.32, 0.3], [0.5, 1.4], [0.65, 1.95], [0.82, 1.0], [0.95, 0.4]]),
    foot: loopCurve([[0, -0.08], [0.12, 0.0], [0.33, 0.65], [0.5, 0.5], [0.8, -0.15]]),
  },
};
export const setRot = (n, x = 0, y = 0, z = 0) => { const b = B[n]; if (b) b.rotation.set(REST[n].r.x + x, REST[n].r.y + y, REST[n].r.z + z); };

export function poseBody(dt, t, speed, ov) {
  const run = smooth(2.6, 4.4, speed), move = smooth(0.05, 1.0, speed);
  const kam = ov.kamae * (1 - run);                      // guarda média só quando não está correndo
  const air = ov.air || 0, dead = ov.dead || 0, pray = ov.pray || 0, sq = ov.squat || 0;
  // ciclos/s: passada casada com a velocidade; em alta velocidade a cadência tem teto e a passada alonga
  const freq = speed > 0.05 ? Math.min(speed / lerp(1.45, 3.0, run), 1.9 + 0.012 * speed) : 0;
  player.phase = (player.phase + dt * freq * (1 - air)) % 1;
  const ph = player.phase;
  const G = (k, p) => lerp(GAIT.walk[k](p), GAIT.run[k](p), run) * move;
  const sprint = smooth(6, 24, speed);
  const hipPitch = (0.2 * run + 0.35 * sprint) * move * (1 - air * 0.5) * (1 - dead);   // pélvis ~31° no sprint
  for (const [S, off] of [['L', 0], ['R', 0.5]]) {
    let th = G('thigh', ph + off), kn = G('knee', ph + off) + 0.03 + 0.12 * kam, fp = G('foot', ph + off);
    // no ar: pernas recolhidas (uma mais que a outra)
    th = lerp(th, S === 'L' ? 1.05 : 0.45, air); kn = lerp(kn, S === 'L' ? 1.7 : 1.15, air); fp = lerp(fp, 0.35, air);
    // morte: ajoelha
    th = lerp(th, S === 'L' ? 1.45 : 0.25, dead); kn = lerp(kn, S === 'L' ? 1.9 : 2.3, dead); fp = lerp(fp, S === 'L' ? 0.1 : 1.4, dead);
    // oração: ajoelha numa perna, tronco ereto
    th = lerp(th, S === 'L' ? 1.4 : 0.2, pray); kn = lerp(kn, S === 'L' ? 1.85 : 2.3, pray); fp = lerp(fp, S === 'L' ? 0.15 : 1.4, pray);
    // agachado: as duas pernas dobradas, pés no chão (andando agachado, um pouco da passada continua)
    const sqk = sq * (1 - 0.3 * move);
    th = lerp(th, S === 'L' ? 1.3 : 1.1, sqk); kn = lerp(kn, S === 'L' ? 2.05 : 1.95, sqk); fp = lerp(fp, 0, sqk);
    setRot('UpperLeg_' + S, -th - 0.06 * kam);
    setRot('Shin_' + S, kn);
    setRot('Foot_' + S, fp + th - kn + 0.06 * kam - hipPitch);
  }
  // pélvis: sobe e desce 2x por ciclo, gira com a perna que avança, inclina e desloca para a perna de apoio
  const gw = move * (1 - air);
  const c2 = Math.cos(2 * Math.PI * ph), s2 = Math.sin(2 * Math.PI * ph);
  const bob = lerp(0.016 * Math.cos(4 * Math.PI * (ph - 0.25)) - 0.008, 0.032 * Math.cos(4 * Math.PI * (ph - 0.4)) - 0.035, run) * gw;
  const hipYaw = -lerp(0.08, 0.13, run) * c2 * gw, hipRoll = lerp(0.045, 0.03, run) * s2 * gw, sway = lerp(0.022, 0.01, run) * s2 * gw;
  const breathe = Math.sin(t * 1.7) * (1 - move);
  B.Hips.position.set(REST.Hips.p.x + sway,
    REST.Hips.p.y + bob + ov.crouch - 0.05 * kam + breathe * 0.003 - 0.86 * (1 - Math.cos(hipPitch)) - 0.14 * (ov.land || 0) - 0.5 * dead - 0.48 * pray - 0.42 * sq,
    REST.Hips.p.z);
  setRot('Hips', 0.02 * move * (1 - run) + hipPitch + 0.15 * dead, hipYaw, hipRoll);
  // tronco: contra-rotação dos ombros, inclinação para frente ao correr
  const lean = lerp(0.03, 0.2, run) * move + 0.21 * sprint * move + ov.lean + 0.05 * kam + 0.12 * air + 0.45 * dead + 0.3 * sq;
  setRot('Spine', lean * 0.6 + breathe * 0.012, -hipYaw * 0.6 + ov.turn * 0.45, -hipRoll * 0.5);
  setRot('Chest', lean * 0.4 - breathe * 0.006, -hipYaw * 0.55 + ov.turn * 0.55, -hipRoll * 0.4);
  setRot('Neck', -lean * 0.5 - hipPitch * 0.55 + 0.5 * dead + 0.3 * pray, hipYaw * 0.1 - ov.turn * 0.45);
  setRot('Head', -lean * 0.35 - hipPitch * 0.45 + 0.3 * dead + 0.2 * pray + Math.sin(t * 1.3) * 0.01 * (1 - move), Math.sin(t * 0.37) * 0.05 * (1 - move) - ov.turn * 0.3);
  // braço direito: balança andando; para trás correndo (estilo ninja); aberto no ar
  const sw = Math.cos(2 * Math.PI * (ph + 0.04));
  const walkX = -sw * 0.28 * move, walkF = -(0.12 + 0.22 * Math.max(0, sw)) * move - 0.1 * (1 - move);
  setRot('UpperArm_R', lerp(lerp(walkX, 0.6 + 0.06 * sw, run), -0.3, air * 0.6) + 0.2 * dead, 0, lerp(lerp(0, -0.2, run), -0.5, air * 0.6));
  setRot('Forearm_R', lerp(walkF, -0.14 - 0.04 * sw, run) - 0.3 * air);
  setRot('Hand_R', lerp(0.1 * (1 - move), 0.45, run), lerp(0, 0.6, run));
  // braço esquerdo: solto, balançando em contra-fase com o direito. A mão só vai à espada quando o IK a chama
  // (saque, luta, embainhar: ver armsAndSword em combat.js). Correndo com a espada sacada, vai para trás.
  const h = ov.runHold || 0, rR = REST.UpperArm_R.r, fR = REST.Forearm_R.r, hR = REST.Hand_R.r;
  const walkXL = sw * 0.28 * move, walkFL = -(0.12 + 0.22 * Math.max(0, -sw)) * move - 0.1 * (1 - move);
  const dxL = lerp(lerp(walkXL, 0.6 - 0.06 * sw, run), -0.3, air * 0.6) + 0.2 * dead;
  const dzL = lerp(lerp(0, -0.2, run), -0.5, air * 0.6);
  const dfL = lerp(walkFL, -0.14 + 0.04 * sw, run) - 0.3 * air;
  B.UpperArm_L.rotation.set(lerp(rR.x + dxL, 0.6 + 0.06 * sw, h), 0, lerp(-rR.z - dzL, 0.2, h));
  B.Forearm_L.rotation.set(lerp(fR.x + dfL, -0.14, h), 0, 0);
  B.Hand_L.rotation.set(hR.x + lerp(0.1 * (1 - move), 0.45, run), -(hR.y + lerp(0, 0.6, run)), -hR.z);
  return { run, kam };
}
