import { FLOWERS_FULL_RED, LANTERNS, VERSE } from '../config.js';
import { GAME } from '../game/state.js';
import { ALMAS, STAT_MAX_LV, costFor, prog } from '../game/souls.js';
import { knownVerse, phase } from '../game/phase.js';
import { TECNICAS } from '../player/skills.js';
import { COMBOS } from '../player/combat.js';
import { closeUI, openUI } from './overlays.js';

// ---------------------------------------------------------------- diário (J / Start): um caderno escrito a pincel
// Quatro partes: Jornada (o que falta), História (o que já aconteceu), Inimigos (o que você já viu) e
// Aperfeiçoar (como ficar mais forte). As páginas se escrevem conforme o andarilho avança.
const el = document.getElementById('diario');
const ABAS = ['jornada', 'historia', 'inimigos', 'aperfeicoar'];
let aba = 'jornada';
const item = (ok, titulo, det = '') => `<li class="${ok ? 'ok' : ''}"><span class="marca"></span><div><b>${titulo}</b>${det ? `<small>${det}</small>` : ''}</div></li>`;

function jornada() {
  const ph = phase();
  const lant = LANTERNS.map((l, i) => `<span class="${prog.lanterns[i] ? 'acesa' : ''}">${l.name.replace('Lanterna d', 'd')}</span>`).join(' · ');
  return `<ul class="lista">${[
    item(ph.frags === 3, `O verso rasgado · ${ph.frags} de 3`, `«${knownVerse()}»`),
    item(ph.ikari, 'Silenciar a cólera de Ikari', ph.frags === 3 && !ph.ikari ? 'uma pedra chora entre as flores do leste' : ''),
    item(ph.lit === LANTERNS.length, `Acender as lanternas · ${ph.lit} de ${LANTERNS.length}`, lant),
    item(ph.red, `Tingir o campo de vermelho · ${Math.min(prog.kills, FLOWERS_FULL_RED)} de ${FLOWERS_FULL_RED}`, 'cada sombra cortada avermelha as flores'),
    item(ph.done, 'Subir a escada branca', ph.open ? 'o céu se abriu sobre o campo de flores' : 'ela desce quando a floresta estiver em paz'),
  ].join('')}</ul>`;
}

function historia() {
  const n = prog.lanterns.filter(Boolean).length;
  const pag = [
    [true, '一', 'Acordei numa clareira sem lembrar o caminho. A noite não termina, e as flores são brancas como osso. Perguntei a mim mesmo se tinha morrido. Ninguém respondeu.'],
    [prog.monge > 0, '二', 'No templo do norte, um monge feito de luz — Shiro — disse que uma cólera enterrada prende todos aqui. Falou de quatro luzes, de uma fúria calada e de flores que bebem.'],
    [prog.frag[0], '三', `Entre os pergaminhos, um de cordão vermelho guardava o começo de um verso: «${VERSE[0]}…»`],
    [prog.frag[1], '四', `No fundo do poço velho, onde a água some na pedra, outro pedaço: «…${VERSE[1]}…»`],
    [prog.frag[2], '五', `A sombra que rouba cansou de fugir. O fim do verso estava com ela: «…${VERSE[2]}»`],
    [n > 0, '六', `${n === 1 ? 'Uma lanterna arde' : `${n} lanternas ardem`}. Cada chama custou almas e uma oração, e mostrou no céu um trecho de escada que ainda não existe.`],
    [prog.ikari, '七', 'Disse o verso à pedra. Ikari, o gorila da cólera, ergueu-se do chão e caiu sob a lâmina. Deixou para trás um terço de contas.'],
    [prog.escada, '八', 'Um sino tocou sem sino. A névoa abriu um círculo e uma escada branca desceu do céu sobre o campo vermelho.'],
    [prog.fim, '九', 'Lá em cima, as faces do portão abriram os olhos. Do outro lado, a noite é outra.'],
  ].filter(([ok]) => ok);
  return pag.map(([, kj, txt]) => `<article class="di-entrada"><span class="di-num">${kj}</span><p>${txt}</p></article>`).join('') +
    '<p class="di-branco">…as próximas páginas ainda estão em branco.</p>';
}

function inimigos() {
  const lista = [
    [true, '影', 'Sombra', 'Fumaça com olhos vermelhos. Circula ao alcance da lâmina e dá o bote para agarrar; agarrado, você anda devagar e sangra.', 'Corte no instante do bote — ou apare.', ALMAS.sombra],
    [prog.kills >= 6, '這', 'Rastejante', 'Corpo de segmentos e espinhos que serpenteia rente ao chão. A mordida prende os pés.', 'Agachado, o corte rasteiro a alcança. No ar, desça a lâmina sobre ela.', ALMAS.rastejante],
    [prog.kills >= 14, '弓', 'Arqueira', 'Fica longe, entre as árvores, e mira devagar. A flecha não perdoa quem fica parado.', 'Corra em curva. O escudo do terço segura a flecha.', ALMAS.arqueira],
    [prog.lanterns[2], '鏡', 'Sombra-espelho', 'Guarda o bambuzal. Repete cada golpe seu um instante depois.', 'Golpeie e saia da frente — ou apare a cópia.', ALMAS.espelho],
    [prog.frag[1], '盗', 'Sombra ladra', 'Carrega um papel branco e foge. Some numa nuvem quando você chega perto.', 'Depois de três fugas ela cansa. O avanço chega antes que ela suma.', ALMAS.ladra],
    [prog.frag.every(Boolean) || prog.ikari, '怒', 'Ikari', 'O gorila da cólera, feito da mesma sombra das outras. Esmaga o chão com os dois punhos, varre com o braço e dispara em carga.', 'A pele não sente a lâmina: corte os braços que brilham. Sem os dois, as brasas do peito ficam expostas.', ALMAS.ikari],
  ];
  return lista.map(([ok, kj, nome, desc, dica, almas]) => ok
    ? `<article class="di-fera"><span class="di-fera-kj">${kj}</span><div><h3>${nome}<small>${almas} ${almas === 1 ? 'alma' : 'almas'}</small></h3><p>${desc}</p><p class="di-dica">${dica}</p></div></article>`
    : '<article class="di-fera oculta"><span class="di-fera-kj">？</span><div><h3>· · ·</h3><p>Ainda não cruzou o seu caminho.</p></div></article>').join('');
}

function aperfeicoar() {
  const st = prog.stats, nt = Object.keys(TECNICAS).filter((k) => prog.skills[k]).length;
  const linha = (kj, tit, txt) => `<article class="di-entrada"><span class="di-num">${kj}</span><div><h3>${tit}</h3><p>${txt}</p></div></article>`;
  return [
    linha('魂', 'Almas', `Cada criatura cortada solta almas: a sombra ${ALMAS.sombra}, a arqueira ${ALMAS.arqueira}, Ikari ${ALMAS.ikari}. Elas pagam tudo o que vem abaixo. Você carrega <b>${prog.souls}</b>.`),
    linha('命', 'Vida', `Nível <b>${prog.level}</b>. O próximo pede <b>${costFor(prog.level)}</b> almas, num santuário (祠). Cada nível alonga o cachecol e abre uma nova linha da árvore de técnicas.`),
    linha('力', 'Atributos', `Força ${st.forca}/${STAT_MAX_LV} · Resistência ${st.resistencia}/${STAT_MAX_LV} · Velocidade ${st.velocidade}/${STAT_MAX_LV} · Domínio ${st.dominio}/${STAT_MAX_LV}. A velocidade solta a corrida; o domínio alonga o Domínio Perfeito.`),
    linha('技', 'Técnicas', `<b>${nt}</b> de ${Object.keys(TECNICAS).length} aprendidas. As primeiras custam pouco; as últimas, uma vida inteira de almas.`),
    linha('連', 'Combos', COMBOS.map((c) => (prog.level >= c.nivel ? `<b>${c.nome}</b> (${c.seq.replace(/L/g, '□').replace(/H/g, '△').split('').join(' ')})` : `??? · nível ${c.nivel}`)).join(' · ') + '. Toque as teclas seguidas, sem parar.'),
    linha('狐', 'Kitsune', 'A raposa de nove caudas anda ao seu lado. Quando o anel em volta dela se fecha (com o tempo e com cada sombra cortada), K (R3) a solta para caçar as sombras por perto.'),
    linha('灯', 'Lanternas', 'Cada lanterna pede uma oração e 60 almas. A oração chama as sombras: lute sem largar a chama.'),
    linha('祈', 'Oração', 'Segurar C (L2) ajoelha e cura. No altar, a oração aprende a curar mais e acender mais rápido.'),
    linha('道', 'Domínio Perfeito', 'Corte sombras até a barrinha brilhar. Então G (L3 + R3): a essência sobe, o mundo some e cada gesto corta sem que a lâmina saia da bainha.'),
  ].join('');
}

const PAGINAS = { jornada, historia, inimigos, aperfeicoar };
function render() {
  el.querySelectorAll('.di-abas button').forEach((b) => b.classList.toggle('on', b.dataset.di === aba));
  const p = el.querySelector('.di-pagina'); p.innerHTML = PAGINAS[aba](); p.classList.remove('in'); void p.offsetWidth; p.classList.add('in');
}
export function openJournal() { render(); openUI('diario'); }
// L1 / R1 no controle
export function cycleJournal(d) { if (GAME.ui !== 'diario') return; aba = ABAS[(ABAS.indexOf(aba) + d + ABAS.length) % ABAS.length]; render(); }
el.addEventListener('click', (e) => { const b = e.target.closest('[data-di]'); if (b) { aba = b.dataset.di; render(); } });
document.getElementById('diarioFechar').addEventListener('click', () => closeUI());
