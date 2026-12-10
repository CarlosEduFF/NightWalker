import * as THREE from 'three';
import { V3, lerp, rand } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { FX, GAME, SKILL, WORLD, player } from '../game/state.js';
import { prog } from '../game/souls.js';
import { smokeTex, sparks } from '../fx/particles.js';
import { groundAt } from '../places/temple.js';
import { enemies } from './shadows.js';
import { crawlers } from './crawlers.js';
import { archers } from './archers.js';

// ---------------------------------------------------------------- Kitsune (狐), a raposa de nove caudas
// Uma raposa pequena e branca que segue o andarilho. O anel do HUD enche com o tempo e a cada sombra cortada;
// cheio, K (R3 no controle) a solta: ela corre de sombra em sombra e desfaz cada uma com fogo de raposa
// (um golpe em área no lugar dela), até CACA_MAX sombras ou CACA_T segundos, e volta para o lado do andarilho.
export const KIT = { carga: 0, estado: 'segue', pos: new V3(), yaw: 0, alvo: null, kills: 0, t: 0, golpe: 0 };
const RECARGA = 35, POR_MORTE = 0.04;       // segundos para encher sozinha · carga por sombra cortada
const CACA_T = 8, CACA_MAX = 6, ALCANCE = 22, VEL = 15;
const S = 0.55;                              // escala (~45 cm de altura)

// ---- modelo: corpo, cabeça, orelhas, focinho, patas e nove caudas em leque com pontas vermelhas
const g = new THREE.Group(); g.scale.setScalar(S); scene.add(g);
// pelo claro mas não estourado: pouca emissão e cor um pouco acinzentada, para a luz desenhar o volume e os detalhes
const pelo = new THREE.MeshStandardMaterial({ color: '#cfc9bd', roughness: 0.8, emissive: '#ffffff', emissiveIntensity: 0.03 });
const pata = new THREE.MeshStandardMaterial({ color: '#6f6a62', roughness: 0.85 });
const verm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.35, 0.1, 0.08), fog: false });
const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
add(new THREE.SphereGeometry(0.3, 16, 12).scale(0.8, 0.72, 1.3), pelo, 0, 0.5, 0);
add(new THREE.SphereGeometry(0.22, 14, 10).scale(1, 1.05, 0.9), pelo, 0, 0.62, 0.3);
const head = new THREE.Group(); head.position.set(0, 0.85, 0.42); g.add(head);
add(new THREE.SphereGeometry(0.19, 16, 12).scale(1, 0.9, 1), pelo, 0, 0, 0, head);
add(new THREE.ConeGeometry(0.085, 0.24, 10).rotateX(Math.PI / 2), pelo, 0, -0.04, 0.24, head);
add(new THREE.SphereGeometry(0.025, 8, 6), verm, 0, -0.03, 0.36, head);                 // focinho
for (const s of [-1, 1]) {
  add(new THREE.ConeGeometry(0.065, 0.22, 8), pelo, s * 0.1, 0.2, -0.02, head).rotation.z = -s * 0.25;
  add(new THREE.ConeGeometry(0.035, 0.12, 6), verm, s * 0.1, 0.19, 0.01, head).rotation.z = -s * 0.25;   // dentro da orelha
  add(new THREE.BoxGeometry(0.07, 0.016, 0.01), verm, s * 0.08, 0.03, 0.17, head).rotation.z = s * 0.35;  // olhos em fenda
}
add(new THREE.SphereGeometry(0.03, 8, 6), verm, 0, 0.1, 0.17, head);                     // marca na testa
const patas = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
  const p = new THREE.Group(); p.position.set(sx * 0.13, 0.36, sz * 0.22); g.add(p);
  add(new THREE.CylinderGeometry(0.035, 0.03, 0.36, 8).translate(0, -0.18, 0), pata, 0, 0, 0, p); return p;
});
const caudas = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 8 - 0.5) * 2.2, p = new THREE.Group(); p.position.set(0, 0.55, -0.35); g.add(p);
  add(new THREE.ConeGeometry(0.09, 0.75, 10).translate(0, 0.375, 0), pelo, 0, 0, 0, p).scale.set(1, 1, 0.8);
  add(new THREE.ConeGeometry(0.05, 0.16, 8).translate(0, 0.08, 0), verm, 0, 0.72, 0, p);
  p.userData = { a, ph: i * 0.7 }; return p;
});
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(1, 1, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.07 }));
halo.scale.setScalar(1.5); halo.position.y = 0.6; g.add(halo);
const chama = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(3, 0.3, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
chama.scale.setScalar(1.6); chama.position.y = 0.6; g.add(chama);

KIT.pos.copy(player.pos).add(new V3(1.2, 0, 1));
let ultMortes = prog.kills;

export function soltarKitsune() {
  if (KIT.estado !== 'segue' || KIT.carga < 1 || GAME.dead || WORLD.cave || WORLD.ocean) return;
  KIT.estado = 'caca'; KIT.t = 0; KIT.kills = 0; KIT.alvo = null;
  sparks.emit(KIT.pos.clone().setY(KIT.pos.y + 0.5), 30, 4, 1.5, 0.6);
}
function proximo() {
  let best = null, bd = ALCANCE;
  for (const list of [enemies, crawlers, archers]) for (const e of list) {
    if (e.state !== 'alive') continue;
    const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
const chao = (x, z) => (WORLD.cave || WORLD.ocean ? player.pos.y : groundAt(x, z));

export function updateKitsune(dt, t) {
  // carga: o tempo e as sombras cortadas
  if (KIT.estado === 'segue') {
    KIT.carga = Math.min(1, KIT.carga + dt / RECARGA + Math.max(0, prog.kills - ultMortes) * POR_MORTE);
  }
  ultMortes = prog.kills;
  let quer = null, vel = 7;
  if (KIT.estado === 'caca') {
    KIT.t += dt; KIT.carga = Math.max(0, 1 - KIT.t / CACA_T);
    if (!KIT.alvo || KIT.alvo.state !== 'alive') KIT.alvo = proximo();
    if (!KIT.alvo || KIT.t > CACA_T || KIT.kills >= CACA_MAX) { KIT.estado = 'volta'; KIT.alvo = null; }
    else {
      quer = KIT.alvo.pos; vel = VEL;
      KIT.golpe -= dt;
      if (KIT.golpe <= 0 && Math.hypot(quer.x - KIT.pos.x, quer.z - KIT.pos.z) < 1.3) {
        // fogo de raposa: um golpe em área no lugar dela (as sombras leem SKILL.sweep)
        SKILL.sweep = { origin: KIT.pos.clone(), dir: new V3(Math.sin(KIT.yaw), 0, Math.cos(KIT.yaw)), r: 1.9, full: true, keep: true, wait: 0, fire: false };
        sparks.emit(KIT.pos.clone().setY(KIT.pos.y + 0.5), 40, 6, 1.4, 0.5);
        FX.shake = Math.max(FX.shake, 0.08); KIT.kills++; KIT.golpe = 0.35; chama.material.opacity = 1;
      }
    }
  }
  if (!quer) {
    // ao lado do andarilho, um pouco atrás e à direita
    const a = player.yaw + Math.PI * 0.75;
    quer = new V3(player.pos.x + Math.sin(a) * 1.4, 0, player.pos.z + Math.cos(a) * 1.4);
    vel = KIT.estado === 'volta' ? VEL : Math.max(4, player.vel * 1.15);
    if (KIT.estado === 'volta' && Math.hypot(quer.x - KIT.pos.x, quer.z - KIT.pos.z) < 1) { KIT.estado = 'segue'; KIT.carga = 0; }
  }
  // longe demais (teletransporte, caverna, mar): aparece ao lado
  if (Math.hypot(player.pos.x - KIT.pos.x, player.pos.z - KIT.pos.z) > 40 || Math.abs(player.pos.y - KIT.pos.y) > 12) KIT.pos.set(quer.x, player.pos.y, quer.z);
  const to = new V3(quer.x - KIT.pos.x, 0, quer.z - KIT.pos.z), d = to.length();
  const passo = Math.min(d, vel * dt * (d > 0.3 ? 1 : 0));
  if (d > 1e-3) { to.divideScalar(d); KIT.pos.addScaledVector(to, passo); if (passo > 0.001) KIT.yaw = Math.atan2(to.x, to.z); }
  else KIT.yaw = lerp(KIT.yaw, player.yaw, 1 - Math.exp(-dt * 2));
  const anda = passo / Math.max(dt, 1e-3);
  KIT.pos.y = chao(KIT.pos.x, KIT.pos.z);
  // pose: trote, caudas em leque balançando, fogo vermelho na caça
  const corre = Math.min(1, anda / 6);
  g.position.set(KIT.pos.x, KIT.pos.y + 0.03 + Math.abs(Math.sin(t * 12)) * 0.08 * corre + Math.sin(t * 2) * 0.02 * (1 - corre), KIT.pos.z);
  g.rotation.y = KIT.yaw;
  patas.forEach((p, i) => { p.rotation.x = Math.sin(t * 14 + (i % 3 ? Math.PI : 0)) * 0.8 * corre; });
  caudas.forEach((c) => { const u = c.userData; c.rotation.set(-0.7 - 0.5 * corre + Math.sin(t * 2.4 + u.ph) * 0.12, 0, u.a * (1 - 0.45 * corre) + Math.sin(t * 1.7 + u.ph) * 0.1); });
  head.rotation.x = -0.15 * corre;
  chama.material.opacity = Math.max(KIT.estado === 'caca' ? 0.35 + 0.2 * Math.sin(t * 20) : 0, chama.material.opacity - dt * 3);
  if (KIT.estado === 'caca' && rand() < dt * 30) sparks.emit(KIT.pos.clone().setY(KIT.pos.y + 0.4), 1, 1, 1, 0.3);
  g.visible = !WORLD.ocean;
  // HUD: anel de carga em volta do símbolo da raposa, mortes e domínio (o domínio se atualiza em dominio.js)
  const hud = document.getElementById('kitsune');
  hud.style.setProperty('--k', KIT.carga);
  hud.classList.toggle('pronta', KIT.estado === 'segue' && KIT.carga >= 1);
  hud.classList.toggle('caca', KIT.estado === 'caca');
  const m = document.getElementById('mortes'), txt = `${prog.kills} ${prog.kills === 1 ? 'sombra cortada' : 'sombras cortadas'}`;
  if (m.textContent !== txt) m.textContent = txt;
}
