import { SCROLLS } from '../places/scrolls.js';
import { openUI } from './overlays.js';

// pergaminho: desenrola como o kakejiku do Pohemia (índice da estante ou um texto { num, title, lines })
export async function openScroll(i) {
  const sc = typeof i === 'number' ? SCROLLS[i] : i; sc.read = true;
  const root = document.getElementById('leitor');
  root.querySelector('.kj-num').textContent = sc.num;
  root.querySelector('.kj-title').textContent = sc.title;
  const text = root.querySelector('.kj-text'); text.replaceChildren();
  sc.lines.forEach((line, k) => {
    const span = document.createElement('span');
    span.className = line.startsWith('«') ? 'senha' : line ? 'line' : 'line stanza';
    span.style.setProperty('--i', k);
    span.textContent = line || ' ';
    text.append(span);
  });
  root.classList.remove('inked');
  openUI('leitor');
  const body = root.querySelector('.kj-body');
  body.style.height = '0px';
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  body.style.height = 'auto'; const target = body.scrollHeight; body.style.height = '0px';
  await body.animate([{ height: '0px' }, { height: target + 'px' }], { duration: 1300, easing: 'cubic-bezier(.45,.05,.2,1)' }).finished;
  body.style.height = 'auto';
  root.classList.add('inked');
}
