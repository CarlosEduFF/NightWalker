import { heightAt } from '../world/terrain.js';
import { GAME, HURT, player } from './state.js';
import { ATK, DRAW } from '../player/combat.js';
import { updateSoulsUI } from './souls.js';
import { enemies, spawnAt } from '../enemies/shadows.js';

// Recomeçar depois da morte.
export function restart() {
  GAME.hp = GAME.maxHp; GAME.dead = false; GAME.lastHurt = -99; HURT.v = 0;
  player.pos.set(0, heightAt(0, 0), 0); player.vel = 0; player.vy = 0; player.air = false;
  DRAW.state = 'sheathed'; DRAW.T = 0; ATK.active = false; ATK.queued = false;
  updateSoulsUI();
  enemies.forEach((e) => spawnAt(e));
  document.getElementById('morte').classList.remove('on');
}
