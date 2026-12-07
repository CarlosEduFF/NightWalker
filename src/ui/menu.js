import { DEV, LOW, VERSAO, params, setDev } from '../core/params.js';
import { GAME, player } from '../game/state.js';
import { updateSoulsUI, upgradeLife } from '../game/souls.js';
import { restart } from '../game/flow.js';
import { SLOT, SLOTS, slotInfo, switchSlot, takeAutoStart, wipeSlot } from '../game/saves.js';
import { cam } from '../render/camera-rig.js';
import { prog } from '../game/souls.js';
import { startIntro } from './intro.js';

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
  const novo = GAME.mode === 'menu' && !prog.intro;
  if (GAME.mode === 'menu') { cam.dYaw = player.yaw + Math.PI; cam.dPitch = 0.12; cam.dDist = 4.6; }
  GAME.mode = 'play';
  if (novo) startIntro();   // primeiro jogo deste save: o andarilho acorda
  menuEl.classList.remove('on');
  document.body.classList.remove('em-menu');
  document.querySelectorAll('#menu .panel').forEach((x) => x.classList.remove('on'));
}
export const optQual = document.getElementById('optQual');
optQual.textContent = LOW ? 'baixa' : 'alta';
const optDev = document.getElementById('optDev');
const showDev = () => { optDev.textContent = DEV.on ? 'ligado' : 'desligado'; document.body.classList.toggle('dev', DEV.on); };
showDev();
document.getElementById('optVersao').textContent = VERSAO;
document.querySelector('#menu .rodape').textContent += ` · ${VERSAO}${DEV.on ? ' · dev' : ''}`;
updateSoulsUI();

// ---- saves: três cartões; o slot em uso continua, os outros recarregam a página já nele
const KANJI = ['一', '二', '三'];
let confirma = 0, confirmaT = 0;   // save marcado para apagar (a segunda ordem confirma)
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
      (s && confirma === n ? '<span class="slot-confirma">apagar este save? <span class="k-tec">Delete</span><span class="k-pad">○</span> de novo</span>' : '') + '</div>';
  }
  document.getElementById('slots').innerHTML = html;
}
// apagar o save escolhido: ○ no controle, Delete no teclado (ou botão direito do mouse); a segunda vez confirma
export function apagarSlot(n) {
  if (!n || !slotInfo(n)) return;
  if (confirma !== n) { confirma = n; clearTimeout(confirmaT); confirmaT = setTimeout(() => { confirma = 0; renderSlots(); }, 4000); renderSlots(); return; }
  confirma = 0; clearTimeout(confirmaT);
  if (!wipeSlot(n)) renderSlots();
}
export const savesAberto = () => document.getElementById('p-saves').classList.contains('on');
export function fecharSaves() { if (savesAberto()) togglePanel('saves'); }
function togglePanel(id) {
  const el = document.getElementById('p-' + id), open = el.classList.contains('on');
  document.querySelectorAll('#menu .panel').forEach((x) => x.classList.remove('on'));
  confirma = 0;
  if (!open) { if (id === 'saves') renderSlots(); el.classList.add('on'); }
}
menuEl.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-slot]'); if (b) { e.preventDefault(); apagarSlot(+b.dataset.slot); } });
// trocou de slot: a página recarregou, entra direto
if (takeAutoStart() && !TESTE) startPlay();

menuEl.addEventListener('click', (e) => {
  const a = e.target.closest('button'); if (!a) return;
  if (a.dataset.a === 'jogar') { if (GAME.mode === 'pause') startPlay(); else togglePanel('saves'); }
  else if (a.dataset.slot) { const n = +a.dataset.slot; if (n === SLOT) startPlay(); else switchSlot(n); }
  else if (a.dataset.a === 'recomecar') { restart(); startPlay(); }
  else if (a.id === 'btnUp') upgradeLife();
  else if (['saves', 'controles', 'opcoes', 'vida'].includes(a.dataset.a)) togglePanel(a.dataset.a);
  else if (a.id === 'optDev') { setDev(!DEV.on); showDev(); updateSoulsUI(); }
  else if (a.id === 'optQual') { const q = new URLSearchParams(location.search); LOW ? q.delete('low') : q.set('low', ''); location.search = q.toString(); }
});
