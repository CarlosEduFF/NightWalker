import * as THREE from 'three';
import { V3, ease, rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { GAME, player } from './state.js';
import { sparks } from '../fx/particles.js';

// ---------------------------------------------------------------- almas e evolução da vida
// Cada sombra cortada solta 1 alma. Com almas, a vida máxima sobe: custo 10, 20, 40, 80… (dobra a cada nível).
// Três saves: cada um num item do localStorage; o slot ativo fica guardado à parte (trocar de slot recarrega a página).
export const SLOTS = 3;
export const slotKey = (n) => `nightwalker-${n}`;
const SLOT_KEY = 'nightwalker-slot';
try {   // migração: o save único antigo vira o Save 1
  const old = localStorage.getItem('nightwalker');
  if (old !== null) { if (localStorage.getItem(slotKey(1)) === null) localStorage.setItem(slotKey(1), old); localStorage.removeItem('nightwalker'); }
} catch { }
export const SLOT = (() => { try { const n = +localStorage.getItem(SLOT_KEY); return n >= 1 && n <= SLOTS ? n : 1; } catch { return 1; } })();
export const setActiveSlot = (n) => { try { localStorage.setItem(SLOT_KEY, String(n)); } catch { } };
export const SAVE_KEY = slotKey(SLOT);
let saveBlocked = false;
export const blockSave = () => { saveBlocked = true; };   // antes de apagar o slot em uso e recarregar
export const prog =Object.assign({ souls: 0, level: 0 }, (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; } })());
prog.kills = prog.kills || 0;                            // sombras mortas no total (as flores avermelham com isso)
prog.items = prog.items || {};                          // bolsa: { terco: true }
prog.terco = Object.assign({ rec: 0, res: 0 }, prog.terco);   // melhorias do terço: recarga e resistência
prog.reza = prog.reza || 0;                             // nível da oração (cura e acende mais rápido)
prog.skills = Object.assign({ aparar: false, avanco: false, iai: false }, prog.skills);   // técnicas do Altar
prog.frag = Object.assign([false, false, false], prog.frag);         // fragmentos do verso rasgado
prog.lanterns = Object.assign([false, false, false, false], prog.lanterns);
prog.ikari = !!(prog.ikari || prog.items.terco);       // Ikari já foi silenciado
prog.shrine = prog.shrine ?? -1;                        // último santuário onde descansou (renasce lá)
prog.monge = prog.monge || 0;                           // conversas com o monge
prog.escada = !!prog.escada; prog.fim = !!prog.fim;     // a escada já desceu · o portão já foi aberto
export const maxHpFor = (lv) => 100 + 25 * lv;
export const costFor = (lv) => 10 * Math.pow(2, lv);
GAME.maxHp = maxHpFor(prog.level); GAME.hp = GAME.maxHp;
prog.tempo = prog.tempo || 0;                           // segundos jogados neste save
export function saveProg() {
  if (saveBlocked) return;
  prog.salvo = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(prog)); } catch { }
}
export function updateSoulsUI() {
  document.getElementById('score').innerHTML = `<span class="alma"></span>${prog.souls}<small>almas · <b>V</b> altar</small>`;
}
export function upgradeLife() {
  const c = costFor(prog.level);
  if (prog.souls < c) return false;
  prog.souls -= c; prog.level++;
  GAME.maxHp = maxHpFor(prog.level); GAME.hp = GAME.maxHp;
  saveProg(); updateSoulsUI();
  return true;
}
// alma: brilho que sai da sombra e voa em arco até o peito do andarilho
export const soulTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,255,255,.75)'); gr.addColorStop(0.6, 'rgba(220,220,230,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
export const soulFx = [];
export function spawnSoul(at, delay = 0) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: soulTex, color: new THREE.Color(2.4, 2.4, 2.6), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  sp.position.copy(at).add(new V3(0, 1.2, 0)); sp.scale.setScalar(0.25); scene.add(sp);
  soulFx.push({ sp, t: -0.25 - delay, p0: sp.position.clone(), side: (rand() - 0.5) * 2 });
}
export function updateSouls(dt, t) {
  for (let i = soulFx.length - 1; i >= 0; i--) {
    const s = soulFx[i];
    s.t += dt * 1.3;
    const target = player.pos.clone().add(new V3(0, 1.35, 0));
    if (s.t < 0) { s.sp.visible = s.t > -0.3; if (s.t > -0.25) s.sp.position.y += dt * 0.8; continue; }   // sobe um instante antes de voar
    if (!s.go) { s.go = true; s.p0.copy(s.sp.position); }
    const k = ease(Math.min(1, s.t)), a = s.p0, c = a.clone().lerp(target, 0.5).add(new V3(s.side * 1.4, 1.8, 0));
    s.sp.position.set(0, 0, 0).addScaledVector(a, (1 - k) * (1 - k)).addScaledVector(c, 2 * (1 - k) * k).addScaledVector(target, k * k);
    s.sp.scale.setScalar(0.25 * (1 - 0.5 * k) * (0.85 + 0.15 * Math.sin(t * 30 + i)));
    if (s.t >= 1) {
      scene.remove(s.sp); s.sp.material.dispose(); soulFx.splice(i, 1);
      prog.souls++; saveProg(); updateSoulsUI();
      sparks.emit(target, 6, 1.5, 1, 0.25);
    }
  }
}

