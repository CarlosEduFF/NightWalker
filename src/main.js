import './styles.css';
import './config.js';
import './core/params.js';
import './core/math.js';
import './core/textures.js';
import './core/geometry.js';
import './core/renderer.js';
import './world/terrain.js';
import './world/sky.js';
import './world/colliders.js';
import './world/forest.js';
import './world/grass.js';
import './world/motes.js';
import './world/flowers.js';
import './render/postfx.js';
import './game/state.js';
import './player/character.js';
import './player/animation.js';
import './player/ik.js';
import './player/combat.js';
import './fx/particles.js';
import './fx/audio.js';
import './game/health.js';
import './game/souls.js';
import './game/phase.js';
import './player/scarf.js';
import './player/prayer.js';
import './player/skills.js';
import './player/moves.js';
import './places/scrolls.js';
import './ui/overlays.js';
import './systems/interaction.js';
import './ui/reader.js';
import './ui/dialog.js';
import './places/temple.js';
import './player/rosary.js';
import './enemies/shadows.js';
import './enemies/crawlers.js';
import './enemies/archers.js';
import './enemies/mirror.js';
import './enemies/thief.js';
import './enemies/boss.js';
import './places/tomb.js';
import './places/river.js';
import './places/bamboo.js';
import './places/graveyard.js';
import './places/shrines.js';
import './places/well.js';
import './places/lanterns.js';
import './places/monk.js';
import './places/sky-stair.js';
import './places/ocean.js';   // depois do poço: encadeia o chão da caverna
import './ui/altar.js';
import './ui/journal.js';
import './game/flow.js';
import './game/saves.js';
import './render/camera-rig.js';
import './ui/menu.js';
import './input/controls.js';
import './input/gamepad.js';
import * as THREE from 'three';
import { FLOWERS_FULL_RED, LANTERNS, OCEAN, STAIR, TOMB, WELL } from './config.js';
import { DEMO, params } from './core/params.js';
import { V3, clamp, ease, lerp, rand, smooth } from './core/math.js';
import { FOG, camera, renderer, scene } from './core/renderer.js';
import { heightAt, riverDist } from './world/terrain.js';
import { fill, hemi, moon, moonDir, moonLight, skyDome } from './world/sky.js';
import { colliders } from './world/colliders.js';
import { grass, grassUniforms } from './world/grass.js';
import { motes } from './world/motes.js';
import { flowers } from './world/flowers.js';
import { bw, composer } from './render/postfx.js';
import { FX, GAME, HURT, INTERACT, INTRO, KAMAE_WALK, PRAYER, SHIELD, SKILL, WALK, WORLD, keys, player } from './game/state.js';
import { hero } from './player/character.js';
import { poseBody } from './player/animation.js';
import { blendMat } from './player/ik.js';
import { ATK, CHUDAN, DRAW, RUN_HOLD, TE, TW, applyKatana, armsAndSword, attack, attackBody, drawParams, setGuard, stepAttack, stepDraw, toggleDraw, trail } from './player/combat.js';
import { updateSouls, prog, runSpeed, trotSpeed } from './game/souls.js';
import { phase } from './game/phase.js';
import { updateScarf, updateScarfColor } from './player/scarf.js';
import { updateCloth } from './player/cloth.js';
import { prayArm, updatePrayer } from './player/prayer.js';
import { DASH_SPEED, iaiPose, updateSkills } from './player/skills.js';
import { updateMoves } from './player/moves.js';
import { updateDominio } from './player/dominio.js';
import { nearestInteract } from './systems/interaction.js';
import { PH, T0, groundAt, insideHall, updateTemple } from './places/temple.js';
import { updateEnemies } from './enemies/shadows.js';
import { updateCrawlers } from './enemies/crawlers.js';
import { updateArchers } from './enemies/archers.js';
import { MIRROR, updateMirror } from './enemies/mirror.js';
import { THIEF, updateThief } from './enemies/thief.js';
import { updateKitsune } from './enemies/kitsune.js';
import { BOSS, summonBoss, updateBoss } from './enemies/boss.js';
import { tomb } from './places/tomb.js';
import { inDeepWater, updateRiver, waterDepth } from './places/river.js';
import { updateBamboo } from './places/bamboo.js';
import { updateShrines } from './places/shrines.js';
import { CAVE_Y, caveCeil, constrainCave, constrainCaveCam, enterCave } from './places/well.js';
import { updateLanterns } from './places/lanterns.js';
import { updateDevTrail } from './places/dev-trail.js';
import { updateMonk } from './places/monk.js';
import { BASE as STAIR_BASE, GATE, STAIRS, TOP_Y, constrainSky, gateColliders, updateSky } from './places/sky-stair.js';
import { OC, enterOcean, updateOcean } from './places/ocean.js';
import { updateRosary } from './player/rosary.js';
import { aviso, fade, openUI } from './ui/overlays.js';
import { renderAltar } from './ui/altar.js';
import { cam } from './render/camera-rig.js';
import { PAD, updateGamepad } from './input/gamepad.js';
import { restorePosition, updateSaves } from './game/saves.js';
import { startIntro, updateIntro } from './ui/intro.js';

// começa com os pés no chão (antes caía da altura 0 até o terreno)
player.pos.y = groundAt(player.pos.x, player.pos.z);
// save: volta para onde o andarilho estava (os testes ?ir= mandam em outro lugar)
if (!params.has('ir') && restorePosition()) cam.yaw = cam.dYaw = player.yaw + Math.PI;

// Testes: ?demo anda sozinho · ?saque saca a espada após 2 s · ?cam=yaw,pitch,dist · ?parado
if (params.has('saque')) setTimeout(toggleDraw, 2000);
if (params.has('atacar')) setInterval(attack, 900);   // teste: golpeia sozinho
// teste: ?ir=templo | salao | estante | lapide | ponte | bambu | poco | caverna | lanterna | escada | portao  ·  ?chefe invoca o gorila
const IR = {
  ponte: () => [-26, 12, -Math.PI / 2], bambu: () => [-74, -20, -Math.PI / 2], poco: () => [WELL.x + 4, WELL.z, -Math.PI / 2],
  lanterna: () => [LANTERNS[0].x + 2.5, LANTERNS[0].z, -Math.PI / 2], escada: () => [STAIR_BASE.x, STAIR_BASE.z - 6, 0],
};
const ir = params.get('ir');
if (ir === 'templo') { player.pos.set(T0.x, 0, T0.z + 16); player.yaw = Math.PI; }
if (ir === 'estante') { player.pos.set(T0.x, T0.y + PH, T0.z - 4.1); player.yaw = Math.PI; }
if (ir === 'salao') { player.pos.set(T0.x, T0.y + PH, T0.z + 1.2); player.yaw = Math.PI; }
if (ir === 'lapide') { player.pos.set(TOMB.x, 0, TOMB.z).addScaledVector(tomb.front, 1.9); player.yaw = Math.atan2(-tomb.front.x, -tomb.front.z); }
if (IR[ir]) { const [x, z, y] = IR[ir](); player.pos.set(x, 0, z); player.yaw = y; }
if (ir === 'portao') { prog.escada = true; STAIRS.formed = STAIR.steps; player.pos.set(GATE.x, TOP_Y, GATE.z - 12); player.yaw = 0; }
if (params.has('ir')) { player.pos.y = ir === 'portao' ? TOP_Y : groundAt(player.pos.x, player.pos.z); cam.yaw = cam.dYaw = player.yaw + Math.PI; }
if (ir === 'caverna') setTimeout(enterCave, 300);
if (ir === 'oceano') setTimeout(enterOcean, 300);   // teste: Capítulo II
if (params.has('chefe')) setTimeout(() => { summonBoss(); if (params.get('chefe') === 'luta') { BOSS.state = 'chase'; BOSS.t = 0; BOSS.cool = 99; } }, 1500);
if (params.has('cam')) { const [a, b, c] = params.get('cam').split(',').map(Number); Object.assign(cam, { yaw: a, dYaw: a, pitch: b, dPitch: b, dist: c, dDist: c }); }
// teste: ?tudo libera tudo (fragmentos, lanternas, Ikari, campo vermelho, técnicas) para ver o fim da fase
if (params.has('tudo')) { prog.frag = [true, true, true]; prog.lanterns = [true, true, true, true]; prog.ikari = true; prog.kills = Math.max(prog.kills, FLOWERS_FULL_RED); Object.assign(prog.skills, { aparar: true, avanco: true, iai: true }); Object.assign(SKILL.unlocked, prog.skills); }
if (params.has('intro')) setTimeout(startIntro, 300);   // teste: ?intro mostra a abertura
if (params.has('rezar')) keys.KeyC = true;   // teste: reza sozinho

// depuração no console do navegador: window.__nw.player, .GAME, .SHIELD …
window.__nw = { player, GAME, SHIELD, INTERACT, keys, PRAYER, WORLD, SKILL, prog, STAIRS, MIRROR };

// alvo da bússola: o chefe acordado, a escada (quando desce) ou o objetivo mais próximo que falta
function compassTarget() {
  if (BOSS.state !== 'none' && BOSS.state !== 'dead') return BOSS.pos;
  const ph = phase();
  if (ph.open && !ph.done) return player.pos.y > STAIR_BASE.y + 3 ? GATE : STAIR_BASE;   // já subindo: aponta o portão
  // fragmento caído e ainda não recolhido: a bússola só aponta para ele (a ladra caiu em THIEF.pos)
  if (!prog.frag[2] && THIEF.state !== 'alive') return THIEF.pos;
  const c = [];
  if (!prog.frag[0]) c.push(T0);
  else if (!prog.frag[1]) c.push(new V3(WELL.x, 0, WELL.z));
  else if (!prog.frag[2]) c.push(THIEF.pos);
  if (ph.frags === 3 && !prog.ikari) c.push(new V3(TOMB.x, 0, TOMB.z));
  LANTERNS.forEach((l, i) => { if (!prog.lanterns[i]) c.push(new V3(l.x, 0, l.z)); });
  if (!c.length) return null;
  return c.reduce((a, b) => (Math.hypot(a.x - player.pos.x, a.z - player.pos.z) < Math.hypot(b.x - player.pos.x, b.z - player.pos.z) ? a : b));
}

// rolagem: direção para o lado (em relação à câmera) + pulo; invulnerável no começo e interrompe a oração
const ROLL_T = 0.55, ROLL_SPEED = 7.5, ROLL_INV = 0.35;
// canal fundo: a correnteza leva de volta ao último chão seguro
const lastSafe = player.pos.clone();
let washing = false;
async function washBack() {
  washing = true; aviso('A correnteza te arrasta de volta à margem');
  await fade('#000', 400);
  player.pos.copy(lastSafe); player.vel = 0; player.vy = 0; player.air = false;
  await fade(null, 500); washing = false;
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const camPos = new V3(), camLook = new V3(), FOG_CAVE = new THREE.Color('#0b0b0d'), FOG_SKY = new THREE.Color('#5f6166'), FOG_OCEAN = new THREE.Color('#1a2428');   // céu acima das nuvens (escuro o bastante para ler a escada e o portão)
const L0 = { moon: moonLight.intensity, fill: fill.intensity, hemi: hemi.intensity };
let first = true;
renderer.setAnimationLoop(() => {
  const rdt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  let dt = rdt;
  if (FX.hitStop > 0) { FX.hitStop -= rdt; dt = rdt * 0.05; }   // congela um instante no impacto
  if (FX.slowmo > 0) { FX.slowmo -= rdt; dt *= 0.3; }           // aparou: o tempo quase para
  if (GAME.mode === 'pause' || GAME.ui) dt = 0;
  GAME.time += dt;
  updateGamepad(rdt);
  updateSaves(dt);
  updateIntro(dt);

  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  if (!ix && !iz) { ix = PAD.mx; iz = PAD.mz; }                 // analógico esquerdo do controle
  if (DEMO) { iz = 1; ix = params.has('lado') ? 0 : Math.sin(t * 0.3) * 0.4; }
  if (GAME.dead) { ix = 0; iz = 0; GAME.deadT += dt; }
  if (GAME.mode !== 'play' || GAME.ui) { ix = 0; iz = 0; }
  // rolagem: analógico (ou A/D) para o lado + ✕ (Espaço). Para frente/trás continua sendo pulo
  if (keys.Space && player.jumpReady !== false && !player.air && !GAME.dead && GAME.mode === 'play' && !GAME.ui && !INTRO.on && !(player.rollT > 0) &&
      Math.abs(ix) > 0.5 && Math.abs(ix) >= Math.abs(iz)) {
    const f = new V3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)), r = new V3(-f.z, 0, f.x), d = f.multiplyScalar(iz).addScaledVector(r, ix).normalize();
    player.yaw = Math.atan2(d.x, d.z); player.rollT = ROLL_T; player.jumpReady = false; player.crouch = false;
    SKILL.inv = Math.max(SKILL.inv, ROLL_INV);
    if (PRAYER.k > 0.01 || keys.KeyC) { PRAYER.k = 0; player.prayBlock = true; }   // cancela a oração na hora (até soltar C)
  }
  if (!keys.KeyC) player.prayBlock = false;
  player.rollT = Math.max(0, (player.rollT || 0) - dt);
  // oração (segurar C): ajoelhado, não anda
  updatePrayer(dt, !!keys.KeyC && GAME.mode === 'play' && !GAME.ui && !player.prayBlock && !(player.rollT > 0));
  if (PRAYER.k > 0.3 || INTRO.on || player.rollT > 0) { ix = 0; iz = 0; }
  const running = keys.ShiftLeft || keys.ShiftRight || params.has('correr');
  const armed = DRAW.state !== 'sheathed';
  // correndo dá para golpear à vontade; andando com a espada sacada, fica em guarda
  const target = (ix || iz) ? (player.crouch ? WALK * 0.55 : running ? runSpeed() : player.trot ? trotSpeed() : armed ? KAMAE_WALK : WALK) * GAME.slow * (WORLD.ocean ? 0.65 : 1) : 0;   // agachado: devagar
  const wading = !WORLD.cave && !player.air && waterDepth(player.pos.x, player.pos.z, player.pos.y) > 0.1;
  if (wading) player.vel = Math.min(player.vel, 3);              // a água segura as pernas
  player.vel = lerp(player.vel, wading ? Math.min(target, 2.4) : target, 1 - Math.exp(-dt * (player.air ? 0.5 : target > player.vel ? 4 : 6)));
  if (ix || iz) {
    const baseYaw = DEMO && params.has('lado') ? 0 : cam.yaw;   // teste: direção fixa para filmar de lado
    const fwd = new V3(-Math.sin(baseYaw), 0, -Math.cos(baseYaw));
    const right = new V3(-fwd.z, 0, fwd.x);
    const dir = fwd.multiplyScalar(iz).addScaledVector(right, ix).normalize();
    let d = Math.atan2(dir.x, dir.z) - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    player.yaw += d * (1 - Math.exp(-dt * (player.air ? 3 : SKILL.dashT > 0 ? 30 : 8)));
  }
  // pulo (Espaço): mais alto e longo quanto mais rápido estiver correndo
  if ((keys.Space || (params.has('pular') && !player.air && t % 3 < 0.1)) && !player.air && player.jumpReady !== false && !GAME.dead && GAME.mode === 'play' && !GAME.ui && PRAYER.k < 0.3 && !INTRO.on) {
    player.vy = 6.4 + Math.min(player.vel, runSpeed()) * 0.06; player.air = true; player.jumpReady = false; player.crouch = false;
  }
  if (!keys.Space) player.jumpReady = true;
  updateSkills(dt, t);
  updateMoves(dt, t);
  updateDominio(dt);
  // sub-passos: em alta velocidade não atravessa troncos
  const AB = attackBody();
  const stepLen = (player.vel + AB.lunge + (SKILL.dashT > 0 ? DASH_SPEED : 0) + (player.rollT > 0 ? ROLL_SPEED * (0.4 + 0.6 * player.rollT / ROLL_T) : 0)) * dt, nSub = Math.max(1, Math.ceil(stepLen / 0.25));
  const stepV = new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(stepLen / nSub);
  const extra = gateColliders();
  for (let i = 0; i < nSub; i++) {
    const ox = player.pos.x, oz = player.pos.z;
    player.pos.add(stepV);
    if (!WORLD.cave && player.pos.y < TOP_Y - 2) for (const c of colliders) {
      const dx = player.pos.x - c.x, dz = player.pos.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.3;
      if (d < r && d > 1e-4) { player.pos.x = c.x + dx / d * r; player.pos.z = c.z + dz / d * r; }
    }
    if (extra) for (const c of extra) {
      const dx = player.pos.x - c.x, dz = player.pos.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.3;
      if (d < r && d > 1e-4) { player.pos.x = c.x + dx / d * r; player.pos.z = c.z + dz / d * r; }
    }
    if (WORLD.cave) constrainCave(player.pos); else constrainSky(player.pos);
    // degraus sobem; paredes da plataforma bloqueiam (dá para pular nela); da beirada, cai
    const g = groundAt(player.pos.x, player.pos.z, player.pos.y);
    if (g - player.pos.y > (player.air ? 0.02 : 0.45)) { player.pos.x = ox; player.pos.z = oz; break; }
    if (!player.air) { if (player.pos.y - g > 0.6) { player.air = true; player.vy = 0; } else player.pos.y = g; }
  }
  const lim = 185, dl = Math.hypot(player.pos.x, player.pos.z);
  if (dl > lim && player.pos.y < TOP_Y - 2) { player.pos.x *= lim / dl; player.pos.z *= lim / dl; }
  const ground = groundAt(player.pos.x, player.pos.z, player.pos.y);
  if (player.air) {
    player.vy -= (WORLD.ocean ? 7 : 20) * dt; player.pos.y += player.vy * dt;   // no mar, cai devagar
    if (player.pos.y <= ground) { player.pos.y = ground; player.air = false; player.land = Math.min(1, -player.vy / 10); FX.shake = Math.max(FX.shake, 0.03 * player.land); }
  } else player.pos.y = ground;
  player.land = Math.max(0, (player.land || 0) - dt * 4);
  player.airW = lerp(player.airW, player.air ? 1 : 0, 1 - Math.exp(-dt * 12));
  // rio: guarda o último chão seguro; caiu na água funda, volta à margem
  if (!WORLD.cave && !player.air && !washing) {
    if (inDeepWater(player.pos.x, player.pos.z, player.pos.y)) washBack();
    else if (riverDist(player.pos.x, player.pos.z) > 7.5 || player.pos.y > heightAt(player.pos.x, player.pos.z) + 0.5) lastSafe.copy(player.pos);
  }

  if (hero) {
    hero.position.copy(player.pos);
    // inclina para dentro da curva, proporcional à velocidade (como uma moto)
    let dy = player.yaw - (player.prevYaw ?? player.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    player.prevYaw = player.yaw;
    const bankT = clamp(-(dt > 0 ? dy / dt : 0) * smooth(2, 12, player.vel) * 0.04, -0.45, 0.45);
    player.bank = lerp(player.bank || 0, bankT, 1 - Math.exp(-dt * 6));
    hero.rotation.set(-1.45 * INTRO.lie, player.yaw, player.bank, 'YXZ');   // abertura: deitado de costas
    if (player.rollT > 0) {   // cambalhota: gira em volta do quadril (não dos pés)
      const th = Math.PI * 2 * ease(1 - player.rollT / ROLL_T), RC = 0.45, s = Math.sin(th) * RC;
      hero.rotation.x = th;
      hero.position.set(player.pos.x - s * Math.sin(player.yaw), player.pos.y + RC - Math.cos(th) * RC, player.pos.z - s * Math.cos(player.yaw));
    }
    stepDraw(dt);
    stepAttack(dt);
    const P = drawParams();
    P.turn += AB.turn; P.lean += AB.lean; P.crouch += AB.crouch;
    P.air = player.airW; P.land = player.land; P.dead = smooth(0, 1.2, GAME.dead ? GAME.deadT : 0);
    P.pray = Math.max(ease(PRAYER.k), ease(INTRO.kneel)) * (1 - P.dead);
    P.squat = Math.max(ease(player.crouchK), player.rollT > 0 ? Math.sin(Math.PI * (1 - player.rollT / ROLL_T)) : 0) * (1 - P.dead) * (1 - P.pray);   // agachado (e encolhido na rolagem)
    iaiPose(P);
    const runNow = smooth(2.6, 4.4, player.vel);
    P.runHold = P.kamae * runNow * (1 - P.dead);                 // correndo com a espada: guarda para trás, uma mão
    setGuard(P.runHold > 0.01 ? blendMat(CHUDAN, RUN_HOLD, ease(P.runHold)) : CHUDAN);
    poseBody(dt, t, player.vel, P);
    applyKatana(P);
    hero.updateMatrixWorld(true);
    armsAndSword(P);
    prayArm(P.pray);
    const striking = ATK.active && ATK.t > TW - 0.01 && ATK.t < TE + 0.03;
    trail.update(t, ATK.active && ATK.t > TW && ATK.t < TE + 0.04);
    updateEnemies(dt, t, striking);
    updateCrawlers(dt, t, striking);
    updateArchers(dt, t, striking);
    updateMirror(dt, t, striking);
    updateThief(dt, t, striking);
    updateKitsune(dt, t);
    updateSouls(dt, t);
    flowers.bloom(smooth(0, FLOWERS_FULL_RED, prog.kills), dt);   // flores avermelham com as sombras mortas
    updateScarf(t, player.vel);
    updateCloth(dt, t);
    updateTemple(dt, t);
    tomb.update(t, BOSS.state !== 'none' && BOSS.state !== 'dead');
    updateBoss(dt, t, striking);
    updateRosary(dt, t);
    updateRiver(t);
    updateBamboo();
    updateShrines(t);
    updateLanterns(dt, t);
    updateDevTrail();
    updateMonk(t);
    updateSky(dt, t);
    updateOcean(dt, t);
    if (INTERACT.openAltar) { INTERACT.openAltar = false; renderAltar(); openUI('altar'); }
    INTERACT.current = (GAME.mode === 'play' && !GAME.ui && !GAME.dead) ? nearestInteract() : null;
    document.getElementById('prompt').classList.toggle('on', !!INTERACT.current);
    if (INTERACT.current) document.getElementById('promptLabel').textContent = INTERACT.current.label;
    // bússola: ângulo entre para onde a câmera olha e a direção do alvo (no labirinto, ela treme)
    {
      const tg = compassTarget(), bus = document.getElementById('bussola'), pt = document.getElementById('bussolaPonto');
      bus.style.opacity = GAME.ui || !tg || WORLD.cave || WORLD.ocean ? 0 : '';
      if (tg) {
        const tx = tg.x - player.pos.x, tz = tg.z - player.pos.z, L = Math.hypot(tx, tz) || 1;
        const fwd = (tx * -Math.sin(cam.yaw) + tz * -Math.cos(cam.yaw)) / L, side = (tx * Math.cos(cam.yaw) + tz * -Math.sin(cam.yaw)) / L;
        const ang = Math.atan2(side, fwd) + WORLD.maze * (Math.sin(t * 2.3) * 1.2 + Math.sin(t * 7.1) * 0.4);   // 0 = bem à frente
        pt.style.left = (50 + clamp(ang / (Math.PI / 2), -1, 1) * 50) + '%';
        pt.style.opacity = Math.abs(ang) < Math.PI / 2 ? 1 : 0.25;
        bus.classList.toggle('mira', Math.abs(ang) < 0.14);
      }
    }
    // cachecol: cinza com vida cheia, vai ficando vermelho conforme o dano
    updateScarfColor();
  }

  // névoa e luz conforme o lugar: caverna escura, labirinto fechado, céu limpo
  const fogD = WORLD.cave ? 0.035 : lerp(lerp(0.03, 0.075, WORLD.maze), 0.004, WORLD.sky);
  scene.fog.density = fogD;
  scene.fog.color.copy(FOG).lerp(FOG_SKY, WORLD.sky); if (WORLD.cave) scene.fog.color.copy(FOG_CAVE);
  skyDome.material.uniforms.uLift.value = WORLD.sky * 0.6;
  // o mar invertido: névoa azulada e densa, sem céu nem lua
  if (WORLD.ocean) { scene.fog.density = 0.042; scene.fog.color.copy(FOG_OCEAN); }
  scene.background = WORLD.ocean ? FOG_OCEAN : null; skyDome.visible = moon.visible = !WORLD.ocean;
  const lk = WORLD.cave ? 0.12 : WORLD.ocean ? 0.45 : 1 - 0.3 * WORLD.maze;
  moonLight.intensity = L0.moon * lk; fill.intensity = L0.fill * (WORLD.cave ? 0.45 : 1); hemi.intensity = L0.hemi * (WORLD.cave ? 0.45 : 1);

  if (DEMO) cam.dYaw = player.yaw + Math.PI + (params.has('lado') ? 1.57 : 0.5);
  if (GAME.mode === 'menu') { cam.dYaw += rdt * 0.07; cam.dPitch = 0.04; cam.dDist = 3.9; }
  const k = 1 - Math.exp(-dt * 8);
  cam.yaw = lerp(cam.yaw, cam.dYaw, k); cam.pitch = lerp(cam.pitch, cam.dPitch, k); cam.dist = lerp(cam.dist, cam.dDist, k);
  const look = player.pos.clone().add(new V3(0, 1.45 - 0.6 * smooth(0, 1.5, GAME.dead ? GAME.deadT : 0) - 0.45 * ease(PRAYER.k), 0));
  const dist = WORLD.cave ? Math.min(cam.dist, 3.2) : cam.dist;
  const want = look.clone().add(new V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(dist));
  if (WORLD.cave) { want.y = clamp(want.y, CAVE_Y + 0.4, caveCeil()); constrainCaveCam(look, want); }
  else if (WORLD.ocean) want.y = clamp(want.y, groundAt(want.x, want.z) + 0.4, OCEAN.y + OCEAN.H - (OC.inv ? 6 : 1));   // entre o chão e o teto do mar
  else want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.4);
  if (insideHall(player.pos.x, player.pos.z)) {   // dentro do salão a câmera não atravessa paredes nem o teto
    want.x = clamp(want.x, T0.x - 7.5, T0.x + 7.5); want.z = clamp(want.z, T0.z - 5.0, T0.z + 5.2); want.y = Math.min(want.y, T0.y + PH + 4.5);
  }
  if (GAME.mode === 'menu') { const sh = new V3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)).multiplyScalar(-1.15); look.add(sh); want.add(sh); }
  const jump = camPos.distanceTo(want) > 25;                       // teletransporte (poço, rio): a câmera vai junto
  if (first || jump) { camPos.copy(want); camLook.copy(look); first = false; }
  const follow = 10 + player.vel * 1.5;                           // câmera acompanha mais firme em alta velocidade
  camPos.lerp(want, 1 - Math.exp(-rdt * follow)); camLook.lerp(look, 1 - Math.exp(-rdt * (follow + 4)));
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (WORLD.roll) camera.rotateZ(WORLD.roll);   // virando o mar
  if (FX.shake > 0) { camera.position.add(new V3(rand() - .5, rand() - .5, rand() - .5).multiplyScalar(FX.shake * 0.5)); FX.shake = Math.max(0, FX.shake - rdt * 0.8); }
  const fov = 50 + 14 * smooth(5, runSpeed(), player.vel) + 8 * Math.min(1, SKILL.dashT * 6);   // abre o campo de visão na corrida e no avanço
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-rdt * 4)); camera.updateProjectionMatrix(); }

  moonLight.position.copy(player.pos).addScaledVector(moonDir, 80);
  moonLight.target.position.copy(player.pos);
  moon.position.copy(camera.position).addScaledVector(moonDir, 420);
  fill.position.copy(camera.position).add(new V3(0, 2, 0));
  fill.target.position.copy(player.pos);

  grassUniforms.uTime.value = t; grassUniforms.uPlayer.value.copy(player.pos);
  grass.update(player.pos.x, player.pos.z);
  flowers.update(player.pos.x, player.pos.z);
  motes.update(t, player.pos.x, player.pos.z);
  bw.uniforms.uTime.value = t;
  bw.uniforms.uHurt.value = GAME.mode === 'menu' ? 0 : Math.max(HURT.v, GAME.dead ? 0.5 : smooth(30, 0, 100 * GAME.hp / GAME.maxHp) * (0.25 + 0.15 * Math.sin(t * 6)));
  composer.render();
});
