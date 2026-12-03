import { FX, GAME, HURT } from './state.js';
import { ATK } from '../player/combat.js';

// ---- vida, dano e morte
export function damage(n) {
  if (GAME.dead) return;
  GAME.hp = Math.max(0, GAME.hp - n);
  GAME.lastHurt = GAME.time;
  HURT.v = Math.max(HURT.v, Math.min(1, 0.35 + n / 15));
  if (GAME.hp <= 0) die();
}
export function die() {
  GAME.dead = true; GAME.deadT = 0; ATK.active = false; ATK.queued = false; FX.shake = 0.3;
  document.getElementById('morte').classList.add('on');
}
