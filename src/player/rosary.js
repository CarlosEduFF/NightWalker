import * as THREE from 'three';
import { preco } from '../core/params.js';
import { V3 } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { FX, SHIELD, SKILL, player } from '../game/state.js';
import { B } from './character.js';
import { sparks } from '../fx/particles.js';
import { prog, saveProg } from '../game/souls.js';
import { aviso, banner } from '../ui/overlays.js';
import { interactables } from '../systems/interaction.js';

// ---------------------------------------------------------------- Terço de Ikari: o Escudo de Bênção (segunda mão)
// Cai do Ikari derrotado. Botão direito (ou Q): ergue um escudo que aguenta alguns golpes.
// Depois de usado, o terço se recarrega sozinho com o tempo. Recarga e resistência melhoram no Altar das Almas.
// (A oração é outra habilidade, sem relação com o terço: player/prayer.js.)
export const TERCO_MAX_LV = 4;
export const tercoHits = () => 2 + prog.terco.res;                               // golpes que o escudo aguenta
export const tercoRecharge = () => Math.max(6, 18 - 3 * prog.terco.rec);         // segundos para recarregar
export const tercoCost = (kind) => preco((kind === 'rec' ? 15 : 20) * Math.pow(2, prog.terco[kind]));

SHIELD.owned = !!prog.items.terco;
export function upgradeTerco(kind) {
  if (!SHIELD.owned || prog.terco[kind] >= TERCO_MAX_LV) return false;
  const c = tercoCost(kind);
  if (prog.souls < c) return false;
  prog.souls -= c; prog.terco[kind]++; saveProg();
  return true;
}

// ---- contas (geometria compartilhada): anel de contas com uma conta maior e uma borla vermelha
const beadMat = new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.45, metalness: 0.1, emissive: '#ffffff', emissiveIntensity: 0 });
const tasselMat = new THREE.MeshStandardMaterial({ color: '#8e1418', emissive: '#3a0306', roughness: 0.8 });
function beadLoop(r, n, bead, drop = 0) {
  // laço em gota: estreito em cima (onde prende), mais cheio embaixo, com a conta maior e a borla no fundo
  const g = new THREE.Group(), sph = new THREE.SphereGeometry(bead, 8, 6), H = 1.45 * (1 + drop);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const m = new THREE.Mesh(sph, beadMat);
    m.position.set(Math.sin(a) * r * 0.6 * (1 - 0.3 * Math.cos(a)), -(1 - Math.cos(a)) * r * H, 0);
    g.add(m);
  }
  const big = new THREE.Mesh(new THREE.SphereGeometry(bead * 1.8, 10, 8), beadMat); big.position.set(0, -2 * r * H - bead, 0); g.add(big);
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(bead * 1.6, bead * 7, 8, 1, true), tasselMat); tassel.position.set(0, -2 * r * H - bead * 5.5, 0); g.add(tassel);
  return g;
}

// ---- o terço preso ao lado da cintura: corrente de contas simulada (verlet) que pende e balança
// Os dois fios nascem do mesmo ponto do cinto; a gravidade os abre em gota, e o corpo/manto não são atravessados.
const CH_N = 25, CH_L = 0.021, ANCH_A = new V3(-0.29, 0.12, 0.05), ANCH_B = new V3(-0.29, 0.12, -0.04);
let chain = null;
function makeChain() {
  const g = new THREE.Group(); scene.add(g);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0105, 8, 6), beadMat, CH_N); beads.frustumCulled = false; g.add(beads);
  const big = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), beadMat); g.add(big);
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.075, 8, 1, true), tasselMat); tassel.geometry.translate(0, -0.0375, 0); g.add(tassel);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), tasselMat); g.add(knot);
  return { g, beads, big, tassel, knot, P: Array.from({ length: CH_N }, () => new V3()), Q: Array.from({ length: CH_N }, () => new V3()), ready: false };
}
const _inv = new THREE.Matrix4(), _l = new V3(), _mt = new THREE.Matrix4(), MID = (CH_N - 1) >> 1;
function stepChain(dt) {
  const c = chain, H = B.Hips, P = c.P, Q = c.Q;
  const a = H.localToWorld(ANCH_A.clone()), b = H.localToWorld(ANCH_B.clone());
  if (!c.ready || P[0].distanceTo(a) > 1.2) {                         // início (ou teleporte): já pendurado
    for (let i = 0; i < CH_N; i++) { const t = i / (CH_N - 1); P[i].lerpVectors(a, b, t); P[i].y -= Math.sin(Math.PI * t) * 0.2; Q[i].copy(P[i]); }
    c.ready = true;
  }
  _inv.copy(H.matrixWorld).invert();
  const SUB = 2, h = Math.min(dt, 1 / 30) / SUB;
  for (let s = 0; s < SUB; s++) {
    for (let i = 1; i < CH_N - 1; i++) { const v = P[i].clone().sub(Q[i]).multiplyScalar(0.982); Q[i].copy(P[i]); P[i].add(v); P[i].y -= 14 * h * h; }
    P[0].copy(a); P[CH_N - 1].copy(b); Q[0].copy(a); Q[CH_N - 1].copy(b);
    for (let it = 0; it < 6; it++) {
      for (let i = 0; i < CH_N - 1; i++) {
        const d = _l.copy(P[i + 1]).sub(P[i]), len = d.length() || 1e-5, k = (len - CH_L) / len;
        if (i === 0) P[1].addScaledVector(d, -k); else if (i === CH_N - 2) P[i].addScaledVector(d, k); else { P[i].addScaledVector(d, k * 0.5); P[i + 1].addScaledVector(d, -k * 0.5); }
      }
      // colisão no espaço do quadril: fora do manto (elipse) e fora da coxa
      for (let i = 1; i < CH_N - 1; i++) {
        const p = P[i].applyMatrix4(_inv);
        if (p.y > -0.12) {                                                  // à altura do manto: empurra para fora da elipse
          const rx = 0.31, rz = 0.24, e = Math.hypot(p.x / rx, (p.z + 0.03) / rz);
          if (e < 1 && p.x < 0.02) { p.x = -Math.sqrt(Math.max(0, 1 - ((p.z + 0.03) / rz) ** 2)) * rx - 0.002; }
        }
        p.x = Math.min(p.x, -0.24);                                         // coxa
        p.z = Math.max(-0.2, Math.min(0.2, p.z)); p.y = Math.max(p.y, -0.5);
        P[i].copy(p).applyMatrix4(H.matrixWorld);
      }
    }
  }
}
function drawChain() {
  const c = chain;
  for (let i = 0; i < CH_N; i++) { _mt.makeTranslation(c.P[i].x, c.P[i].y, c.P[i].z); if (i === MID) _mt.scale(new V3(0, 0, 0)); c.beads.setMatrixAt(i, _mt); }
  c.beads.instanceMatrix.needsUpdate = true;
  const m = c.P[MID]; c.big.position.copy(m); c.tassel.position.set(m.x, m.y - 0.012, m.z);
  c.knot.position.copy(c.P[0]).lerp(c.P[CH_N - 1], 0.5);
}

// ---- o item no chão, depois da luta
const glowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
let drop = null;
export function dropTerco(at) {
  if (prog.items.terco || drop) return;
  const g = new THREE.Group(); g.position.copy(at); scene.add(g);
  const beads = beadLoop(0.16, 26, 0.022, 0.15); beads.position.y = 1.2; g.add(beads);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 7, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 3.5; g.add(beam);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2, 2, 2.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glow.scale.setScalar(1.1); glow.position.y = 1.05; g.add(glow);
  const it = { pos: at.clone(), r: 1.6, label: 'pegar o terço', action: () => pickTerco() };
  interactables.push(it);
  drop = { g, beads, beam, it };
  aviso('Algo brilha onde Ikari caiu…', 3200);
}
function pickTerco() {
  if (!drop) return;
  scene.remove(drop.g); interactables.splice(interactables.indexOf(drop.it), 1); drop = null;
  prog.items.terco = true; saveProg();
  SHIELD.owned = true; SHIELD.charged = true; SHIELD.active = false;
  sparks.emit(player.pos.clone().add(new V3(0, 1.2, 0)), 30, 3, 1.5, 0.6);
  banner('TERÇO DE IKARI', 'segunda mão · botão direito (ou Q) ergue o Escudo de Bênção', 6000);
}

// ---- escudo: bolha translúcida (fresnel) e contas orbitando, uma por golpe restante
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uOp: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vY = position.y; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; uniform float uOp; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
      float bands = 0.5 + 0.5 * sin(vY * 22.0 - uTime * 3.0);
      vec3 c = vec3(0.85, 0.88, 0.95) * (f * 0.6 + 0.015 + bands * f * 0.2);
      c = mix(c, vec3(1.0, 0.12, 0.1) * (f + 0.2), uFlash);
      gl_FragColor = vec4(c * uOp, 1.0);
    }`,
}));
bubble.scale.set(1.05, 1.2, 1.05); bubble.visible = false; bubble.renderOrder = 5; scene.add(bubble);
const orbit = Array.from({ length: 8 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 2.2, 2.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(0.22); s.visible = false; scene.add(s); return s;
});
let op = 0;

// ---- entrada (botão direito / Q): ergue o escudo, se o terço estiver carregado
export function useShield() {
  if (!SHIELD.owned || SHIELD.active) return;
  if (!SHIELD.charged) { aviso(`O terço ainda se recarrega… ${Math.ceil(tercoRecharge() - SHIELD.charge)} s`); return; }
  SHIELD.active = true; SHIELD.charged = false; SHIELD.charge = 0; SHIELD.hits = tercoHits(); SHIELD.flash = 0.6;
  sparks.emit(player.pos.clone().add(new V3(0, 1.1, 0)), 16, 2.5, 1, 0.4);
}

export function updateRosary(dt, t) {
  // recarga: com o escudo desfeito, o terço volta a encher sozinho
  if (SHIELD.owned && !SHIELD.charged && !SHIELD.active) {
    SHIELD.charge += dt;
    if (SHIELD.charge >= tercoRecharge()) {
      SHIELD.charged = true; SHIELD.charge = 0; SHIELD.flash = 0.5;
      aviso('O terço está carregado'); sparks.emit(player.pos.clone().add(new V3(0, 1.2, 0)), 20, 2, 1.5, 0.5);
    }
  }
  // escudo partido (o dano é absorvido em game/health.js)
  if (SHIELD.broke) {
    SHIELD.broke = 0;
    const c = player.pos.clone().add(new V3(0, 1.1, 0));
    for (let i = 0; i < 3; i++) sparks.emit(c, 14, 4 + i, 1.2, 0.5);
    FX.shake = Math.max(FX.shake, 0.2); aviso('O escudo se partiu');
    // círculo de bênção: o escudo partido solta uma onda em volta
    if (SKILL.unlocked.circulo) { SKILL.sweep = { origin: player.pos.clone(), dir: new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw)), r: 3.4, full: true, wait: 0, fire: false }; for (let i = 0; i < 2; i++) sparks.emit(c, 30, 7 + i * 2, 1.4, 0.6); }
  }
  SHIELD.flash = Math.max(0, SHIELD.flash - dt * 2.5);
  // visual do escudo
  op += ((SHIELD.active ? 1 : 0) - op) * Math.min(1, dt * 8);
  bubble.visible = op > 0.01;
  bubble.position.copy(player.pos).add(new V3(0, 1.0, 0));
  bubble.material.uniforms.uTime.value = t; bubble.material.uniforms.uOp.value = op * (0.8 + 0.2 * Math.sin(t * 4));
  bubble.material.uniforms.uFlash.value = SHIELD.flash;
  orbit.forEach((s, i) => {
    s.visible = SHIELD.active && i < SHIELD.hits;
    const a = t * 1.6 + (i / Math.max(1, SHIELD.hits)) * Math.PI * 2;
    s.position.set(player.pos.x + Math.cos(a) * 0.95, player.pos.y + 1.15 + Math.sin(t * 3 + i) * 0.08, player.pos.z + Math.sin(a) * 0.95);
  });
  // o terço preso ao lado da cintura (direito, fora do manto); brilha de leve quando está carregado
  if (SHIELD.owned && B.Hips) { if (!chain) chain = makeChain(); chain.g.visible = true; stepChain(dt); drawChain(); }
  beadMat.emissiveIntensity = SHIELD.active ? 0.5 : SHIELD.charged ? 0.25 + 0.1 * Math.sin(t * 2) : 0;
  // item no chão flutuando
  if (drop) { drop.beads.rotation.y += dt * 1.2; drop.beads.position.y = 1.2 + Math.sin(t * 2) * 0.08; drop.beam.material.opacity = 0.05 + 0.025 * Math.sin(t * 3); }
  updateHud();
}

// ---- ícone da segunda mão (canto inferior direito)
const hud = document.getElementById('segunda');
function updateHud() {
  hud.hidden = !SHIELD.owned;
  if (!SHIELD.owned) return;
  const st = SHIELD.active ? 'ativo' : SHIELD.charged ? 'pronto' : 'vazio';
  hud.className = st;
  hud.style.setProperty('--p', SHIELD.active ? SHIELD.hits / tercoHits() : SHIELD.charged ? 1 : SHIELD.charge / tercoRecharge());
  hud.querySelector('.estado').textContent =
    st === 'ativo' ? `bênção · ${SHIELD.hits}` : st === 'pronto' ? 'pronto · botão direito' : `recarregando · ${Math.ceil(tercoRecharge() - SHIELD.charge)} s`;
}

// teste: ?terco já começa com o item; ?terco=chao faz o item cair perto
if (new URLSearchParams(location.search).get('terco') === 'chao') setTimeout(() => dropTerco(player.pos.clone().add(new V3(0, 0, -1))), 1500);
else if (new URLSearchParams(location.search).has('terco') && !prog.items.terco) { prog.items.terco = true; SHIELD.owned = true; }
