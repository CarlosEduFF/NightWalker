import * as THREE from 'three';
import { V3, ease, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { canvasTex } from '../core/textures.js';
import { FX, GAME, SKILL, player } from '../game/state.js';
import { DOMINIO_ABERTO, prog } from '../game/souls.js';
import { particlePool, smokeTex, sparks } from '../fx/particles.js';
import { ATK, DRAW, toggleDraw } from './combat.js';

// ---------------------------------------------------------------- Domínio Perfeito
// A barra enche a cada sombra cortada. Cheia, G (ou L3 + R3 juntos) liga o modo: a essência sobe em volta do
// andarilho como um instinto superior, o HUD some e a katana fica na bainha. Cada golpe (clique/□ ou R/△) vira
// um gesto de corte que acontece em volta dele. O atributo Domínio alarga o alcance, alonga a duração e
// aumenta o dano em Ikari. A barra se esvazia sozinha enquanto o modo dura.
export const DOM = { active: false, bar: 0, cool: 0, recusa: 0 };
const GANHO = 0.08;                         // da barra, por sombra cortada
const DURACAO = 8, DURACAO_NIVEL = 2;       // segundos (nível 0) · a mais por nível de Domínio
const LUZ = 0.24, PESADO = 0.6;             // recarga entre gestos
const ALCANCE = 3.4, ALCANCE_PESADO = 4.6, ALCANCE_NIVEL = 0.08;
const nivel = () => prog.stats.dominio;
const fwd = () => new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw));

export function dominioGain(n = 1) {
  if (DOMINIO_ABERTO && !DOM.active) DOM.bar = Math.min(1, DOM.bar + GANHO * n);
}
export function toggleDominio() {
  if (GAME.mode !== 'play' || GAME.ui || GAME.dead) return;
  if (DOM.active) { DOM.active = false; return; }
  if (!DOMINIO_ABERTO || DOM.bar < 1) { DOM.recusa = 0.5; return; }
  DOM.active = true; ATK.queued = false;
  sparks.emit(player.pos.clone().setY(player.pos.y + 0.9), 40, 3, 1.5, 0.8);
  essence.emit(player.pos.clone().setY(player.pos.y + 0.9), 120, 3.2, 1.2, 1.4);
  FX.shake = Math.max(FX.shake, 0.12);
}

// ---- essência: pontos prateados que sobem em volta do corpo
const essence = particlePool(320, new THREE.PointsMaterial({ map: smokeTex, color: new THREE.Color(2.2, 2.4, 3), size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
let acc = 0;

// ---- gestos de corte: riscos de luz que cruzam o ar em volta
const riscoTex = canvasTex(256, 32, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, h / 2); g.quadraticCurveTo(w / 2, h * 0.1, w, h / 2); g.quadraticCurveTo(w / 2, h * 0.9, 0, h / 2); g.fill();
});
const LIFE = 0.28;
const riscos = Array.from({ length: 10 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: riscoTex, color: new THREE.Color(2.6, 2.7, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.visible = false; s.renderOrder = 5; scene.add(s);
  return { s, age: LIFE, len: 1 };
});
let next = 0;
function risco(r) {
  const k = riscos[next]; next = (next + 1) % riscos.length;
  const a = rand() * Math.PI * 2, d = 0.9 + rand() * (r - 0.9);
  k.s.position.set(player.pos.x + Math.sin(a) * d, player.pos.y + 0.4 + rand() * 1.5, player.pos.z + Math.cos(a) * d);
  k.s.material.rotation = (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.9);
  k.len = 1.6 + rand() * 1.8; k.age = 0; k.s.visible = true;
}

// o gesto de corte: um golpe em área (os inimigos leem SKILL.sweep) com os riscos de luz em volta
export function dominioSlash(heavy) {
  if (DOM.cool > 0 || GAME.dead) return;
  DOM.cool = heavy ? PESADO : LUZ;
  const r = (heavy ? ALCANCE_PESADO : ALCANCE) * (1 + ALCANCE_NIVEL * nivel());
  SKILL.sweep = { origin: player.pos.clone(), dir: fwd(), r, full: heavy, cos: -0.3, k: r / 5.2, wait: 0, fire: false };
  for (let i = 0; i < (heavy ? 6 : 3); i++) risco(r);
  sparks.emit(player.pos.clone().setY(player.pos.y + 1), heavy ? 36 : 18, 6, 1, 0.45);
  FX.shake = Math.max(FX.shake, heavy ? 0.2 : 0.08);
  if (heavy) FX.hitStop = Math.max(FX.hitStop, 0.05);
}

export function updateDominio(dt) {
  DOM.cool = Math.max(0, DOM.cool - dt); DOM.recusa = Math.max(0, DOM.recusa - dt);
  if (DOM.active) {
    DOM.bar -= dt / (DURACAO + DURACAO_NIVEL * nivel());
    if (DOM.bar <= 0 || GAME.dead) { DOM.bar = Math.max(0, DOM.bar); DOM.active = false; }
    ATK.queued = false;
    if (DRAW.state === 'drawn' && !ATK.active) toggleDraw();   // a katana fica na bainha
  }
  // essência subindo: bastante no modo, um fio quando a barra está cheia (pronto)
  acc += dt * (DOM.active ? 110 : DOM.bar >= 1 ? 7 : 0);
  if (acc >= 1) { essence.emit(player.pos.clone().setY(player.pos.y + 0.5), Math.floor(acc), DOM.active ? 0.9 : 0.5, 1.6, 1.6); acc %= 1; }
  essence.update(dt, 0.8, 0.55);
  for (const k of riscos) {
    if (k.age >= LIFE) { k.s.visible = false; continue; }
    k.age += dt; const u = Math.min(1, k.age / LIFE);
    k.s.material.opacity = Math.pow(1 - u, 1.5); k.s.scale.set(k.len * (0.5 + 0.7 * ease(Math.min(1, u * 2.5))), 0.16, 1);
  }
  // HUD: some no modo; fora dele, a barrinha mostra o quanto falta
  document.body.classList.toggle('dominio', DOM.active);
  const hud = document.getElementById('dominio');
  hud.style.setProperty('--p', DOM.bar);
  hud.classList.toggle('pronto', DOM.bar >= 1);
  hud.classList.toggle('recusa', DOM.recusa > 0);
}
