import { camera, renderer } from '../core/renderer.js';
import { bw, composer } from '../render/postfx.js';
import { GAME, INTERACT, SKILL, WORLD, keys } from '../game/state.js';
import { ATK, attack, heavyAttack, toggleDraw } from '../player/combat.js';
import { useShield } from '../player/rosary.js';
import { dash, releaseIai } from '../player/skills.js';
import { aviso, closeUI, openUI } from '../ui/overlays.js';
import { nextLine } from '../ui/dialog.js';
import { openJournal } from '../ui/journal.js';
import { restart } from '../game/flow.js';
import { cam } from '../render/camera-rig.js';
import { showMenu, startPlay } from '../ui/menu.js';
import { openBag, renderAltar } from '../ui/altar.js';

// ---------------------------------------------------------------- controles
const playing = () => GAME.mode === 'play' && !GAME.ui && !GAME.dead;
export function openAltar() {
  if (WORLD.shrine < 0) { aviso('O altar só responde num santuário (祠)'); return; }
  renderAltar(); openUI('altar');
}

addEventListener('keydown', (e) => {
  if (e.isTrusted) document.body.classList.remove('pad');   // dicas na tela voltam a mostrar o teclado
  if (e.target && e.target.tagName === 'INPUT') return;
  if (GAME.ui) {
    if (GAME.ui === 'fala') { if (['KeyE', 'Enter', 'Space', 'Escape'].includes(e.code) && !e.repeat) nextLine(); }
    else if (GAME.ui === 'capitulo') { /* só os botões */ }
    else if (e.code === 'Escape' || (GAME.ui === 'leitor' && ['KeyE', 'Enter', 'Space'].includes(e.code)) || (GAME.ui === 'altar' && e.code === 'KeyV') || (GAME.ui === 'bolsa' && ['Enter', 'NumpadEnter'].includes(e.code) && !e.repeat) || (GAME.ui === 'diario' && e.code === 'KeyJ')) closeUI();
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'Escape') { if (GAME.mode === 'play') showMenu(true); else if (GAME.mode === 'pause') startPlay(); return; }
  if (e.code === 'KeyV') { if (playing()) openAltar(); return; }
  if (e.code === 'KeyJ') { if (playing()) openJournal(); return; }
  if (GAME.mode !== 'play') { if (GAME.mode === 'menu' && e.code === 'Enter') startPlay(); return; }
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && playing()) { openBag(); return; }   // bolsa
  if (GAME.dead && (e.code === 'Enter' || e.code === 'Space') && GAME.deadT > 1.2) restart();
  if (e.code === 'KeyF' && !e.repeat && !ATK.active && !GAME.dead) toggleDraw();
  if (e.code === 'KeyE' && !e.repeat) { if (INTERACT.current) INTERACT.current.action(); else attack(); }
  if (e.code === 'KeyR' && !e.repeat) heavyAttack();                // ataque pesado
  if (e.code === 'KeyQ' && !e.repeat && !GAME.dead) useShield();   // segunda mão: Escudo de Bênção
  if (e.code === 'KeyX' && !e.repeat) dash();
  if (e.code === 'KeyH') { const h = document.getElementById('hud'); h.style.opacity = h.style.opacity === '0' ? 0.75 : 0; }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

let dragging = false, lx = 0, ly = 0, downAt = 0, moved = 0;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button === 2) { if (playing()) useShield(); return; }   // botão direito: segunda mão
  dragging = true; lx = e.clientX; ly = e.clientY; downAt = performance.now(); moved = 0; renderer.domElement.setPointerCapture(e.pointerId);
  if (e.button === 0) { SKILL.mouseHeld = true; SKILL.mouseMoved = 0; }
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button === 2) return;
  dragging = false; SKILL.mouseHeld = false;
  if (GAME.mode !== 'play' || GAME.ui || e.button !== 0) return;
  if (GAME.dead) { if (GAME.deadT > 1.2 && moved < 6) restart(); return; }
  if (releaseIai()) return;                                                       // soltou um saque carregado
  if (moved < 6 && performance.now() - downAt < 300) attack();                    // clique rápido = golpe; arrastar = câmera
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); SKILL.mouseMoved = moved;
  cam.dYaw -= (e.clientX - lx) * 0.005; cam.dPitch = Math.min(1.2, Math.max(-0.15, cam.dPitch + (e.clientY - ly) * 0.004));
  lx = e.clientX; ly = e.clientY;
});
addEventListener('wheel', (e) => { cam.dDist = Math.min(14, Math.max(1.6, cam.dDist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  bw.uniforms.uRes.value.set(innerWidth, innerHeight);
});
