import { GAME, keys } from '../game/state.js';

// Interfaces sobre o jogo (pergaminho, lápide, altar) e mensagens.
export const UI = { open: null };

export function openUI(id) {
  UI.open = id; GAME.ui = id;
  for (const k in keys) keys[k] = false;
  const el = document.getElementById(id); el.hidden = false;
  requestAnimationFrame(() => el.classList.add('on'));
  document.getElementById('prompt').classList.remove('on');
}
export function closeUI() {
  const id = UI.open; if (!id) return;
  const el = document.getElementById(id); el.classList.remove('on');
  setTimeout(() => { if (UI.open !== id) el.hidden = true; }, 450);
  UI.open = null; GAME.ui = null;
  for (const k in keys) keys[k] = false;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
export function aviso(text, ms = 2600) {
  const el = document.getElementById('aviso'); el.textContent = text; el.classList.add('on');
  clearTimeout(aviso.tm); aviso.tm = setTimeout(() => el.classList.remove('on'), ms);
}
export function banner(text, sub, ms = 4200) {
  const el = document.getElementById('banner'); el.innerHTML = `${text}<small>${sub || ''}</small>`; el.classList.add('on');
  clearTimeout(banner.tm); banner.tm = setTimeout(() => el.classList.remove('on'), ms);
}

// cortina de tela inteira: fade('#000', ms) escurece; fade(null, ms) volta a mostrar o jogo
export function fade(color, ms = 600) {
  const el = document.getElementById('fade');
  el.style.transitionDuration = ms + 'ms';
  if (color) el.style.background = color;
  el.classList.toggle('on', !!color);
  return new Promise((r) => setTimeout(r, ms));
}

document.getElementById('leitor').addEventListener('click', () => closeUI());
document.getElementById('altarFechar').addEventListener('click', () => closeUI());
