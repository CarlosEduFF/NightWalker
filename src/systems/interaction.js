import { player } from '../game/state.js';

// ---------------------------------------------------------------- interação (E), pergaminho, lápide, altar

export const interactables = [];

export function nearestInteract() {
  let best = null, bd = 1e9;
  for (const it of interactables) {
    if (it.disabled) continue;
    const d = Math.hypot(player.pos.x - it.pos.x, player.pos.z - it.pos.z);
    if (d < it.r && Math.abs(player.pos.y - it.pos.y) < 1.4 && d < bd) { bd = d; best = it; }
  }
  return best;
}
