import * as THREE from 'three';
import { THIEF_HOME } from '../config.js';
import { V3, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { FX, GAME, SKILL, player } from '../game/state.js';
import { inSweep } from '../player/skills.js';
import { makeEye, smokeBurst, smokeTex, sparks } from '../fx/particles.js';
import { ALMAS, prog } from '../game/souls.js';
import { gainFragment } from '../game/phase.js';
import { aviso, banner } from '../ui/overlays.js';
import { openScroll } from '../ui/reader.js';
import { FRAGMENT_SCROLLS } from '../places/scrolls.js';
import { interactables } from '../systems/interaction.js';
import { keepOutOfTemple } from '../places/temple.js';
import { bladeHits, bodyAxis, ghostPose, killReward, shadowGeo, shadowMaterial } from './shadows.js';

// ---------------------------------------------------------------- a sombra ladra
// Leva o último pedaço do verso. Foge quando o andarilho se aproxima e, perto demais, some numa nuvem
// e reaparece adiante. Depois de três fugas fica exausta por um instante: é a hora de cortar
// (o avanço e o saque carregado chegam antes que ela suma).
export const THIEF = { state: prog.frag[2] ? 'gone' : 'alive', pos: new V3(THIEF_HOME.x, 0, THIEF_HOME.z), yaw: 0, blinks: 0, tired: 0, cool: 0, t: 0, seen: false };
const g = new THREE.Group(); g.scale.setScalar(0.82); scene.add(g);
const mat = shadowMaterial(0.77, false);
const body = new THREE.Mesh(shadowGeo, mat); body.renderOrder = 2; g.add(body);
const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8e4da', emissive: '#ffffff', emissiveIntensity: 0.6 }));
paper.position.set(0, 1.15, 0.38); g.add(paper);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(2, 2, 2.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
glow.scale.setScalar(0.9); glow.position.copy(paper.position); g.add(glow);
const eyes = [-1, 1].map((s) => {
  const sp = makeEye(s, 0.15); sp.position.set(s * 0.056, 1.71, 0.095); g.add(sp); return sp;
});
g.visible = THIEF.state === 'alive';

let drop = null;
function dropFragment(at) {
  const grp = new THREE.Group(); grp.position.copy(at); scene.add(grp);
  const p = paper.clone(); p.position.set(0, 0.9, 0); grp.add(p);
  const gl = glow.clone(); gl.position.set(0, 0.9, 0); grp.add(gl);
  const it = { pos: at.clone(), r: 1.6, label: 'pegar o fragmento', action: () => {
    scene.remove(grp); interactables.splice(interactables.indexOf(it), 1); drop = null;
    if (gainFragment(2)) banner('O VERSO ESTÁ INTEIRO', 'diga-o à pedra a leste', 5000);
    openScroll(FRAGMENT_SCROLLS[2]);
  } };
  interactables.push(it); drop = { grp, p };
}
function blink(away) {
  smokeBurst.emit(THIEF.pos.clone().add(new V3(0, 1, 0)), 50, 3, 1.5, 1.2);
  const a = Math.atan2(away.x, away.z) + (rand() - 0.5) * 1.4, d = 12 + rand() * 5;
  THIEF.pos.x += Math.sin(a) * d; THIEF.pos.z += Math.cos(a) * d;
  // não se afasta demais de casa
  const hx = THIEF.pos.x - THIEF_HOME.x, hz = THIEF.pos.z - THIEF_HOME.z, hd = Math.hypot(hx, hz);
  if (hd > 34) { THIEF.pos.x = THIEF_HOME.x + hx / hd * 34; THIEF.pos.z = THIEF_HOME.z + hz / hd * 34; }
  THIEF.pos.y = heightAt(THIEF.pos.x, THIEF.pos.z);
  smokeBurst.emit(THIEF.pos.clone().add(new V3(0, 1, 0)), 40, 2.5, 1.5, 1.1);
  THIEF.blinks++; THIEF.cool = 0.9;
  if (THIEF.blinks >= 3) { THIEF.tired = 3.5; THIEF.blinks = 0; aviso('A sombra ladra está exausta'); }
}
export function updateThief(dt, t, striking) {
  mat.uniforms.uTime.value = t;
  if (drop) { drop.p.rotation.y += dt; drop.p.position.y = 0.9 + Math.sin(t * 2) * 0.08; }
  if (THIEF.state === 'gone') return;
  if (THIEF.state === 'dying') {
    THIEF.t += dt; mat.uniforms.uDis.value = Math.min(1, THIEF.t * 2);
    eyes.forEach((s) => s.material.opacity = Math.max(0, 1 - THIEF.t * 3));
    if (THIEF.t > 0.6) { THIEF.state = 'gone'; g.visible = false; }
    return;
  }
  const to = new V3(player.pos.x - THIEF.pos.x, 0, player.pos.z - THIEF.pos.z), d = to.length(); to.divideScalar(d || 1);
  THIEF.cool -= dt; THIEF.tired -= dt;
  if (!THIEF.seen && d < 25) { THIEF.seen = true; aviso('Uma sombra carrega um papel branco… e foge de você', 3500); }
  let sp = 0;
  if (THIEF.tired > 0) sp = 0;                                                  // exausta: ajoelhada, ofegante
  else if (d < 4.5 && THIEF.cool <= 0 && !GAME.dead && SKILL.dashT <= 0) blink(to.clone().negate());
  else if (d < 18) { sp = 7.5; THIEF.yaw = Math.atan2(-to.x, -to.z); }        // foge
  else { THIEF.yaw += Math.sin(t * 0.5) * dt; sp = 1; const hx = THIEF_HOME.x - THIEF.pos.x, hz = THIEF_HOME.z - THIEF.pos.z; if (Math.hypot(hx, hz) > 20) THIEF.yaw = Math.atan2(hx, hz); }
  THIEF.pos.x += Math.sin(THIEF.yaw) * sp * dt; THIEF.pos.z += Math.cos(THIEF.yaw) * sp * dt;
  keepOutOfTemple(THIEF.pos);
  const yaw = sp > 2 ? THIEF.yaw : Math.atan2(to.x, to.z), lean = THIEF.tired > 0 ? 0.35 : sp > 2 ? 0.5 : 0.26;
  const hit = (striking && bladeHits(...bodyAxis(THIEF.pos, yaw, lean, 0.35, 1.7).map((p) => p.setY(THIEF.pos.y + (p.y - THIEF.pos.y) * g.scale.y)), 0.45)) || inSweep(THIEF.pos);
  if (hit) {
    THIEF.state = 'dying'; THIEF.t = 0;
    const c = THIEF.pos.clone().add(new V3(0, 1, 0));
    smokeBurst.emit(c, 80, 4, 1.4, 1.4); sparks.emit(c, 40, 6, 1.4, 0.5); FX.hitStop = 0.1; FX.shake = 0.15;
    paper.visible = glow.visible = false;
    killReward(THIEF.pos, ALMAS.ladra, 2);
    dropFragment(new V3(THIEF.pos.x, heightAt(THIEF.pos.x, THIEF.pos.z), THIEF.pos.z));
    return;
  }
  THIEF.pos.y = heightAt(THIEF.pos.x, THIEF.pos.z);
  const tired = Math.max(0, THIEF.tired) > 0 ? 1 : 0;
  ghostPose(g, THIEF.pos, yaw, lean, Math.sin(t * 1.4) * 0.07);
  g.position.y += 0.05 + Math.sin(t * 2.5) * 0.05 - 0.35 * tired;
  paper.rotation.y = Math.sin(t * 3) * 0.3;
  glow.material.opacity = 0.6 + 0.3 * Math.sin(t * 4);
}
