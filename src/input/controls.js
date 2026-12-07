import { camera, renderer } from '../core/renderer.js';
import { bw, composer } from '../render/postfx.js';
import { GAME, INTERACT, SKILL, WORLD, keys, player } from '../game/state.js';
import { ATK, toggleDraw } from '../player/combat.js';
import { beadPress, beadRelease, heavyPress, heavyRelease, lightPress, setCrouch } from '../player/moves.js';
import { dash, releaseIai } from '../player/skills.js';
import { DOM, toggleDominio } from '../player/dominio.js';
import { flipOcean } from '../places/ocean.js';
import { soltarKitsune } from '../enemies/kitsune.js';
import { aviso, closeUI, openUI } from '../ui/overlays.js';
import { nextLine } from '../ui/dialog.js';
import { openJournal } from '../ui/journal.js';
import { restart } from '../game/flow.js';
import { cam } from '../render/camera-rig.js';
import { apagarSlot, fecharSaves, savesAberto, showMenu, startPlay } from '../ui/menu.js';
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
  if (savesAberto() && GAME.mode !== 'play') {   // lista de saves: Esc volta, Delete apaga o escolhido
    if (e.code === 'Escape') { fecharSaves(); return; }
    if ((e.code === 'Delete' || e.code === 'Backspace') && !e.repeat) { const b = document.activeElement?.closest?.('[data-slot]') || document.querySelector('#menu .slot-btn:hover'); if (b) apagarSlot(+b.dataset.slot); return; }
  }
  if (e.code === 'Escape') { if (GAME.mode === 'play') showMenu(true); else if (GAME.mode === 'pause') startPlay(); return; }
  if (e.code === 'KeyV') { if (playing()) openAltar(); return; }
  if (e.code === 'KeyJ') { if (playing()) openJournal(); return; }
  if (GAME.mode !== 'play') { if (GAME.mode === 'menu' && e.code === 'Enter') startPlay(); return; }
  if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && playing()) { openBag(); return; }   // bolsa
  if (GAME.dead && (e.code === 'Enter' || e.code === 'Space') && GAME.deadT > 1.2) restart();
  if (e.code === 'KeyF' && !e.repeat && !ATK.active && !GAME.dead && !DOM.active) toggleDraw();
  if (e.code === 'KeyG' && !e.repeat && playing()) toggleDominio();   // Domínio Perfeito
  if (e.code === 'KeyB' && !e.repeat && playing()) flipOcean();       // Capítulo II: virar o mar
  if (e.code === 'KeyK' && !e.repeat && playing()) soltarKitsune();   // a kitsune caça (anel cheio)
  if (e.code === 'KeyE' && !e.repeat) { if (INTERACT.current) INTERACT.current.action(); else lightPress(); }
  if (e.code === 'KeyR' && !e.repeat) heavyPress();                // ataque pesado (segurar: fincar)
  if (e.code === 'KeyQ' && !e.repeat) beadPress();                 // terço: segurar + golpe; soltar = escudo
  if (e.code === 'KeyZ' && !e.repeat) setCrouch(true);             // agachar (Ctrl fecharia a aba com Ctrl+W)
  if (e.code === 'KeyX' && !e.repeat) dash();
  if (e.code === 'KeyT' && !e.repeat && playing()) { player.trot = !player.trot; aviso(player.trot ? 'Trote' : 'Passo', 1000); }   // trote: entre andar e correr
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyR') heavyRelease();
  if (e.code === 'KeyQ') beadRelease();
  if (e.code === 'KeyZ') setCrouch(false);
});

let dragging = false, lx = 0, ly = 0, downAt = 0, moved = 0;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
// mousedown/mouseup (e não pointer*): disparam para cada botão, então segurar o direito e clicar o esquerdo funciona
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 2) { beadPress(); return; }                  // botão direito: terço (segurar + golpe; soltar = escudo)
  if (e.button !== 0) return;
  dragging = true; lx = e.clientX; ly = e.clientY; downAt = performance.now(); moved = 0;
  SKILL.mouseHeld = true; SKILL.mouseMoved = 0;
});
addEventListener('mouseup', (e) => {
  if (e.button === 2) { beadRelease(); return; }
  if (e.button !== 0 || !dragging) return;
  dragging = false; SKILL.mouseHeld = false;
  if (GAME.mode !== 'play' || GAME.ui) return;
  if (GAME.dead) { if (GAME.deadT > 1.2 && moved < 6) restart(); return; }
  if (releaseIai()) return;                                                       // soltou um saque carregado
  if (moved < 6 && performance.now() - downAt < 300) lightPress();                // clique rápido = golpe; arrastar = câmera
});
addEventListener('mousemove', (e) => {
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
