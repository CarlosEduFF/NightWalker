import * as THREE from 'three';
import { V3 } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { FX, GAME, SKILL, player } from '../game/state.js';
import { DRAW, toggleDraw } from './combat.js';
import { smokeBurst, sparks } from '../fx/particles.js';
import { prog, saveProg } from '../game/souls.js';

// ---------------------------------------------------------------- técnicas compradas no Altar das Almas
// Aparar: golpear no instante em que o ataque chega anula o dano e desfaz a sombra (game/health.js).
// Avanço (X): disparo curto e invulnerável na direção em que o andarilho corre.
// Saque carregado: com a katana guardada, segure o clique e solte: um iai que corta tudo à frente.
export const TECNICAS = {
  aparar: { nome: 'Aparar', custo: 30, desc: 'Golpeie no instante em que o ataque chega: o dano some e a sombra se desfaz.' },
  avanco: { nome: 'Avanço', custo: 25, desc: '<b>X</b> (L3 no controle): um disparo rápido; nada o atinge durante o avanço.' },
  iai: { nome: 'Saque carregado', custo: 45, desc: 'Katana guardada: <b>segure o clique</b> e solte para um iai que corta tudo à frente.' },
};
const syncSkills = () => Object.assign(SKILL.unlocked, prog.skills);
syncSkills();
export function buySkill(id) {
  const t = TECNICAS[id];
  if (!t || prog.skills[id] || prog.souls < t.custo) return false;
  prog.souls -= t.custo; prog.skills[id] = true; saveProg(); syncSkills();
  return true;
}

// ---- avanço
const DASH_T = 0.18, DASH_COOL = 0.8;
export const DASH_SPEED = 30;
export function dash() {
  if (!SKILL.unlocked.avanco || SKILL.dashCool > 0 || GAME.dead) return;
  SKILL.dashT = DASH_T; SKILL.inv = DASH_T + 0.12; SKILL.dashCool = DASH_COOL;
  smokeBurst.emit(player.pos.clone().add(new V3(0, 0.9, 0)), 18, 2, 0.6, 0.7);
}

// ---- saque carregado: arco de luz que se abre à frente
const arc = new THREE.Mesh(new THREE.RingGeometry(1.2, 5.2, 40, 1, -1.05, 2.1),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.5, 0.45), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
arc.rotation.order = 'YXZ'; scene.add(arc);
let arcT = 9, arcK = 1;
const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.2, 'rgba(255,60,50,.8)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), color: new THREE.Color(3, 1, 1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
glint.visible = false; scene.add(glint);

export const IAI_MIN = 0.45;   // segundos segurando para o saque sair carregado
// solta o clique: devolve true se virou saque carregado (aí o clique não vira golpe comum)
export function releaseIai() {
  const c = SKILL.iaiCharge; SKILL.iaiCharge = 0;
  if (c < IAI_MIN || DRAW.state !== 'sheathed' || GAME.dead) return false;
  DRAW.fast = true; toggleDraw();
  const dir = new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  SKILL.sweep = { origin: player.pos.clone(), dir, r: 4.2 + 1.6 * Math.min(1, c), wait: 0.1, fire: false };
  SKILL.dashT = 0.1; SKILL.inv = 0.3;                                   // investida curta junto do corte
  FX.shake = Math.max(FX.shake, 0.18);
  return true;
}

export function updateSkills(dt, t) {
  SKILL.dashT = Math.max(0, SKILL.dashT - dt); SKILL.inv = Math.max(0, SKILL.inv - dt);
  SKILL.dashCool = Math.max(0, SKILL.dashCool - dt); SKILL.parryFlash = Math.max(0, SKILL.parryFlash - dt * 3);
  if (SKILL.dashT > 0 && Math.random() < 0.7) smokeBurst.emit(player.pos.clone().add(new V3(0, 0.8, 0)), 2, 0.6, 0.4, 0.5);
  // carregando o saque: clique segurado sem arrastar, com a katana guardada
  const charging = SKILL.unlocked.iai && SKILL.mouseHeld && SKILL.mouseMoved < 10 && DRAW.state === 'sheathed' && !GAME.dead;
  if (charging) SKILL.holdT += dt; else SKILL.holdT = 0;
  SKILL.iaiCharge = SKILL.holdT > 0.18 ? Math.min(1.2, SKILL.iaiCharge + dt) : 0;
  glint.visible = SKILL.iaiCharge > 0.05;
  if (glint.visible) {
    const s = Math.min(1, SKILL.iaiCharge / IAI_MIN);
    glint.position.copy(player.pos).add(new V3(Math.sin(player.yaw + 1.2) * 0.25, 1.0, Math.cos(player.yaw + 1.2) * 0.25));
    glint.scale.setScalar((0.15 + 0.5 * s) * (SKILL.iaiCharge >= IAI_MIN ? 1 + 0.25 * Math.sin(t * 30) : 1));
  }
  // o golpe em área vale por um quadro (os inimigos leem SKILL.sweep.fire)
  const sw = SKILL.sweep;
  if (sw) {
    if (sw.fire) SKILL.sweep = null;
    else if ((sw.wait -= dt) <= 0) {
      sw.fire = true; arcT = 0; arcK = sw.k || 1; sw.origin.copy(player.pos);
      arc.position.copy(player.pos).add(new V3(0, 1.05, 0));
      arc.rotation.set(-Math.PI / 2, 0, 0); arc.rotation.y = Math.atan2(sw.dir.x, sw.dir.z) - Math.PI / 2;
      sparks.emit(player.pos.clone().add(sw.dir.clone().multiplyScalar(2).add(new V3(0, 1, 0))), 40, 7, 1, 0.5);
    }
  }
  arcT += dt;
  arc.material.opacity = arcT < 0.35 ? 0.85 * (1 - arcT / 0.35) : 0;
  arc.scale.setScalar((0.7 + 0.5 * Math.min(1, arcT / 0.15)) * arcK);
}
// os inimigos perguntam: estou dentro do corte do saque carregado (neste quadro)?
export function inSweep(p, extra = 0) {
  const s = SKILL.sweep; if (!s || !s.fire) return false;
  const dx = p.x - s.origin.x, dz = p.z - s.origin.z, d = Math.hypot(dx, dz);
  return d < s.r + extra && (d < 1.3 + extra || (dx * s.dir.x + dz * s.dir.z) / d > 0.2);
}
// pose do corpo carregando: agacha e leva a mão ao cabo
export function iaiPose(P) {
  const c = Math.min(1, SKILL.iaiCharge / IAI_MIN);
  if (c <= 0) return;
  P.wR = Math.max(P.wR, c); P.crouch -= 0.07 * c; P.lean += 0.14 * c; P.turn += 0.25 * c;
}
