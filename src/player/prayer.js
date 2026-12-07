import * as THREE from 'three';
import { preco } from '../core/params.js';
import { M4, V3, ease, rand } from '../core/math.js';
import { GAME, PRAYER, player } from '../game/state.js';
import { B, hero } from './character.js';
import { solveArm } from './ik.js';
import { ATK, DRAW, toggleDraw } from './combat.js';
import { particlePool, smokeTex } from '../fx/particles.js';
import { prog, saveProg } from '../game/souls.js';

// ---------------------------------------------------------------- Oração (segurar C)
// Habilidade própria, sem relação com o terço: o andarilho guarda a lâmina, ajoelha e reza com uma mão erguida
// (kata-te ogami). Rezando, a vida volta e as lanternas apagadas próximas se acendem aos poucos (places/lanterns.js).
// Enquanto reza não anda: as sombras aproveitam.
export const REZA_MAX_LV = 3;
export const rezaCura = () => 5 + 3 * prog.reza;            // vida por segundo
export const rezaForca = () => 1 + 0.3 * prog.reza;         // velocidade para acender as lanternas
export const rezaCost = () => preco(15 * Math.pow(2, prog.reza));
export function upgradeReza() {
  if (prog.reza >= REZA_MAX_LV || prog.souls < rezaCost()) return false;
  prog.souls -= rezaCost(); prog.reza++; saveProg();
  return true;
}

// luzinhas brancas que sobem enquanto reza
const motes = particlePool(90, new THREE.PointsMaterial({ map: smokeTex, color: new THREE.Color(2.2, 2.2, 2.3), size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));

export function updatePrayer(dt, want) {
  // para rezar, a katana volta à bainha
  if (want && DRAW.state === 'drawn' && !ATK.active) toggleDraw();
  PRAYER.active = want && DRAW.state === 'sheathed' && !player.air && !GAME.dead;
  PRAYER.k += ((PRAYER.active ? 1 : 0) - PRAYER.k) * Math.min(1, dt * (PRAYER.active ? 3.5 : 6));
  if (PRAYER.active && PRAYER.k > 0.85) {
    PRAYER.t += dt;
    GAME.hp = Math.min(GAME.maxHp, GAME.hp + rezaCura() * dt);
    if (rand() < dt * 18) {
      const a = rand() * 6.28, r = 0.5 + rand() * 0.6;
      motes.emit(player.pos.clone().add(new V3(Math.cos(a) * r, 0.2 + rand() * 0.4, Math.sin(a) * r)), 1, 0.3, 4, 1.6);
    }
  } else PRAYER.t = 0;
  motes.update(dt, 0.6, 0.9);
}

// mão direita erguida diante do peito, dedos para cima, palma de lado (a esquerda segue no cabo da katana)
const POLE_R = new V3(-0.6, -0.7, -0.35);
export function prayArm(k) {
  if (k < 0.01 || !hero || !B.Chest) return;
  const q = hero.quaternion, fwd = new V3(0, 0, 1).applyQuaternion(q);
  const pos = B.Chest.getWorldPosition(new V3()).addScaledVector(fwd, 0.3).add(new V3(0, 0.02, 0));
  // eixos da mão: -Y aponta para os dedos, +Z para o polegar
  const Y = new V3(0, -1, 0), Z = fwd.clone().negate(), X = new V3().crossVectors(Y, Z);
  solveArm('R', new M4().makeBasis(X, Y, Z).setPosition(pos), POLE_R.clone().applyQuaternion(q), ease(k));
}
