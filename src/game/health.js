import { FX, GAME, HURT, SHIELD, SKILL } from './state.js';
import { ATK } from '../player/combat.js';
import { sparks } from '../fx/particles.js';
import { defCut } from './souls.js';

// ---- vida, dano e morte
// damage() devolve o que aconteceu: 'esquiva' (avanço), 'aparou' (golpe no instante certo), 'escudo' ou 'dano'.
// Quem ataca usa o retorno (ex.: a sombra aparada se desfaz). `from` é o ponto de impacto, para as faíscas.
export const PARRY_WIN = 0.16;   // segundos depois do clique em que um golpe recebido é aparado
export function damage(n, from) {
  if (GAME.dead) return 'nada';
  if (SKILL.inv > 0) return 'esquiva';
  if (n >= 4 && SKILL.unlocked.aparar && ATK.active && !ATK.heavy && ATK.t < PARRY_WIN) {
    FX.slowmo = 0.5; FX.shake = Math.max(FX.shake, 0.16); SKILL.parryFlash = 1;
    if (from) sparks.emit(from, 34, 6, 1.4, 0.5);
    return 'aparou';
  }
  // Escudo de Bênção: cada golpe gasta uma conta; o dano contínuo pequeno é bloqueado
  if (SHIELD.active) {
    if (n >= 4) { SHIELD.hits--; SHIELD.flash = 1; FX.shake = Math.max(FX.shake, 0.12); if (SHIELD.hits <= 0) { SHIELD.active = false; SHIELD.broke = 1; } }
    return 'escudo';
  }
  GAME.hp = Math.max(0, GAME.hp - n * (1 - defCut()));   // a resistência absorve parte do golpe
  GAME.lastHurt = GAME.time;
  HURT.v = Math.max(HURT.v, Math.min(1, 0.35 + n / 15));
  if (GAME.hp <= 0) die();
  return 'dano';
}
export function die() {
  GAME.dead = true; GAME.deadT = 0; ATK.active = false; ATK.queued = false; FX.shake = 0.3;
  document.getElementById('morte').classList.add('on');
}
