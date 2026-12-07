import * as THREE from 'three';
import { V3 } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { FX, GAME, SKILL, player } from '../game/state.js';
import { DRAW, toggleDraw } from './combat.js';
import { canvasTex } from '../core/textures.js';
import { preco } from '../core/params.js';
import { smokeBurst, sparks } from '../fx/particles.js';
import { prog, saveProg } from '../game/souls.js';
import { DOM } from './dominio.js';

// ---------------------------------------------------------------- árvore de técnicas (Altar das Almas)
// Três ramos; cada técnica pede a anterior do mesmo ramo. O ramo do terço só abre com o Terço de Ikari.
// Os golpes novos ficam em player/moves.js; aqui moram os dados, a compra, o avanço e os golpes em área.
export const TECNICAS = {
  avanco: { nome: 'Avanço', custo: 100, desc: '<b>X</b> / <b>←</b>: um disparo rápido; nada o atinge durante o avanço.' },
  aparar: { nome: 'Aparar', custo: 600, desc: 'Golpeie no instante em que o ataque chega: o dano some e a sombra se desfaz.' },
  combo3: { nome: 'Terceiro corte', custo: 4000, desc: 'O terceiro golpe rápido seguido vira um corte largo que atinge tudo à frente.' },
  corrida: { nome: 'Corte em corrida', custo: 20000, desc: 'Correndo, <b>clique</b> / <b>□</b> dá um bote cortando; nada o atinge no bote.' },
  rasteiro: { nome: 'Corte rasteiro', custo: 100, desc: 'Agachado (<b>Z</b> / <b>↓</b>), <b>clique</b> / <b>□</b> corta rente ao chão em meia-lua: derruba as rastejantes.' },
  fincar: { nome: 'Fincar a lâmina', custo: 700, desc: '<b>Segure R</b> / <b>△</b>: finca a espada no chão e solta uma onda em volta.' },
  mergulho: { nome: 'Mergulho', custo: 5000, desc: 'No ar, <b>R</b> / <b>△</b>: desce com a lâmina e abala o chão onde cair.' },
  iai: { nome: 'Saque carregado', custo: 20000, desc: 'Katana guardada: <b>segure o clique</b> / <b>□</b> e solte para um iai que corta tudo à frente.' },
  chicote: { nome: 'Chicote de contas', custo: 120, desc: '<b>Segure Q</b> / <b>L1</b> e aperte <b>clique</b> / <b>□</b>: o terço estala à frente como um chicote.' },
  contas: { nome: 'Contas arremessadas', custo: 650, desc: '<b>Segure Q</b> / <b>L1</b> e aperte <b>R</b> / <b>△</b>: cinco contas acesas voam em leque.' },
  circulo: { nome: 'Círculo de bênção', custo: 4500, desc: 'Quando o escudo de bênção se parte, ele solta uma onda que desfaz as sombras em volta.' },
};
export const RAMOS = [
  { id: 'rapida', nome: 'Lâmina rápida', kanji: '速', nos: ['avanco', 'aparar', 'combo3', 'corrida'] },
  { id: 'pesada', nome: 'Lâmina pesada', kanji: '重', nos: ['rasteiro', 'fincar', 'mergulho', 'iai'] },
  { id: 'terco', nome: 'Terço', kanji: '珠', nos: ['chicote', 'contas', 'circulo'], terco: true },
];
const ramoDe = (id) => RAMOS.find((r) => r.nos.includes(id));
// cada linha da árvore (a 1ª técnica de cada ramo, a 2ª…) só abre no nível de vida correspondente: linha 1 → nível 1, linha 2 → nível 2…
export const nivelDaLinha = (id) => ramoDe(id).nos.indexOf(id) + 1;
// o que falta para aprender: null (pode), ou o motivo
export function skillLock(id) {
  const r = ramoDe(id); if (!r) return 'desconhecida';
  if (r.terco && !prog.items.terco) return 'precisa do Terço de Ikari';
  const i = r.nos.indexOf(id), prev = r.nos[i - 1];
  if (prog.level < i + 1) return `precisa do nível ${i + 1} de vida`;
  if (prev && !prog.skills[prev]) return `aprenda antes: ${TECNICAS[prev].nome}`;
  return null;
}
export const custoTecnica = (id) => preco(TECNICAS[id].custo);   // modo dev: 0
const syncSkills = () => Object.assign(SKILL.unlocked, prog.skills);
syncSkills();
export function buySkill(id) {
  const t = TECNICAS[id];
  if (!t || prog.skills[id] || skillLock(id) || prog.souls < custoTecnica(id)) return false;
  prog.souls -= custoTecnica(id); prog.skills[id] = true; saveProg(); syncSkills();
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
let arcT = 9, arcK = 1, arcFull = false;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 64),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.6, 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
ring.rotation.x = -Math.PI / 2; scene.add(ring);
const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.2, 'rgba(255,60,50,.8)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(), color: new THREE.Color(3, 1, 1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
glint.visible = false; scene.add(glint);

export const IAI_MIN = 0.45;   // segundos segurando para o saque sair carregado
// solta o clique: devolve true se virou saque carregado (aí o clique não vira golpe comum)
export function releaseIai() {
  const c = SKILL.iaiCharge; SKILL.iaiCharge = 0;
  if (c < IAI_MIN || DRAW.state !== 'sheathed' || GAME.dead || DOM.active) return false;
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
  const charging = SKILL.unlocked.iai && SKILL.mouseHeld && SKILL.mouseMoved < 10 && DRAW.state === 'sheathed' && !GAME.dead && !DOM.active;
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
      sw.fire = true; arcT = 0; arcK = sw.k || 1; arcFull = !!sw.full; if (!sw.keep) sw.origin.copy(player.pos);
      arc.position.copy(sw.origin).add(new V3(0, sw.y ?? 1.05, 0)); ring.position.copy(sw.origin).add(new V3(0, 0.15, 0)); ring.userData.r = sw.r;
      arc.rotation.set(-Math.PI / 2, 0, 0); arc.rotation.y = Math.atan2(sw.dir.x, sw.dir.z) - Math.PI / 2;
      if (!sw.full) sparks.emit(sw.origin.clone().add(sw.dir.clone().multiplyScalar(2).add(new V3(0, 1, 0))), 40, 7, 1, 0.5);
    }
  }
  arcT += dt;
  const fadeA = arcT < 0.35 ? 0.85 * (1 - arcT / 0.35) : 0;
  arc.material.opacity = arcFull ? 0 : fadeA;
  arc.scale.setScalar((0.7 + 0.5 * Math.min(1, arcT / 0.15)) * arcK);
  ring.material.opacity = arcFull ? fadeA : 0;
  ring.scale.setScalar((ring.userData.r || 3) * (0.35 + 0.75 * Math.min(1, arcT / 0.2)));
  updateOrbs(dt);
}
// os inimigos perguntam: estou dentro de um golpe em área (neste quadro) ou fui atingido por uma conta?
// golpe em área: { origin, dir, r, full (360°), cos (abertura do cone; padrão 0,2) }
export function inSweep(p, extra = 0, noOrbs = false) {
  if (!noOrbs && orbHit(p, extra)) return true;
  const s = SKILL.sweep; if (!s || !s.fire) return false;
  const dx = p.x - s.origin.x, dz = p.z - s.origin.z, d = Math.hypot(dx, dz);
  return d < s.r + extra && (s.full || d < 1.3 + extra || (dx * s.dir.x + dz * s.dir.z) / d > (s.cos ?? 0.2));
}

// ---- contas arremessadas: projéteis acesos que somem no primeiro inimigo que tocam
const orbTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,230,220,.85)'); gr.addColorStop(0.6, 'rgba(255,60,50,.25)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const orbs = Array.from({ length: 10 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color: new THREE.Color(2.2, 1.6, 1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(0.42); s.visible = false; scene.add(s);
  return { s, pos: new V3(), vel: new V3(), life: 0 };
});
export function throwOrbs(from, yaw, n = 5, spread = 0.7, speed = 17) {
  for (let i = 0; i < n; i++) {
    const o = orbs.find((x) => x.life <= 0); if (!o) return;
    const a = yaw + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0);
    o.pos.copy(from); o.vel.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(speed); o.life = 0.8;
  }
}
function orbHit(p, extra) {
  for (const o of orbs) {
    if (o.life <= 0) continue;
    const dy = o.pos.y - p.y;
    if (Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 0.6 + extra && dy > -0.4 && dy < 2.2 + extra) {
      o.life = 0; sparks.emit(o.pos, 18, 4, 1, 0.35); return true;
    }
  }
  return false;
}
export const orbHitBoss = (p, extra) => orbHit(p, extra);
function updateOrbs(dt) {
  for (const o of orbs) {
    o.s.visible = o.life > 0;
    if (o.life <= 0) continue;
    o.life -= dt; o.pos.addScaledVector(o.vel, dt);
    o.s.position.copy(o.pos); o.s.scale.setScalar(0.36 + 0.08 * Math.sin(o.life * 40));
    if (Math.random() < 0.5) sparks.emit(o.pos, 1, 0.5, 0.3, 0.2);
  }
}
// pose do corpo carregando: agacha e leva a mão ao cabo
export function iaiPose(P) {
  const c = Math.min(1, SKILL.iaiCharge / IAI_MIN);
  if (c <= 0) return;
  P.wR = Math.max(P.wR, c); P.crouch -= 0.07 * c; P.lean += 0.14 * c; P.turn += 0.25 * c;
}
