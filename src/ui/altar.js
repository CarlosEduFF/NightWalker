import { GAME, SHIELD } from '../game/state.js';
import { VERSE } from '../config.js';
import { costFor, maxHpFor, prog, updateSoulsUI, upgradeLife } from '../game/souls.js';
import { TERCO_MAX_LV, tercoCost, tercoHits, tercoRecharge, upgradeTerco } from '../player/rosary.js';
import { REZA_MAX_LV, rezaCost, rezaCura, upgradeReza } from '../player/prayer.js';
import { TECNICAS, buySkill } from '../player/skills.js';
import { ICON } from './icons.js';
import { closeUI, openUI } from './overlays.js';

// ---------------------------------------------------------------- Altar das Almas (santuários) e Bolsa (Start / Enter)
// As duas telas mostram as mesmas abas (Atributos, Técnicas, Itens); só no altar dá para gastar almas.
const TABS = ['atributos', 'tecnicas', 'itens'];
const TELAS = {
  altar: { el: document.getElementById('altar'), aba: 'atributos', loja: true },
  bolsa: { el: document.getElementById('bolsa'), aba: 'atributos', loja: false },
};
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
const custo = (n) => `<span class="custo"><i class="alma"></i>${n}</span>`;
const pips = (lv, max) => (max ? `<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>` : '');

function atributos() {
  const a = [
    { id: 'vida', nome: 'Vida', lv: prog.level, max: 0, val: `vida máxima <b>${maxHpFor(prog.level)}</b>`, prox: '+25 de vida e um cachecol mais longo', custo: costFor(prog.level) },
    { id: 'reza', nome: 'Oração', lv: prog.reza, max: REZA_MAX_LV, val: `cura <b>${rezaCura()}</b> por segundo`, prox: 'cura mais e acende as lanternas mais rápido', custo: rezaCost() },
  ];
  if (SHIELD.owned) {
    a.push({ id: 'rec', nome: 'Terço · recarga', lv: prog.terco.rec, max: TERCO_MAX_LV, val: `recarrega em <b>${fmt(tercoRecharge())} s</b>`, prox: 'o escudo volta mais rápido', custo: tercoCost('rec') });
    a.push({ id: 'res', nome: 'Terço · resistência', lv: prog.terco.res, max: TERCO_MAX_LV, val: `aguenta <b>${tercoHits()}</b> golpes`, prox: '+1 golpe antes de quebrar', custo: tercoCost('res') });
  }
  return a;
}

function linhaAtributo(a, loja) {
  const max = a.max && a.lv >= a.max, pode = !max && prog.souls >= a.custo;
  const acao = !loja ? '' : max ? '<span class="at-max">máximo</span>'
    : `<button data-up="${a.id}" class="at-comprar${pode ? '' : ' sem'}"><span>Melhorar</span>${custo(a.custo)}</button>`;
  return `<div class="at-linha${max ? ' cheio' : ''}${loja && pode ? ' pode' : ''}">` +
    `<div class="at-ic">${ICON[a.id]}</div>` +
    `<div class="at-info"><div class="at-cab"><span class="at-nome">${a.nome}</span><span class="at-nv">nível ${a.lv}</span>${pips(a.lv, a.max)}</div>` +
    `<div class="at-val">${a.val}</div>${loja && !max ? `<div class="at-prox">${a.prox}</div>` : ''}</div>${acao}</div>`;
}
const trancado = '<div class="at-linha trancada"><div class="at-ic">' + ICON.tranca + '</div><div class="at-info"><div class="at-cab"><span class="at-nome">???</span></div>' +
  '<div class="at-val">Algo dorme sob a pedra a leste.</div><div class="at-prox">derrote o guardião da lápide</div></div></div>';

function cartaoTecnica(id, t, loja) {
  const tem = prog.skills[id], pode = !tem && prog.souls >= t.custo;
  const pe = tem ? '<span class="tc-selo"><i>習</i>aprendida</span>'
    : loja ? `<button data-up="t-${id}" class="at-comprar${pode ? '' : ' sem'}"><span>Aprender</span>${custo(t.custo)}</button>`
      : `<span class="tc-falta">aprenda num altar · ${custo(t.custo)}</span>`;
  return `<div class="tc-card${tem ? ' aprendida' : ''}${loja && pode ? ' pode' : ''}"><div class="tc-ic">${ICON[id]}</div>` +
    `<div class="tc-nome">${t.nome}</div><div class="tc-desc">${t.desc}</div>${pe}</div>`;
}

function itens() {
  const nf = prog.frag.filter(Boolean).length, list = [];
  if (prog.items.terco) list.push({ ic: 'terco', nome: 'Terço de Ikari', tipo: 'segunda mão', txt: 'Contas de oração tomadas da cólera vencida.',
    uso: `<b>Botão direito</b> / <b>Q</b> / <b>L1</b>: ergue o Escudo de Bênção, que aguenta ${tercoHits()} golpes e recarrega sozinho em ${fmt(tercoRecharge())} s.` });
  if (nf) list.push({ ic: 'verso', nome: 'O verso rasgado', tipo: `${nf} de 3 pedaços`, txt: `«${VERSE.map((p, i) => (prog.frag[i] ? p : '…')).join(' ')}»`, uso: nf < 3 ? 'os outros pedaços estão espalhados pela floresta' : 'diga o verso inteiro à pedra a leste da clareira' });
  const slots = list.map((it) => `<div class="it-slot on">${ICON[it.ic]}</div>`);
  while (slots.length < 8) slots.push('<div class="it-slot"></div>');
  const det = list.map((it) => `<div class="it-det"><div class="at-ic">${ICON[it.ic]}</div><div><div class="at-cab"><span class="at-nome">${it.nome}</span><span class="at-nv">${it.tipo}</span></div>` +
    `<div class="at-val">${it.txt}</div><div class="at-prox">${it.uso}</div></div></div>`).join('');
  return `<div class="it-grade">${slots.join('')}</div>${det || '<div class="it-vazio">A bolsa está vazia.</div>'}`;
}

function render(id) {
  const T = TELAS[id], el = T.el;
  el.querySelector('.al-almas b').textContent = prog.souls;
  const vida = el.querySelector('.al-vida'); if (vida) vida.innerHTML = `vida <b>${Math.ceil(GAME.hp)}</b> / ${GAME.maxHp}`;
  el.querySelectorAll('.al-abas button').forEach((b) => b.classList.toggle('on', b.dataset.aba === T.aba));
  el.querySelectorAll('.al-painel').forEach((p) => p.classList.toggle('on', p.dataset.painel === T.aba));
  el.querySelector('[data-painel=atributos]').innerHTML = atributos().map((a) => linhaAtributo(a, T.loja)).join('') + (SHIELD.owned ? '' : trancado);
  el.querySelector('[data-painel=tecnicas]').innerHTML = `<div class="tc-grade">${Object.entries(TECNICAS).map(([k, t]) => cartaoTecnica(k, t, T.loja)).join('')}</div>`;
  el.querySelector('[data-painel=itens]').innerHTML = itens();
}
export const renderAltar = () => render('altar');
export function openBag() { render('bolsa'); openUI('bolsa'); }
// L1 / R1 no controle
export function cycleTab(d) {
  const T = TELAS[GAME.ui]; if (!T) return;
  T.aba = TABS[(TABS.indexOf(T.aba) + d + TABS.length) % TABS.length]; render(GAME.ui);
}

for (const [id, T] of Object.entries(TELAS)) {
  T.el.querySelector('.al-fechar').addEventListener('click', () => closeUI());
  T.el.addEventListener('click', (e) => {
    const tab = e.target.closest('.al-abas button');
    if (tab) { T.aba = tab.dataset.aba; render(id); return; }
    const up = e.target.closest('button[data-up]');
    if (!up || !T.loja) return;
    const k = up.dataset.up;
    const ok = k === 'vida' ? upgradeLife() : k === 'reza' ? upgradeReza() : k.startsWith('t-') ? buySkill(k.slice(2)) : upgradeTerco(k);
    if (!ok) { up.classList.remove('nega'); void up.offsetWidth; up.classList.add('nega'); return; }
    updateSoulsUI(); render(id);
  });
}
