import { GAME, SHIELD } from '../game/state.js';
import { VERSE } from '../config.js';
import { DOMINIO_ABERTO, STAT_MAX_LV, atkMult, costFor, defCut, domMult, maxHpFor, prog, runSpeed, statCost, updateSoulsUI, upgradeLife, upgradeStat } from '../game/souls.js';
import { TERCO_MAX_LV, tercoCost, tercoHits, tercoRecharge, upgradeTerco } from '../player/rosary.js';
import { REZA_MAX_LV, rezaCost, rezaCura, upgradeReza } from '../player/prayer.js';
import { RAMOS, TECNICAS, buySkill, custoTecnica, nivelDaLinha, skillLock } from '../player/skills.js';
import { ICON } from './icons.js';
import { COMBOS } from '../player/combat.js';
import { closeUI, openUI } from './overlays.js';

// ---------------------------------------------------------------- Altar das Almas (santuários) e Bolsa (Start / Enter)
// As duas telas mostram as mesmas abas (Atributos, Técnicas, Itens); só no altar dá para gastar almas.
const TABS = ['atributos', 'tecnicas', 'itens'];
const TELAS = {
  altar: { el: document.getElementById('altar'), aba: 'atributos', loja: true },
  bolsa: { el: document.getElementById('bolsa'), aba: 'atributos', loja: false },
};
const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
const custo = (n) => `<span class="custo"><i class="alma"></i>${n.toLocaleString('pt-BR')}</span>`;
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

// nível e experiência: as almas guardadas contra o custo do próximo nível
function nivel() {
  const c = costFor(prog.level), p = Math.min(1, prog.souls / c);
  return `<div class="nv-bloco"><div class="nv-num"><small>nível</small><b>${prog.level}</b></div>` +
    `<div class="nv-info"><div class="nv-txt"><span>experiência</span><span><b>${prog.souls}</b> / ${c} almas</span></div>` +
    `<div class="nv-barra"><i style="width:${p * 100}%"></i></div>` +
    `<div class="nv-dica">${p >= 1 ? 'almas suficientes para o próximo nível' : `faltam ${c - prog.souls} almas para o nível ${prog.level + 1}`}</div></div></div>`;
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

// quadro de estatísticas: força, resistência e domínio lado a lado
function quadro(loja) {
  const pct = (v) => `${Math.round(v * 100)}%`;
  const stats = [
    { id: 'forca', nome: 'Força', tipo: 'ataque', val: pct(atkMult()), txt: 'dano em Ikari e na sombra-espelho' },
    { id: 'resistencia', nome: 'Resistência', tipo: 'defesa', val: pct(defCut()), txt: 'de cada golpe é absorvido' },
    { id: 'velocidade', nome: 'Velocidade', tipo: 'corrida', val: `${fmt(Math.round(runSpeed() * 10) / 10)} m/s`, txt: 'a corrida e o trote ficam mais rápidos' },
    { id: 'dominio', nome: 'Domínio', tipo: 'especiais', val: pct(domMult()), txt: 'alcance, duração e dano do Domínio Perfeito', fechado: !DOMINIO_ABERTO },
  ];
  const cards = stats.map((s) => {
    const lv = prog.stats[s.id], max = lv >= STAT_MAX_LV, pode = !s.fechado && !max && prog.souls >= statCost(s.id);
    const pe = s.fechado ? '<span class="tc-falta">em breve</span>' : max ? '<span class="at-max">máximo</span>'
      : loja ? `<button data-up="s-${s.id}" class="at-comprar${pode ? '' : ' sem'}"><span>Melhorar</span>${custo(statCost(s.id))}</button>` : '';
    return `<div class="st${s.fechado ? ' fechado' : ''}${loja && pode ? ' pode' : ''}"><div class="st-ic">${ICON[s.id]}</div>` +
      `<div class="st-nome">${s.nome}</div><div class="at-nv">${s.tipo}</div><div class="st-val">${s.val}</div>${pips(lv, STAT_MAX_LV)}<div class="st-txt">${s.txt}</div>${pe}</div>`;
  }).join('');
  return `<div class="st-quadro">${cards}</div>`;
}

// árvore de técnicas: três ramos em colunas; o nó escolhido mostra os detalhes embaixo (só descrição: compra-se no próprio nó)
const primeiroAberto = () => RAMOS.flatMap((r) => r.nos).find((id) => !prog.skills[id] && !skillLock(id)) || 'avanco';
function arvore(T) {
  if (!T.sel || !TECNICAS[T.sel]) T.sel = primeiroAberto();
  const cols = RAMOS.map((r) => {
    const nos = r.nos.map((id) => {
      const t = TECNICAS[id], tem = prog.skills[id], lock = skillLock(id), pode = !tem && !lock && prog.souls >= custoTecnica(id);
      const cls = ['no', tem ? 'tem' : lock ? 'bloq' : 'prox', T.loja && pode ? 'pode' : '', T.sel === id ? 'sel' : ''].filter(Boolean).join(' ');
      return `<button class="${cls}" data-no="${id}"><span class="no-ic">${lock && !tem ? ICON.tranca : ICON[id]}</span>` +
        `<span class="no-txt"><b>${t.nome}</b><small>${tem ? 'aprendida' : custo(custoTecnica(id))}<span class="nv-req">nível ${nivelDaLinha(id)}</span></small></span></button>`;
    }).join('');
    const fechado = r.terco && !prog.items.terco;
    return `<div class="ramo${fechado ? ' fechado' : ''}"><div class="ramo-cab"><span class="ramo-kj">${r.kanji}</span>${r.nome}</div><div class="ramo-nos">${nos}</div></div>`;
  }).join('');
  const id = T.sel, t = TECNICAS[id], tem = prog.skills[id], lock = skillLock(id), pode = !tem && !lock && prog.souls >= custoTecnica(id);
  const pe = tem ? '<span class="tc-selo"><i>習</i>aprendida</span>'
    : lock ? `<span class="tc-falta">${ICON.tranca}${lock}</span>`
      : T.loja ? `<span class="tc-falta">${custo(custoTecnica(id))} · ${pode ? 'selecione de novo para aprender' : 'almas insuficientes'}</span>`
        : `<span class="tc-falta">aprenda num altar · ${custo(custoTecnica(id))}</span>`;
  return `<div class="arv">${cols}</div><div class="no-det${tem ? ' tem' : ''}"><div class="tc-ic">${ICON[id]}</div>` +
    `<div class="no-det-txt"><div class="tc-nome">${t.nome}</div><div class="tc-desc">${t.desc}</div></div><div class="no-det-pe">${pe}</div></div>` + combos();
}
// combos: não se compram, abrem sozinhos com o nível de vida
const tecla = (k) => (k === 'L' ? '<i class="cb-k sq">□</i>' : '<i class="cb-k tri">△</i>');
function combos() {
  return '<div class="cb-lista"><div class="cb-tit">Combos <small>abrem com o nível de vida · □ = clique / E · △ = R</small></div>' +
    COMBOS.map((c) => { const ok = prog.level >= c.nivel; return `<div class="cb${ok ? ' aberto' : ''}"><span class="cb-kj">${c.kj}</span><span class="cb-seq">${c.seq.split('').map(tecla).join('')}</span>` +
      `<span class="cb-txt"><b>${c.nome}</b><small>${ok ? c.desc : `abre no nível ${c.nivel}`}</small></span></div>`; }).join('') + '</div>';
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
  el.querySelector('[data-painel=atributos]').innerHTML = nivel() + quadro(T.loja) + atributos().map((a) => linhaAtributo(a, T.loja)).join('') + (SHIELD.owned ? '' : trancado);
  el.querySelector('[data-painel=tecnicas]').innerHTML = arvore(T);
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
    const no = e.target.closest('button[data-no]');
    if (no) {   // escolher um nó; no altar, escolher de novo o mesmo nó compra
      const k = no.dataset.no;
      if (T.loja && T.sel === k && !prog.skills[k]) { if (buySkill(k)) { updateSoulsUI(); render(id); } else { no.classList.remove('nega'); void no.offsetWidth; no.classList.add('nega'); } return; }
      T.sel = k; render(id); return;
    }
    const up = e.target.closest('button[data-up]');
    if (!up || !T.loja) return;
    const k = up.dataset.up;
    const ok = k === 'vida' ? upgradeLife() : k === 'reza' ? upgradeReza() : k.startsWith('t-') ? buySkill(k.slice(2)) : k.startsWith('s-') ? upgradeStat(k.slice(2)) : upgradeTerco(k);
    if (!ok) { up.classList.remove('nega'); void up.offsetWidth; up.classList.add('nega'); return; }
    updateSoulsUI(); render(id);
  });
}
