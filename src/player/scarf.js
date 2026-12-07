import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { GAME, player } from '../game/state.js';
import { B } from './character.js';
import { prog } from '../game/souls.js';

// Cachecol: comprimento cresce com o nível; as pontas esvoaçam para trás ao correr e pular
export let SCARF_BASE = null;
export function updateScarf(t, speed) {
  const m = B.Bufanda; if (!m) return;
  const g = m.geometry, P = g.attributes.position;
  if (!SCARF_BASE) { SCARF_BASE = P.array.slice(); m.frustumCulled = false; }
  const k = 1 + Math.min(1.4, 0.22 * prog.level), bulk = 1 + 0.03 * Math.min(prog.level, 8);
  const runF = smooth(1.5, 12, speed), y0 = -0.05;
  for (let i = 0; i < P.count; i++) {
    const x = SCARF_BASE[i * 3], y = SCARF_BASE[i * 3 + 1], z = SCARF_BASE[i * 3 + 2];
    if (y >= y0) { P.setXYZ(i, x * bulk, y, z * bulk); continue; }
    const dy = (y0 - y) * k;                                   // distância ao longo da ponta
    const a = 0.06 + runF * 1.15 + player.airW * 0.45 + Math.sin(t * (2 + runF * 9) - dy * (4 + runF * 7)) * (0.05 + 0.2 * runF);
    P.setXYZ(i, x * bulk * (1 + 0.15 * runF * dy), y0 - dy * Math.cos(a), z * bulk - dy * Math.sin(a));
  }
  P.needsUpdate = true;
  g.computeVertexNormals();
}

// cachecol: vermelho com vida cheia, perde a cor conforme o dano
export const SCARF_GRAY = new THREE.Color('#4c4c4f');
export let SCARF = null;
let shown = 1, last = performance.now();   // cor exibida: desliza até a vida atual em vez de pular a cada golpe
export function updateScarfColor() {
  if (!SCARF && B.Bufanda) { SCARF = B.Bufanda.material.clone(); SCARF.userData.red = SCARF.color.clone(); SCARF.userData.em = SCARF.emissive.clone(); B.Bufanda.material = SCARF; }
  if (!SCARF) return;
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  const alvo = Math.max(0, Math.min(1, GAME.hp / GAME.maxHp));   // linear: cada ferida tira a mesma parte do vermelho
  shown += (alvo - shown) * (1 - Math.exp(-dt * 3));
  SCARF.color.copy(SCARF_GRAY).lerp(SCARF.userData.red, shown);
  SCARF.emissive.copy(SCARF.userData.em).multiplyScalar(shown * shown);   // o brilho some mais depressa que a cor
}
