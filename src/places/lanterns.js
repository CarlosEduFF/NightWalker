import * as THREE from 'three';
import { LANTERNS } from '../config.js';
import { preco } from '../core/params.js';
import { V3, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { PRAYER, SPAWN, player } from '../game/state.js';
import { prog, saveProg, updateSoulsUI } from '../game/souls.js';
import { rezaForca } from '../player/prayer.js';
import { particlePool, smokeTex, sparks } from '../fx/particles.js';
import { bell } from '../fx/audio.js';
import { aviso, banner } from '../ui/overlays.js';
import { box, glowSprite, part, texStone } from './temple.js';

// ---------------------------------------------------------------- as quatro lanternas apagadas
// Reze diante de uma (segure C) para acendê-la; a chama consome lanternaCusto() almas. A oração chama uma onda de sombras (os tipos da lanterna);
// o progresso não se perde se você parar para lutar. Cada lanterna acesa revela um trecho da escada no céu.
const LIGHT_TIME = 9;    // segundos de oração (nível 0)
const CUSTO_BASE = 60;   // almas consumidas ao acender cada lanterna (sem elas a oração não pega)
export const lanternaCusto = () => preco(CUSTO_BASE);   // modo dev: 0
const stone = new THREE.MeshStandardMaterial({ color: '#8d8c88', roughness: 1, map: texStone });
const paperOff = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 1, emissive: '#fff4e6', emissiveIntensity: 0 });
const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 40, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const embers = particlePool(120, new THREE.PointsMaterial({ map: smokeTex, color: new THREE.Color(2.4, 2.2, 2), size: 0.08, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
export const lanterns = LANTERNS.map((L, i) => {
  const y = heightAt(L.x, L.z), g = new THREE.Group(); g.position.set(L.x, y, L.z); scene.add(g);
  box(1.3, 0.3, 1.3, stone, 0, 0.15, 0, g);
  part(new THREE.CylinderGeometry(0.2, 0.24, 1.3, 12), stone, 0, 0.95, 0, g);
  box(1.05, 0.22, 1.05, stone, 0, 1.7, 0, g);
  box(0.82, 0.72, 0.82, stone, 0, 2.17, 0, g);
  const paper = paperOff.clone();
  for (const [ox, oz, ry] of [[0, 0.415, 0], [0, -0.415, 0], [0.415, 0, Math.PI / 2], [-0.415, 0, Math.PI / 2]]) {
    const w = part(new THREE.PlaneGeometry(0.42, 0.4), paper, ox, 2.17, oz, g, false); w.rotation.y = ry;
  }
  const roof = part(new THREE.ConeGeometry(1.05, 0.6, 6), stone, 0, 2.83, 0, g); roof.rotation.y = Math.PI / 6;
  part(new THREE.SphereGeometry(0.15, 10, 8), stone, 0, 3.2, 0, g);
  const glow = glowSprite(new THREE.Color(2, 1.85, 1.6), 2.2); glow.position.set(0, 2.17, 0); glow.material.opacity = 0; g.add(glow);
  const core = glowSprite(new THREE.Color(2.4, 0.25, 0.15), 0.6); core.position.set(0, 2.1, 0); core.material.opacity = 0; g.add(core);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  ring.position.set(0, 0.06, 0); g.add(ring);
  colliders.push({ x: L.x, z: L.z, r: 0.75 });
  return { L, i, g, y, paper, glow, core, ring, p: prog.lanterns[i] ? 1 : 0, warned: false };
});

const hud = document.getElementById('lanterna');
let waveAt = -1;
export function updateLanterns(dt, t) {
  let near = null;
  for (const l of lanterns) {
    const lit = prog.lanterns[l.i];
    const d = Math.hypot(player.pos.x - l.L.x, player.pos.z - l.L.z), close = d < 3.6 && Math.abs(player.pos.y - l.y) < 2;
    if (!lit && close) {
      near = l;
      if (!l.warned) { l.warned = true; aviso(`Uma lanterna apagada. A chama pede ${lanternaCusto()} almas e uma oração (segure C)`, 4000); }
      const pago = prog.souls >= lanternaCusto();
      if (PRAYER.active && PRAYER.k > 0.85 && !pago && !l.semAlmas) { l.semAlmas = true; aviso(`A lanterna não responde: faltam ${lanternaCusto() - prog.souls} almas`, 3000); }
      if (!PRAYER.active) l.semAlmas = false;
      if (PRAYER.active && PRAYER.k > 0.85 && pago) {
        if (waveAt !== l.i || !SPAWN.center) { waveAt = l.i; SPAWN.center = new V3(l.L.x, l.y, l.L.z); SPAWN.kinds = l.L.kinds; SPAWN.wave++; aviso('As sombras sentem a oração…', 2500); }
        l.p = Math.min(1, l.p + dt * rezaForca() / LIGHT_TIME);
        if (rand() < dt * 12) embers.emit(new V3(l.L.x, l.y + 0.3, l.L.z).add(new V3((rand() - 0.5) * 3, 0, (rand() - 0.5) * 3)), 1, 0.4, 5, 1.4);
        if (l.p >= 1) {
          prog.lanterns[l.i] = true; prog.souls -= lanternaCusto(); saveProg(); updateSoulsUI();
          const n = prog.lanterns.filter(Boolean).length;
          banner('LANTERNA ACESA', `${l.L.name} · ${n} de ${LANTERNS.length}${n === LANTERNS.length ? ' · todas acesas' : ''} · −${lanternaCusto()} almas`, 4500);
          sparks.emit(new V3(l.L.x, l.y + 2.2, l.L.z), 50, 5, 2, 0.8); bell(220 + l.i * 30, 5, 0.2);
          SPAWN.center = null; SPAWN.kinds = null; waveAt = -1;
        }
      }
    }
    // a onda acaba se o andarilho se afastar
    if (waveAt === l.i && d > 24) { SPAWN.center = null; SPAWN.kinds = null; waveAt = -1; }
    // visual: janelas de papel acendem com o progresso; acesa, brilha e solta brasas brancas
    const k = lit ? 1 : l.p * 0.6;
    l.paper.emissiveIntensity = k * (2.2 + 0.25 * Math.sin(t * 7 + l.i) * Math.sin(t * 3.1));
    l.glow.material.opacity = lit ? 0.85 + 0.15 * Math.sin(t * 5 + l.i) : l.p * 0.4;
    l.core.material.opacity = lit ? 0.7 : 0;
    l.ring.material.opacity = lit ? 0.12 : (near === l ? 0.15 + 0.5 * l.p : 0);
    if (lit && rand() < dt * 2.5) embers.emit(new V3(l.L.x, l.y + 2.4, l.L.z), 1, 0.3, 6, 2.2);
  }
  embers.update(dt, 0.5, 0.6);
  hud.hidden = !near;
  if (near) {
    hud.querySelector('.nome').textContent = near.L.name;
    const falta = lanternaCusto() - prog.souls;
    hud.querySelector('.dica').textContent = falta > 0 ? `pede ${lanternaCusto()} almas · faltam ${falta}` : PRAYER.active ? 'rezando… as sombras virão' : `segure C para rezar · ${lanternaCusto()} almas`;
    hud.style.setProperty('--p', near.p);
  }
}
