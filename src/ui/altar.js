import { SHIELD } from '../game/state.js';
import { costFor, maxHpFor, prog, updateSoulsUI, upgradeLife } from '../game/souls.js';
import { TERCO_MAX_LV, tercoCost, tercoHits, tercoRecharge, upgradeTerco } from '../player/rosary.js';

// ---------------------------------------------------------------- Altar das Almas (tecla V): abas Atributos e Itens
const el = document.getElementById('altar');
let aba = 'atributos';
const fmt = (n) => n.toFixed(1).replace('.', ',');

function linha(id, nome, desc, prox, custo, max) {
  const pode = !max && prog.souls >= custo;
  return `<div class="at-linha"><div class="at-nome">${nome}</div><div class="at-desc">${desc}${prox ? `<small>${prox}</small>` : ''}</div>` +
    (max ? '<span class="at-max">máximo</span>' : `<button data-up="${id}" class="${pode ? '' : 'sem'}">Melhorar — ${custo} almas</button>`) + '</div>';
}

export function renderAltar() {
  el.querySelector('#altarAlmas').textContent = `${prog.souls} almas`;
  el.querySelectorAll('.al-abas button').forEach((b) => b.classList.toggle('on', b.dataset.aba === aba));
  el.querySelectorAll('.al-painel').forEach((p) => p.classList.toggle('on', p.id === 'aba-' + aba));
  // atributos
  let at = linha('vida', 'Vida', `Nível ${prog.level} · vida máxima ${maxHpFor(prog.level)}`, '+25 de vida e um cachecol mais longo', costFor(prog.level), false);
  if (SHIELD.owned) {
    const r = prog.terco.rec, s = prog.terco.res;
    at += linha('rec', 'Terço · recarga', `Nível ${r} · reza por ${fmt(tercoRecharge())} s para recarregar`, r < TERCO_MAX_LV ? 'recarrega mais rápido' : '', tercoCost('rec'), r >= TERCO_MAX_LV);
    at += linha('res', 'Terço · resistência', `Nível ${s} · o escudo aguenta ${tercoHits()} golpes`, s < TERCO_MAX_LV ? '+1 golpe antes de quebrar' : '', tercoCost('res'), s >= TERCO_MAX_LV);
  } else {
    at += '<div class="at-linha trancada"><div class="at-nome">???</div><div class="at-desc">Algo dorme sob a pedra a leste.<small>derrote o guardião da lápide</small></div></div>';
  }
  el.querySelector('#aba-atributos').innerHTML = at;
  // itens (bolsa)
  const slots = [];
  if (prog.items.terco) slots.push('<div class="item on"><div class="item-ic terco"></div><span>Terço</span></div>');
  while (slots.length < 8) slots.push('<div class="item vazio"></div>');
  const det = prog.items.terco
    ? `<div class="item-det"><b>Terço de Ikari</b> · <i>segunda mão (equipado)</i><br>Contas de oração tomadas da cólera vencida.<br>` +
      `<small><b>Botão direito</b> (ou <b>Q</b>), toque rápido: ergue um escudo que aguenta ${tercoHits()} golpes.<br>` +
      `Vazio: <b>segure</b> o botão por ${fmt(tercoRecharge())} s para rezar e recarregar.</small></div>`
    : '<div class="item-det"><small>A bolsa está vazia.</small></div>';
  el.querySelector('#aba-itens').innerHTML = `<div class="bolsa">${slots.join('')}</div>${det}`;
}

el.addEventListener('click', (e) => {
  const tab = e.target.closest('.al-abas button');
  if (tab) { aba = tab.dataset.aba; renderAltar(); return; }
  const up = e.target.closest('button[data-up]');
  if (!up) return;
  const ok = up.dataset.up === 'vida' ? upgradeLife() : upgradeTerco(up.dataset.up);
  if (!ok) { up.classList.remove('nega'); void up.offsetWidth; up.classList.add('nega'); return; }
  updateSoulsUI(); renderAltar();
});
