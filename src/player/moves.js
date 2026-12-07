import * as THREE from 'three';
import { V3, lerp } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { canvasTex } from '../core/textures.js';
import { FX, GAME, INTRO, SHIELD, SKILL, player } from '../game/state.js';
import { ATK, DRAW, T_END, request, startAttack } from './combat.js';
import { throwOrbs } from './skills.js';
import { useShield } from './rosary.js';
import { B } from './character.js';
import { sparks } from '../fx/particles.js';
import { DOM, dominioSlash } from './dominio.js';

// ---------------------------------------------------------------- golpes da árvore de técnicas
// A entrada (teclado, mouse, controle) chama só estas funções; aqui se decide qual golpe sai conforme o contexto:
//   ataque rápido: segurando o terço → chicote · agachado → corte rasteiro · correndo → corte em corrida · senão, golpe
//   ataque pesado: segurando o terço → contas · no ar → mergulho · segurar → fincar · tocar → kiriotoshi
//   terço (L1 / Q / botão direito): segurar e atacar usa o terço; soltar sem ter atacado ergue o escudo
export const PLANT_T = 0.42;                    // segundos segurando o pesado para fincar
const H = { heavy: -1, bead: false, beadUsed: false, runCool: 0, whipCool: 0, orbCool: 0 };
const canAct = () => GAME.mode === 'play' && !GAME.ui && !GAME.dead && !INTRO.on;
const running = () => player.vel > 6 && !player.air;
const beadMode = () => H.bead && SHIELD.owned;
const fwd = () => new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
const handL = (v = new V3()) => (B.Hand_L ? B.Hand_L.getWorldPosition(v) : v.copy(player.pos).setY(player.pos.y + 1.1));

// ---- ataque rápido
export function lightPress() {
  if (!canAct()) return;
  if (DOM.active) { dominioSlash(false); return; }   // Domínio Perfeito: só o gesto, sem sacar
  if (beadMode() && SKILL.unlocked.chicote) { H.beadUsed = true; whip(); return; }
  if (player.crouch && SKILL.unlocked.rasteiro) { request('low'); return; }
  if (running() && SKILL.unlocked.corrida && H.runCool <= 0 && !ATK.active) { runCut(); return; }
  request('light');
}
// corte em corrida: bote curto e invulnerável com um corte em cone à frente
function runCut() {
  H.runCool = 0.9; SKILL.dashT = 0.16; SKILL.inv = 0.3;
  request('light');
  SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r: 2.5, cos: 0.3, wait: 0.12, fire: false, k: 0.45 };
  FX.shake = Math.max(FX.shake, 0.1);
}

// ---- ataque pesado: tocar = kiriotoshi; segurar = fincar (se aprendido)
export function heavyPress() {
  if (!canAct()) return;
  if (DOM.active) { dominioSlash(true); return; }
  if (beadMode() && SKILL.unlocked.contas) { H.beadUsed = true; throwBeads(); return; }
  if (player.air && SKILL.unlocked.mergulho) { plunge(); return; }
  H.heavy = 0;
}
export function heavyRelease() {
  if (H.heavy < 0) return;
  H.heavy = -1;
  if (canAct()) request('heavy');
}
function plant() { request('plant'); }
function plunge() {
  if (ATK.active && ATK.style === 'plunge') return;
  if (DRAW.state !== 'drawn') { DRAW.state = 'drawn'; DRAW.T = T_END; DRAW.fast = false; }   // saca na hora: não dá tempo no ar
  startAttack(null, 'plunge');
  player.vy = Math.min(player.vy || 0, -15);
}

// ---- terço: segurar para atacar com ele; soltar sem atacar ergue o escudo
export function beadPress() { if (canAct()) { H.bead = true; H.beadUsed = false; } }
export function beadRelease() {
  if (!H.bead) return;
  H.bead = false;
  if (!H.beadUsed && canAct()) useShield();
}
function throwBeads() {
  if (H.orbCool > 0) return;
  H.orbCool = 3.2;
  throwOrbs(handL().addScaledVector(fwd(), 0.4), player.yaw);
  FX.shake = Math.max(FX.shake, 0.06);
}

// ---- agachar: Z (segurar) ou ↓ no controle (alterna)
export function setCrouch(on) { player.crouch = !!on && !player.air && !GAME.dead; }
export function toggleCrouch() { if (canAct()) setCrouch(!player.crouch); }

// ---- chicote de contas: corrente de contas acesas que estala à frente
const WHIP_N = 18, WHIP_T = 0.38, WHIP_R = 4.3;
const beadTex = canvasTex(32, 32, (g, w) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,200,190,.8)'); gr.addColorStop(1, 'rgba(255,40,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const whipBeads = Array.from({ length: WHIP_N }, (_, i) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: beadTex, color: new THREE.Color(2, 1.5, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(i === WHIP_N - 1 ? 0.3 : 0.16); s.visible = false; scene.add(s); return s;
});
let whipT = 9;
function whip() {
  if (H.whipCool > 0) return;
  H.whipCool = 1.0; whipT = 0;
  SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r: WHIP_R, cos: 0.78, wait: WHIP_T * 0.45, fire: false, k: 0.0001 };
}
function updateWhip(dt, t) {
  whipT += dt;
  const on = whipT < WHIP_T;
  const e = on ? Math.sin(Math.PI * Math.min(1, whipT / WHIP_T)) : 0;    // estende e recolhe
  const from = handL(), dir = fwd(), side = new V3(dir.z, 0, -dir.x);
  whipBeads.forEach((s, i) => {
    s.visible = on;
    if (!on) return;
    const k = (i + 1) / WHIP_N, wave = Math.sin(k * 7 - t * 30) * 0.28 * (1 - k) * e;
    s.position.copy(from).addScaledVector(dir, k * WHIP_R * e).addScaledVector(side, wave).add(new V3(0, Math.sin(k * Math.PI) * 0.35 * e - k * 0.25 * e, 0));
  });
  if (on && whipT > WHIP_T * 0.4 && whipT - dt <= WHIP_T * 0.4) sparks.emit(whipBeads[WHIP_N - 1].position, 22, 4, 1, 0.35);   // o estalo
}

// chamado a cada quadro pelo loop principal
export function updateMoves(dt, t) {
  H.runCool = Math.max(0, H.runCool - dt); H.whipCool = Math.max(0, H.whipCool - dt); H.orbCool = Math.max(0, H.orbCool - dt);
  if (!canAct()) { H.heavy = -1; H.bead = false; }
  if (player.air || GAME.dead) player.crouch = false;
  player.crouchK = lerp(player.crouchK, player.crouch ? 1 : 0, 1 - Math.exp(-dt * 12));
  // segurando o pesado: carrega e finca
  if (H.heavy >= 0) {
    H.heavy += dt;
    if (SKILL.unlocked.fincar) {
      if (H.heavy > 0.15 && Math.random() < 0.5) sparks.emit(player.pos.clone().addScaledVector(fwd(), 0.5).setY(player.pos.y + 1.1), 1, 1.2, 0.6, 0.25);
      if (H.heavy >= PLANT_T) { H.heavy = -1; plant(); }
    }
  }
  updateWhip(dt, t);
}
