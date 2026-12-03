import { SHRINES } from '../config.js';
import { heightAt } from '../world/terrain.js';
import { GAME, HURT, PRAYER, SHIELD, SPAWN, WORLD, player } from './state.js';
import { ATK, DRAW } from '../player/combat.js';
import { prog, updateSoulsUI } from './souls.js';
import { enemies, spawnAt } from '../enemies/shadows.js';

// Recomeçar depois da morte: no último santuário onde descansou (ou na clareira).
export function restart() {
  GAME.hp = GAME.maxHp; GAME.dead = false; GAME.lastHurt = -99; HURT.v = 0; HURT.slowT = 0;
  const s = SHRINES[prog.shrine];
  if (s) {
    const L = Math.hypot(s.x, s.z) || 1, x = s.x - (s.x / L) * 1.9, z = s.z - (s.z / L) * 1.9;   // diante do santuário
    player.pos.set(x, heightAt(x, z), z); player.yaw = Math.atan2(-s.x, -s.z);
  } else player.pos.set(0, heightAt(0, 0), 0);
  player.vel = 0; player.vy = 0; player.air = false;
  WORLD.cave = false; SPAWN.center = null; SPAWN.kinds = null; PRAYER.active = false; PRAYER.k = 0;
  SHIELD.active = false; SHIELD.charged = true; SHIELD.charge = 0;
  DRAW.state = 'sheathed'; DRAW.T = 0; ATK.active = false; ATK.queued = false;
  updateSoulsUI();
  enemies.forEach((e) => spawnAt(e));
  document.getElementById('morte').classList.remove('on');
}
