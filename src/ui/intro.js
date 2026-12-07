import { V3 } from '../core/math.js';
import { GAME, INTRO, player } from '../game/state.js';
import { prog, saveProg } from '../game/souls.js';
import { cam } from '../render/camera-rig.js';
import { enemies, spawnAt } from '../enemies/shadows.js';
import { talk } from './dialog.js';
import { aviso, fade } from './overlays.js';

// ---------------------------------------------------------------- abertura (só no primeiro jogo de cada save)
// O andarilho acorda deitado na clareira, se ergue até ficar de joelhos, pergunta a si mesmo se morreu,
// levanta e a primeira sombra sai da névoa para lutar. O HUD some (body.cinema) até o fim.
const FALAS = ['…', '…onde estou?', 'O chão está frio. E a noite… não termina.', 'Eu… morri?'];
const DEITADO = 2.6, ERGUER = 2.2, LEVANTAR = 1.6;   // segundos de cada parte

export function startIntro() {
  if (INTRO.on) return;
  Object.assign(INTRO, { on: true, t: 0, fase: 'deitado', lie: 1, kneel: 0 });
  document.body.classList.add('cinema');
  cam.dDist = 3.4; cam.dPitch = 0.42; cam.dYaw = player.yaw + Math.PI + 0.9;
  fade('#000', 0); setTimeout(() => fade(null, 2400), 60);
}

function primeiraSombra() {
  const f = new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  for (const e of enemies) if (e.state === 'alive' && e.pos.distanceTo(player.pos) < 18) spawnAt(e);   // tira as outras de perto
  const e = enemies[0]; if (!e) return;
  spawnAt(e); e.pos.set(player.pos.x + f.x * 9, 0, player.pos.z + f.z * 9); e.cool = 2.5;
}

export function updateIntro(dt) {
  if (!INTRO.on) return;
  INTRO.t += dt;
  const k = (d) => Math.min(1, INTRO.t / d);
  if (INTRO.fase === 'deitado') { if (INTRO.t >= DEITADO) { INTRO.fase = 'erguer'; INTRO.t = 0; } }
  else if (INTRO.fase === 'erguer') {
    INTRO.lie = 1 - k(ERGUER); INTRO.kneel = k(ERGUER);
    if (INTRO.t >= ERGUER) { INTRO.fase = 'fala'; INTRO.t = 0; talk('o andarilho', FALAS, () => { INTRO.fase = 'levantar'; INTRO.t = 0; }); }
  } else if (INTRO.fase === 'levantar') {
    INTRO.kneel = 1 - k(LEVANTAR);
    if (INTRO.t >= LEVANTAR) {
      Object.assign(INTRO, { on: false, fase: '', lie: 0, kneel: 0 });
      document.body.classList.remove('cinema');
      cam.dDist = 4.6; cam.dPitch = 0.12;
      prog.intro = true; saveProg();
      primeiraSombra();
      aviso('Algo se move na névoa… saque a espada', 4000);
    }
  }
  if (GAME.dead) { INTRO.on = false; document.body.classList.remove('cinema'); }
}
