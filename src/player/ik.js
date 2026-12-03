import { M4, Q4, V3, clamp } from '../core/math.js';
import { B } from './character.js';

// ---------- IK analítico de dois ossos (ombro-cotovelo-punho), com vetor de polo para o cotovelo ----------
export const _q = new Q4(), _p = new V3(), _s = new V3();
export function solveArm(S, target, pole, w) {
  if (w <= 0.001) return;
  const ua = B['UpperArm_' + S], fa = B['Forearm_' + S], hd = B['Hand_' + S];
  const fkU = ua.quaternion.clone(), fkF = fa.quaternion.clone(), fkH = hd.quaternion.clone();
  const tp = new V3(), tq = new Q4(); target.decompose(tp, tq, _s);
  const pq = ua.parent.getWorldQuaternion(new Q4());
  const sp = ua.getWorldPosition(new V3());
  const L1 = fa.position.length(), L2 = hd.position.length();
  const D = tp.clone().sub(sp); let d = D.length(); const Dn = D.clone().divideScalar(d || 1);
  d = clamp(d, Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.002);
  const al = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const P = pole.clone().addScaledVector(Dn, -pole.dot(Dn));
  if (P.lengthSq() < 1e-6) P.set(0, -1, 0); P.normalize();
  const u = Dn.clone().multiplyScalar(Math.cos(al)).addScaledVector(P, Math.sin(al));   // direção do braço
  const E = sp.clone().addScaledVector(u, L1), W = sp.clone().addScaledVector(Dn, d);
  const f = W.sub(E); const z = f.addScaledVector(u, -f.dot(u)).normalize();
  const y = u.clone().negate(), x = new V3().crossVectors(y, z);
  const qU = new Q4().setFromRotationMatrix(new M4().makeBasis(x, y, z));
  const th = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  const qF = new Q4().setFromAxisAngle(new V3(1, 0, 0), -th);
  const ikU = pq.invert().multiply(qU);
  const ikH = qU.clone().multiply(qF).invert().multiply(tq);
  ua.quaternion.copy(fkU).slerp(ikU, w); fa.quaternion.copy(fkF).slerp(qF, w); hd.quaternion.copy(fkH).slerp(ikH, w);
  ua.updateMatrixWorld(true);
}
export function blendMat(A, Bm, t, lift = 0) {
  const pa = new V3(), qa = new Q4(), pb = new V3(), qb = new Q4();
  A.decompose(pa, qa, _s); Bm.decompose(pb, qb, _s);
  pa.lerp(pb, t); pa.y += lift * Math.sin(Math.PI * t);
  return new M4().compose(pa, qa.slerp(qb, t), new V3(1, 1, 1));
}
