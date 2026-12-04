import { LOW, params } from '../core/params.js';
import { GAME, player } from '../game/state.js';
import { updateSoulsUI, upgradeLife } from '../game/souls.js';
import { restart } from '../game/flow.js';
import { SLOT, SLOTS, slotInfo, switchSlot, takeAutoStart, wipeSlot } from '../game/saves.js';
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
export const optQual = document.getElementById('optQual');
optQual.textContent = LOW ? 'baixa' : 'alta';
updateSoulsUI();

// ---- saves: três cartões; o slot em uso continua, os outros recarregam a página já nele
const KANJI = ['一', '二', '三'];
function renderSlots() {
  let html = '';
  for (let n = 1; n <= SLOTS; n++) {
    const s = slotInfo(n), atual = n === SLOT;
    const tags = s ? [
      `<span class="alma"></span>${s.souls} almas`, `verso ${s.frags}/3`, `lanternas ${s.lanterns}/${s.lanternsMax}`, `técnicas ${s.skills}/3`,
      s.ikari ? 'Ikari silenciado' : '', s.terco ? 'terço' : '', s.fim ? 'portão aberto' : '',
    ].filter(Boolean).map((t) => `<span>${t}</span>`).join('') : '';
    html += `<div class="slot${atual ? ' atual' : ''}${s ? '' : ' vazio'}">` +
      `<button class="slot-btn" data-slot="${n}"><span class="slot-n">${KANJI[n - 1]}</span><span class="slot-corpo">` +
      `<span class="slot-tit"><b>Save ${n}</b>${atual ? '<em>em uso</em>' : ''}</span>` +
      (s ? `<small>${s.region} · ${s.tempo} jogados${s.salvo ? ` · ${s.salvo}` : ''}</small><span class="slot-tags">${tags}</span>`
        : '<small>vazio · começar um novo jogo</small>') +
      '</span></button>' +
      (s ? `<button class="slot-apagar" data-apagar="${n}">apagar</button>` : '') + '</div>';
  }
  document.getElementById('slots').innerHTML = html;
}
function togglePanel(id) {
  const el = document.getElementById('p-' + id), open = el.classList.contains('on');
  document.querySelectorAll('#menu .panel').forEach((x) => x.classList.remove('on'));
  if (!open) { if (id === 'saves') renderSlots(); el.classList.add('on'); }
}
// trocou de slot: a página recarregou, entra direto
if (takeAutoStart() && !TESTE) startPlay();

menuEl.addEventListener('click', (e) => {
  const a = e.target.closest('button'); if (!a) return;
  if (a.dataset.a === 'jogar') { if (GAME.mode === 'pause') startPlay(); else togglePanel('saves'); }
  else if (a.dataset.slot) { const n = +a.dataset.slot; if (n === SLOT) startPlay(); else switchSlot(n); }
  else if (a.dataset.apagar) {
    if (!a.classList.contains('confirma')) { a.classList.add('confirma'); a.textContent = 'apagar mesmo?'; return; }
    if (!wipeSlot(+a.dataset.apagar)) renderSlots();
  }
  else if (a.dataset.a === 'recomecar') { restart(); startPlay(); }
  else if (a.id === 'btnUp') upgradeLife();
  else if (['saves', 'controles', 'opcoes', 'vida'].includes(a.dataset.a)) togglePanel(a.dataset.a);
  else if (a.id === 'optQual') { const q = new URLSearchParams(location.search); LOW ? q.delete('low') : q.set('low', ''); location.search = q.toString(); }
});
