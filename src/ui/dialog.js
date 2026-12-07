import { closeUI, openUI } from './overlays.js';

// ---------------------------------------------------------------- falas (o monge e outros)
// talk('nome', ['linha', 'linha']) mostra uma linha por vez; E, Enter, Espaço ou clique avançam.
const el = document.getElementById('fala');
let lines = [], i = 0, onEnd = null;
export function talk(name, list, done) {
  lines = list; i = 0; onEnd = done || null;
  el.querySelector('.nome').textContent = name;
  show();
  openUI('fala');
}
function show() {
  const t = el.querySelector('.texto');
  t.textContent = lines[i];
  t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  el.querySelector('.dica').innerHTML = `<span class="k-tec">E</span><span class="k-pad">✕</span> · ${i < lines.length - 1 ? 'continuar' : 'fechar'}`;
}
export function nextLine() {
  if (++i < lines.length) { show(); return; }
  closeUI();
  if (onEnd) onEnd();
}
el.addEventListener('click', nextLine);
