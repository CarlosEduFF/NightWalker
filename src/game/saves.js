import { LANTERNS, SHRINES } from '../config.js';
import { GAME, WORLD, player } from './state.js';
import { SLOT, SLOTS, blockSave, prog, saveProg, setActiveSlot, slotKey } from './souls.js';
import { groundAt } from '../places/temple.js';
import { inDeepWater } from '../places/river.js';

// ---------------------------------------------------------------- saves (3 slots)
// O progresso (almas, técnicas, itens, objetivos) já é gravado em souls.js a cada mudança;
// aqui entra a posição do andarilho, salva sozinha a cada poucos segundos em chão firme.
const AUTO_EVERY = 4;
const AUTO_KEY = 'nightwalker-auto';   // sessionStorage: depois de trocar de slot, entra direto no jogo
let acc = 0;

// chão firme: terreno ou piso do templo (fora da caverna, do céu, da escada, da água funda e do ar)
const safeSpot = () => !GAME.dead && !WORLD.cave && WORLD.sky < 0.01 && !player.air &&
  Math.abs(player.pos.y - groundAt(player.pos.x, player.pos.z)) < 0.3 && !inDeepWater(player.pos.x, player.pos.z, player.pos.y);

export function savePosition() {
  if (!safeSpot()) return false;
  prog.pos = { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3) };
  saveProg();
  return true;
}

// no carregamento: volta para onde o save parou
export function restorePosition() {
  const p = prog.pos;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  player.pos.set(p.x, groundAt(p.x, p.z), p.z);
  player.yaw = Number.isFinite(p.yaw) ? p.yaw : player.yaw;
  return true;
}

// chamado a cada quadro pelo loop principal
export function updateSaves(dt) {
  if (GAME.mode !== 'play' || GAME.ui) return;
  prog.tempo += dt;
  acc += dt;
  if (acc >= AUTO_EVERY) { acc = 0; savePosition(); }
}
addEventListener('pagehide', () => { if (GAME.mode === 'play' || GAME.mode === 'pause') savePosition(); });

// resumo de um slot para o menu (null = vazio)
const region = (p) => {
  if (!p) return 'Clareira';
  const s = SHRINES.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
  return s.name.replace(/^Santuário d[aoe]s? /, '');
};
export function slotInfo(n) {
  let d;
  try { d = JSON.parse(localStorage.getItem(slotKey(n)) || 'null'); } catch { d = null; }
  if (n === SLOT && d) d = { ...d, ...prog };   // o slot em uso: o estado em memória é o mais novo
  if (!d) return null;
  const min = Math.floor((d.tempo || 0) / 60);
  return {
    souls: d.souls || 0,
    frags: (d.frag || []).filter(Boolean).length,
    lanterns: (d.lanterns || []).filter(Boolean).length, lanternsMax: LANTERNS.length,
    skills: Object.values(d.skills || {}).filter(Boolean).length,
    ikari: !!(d.ikari || (d.items && d.items.terco)), terco: !!(d.items && d.items.terco), fim: !!d.fim,
    region: region(d.pos),
    tempo: min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`,
    salvo: d.salvo ? new Date(d.salvo).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '',
  };
}
export { SLOT, SLOTS };

// trocar de slot: grava onde está, marca o novo e recarrega (todo o mundo é montado a partir do save)
export function switchSlot(n) {
  savePosition();
  setActiveSlot(n);
  try { sessionStorage.setItem(AUTO_KEY, '1'); } catch { }
  location.reload();
}
export function wipeSlot(n) {
  try { localStorage.removeItem(slotKey(n)); } catch { }
  if (n !== SLOT) return false;
  blockSave(); location.reload();   // o slot em uso: recomeça do zero
  return true;
}
export function takeAutoStart() {
  try { const v = sessionStorage.getItem(AUTO_KEY); sessionStorage.removeItem(AUTO_KEY); return !!v; } catch { return false; }
}
