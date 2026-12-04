import { VERSE } from '../config.js';
import { DRAW, attack, heavyAttack } from '../player/combat.js';
import { releaseIai } from '../player/skills.js';
import { FX, GAME, INTERACT, SKILL, keys, player } from '../game/state.js';
import { prog } from '../game/souls.js';
import { aviso } from '../ui/overlays.js';
import { cam } from '../render/camera-rig.js';
import { cycleTab } from '../ui/altar.js';

// ---------------------------------------------------------------- controle (DualShock 4 / qualquer controle "standard")
// Os botões viram as mesmas teclas do teclado (a lógica fica toda em input/controls.js); os analógicos
// movem o andarilho e a câmera. Nos menus, o direcional (ou o analógico) escolhe e ✕ confirma.
//   ✕ pular · □ ataque rápido (segurar com a katana guardada: saque carregado) · △ ataque pesado · ○ interagir
//   L1 escudo · R1 sacar/guardar · L2 rezar · R2 correr · L3 avanço · R3 câmera atrás · Options bolsa · Share pausa
//   na bolsa e no altar, L1 / R1 trocam de aba
//   direcional ↑ altar · ↓ diário
export const PAD = { on: false, mx: 0, mz: 0 };
const B = { X: 0, O: 1, SQ: 2, TRI: 3, L1: 4, R1: 5, L2: 6, R2: 7, SHARE: 8, OPT: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const prev = [];
let focus = 0, focusBox = null, navCool = 0, sqHeld = false, lastShake = 0;
const dead = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code }));
const tap = (code) => { key(code, true); key(code, false); };

addEventListener('gamepadconnected', (e) => { PAD.on = true; aviso(`Controle conectado · ${/054c|sony|wireless controller/i.test(e.gamepad.id) ? 'DualShock 4' : 'gamepad'}`, 2500); });
addEventListener('gamepaddisconnected', () => { PAD.on = false; PAD.mx = PAD.mz = 0; aviso('Controle desconectado', 2000); });

// menus: botões visíveis da interface aberta
function menuBox() {
  if (GAME.ui) return document.getElementById(GAME.ui);
  if (GAME.mode !== 'play') return document.getElementById('menu');
  return null;
}
function navigate(box, step) {
  const list = [...box.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  if (!list.length) return null;
  if (box !== focusBox) { focusBox = box; focus = 0; }
  focus = (focus + step + list.length) % list.length;
  list.forEach((b, i) => b.classList.toggle('foco', i === focus));
  if (step) list[focus].focus({ preventScroll: true });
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
    let step = 0;
    if (down(B.DOWN) || down(B.RIGHT)) step = 1; else if (down(B.UP) || down(B.LEFT)) step = -1;
    else if (navCool <= 0 && Math.abs(ly) > 0.6) { step = Math.sign(ly); navCool = 0.25; }
    const cur = navigate(box, step);
    const painel = document.querySelector('#p-controles.on');   // analógico direito rola a tabela de controles
    if (painel && ry) painel.scrollTop += ry * dt * 600;
    if (down(B.X)) {
      if (GAME.ui === 'lapide' && cur && cur.id === 'lpOk' && prog.frag.every(Boolean)) document.getElementById('lpInput').value = VERSE.join(' ');   // recita o verso conhecido
      if (cur && GAME.ui !== 'fala' && GAME.ui !== 'leitor') cur.click(); else tap('Enter');
    }
    if (down(B.O)) tap('Escape');
    if (down(B.OPT)) tap('Escape');
    if (down(B.SHARE) && GAME.mode === 'pause' && !GAME.ui) tap('Escape');   // Share de novo: volta ao jogo
    if (GAME.ui === 'altar' || GAME.ui === 'bolsa') { if (down(B.L1)) cycleTab(-1); if (down(B.R1)) cycleTab(1); }
    if (GAME.mode === 'menu' && !GAME.ui && down(B.OPT)) tap('Enter');
  } else {
    // ---- jogando
    focusBox = null;
    document.querySelectorAll('button.foco').forEach((b) => b.classList.remove('foco'));
    PAD.mx = lx; PAD.mz = -ly;
    cam.dYaw -= rx * dt * 2.8;
    cam.dPitch = Math.min(1.2, Math.max(-0.15, cam.dPitch + ry * dt * 1.6));
    if (down(B.R3)) cam.dYaw = player.yaw + Math.PI;
    if (GAME.dead) { if (down(B.X)) tap('Enter'); }
    else {
      // botões que seguram (pular, correr, rezar) viram teclas seguradas
      for (const [b, code] of [[B.X, 'Space'], [B.R2, 'ShiftLeft'], [B.L2, 'KeyC']]) { if (down(b)) key(code, true); if (up(b)) key(code, false); }
      if (down(B.O) && INTERACT.current) INTERACT.current.action();   // ○ só interage (sem nada perto, não golpeia)
      if (down(B.TRI)) heavyAttack();
      if (down(B.L3)) tap('KeyX');
      if (down(B.L1)) tap('KeyQ');
      if (down(B.R1)) tap('KeyF');
      if (down(B.UP)) tap('KeyV');
      if (down(B.DOWN)) tap('KeyJ');
      // □: golpe; com a katana guardada e o saque carregado aprendido, segurar carrega e soltar corta
      if (down(B.SQ)) {
        if (DRAW.state === 'sheathed' && SKILL.unlocked.iai) { sqHeld = true; SKILL.mouseHeld = true; SKILL.mouseMoved = 0; }
        else attack();
      }
      if (up(B.SQ) && sqHeld) { sqHeld = false; SKILL.mouseHeld = false; if (!releaseIai()) attack(); }
    }
    if (down(B.OPT) && !GAME.dead) tap('Enter');   // Options: bolsa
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
