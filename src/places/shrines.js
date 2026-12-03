import * as THREE from 'three';
import { SHRINES } from '../config.js';
import { V3 } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { colliders } from '../world/colliders.js';
import { GAME, INTERACT, SHIELD, WORLD, player } from '../game/state.js';
import { sparks } from '../fx/particles.js';
import { prog, saveProg } from '../game/souls.js';
import { aviso } from '../ui/overlays.js';
import { interactables } from '../systems/interaction.js';
import { M_dark, M_wood, box, glowSprite, kanjiTex, part } from './temple.js';

// ---------------------------------------------------------------- santuários (祠, hokora)
// Descansar: vida cheia, terço carregado, o jogo salva e você renasce ali. Só perto de um santuário o
// Altar das Almas responde (tecla V ou ao descansar).
const shide = new THREE.MeshStandardMaterial({ color: '#dedbd2', emissive: '#ffffff', emissiveIntensity: 0.25, side: THREE.DoubleSide });
const roofM = new THREE.MeshStandardMaterial({ color: '#141415', roughness: 0.8 });
export const shrines = SHRINES.map((s, i) => {
  const y = Math.min(heightAt(s.x - 0.6, s.z), heightAt(s.x + 0.6, s.z), heightAt(s.x, s.z - 0.6), heightAt(s.x, s.z + 0.6));
  const g = new THREE.Group(); g.position.set(s.x, y, s.z); scene.add(g);
  g.rotation.y = Math.atan2(-s.x, -s.z);                       // virado para o centro do mapa
  box(1.3, 0.5, 1.1, new THREE.MeshStandardMaterial({ color: '#3a3a3c', roughness: 1 }), 0, 0.25, 0, g);   // base de pedra
  box(0.8, 0.75, 0.6, M_wood, 0, 0.88, -0.05, g);              // casinha
  part(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: kanjiTex('祠', { bg: '#0a0a0b', frame: '#5d6065', size: 150 }) }), 0, 0.9, 0.256, g, false);
  const roof = part(new THREE.ConeGeometry(0.85, 0.5, 4), roofM, 0, 1.5, -0.05, g); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.95);
  for (const sx of [-0.25, 0.25]) for (let k = 0; k < 3; k++) { const p = part(new THREE.PlaneGeometry(0.08, 0.14), shide, sx + (k % 2) * 0.04, 1.12 - k * 0.12, 0.33, g, false); p.rotation.z = (k % 2 ? 1 : -1) * 0.5; }
  box(0.08, 0.2, 0.08, M_dark, 0.45, 0.6, 0.4, g);             // vela
  const flame = glowSprite(new THREE.Color(1.8, 1.6, 1.3), 0.45); flame.position.set(0.45, 0.78, 0.4); g.add(flame);
  colliders.push({ x: s.x, z: s.z, r: 0.75 });
  const fr = new V3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y));
  const it = { pos: new V3(s.x, y, s.z).addScaledVector(fr, 1.3), r: 1.6, label: 'descansar no santuário', action: () => rest(i) };
  interactables.push(it);
  return { g, flame, it, front: fr, y };
});
export const respawnPoint = (i) => { const s = shrines[i]; return new V3(SHRINES[i].x, s.y, SHRINES[i].z).addScaledVector(s.front, 1.9); };
export function rest(i) {
  GAME.hp = GAME.maxHp;
  if (SHIELD.owned) { SHIELD.charged = true; SHIELD.charge = 0; }
  if (prog.shrine !== i) aviso(`${SHRINES[i].name} · você renascerá aqui`, 3000);
  prog.shrine = i; saveProg();
  sparks.emit(player.pos.clone().add(new V3(0, 1, 0)), 20, 2, 1.5, 0.6);
  INTERACT.openAltar = true;                                   // main.js abre o Altar das Almas
}
export function updateShrines(t) {
  WORLD.shrine = -1;
  shrines.forEach((s, i) => {
    s.flame.material.opacity = 0.75 + 0.25 * Math.sin(t * 9 + i) * Math.sin(t * 5.3);
    if (Math.hypot(player.pos.x - SHRINES[i].x, player.pos.z - SHRINES[i].z) < 4 && Math.abs(player.pos.y - s.y) < 2) WORLD.shrine = i;
  });
}
