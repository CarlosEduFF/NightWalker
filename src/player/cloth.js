import * as THREE from 'three';
import { B } from './character.js';

// Tecido solto: manto e trapos balançam com o movimento (inércia + brisa).
// Mangas, hakama e o resto da roupa seguem os ossos por skinning (malha 'Corpo'), então não passam por aqui.
// Cada peça deforma seus vértices: quanto mais longe da fixação, mais o pano segue o vento.
const CLOTH = [
  // group: índice do material cuja malha balança (as outras partes ficam fixas) · inset: quanto da ponta de cima fica presa
  { name: 'Manto', inset: 0.12, k: 0.07, idle: 0.012 },
  { name: 'Trapos', inset: 0.03, k: 0.09, idle: 0.014 },
];
const S = new Map();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion();

function setup(c, m) {
  const P = m.geometry.attributes.position, n = P.count, g = m.geometry;
  const inGroup = new Uint8Array(n);
  if (c.group == null || !g.groups.length) inGroup.fill(1);
  else {
    const gr = g.groups[c.group], ix = g.index.array;
    for (let i = gr.start; i < gr.start + gr.count; i++) inGroup[ix[i]] = 1;
  }
  let top = -1e9, bot = 1e9, cx = 0, cz = 0, cnt = 0;
  for (let i = 0; i < n; i++) if (inGroup[i]) { const y = P.getY(i); top = Math.max(top, y); bot = Math.min(bot, y); cx += P.getX(i); cz += P.getZ(i); cnt++; }
  top -= c.inset; const len = Math.max(0.05, top - bot);
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) if (inGroup[i]) { const t = Math.min(1, Math.max(0, (top - P.getY(i)) / len)); w[i] = t * t * (3 - 2 * t) * 0.6 + t * 0.4; }
  m.frustumCulled = false;
  const st = { base: P.array.slice(), w, len, sample: new THREE.Vector3(cx / cnt, bot, cz / cnt), prev: null, off: new THREE.Vector3() };
  S.set(m, st); return st;
}

export function updateCloth(dt, t) {
  if (dt <= 0) return;
  for (const c of CLOTH) {
    const m = B[c.name]; if (!m || !m.geometry || !m.geometry.attributes.position) continue;
    const st = S.get(m) || setup(c, m);
    m.updateWorldMatrix(true, false);
    _p.copy(st.sample).applyMatrix4(m.matrixWorld);
    if (st.prev) {
      // velocidade da ponta do pano -> deslocamento oposto, suavizado (o pano fica para trás e volta)
      const v = _p.clone().sub(st.prev).divideScalar(dt);
      if (v.length() > 14) v.setLength(14);
      const target = v.multiplyScalar(-c.k);
      if (target.length() > st.len * 0.45) target.setLength(st.len * 0.45);
      st.off.lerp(target, 1 - Math.exp(-dt * 8));
    } else st.prev = new THREE.Vector3();
    st.prev.copy(_p);
    m.getWorldQuaternion(_q).invert();
    const o = st.off.clone().applyQuaternion(_q);
    const P = m.geometry.attributes.position, b = st.base, w = st.w;
    for (let i = 0; i < P.count; i++) {
      const k = w[i]; if (k === 0) continue;
      const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2];
      const wave = c.idle * k * Math.sin(t * 1.7 + y * 7 + x * 11) , wave2 = c.idle * k * Math.cos(t * 1.3 + y * 6 + z * 10);
      P.setXYZ(i, x + o.x * k + wave, y + o.y * k - Math.abs(o.x + o.z) * 0.25 * k, z + o.z * k + wave2);
    }
    P.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
}
