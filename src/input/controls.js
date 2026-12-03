import { camera, renderer } from '../core/renderer.js';
import { bw, composer } from '../render/postfx.js';
import { GAME, INTERACT, keys } from '../game/state.js';
import { ATK, attack, toggleDraw } from '../player/combat.js';
import { closeUI, openUI } from '../ui/overlays.js';
import { restart } from '../game/flow.js';
import { cam } from '../render/camera-rig.js';
import { showMenu, startPlay, syncRed } from '../ui/menu.js';
import { renderAltar } from '../ui/altar.js';
import { shieldDown, shieldUp } from '../player/rosary.js';

// ---------------------------------------------------------------- controles

addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (GAME.ui) {
    if (e.code === 'Escape' || (GAME.ui === 'leitor' && ['KeyE', 'Enter', 'Space'].includes(e.code)) || (GAME.ui === 'altar' && e.code === 'KeyV')) closeUI();
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'Escape') { if (GAME.mode === 'play') showMenu(true); else if (GAME.mode === 'pause') startPlay(); return; }
  if (e.code === 'KeyV') { if (GAME.mode === 'play' && !GAME.dead) { renderAltar(); openUI('altar'); } return; }
  if (GAME.mode !== 'play' && e.code !== 'KeyR') { if (GAME.mode === 'menu' && e.code === 'Enter') startPlay(); return; }
  if (GAME.dead && (e.code === 'Enter' || e.code === 'Space') && GAME.deadT > 1.2) restart();
  if (e.code === 'KeyR') { bw.uniforms.uRed.value = bw.uniforms.uRed.value ? 0 : 1; syncRed(); }
  if (e.code === 'KeyF' && !e.repeat && !ATK.active && !GAME.dead) toggleDraw();
  if (e.code === 'KeyE' && !e.repeat) { if (INTERACT.current) INTERACT.current.action(); else attack(); }
  if (e.code === 'KeyQ' && !e.repeat && !GAME.dead) shieldDown();   // segunda mão: terço
  if (e.code === 'KeyH') { const h = document.getElementById('hud'); h.style.opacity = h.style.opacity === '0' ? 0.75 : 0; }
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyQ') shieldUp(); });

let dragging = false, lx = 0, ly = 0, downAt = 0, moved = 0;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button === 2) { if (GAME.mode === 'play' && !GAME.ui && !GAME.dead) shieldDown(); return; }   // botão direito: segunda mão
  dragging = true; lx = e.clientX; ly = e.clientY; downAt = performance.now(); moved = 0; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button === 2) { shieldUp(); return; }
  dragging = false;
  if (GAME.mode === 'play' && !GAME.ui && e.button === 0 && moved < 6 && performance.now() - downAt < 300) { if (GAME.dead) { if (GAME.deadT > 1.2) restart(); } else attack(); }   // clique rápido = golpe; arrastar = câmera
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly);
  cam.dYaw -= (e.clientX - lx) * 0.005; cam.dPitch = Math.min(1.2, Math.max(-0.15, cam.dPitch + (e.clientY - ly) * 0.004));
  lx = e.clientX; ly = e.clientY;
});
addEventListener('wheel', (e) => { cam.dDist = Math.min(14, Math.max(1.6, cam.dDist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  bw.uniforms.uRes.value.set(innerWidth, innerHeight);
});
