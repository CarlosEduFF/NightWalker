import { LOW, params } from '../core/params.js';
import { bw } from '../render/postfx.js';
import { GAME, player } from '../game/state.js';
import { updateSoulsUI, upgradeLife } from '../game/souls.js';
import { restart } from '../game/flow.js';
import { cam } from '../render/camera-rig.js';

// ---------------------------------------------------------------- menu (NightWalker)
export const menuEl = document.getElementById('menu');
export const TESTE = ['demo', 'T', 'A', 'perto', 'atacar', 'saque', 'jogar', 'ir', 'chefe'].some((k) => params.has(k));
GAME.mode = TESTE ? 'play' : 'menu';
document.body.classList.toggle('em-menu', !TESTE);
if (TESTE) menuEl.classList.remove('on');
export function showMenu(pause) {
  GAME.mode = pause ? 'pause' : 'menu';
  menuEl.classList.add('on'); menuEl.classList.toggle('pausa', !!pause);
  document.body.classList.add('em-menu');
  document.getElementById('btnJogar').textContent = pause ? 'Continuar' : 'Jogar';
}
export function startPlay() {
  if (GAME.mode === 'menu') { cam.dYaw = player.yaw + Math.PI; cam.dPitch = 0.12; cam.dDist = 4.6; }
  GAME.mode = 'play';
  menuEl.classList.remove('on');
  document.body.classList.remove('em-menu');
  document.querySelectorAll('#menu .panel').forEach((x) => x.classList.remove('on'));
}
export const optRed = document.getElementById('optRed'), optQual = document.getElementById('optQual');
optQual.textContent = LOW ? 'baixa' : 'alta';
export const syncRed = () => { optRed.textContent = bw.uniforms.uRed.value ? 'ligado' : 'desligado'; };
syncRed();
updateSoulsUI();
menuEl.addEventListener('click', (e) => {
  const a = e.target.closest('button'); if (!a) return;
  if (a.dataset.a === 'jogar') startPlay();
  else if (a.dataset.a === 'recomecar') { restart(); startPlay(); }
  else if (a.id === 'btnUp') upgradeLife();
  else if (a.dataset.a === 'controles' || a.dataset.a === 'opcoes' || a.dataset.a === 'vida') {
    const el = document.getElementById('p-' + a.dataset.a), open = el.classList.contains('on');
    document.querySelectorAll('#menu .panel').forEach((x) => x.classList.remove('on'));
    if (!open) el.classList.add('on');
  } else if (a.id === 'optRed') { bw.uniforms.uRed.value = bw.uniforms.uRed.value ? 0 : 1; syncRed(); }
  else if (a.id === 'optQual') { const q = new URLSearchParams(location.search); LOW ? q.delete('low') : q.set('low', ''); location.search = q.toString(); }
});
