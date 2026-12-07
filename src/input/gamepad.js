import { VERSE } from '../config.js';
import { DRAW } from '../player/combat.js';
import { beadPress, beadRelease, heavyPress, heavyRelease, lightPress, toggleCrouch } from '../player/moves.js';
import { releaseIai } from '../player/skills.js';
import { FX, GAME, INTERACT, SKILL, WORLD, keys, player } from '../game/state.js';
import { prog } from '../game/souls.js';
import { aviso } from '../ui/overlays.js';
import { cam } from '../render/camera-rig.js';
import { cycleTab } from '../ui/altar.js';
import { cycleJournal } from '../ui/journal.js';
import { apagarSlot } from '../ui/menu.js';

// ---------------------------------------------------------------- controle (DualShock 4 / qualquer controle "standard")
// Os botões viram as mesmas teclas do teclado (a lógica fica toda em input/controls.js); os analógicos
// movem o andarilho e a câmera. Nos menus, o direcional (ou o analógico) escolhe e ✕ confirma.
//   ✕ pular · □ ataque rápido (segurar com a katana guardada: saque carregado) · △ ataque pesado (segurar: fincar) · ○ interagir
//   L1 terço (tocar: escudo · segurar + □/△: golpes do terço) · R1 sacar/guardar · L2 rezar · R2 correr · L3 trote (liga/desliga) · ← avanço
//   R3 kitsune · L3 + R3 juntos: Domínio Perfeito · Options (Start) diário · Share pausa · na bolsa e no altar, L1 / R1 trocam de aba
//   direcional ↑ altar · ↓ agachar · → bolsa · ← avanço
export const PAD = { on: false, mx: 0, mz: 0 };
const B = { X: 0, O: 1, SQ: 2, TRI: 3, L1: 4, R1: 5, L2: 6, R2: 7, SHARE: 8, OPT: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const prev = [];
let focus = 0, focusBox = null, navCool = 0, sqHeld = false, lastShake = 0, l3Combo = false, r3Combo = false;
const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); key(code, false); };

addEventListener('gamepadconnected', (e) => { PAD.on = true; aviso(`Controle conectado · ${/054c|sony|wireless controller/i.test(e.gamepad.id) ? 'DualShock 4' : 'gamepad'}`, 2500); });
addEventListener('gamepaddisconnected', () => { PAD.on = false; PAD.mx = PAD.mz = 0; aviso('Controle desconectado', 2000); });

// menus: botões visíveis da interface aberta
function menuBox() {
  if (GAME.ui) return document.getElementById(GAME.ui);
  if (GAME.mode !== 'play') { const s = document.getElementById('p-saves'); return s.classList.contains('on') ? s : document.getElementById('menu'); }   // lista de saves: só os saves
  return null;
}
// rola o ancestral com barra de rolagem (a janela do altar) para baixo/cima; false se já está no fim
function rolar(el, dy) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight - p.clientHeight < 4 || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
    const fim = dy > 0 ? p.scrollTop + p.clientHeight >= p.scrollHeight - 2 : p.scrollTop <= 0;
    if (fim) return false;
    p.scrollBy({ top: dy * 160, behavior: 'smooth' }); return true;
  }
  return false;
}
// dx, dy: direção do direcional (-1, 0, 1). Vai para o botão mais próximo naquela direção na tela;
// se não houver nenhum adiante, dá a volta até o mais distante do lado oposto.
function navigate(box, dx, dy) {
  const list = [...box.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  if (!list.length) return null;
  if (box !== focusBox) { focusBox = box; focus = 0; }
  focus = Math.min(focus, list.length - 1);
  if (dx || dy) {
    const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [ax, ay] = mid(list[focus]);
    let best = -1, bestS = Infinity, wrap = -1, wrapS = Infinity;
    list.forEach((b, i) => {
      if (i === focus) return;
      const [cx, cy] = mid(b), along = (cx - ax) * dx + (cy - ay) * dy, cross = dx ? Math.abs(cy - ay) : Math.abs(cx - ax);
      if (along > 4) { const sc = along + cross * 2; if (sc < bestS) { bestS = sc; best = i; } }
      else { const sc = along + cross * 2; if (sc < wrapS) { wrapS = sc; wrap = i; } }
    });
    // sem botão adiante e a janela ainda tem conteúdo para aquele lado: rola em vez de dar a volta
    if (best < 0 && dy && rolar(list[focus], dy)) { list.forEach((b, i) => b.classList.toggle('foco', i === focus)); return list[focus]; }
    const to = best >= 0 ? best : wrap;
    if (to >= 0) focus = to;
  }
  list.forEach((b, i) => b.classList.toggle('foco', i === focus));
  if (dx || dy) { list[focus].focus({ preventScroll: true }); list[focus].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }   // o botão escolhido sempre aparece
  return list[focus];
}

export function updateGamepad(dt) {
  const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected);
  if (!gp) { PAD.mx = PAD.mz = 0; return; }
  PAD.on = true;
  const pressed = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
  const down = (i) => pressed(i) && !prev[i], up = (i) => !pressed(i) && prev[i];
  const box = menuBox();
  const lx = dead(gp.axes[0] || 0), ly = dead(gp.axes[1] || 0), rx = dead(gp.axes[2] || 0), ry = dead(gp.axes[3] || 0);

  if (box) {
    // ---- menus e janelas: direcional/analógico escolhe, ✕ confirma, ○ volta
    PAD.mx = PAD.mz = 0;
    navCool -= dt;
    let dx = 0, dy = 0;
    if (down(B.DOWN)) dy = 1; else if (down(B.UP)) dy = -1; else if (down(B.RIGHT)) dx = 1; else if (down(B.LEFT)) dx = -1;
    else if (navCool <= 0 && Math.max(Math.abs(lx), Math.abs(ly)) > 0.6) {
      if (Math.abs(ly) >= Math.abs(lx)) dy = Math.sign(ly); else dx = Math.sign(lx);
      navCool = 0.25;
    }
    const cur = navigate(box, dx, dy);
    const painel = document.querySelector('#p-controles.on');   // analógico direito rola a tabela de controles
    if (painel && ry) painel.scrollTop += ry * dt * 600;
    if (down(B.X)) {
      if (GAME.ui === 'lapide' && cur && cur.id === 'lpOk' && prog.frag.every(Boolean)) document.getElementById('lpInput').value = VERSE.join(' ');   // recita o verso conhecido
      if (cur && GAME.ui !== 'fala' && GAME.ui !== 'leitor') cur.click(); else tap('Enter');
    }
    const saves = box.id === 'p-saves';   // na lista de saves: ✕ escolhe · ○ apaga · △ volta
    if (down(B.O)) { if (!saves) tap('Escape'); else if (cur && cur.dataset.slot) apagarSlot(+cur.dataset.slot); }
    if (down(B.TRI) && saves) tap('Escape');
    if (down(B.OPT)) tap('Escape');
    if (down(B.SHARE) && GAME.mode === 'pause' && !GAME.ui) tap('Escape');   // Share de novo: volta ao jogo
    if (GAME.ui === 'altar' || GAME.ui === 'bolsa') { if (down(B.L1)) cycleTab(-1); if (down(B.R1)) cycleTab(1); }
    if (GAME.ui === 'diario') { if (down(B.L1)) cycleJournal(-1); if (down(B.R1)) cycleJournal(1); }
    if (GAME.mode === 'menu' && !GAME.ui && !saves && down(B.OPT)) tap('Enter');
  } else {
    // ---- jogando
    focusBox = null;
    document.querySelectorAll('button.foco').forEach((b) => b.classList.remove('foco'));
    PAD.mx = lx; PAD.mz = -ly;
    cam.dYaw -= rx * dt * 2.8;
    cam.dPitch = Math.min(1.2, Math.max(-0.15, cam.dPitch + ry * dt * 1.6));
    const dominio = pressed(B.L3) && pressed(B.R3);   // L3 + R3 juntos: Domínio Perfeito
    if (dominio && (down(B.L3) || down(B.R3))) { tap('KeyG'); l3Combo = r3Combo = true; }
    if (up(B.R3)) { if (!r3Combo) tap('KeyK'); r3Combo = false; }   // R3 sozinho (ao soltar): solta a kitsune
    if (GAME.dead) { if (down(B.X)) tap('Enter'); }
    else {
      // botões que seguram (pular, correr, rezar) viram teclas seguradas
      for (const [b, code] of [[B.X, 'Space'], [B.R2, 'ShiftLeft'], [B.L2, 'KeyC']]) { if (down(b)) key(code, true); if (up(b)) key(code, false); }
      if (down(B.O) && INTERACT.current) INTERACT.current.action();   // ○ só interage (sem nada perto, não golpeia)
      else if (down(B.O) && WORLD.ocean) tap('KeyB');                // no mar, sem nada perto: vira o mar
      if (down(B.TRI)) heavyPress();
      if (up(B.TRI)) heavyRelease();
      if (down(B.L1)) beadPress();
      if (up(B.L1)) beadRelease();
      if (up(B.L3)) { if (!l3Combo) tap('KeyT'); l3Combo = false; }   // L3 sozinho (ao soltar): alterna o trote
      if (down(B.LEFT)) tap('KeyX');
      if (down(B.R1)) tap('KeyF');
      if (down(B.UP)) tap('KeyV');
      if (down(B.DOWN)) toggleCrouch();
      if (down(B.RIGHT)) tap('Enter');   // → bolsa
      // □: golpe; com a katana guardada e o saque carregado aprendido, segurar carrega e soltar corta
      if (down(B.SQ)) {
        if (DRAW.state === 'sheathed' && SKILL.unlocked.iai && !pressed(B.L1) && !player.crouch) { sqHeld = true; SKILL.mouseHeld = true; SKILL.mouseMoved = 0; }
        else lightPress();
      }
      if (up(B.SQ) && sqHeld) { sqHeld = false; SKILL.mouseHeld = false; if (!releaseIai()) lightPress(); }
    }
    if (down(B.OPT) && !GAME.dead) tap('KeyJ');    // Options (Start): diário
    if (down(B.SHARE)) tap('Escape');              // Share: pausa
  }
  // ao entrar numa janela, solta tudo o que estava segurado
  if (box) for (const code of ['Space', 'ShiftLeft', 'KeyC']) keys[code] = false;
  // vibração nos impactos
  if (FX.shake > lastShake + 0.04 && gp.vibrationActuator) {
    gp.vibrationActuator.playEffect('dual-rumble', { duration: 90 + FX.shake * 300, strongMagnitude: Math.min(1, FX.shake * 2.2), weakMagnitude: Math.min(1, FX.shake * 3) }).catch(() => {});
  }
  lastShake = FX.shake;
  if (gp.buttons.some((b, i) => pressed(i)) || Math.abs(lx) + Math.abs(ly) > 0) document.body.classList.add('pad');   // dicas na tela mostram o controle
  gp.buttons.forEach((b, i) => { prev[i] = pressed(i); });
}
