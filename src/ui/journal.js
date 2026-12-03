import { FLOWERS_FULL_RED, LANTERNS } from '../config.js';
import { prog } from '../game/souls.js';
import { knownVerse, phase } from '../game/phase.js';
import { closeUI, openUI } from './overlays.js';

// ---------------------------------------------------------------- diário (tecla J): os objetivos da fase
const el = document.getElementById('diario');
const item = (ok, titulo, det = '') => `<li class="${ok ? 'ok' : ''}"><span class="marca"></span><div><b>${titulo}</b>${det ? `<small>${det}</small>` : ''}</div></li>`;
export function openJournal() {
  const ph = phase();
  const lant = LANTERNS.map((l, i) => `<span class="${prog.lanterns[i] ? 'acesa' : ''}">${l.name.replace('Lanterna d', 'd')}</span>`).join(' · ');
  el.querySelector('.lista').innerHTML = [
    item(ph.frags === 3, `O verso rasgado · ${ph.frags} de 3`, `«${knownVerse()}»`),
    item(ph.ikari, 'Silenciar a cólera de Ikari', ph.frags === 3 && !ph.ikari ? 'diga o verso à pedra a leste da clareira' : ''),
    item(ph.lit === LANTERNS.length, `Acender as lanternas · ${ph.lit} de ${LANTERNS.length}`, lant),
    item(ph.red, `Tingir o campo de vermelho · ${Math.min(prog.kills, FLOWERS_FULL_RED)} de ${FLOWERS_FULL_RED}`, 'cada sombra cortada avermelha as flores'),
    item(ph.done, 'Subir a escada branca', ph.open ? 'o céu se abriu ao sul da clareira' : 'ela desce quando a floresta estiver em paz'),
  ].join('');
  openUI('diario');
}
document.getElementById('diarioFechar').addEventListener('click', () => closeUI());
