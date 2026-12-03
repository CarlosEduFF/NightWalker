import { SHIELD } from '../game/state.js';
import { VERSE } from '../config.js';
import { costFor, maxHpFor, prog, updateSoulsUI, upgradeLife } from '../game/souls.js';
import { TERCO_MAX_LV, tercoCost, tercoHits, tercoRecharge, upgradeTerco } from '../player/rosary.js';
import { REZA_MAX_LV, rezaCost, rezaCura, upgradeReza } from '../player/prayer.js';
import { TECNICAS, buySkill } from '../player/skills.js';

// ---------------------------------------------------------------- Altar das Almas (santuários): abas Atributos, Técnicas e Itens
const el = document.getElementById('altar');
let aba = 'atributos';
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

function linha(id, nome, desc, prox, custo, max, maxTxt = 'máximo') {
  const pode = !max && prog.souls >= custo;
  return `<div class="at-linha"><div class="at-nome">${nome}</div><div class="at-desc">${desc}${prox ? `<small>${prox}</small>` : ''}</div>` +
    (max ? `<span class="at-max">${maxTxt}</span>` : `<button data-up="${id}" class="${pode ? '' : 'sem'}">${id.startsWith('t-') ? 'Aprender' : 'Melhorar'} — ${custo} almas</button>`) + '</div>';
}

export function renderAltar() {
  el.querySelector('#altarAlmas').textContent = `${prog.souls} almas`;
  el.querySelectorAll('.al-abas button').forEach((b) => b.classList.toggle('on', b.dataset.aba === aba));
  el.querySelectorAll('.al-painel').forEach((p) => p.classList.toggle('on', p.id === 'aba-' + aba));
  // atributos
  let at = linha('vida', 'Vida', `Nível ${prog.level} · vida máxima ${maxHpFor(prog.level)}`, '+25 de vida e um cachecol mais longo', costFor(prog.level), false);
  at += linha('reza', 'Oração', `Nível ${prog.reza} · cura ${rezaCura()} por segundo`, prog.reza < REZA_MAX_LV ? 'cura mais e acende as lanternas mais rápido' : '', rezaCost(), prog.reza >= REZA_MAX_LV);
  if (SHIELD.owned) {
    const r = prog.terco.rec, s = prog.terco.res;
    at += linha('rec', 'Terço · recarga', `Nível ${r} · recarrega em ${fmt(tercoRecharge())} s`, r < TERCO_MAX_LV ? 'o escudo volta mais rápido' : '', tercoCost('rec'), r >= TERCO_MAX_LV);
    at += linha('res', 'Terço · resistência', `Nível ${s} · o escudo aguenta ${tercoHits()} golpes`, s < TERCO_MAX_LV ? '+1 golpe antes de quebrar' : '', tercoCost('res'), s >= TERCO_MAX_LV);
  } else {
    at += '<div class="at-linha trancada"><div class="at-nome">???</div><div class="at-desc">Algo dorme sob a pedra a leste.<small>derrote o guardião da lápide</small></div></div>';
  }
  el.querySelector('#aba-atributos').innerHTML = at;
  // técnicas
  el.querySelector('#aba-tecnicas').innerHTML = Object.entries(TECNICAS)
    .map(([id, t]) => linha('t-' + id, t.nome, t.desc, '', t.custo, prog.skills[id], 'aprendida')).join('');
  // itens (bolsa)
  const nf = prog.frag.filter(Boolean).length;
  const slots = [];
  if (prog.items.terco) slots.push('<div class="item on"><div class="item-ic terco"></div><span>Terço</span></div>');
  if (nf) slots.push(`<div class="item on"><div class="item-ic verso"></div><span>Verso ${nf}/3</span></div>`);
  while (slots.length < 8) slots.push('<div class="item vazio"></div>');
  let det = '';
  if (prog.items.terco) det += `<div class="item-det"><b>Terço de Ikari</b> · <i>segunda mão</i><br>Contas de oração tomadas da cólera vencida.<br>` +
    `<small><b>Botão direito</b> (ou <b>Q</b>): ergue o Escudo de Bênção, que aguenta ${tercoHits()} golpes. Depois de usado, recarrega sozinho em ${fmt(tercoRecharge())} s.</small></div>`;
  if (nf) det += `<div class="item-det"><b>O verso rasgado</b> · ${nf} de 3 pedaços<br><i>«${VERSE.map((p, i) => (prog.frag[i] ? p : '…')).join(' ')}»</i></div>`;
  el.querySelector('#aba-itens').innerHTML = `<div class="bolsa">${slots.join('')}</div>${det || '<div class="item-det"><small>A bolsa está vazia.</small></div>'}`;
}

el.addEventListener('click', (e) => {
  const tab = e.target.closest('.al-abas button');
  if (tab) { aba = tab.dataset.aba; renderAltar(); return; }
  const up = e.target.closest('button[data-up]');
  if (!up) return;
  const id = up.dataset.up;
  const ok = id === 'vida' ? upgradeLife() : id === 'reza' ? upgradeReza() : id.startsWith('t-') ? buySkill(id.slice(2)) : upgradeTerco(id);
  if (!ok) { up.classList.remove('nega'); void up.offsetWidth; up.classList.add('nega'); return; }
  updateSoulsUI(); renderAltar();
});
