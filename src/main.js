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
import './game/health.js';
import './game/souls.js';
import './player/scarf.js';
import './places/scrolls.js';
import './ui/overlays.js';
import './systems/interaction.js';
import './ui/reader.js';
import './places/temple.js';
import './player/rosary.js';
import './enemies/shadows.js';
import './enemies/boss.js';
import './places/tomb.js';
import './ui/altar.js';
import './game/flow.js';
import './render/camera-rig.js';
import './ui/menu.js';
import './input/controls.js';
import * as THREE from 'three';
import { TOMB } from './config.js';
import { DEMO, params } from './core/params.js';
import { V3, clamp, ease, lerp, rand, smooth } from './core/math.js';
import { camera, renderer } from './core/renderer.js';
import { heightAt } from './world/terrain.js';
import { fill, moon, moonDir, moonLight } from './world/sky.js';
import { colliders } from './world/colliders.js';
import { grass, grassUniforms } from './world/grass.js';
import { motes } from './world/motes.js';
import { flowers } from './world/flowers.js';
import { bw, composer } from './render/postfx.js';
import { FX, GAME, HURT, INTERACT, KAMAE_WALK, RUN, WALK, keys, player, SHIELD } from './game/state.js';
import { hero } from './player/character.js';
import { poseBody } from './player/animation.js';
import { blendMat } from './player/ik.js';
import { ATK, CHUDAN, DRAW, RUN_HOLD, TE, TW, applyKatana, armsAndSword, attack, attackBody, drawParams, setGuard, stepAttack, stepDraw, toggleDraw, trail } from './player/combat.js';
import { updateSouls, prog } from './game/souls.js';
import { updateScarf, updateScarfColor } from './player/scarf.js';
import { nearestInteract } from './systems/interaction.js';
import { PH, T0, groundAt, insideHall, updateTemple } from './places/temple.js';
import { updateEnemies } from './enemies/shadows.js';
import { BOSS, summonBoss, updateBoss } from './enemies/boss.js';
import { tomb } from './places/tomb.js';
import { updateRosary } from './player/rosary.js';

const FLOWER_FULL_RED = 60;   // sombras mortas para os lírios ficarem totalmente vermelhos
import { cam } from './render/camera-rig.js';

// começa com os pés no chão (antes caía da altura 0 até o terreno)
player.pos.y = groundAt(player.pos.x, player.pos.z);

// Testes: ?demo anda sozinho · ?saque saca a espada após 2 s · ?cam=yaw,pitch,dist · ?parado
if (params.has('saque')) setTimeout(toggleDraw, 2000);
if (params.has('atacar')) setInterval(attack, 900);   // teste: golpeia sozinho
// teste: ?ir=templo | salao | lapide  ·  ?chefe invoca o gorila
if (params.get('ir') === 'templo') { player.pos.set(T0.x, 0, T0.z + 16); player.yaw = Math.PI; }
if (params.get('ir') === 'estante') { player.pos.set(T0.x, T0.y + PH, T0.z - 4.1); player.yaw = Math.PI; }
if (params.get('ir') === 'salao') { player.pos.set(T0.x, T0.y + PH, T0.z + 1.2); player.yaw = Math.PI; }
if (params.get('ir') === 'lapide') { player.pos.set(TOMB.x, 0, TOMB.z).addScaledVector(tomb.front, 1.9); player.yaw = Math.atan2(-tomb.front.x, -tomb.front.z); }
if (params.has('ir')) { player.pos.y = groundAt(player.pos.x, player.pos.z); cam.yaw = cam.dYaw = player.yaw + Math.PI; }
if (params.has('chefe')) setTimeout(() => { summonBoss(); if (params.get('chefe') === 'luta') { BOSS.state = 'chase'; BOSS.t = 0; BOSS.cool = 99; } }, 1500);
if (params.has('cam')) { const [a, b, c] = params.get('cam').split(',').map(Number); Object.assign(cam, { yaw: a, dYaw: a, pitch: b, dPitch: b, dist: c, dDist: c }); }


// depuração no console do navegador: window.__nw.player, .GAME, .SHIELD
window.__nw = { player, GAME, SHIELD, INTERACT, keys };

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const camPos = new V3(), camLook = new V3();
let first = true;
renderer.setAnimationLoop(() => {
  const rdt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  let dt = rdt;
  if (FX.hitStop > 0) { FX.hitStop -= rdt; dt = rdt * 0.05; }   // congela um instante no impacto
  if (GAME.mode === 'pause' || GAME.ui) dt = 0;
  GAME.time += dt;

  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  if (DEMO) { iz = 1; ix = params.has('lado') ? 0 : Math.sin(t * 0.3) * 0.4; }
  if (GAME.dead) { ix = 0; iz = 0; GAME.deadT += dt; }
  if (GAME.mode !== 'play' || GAME.ui) { ix = 0; iz = 0; }
  const running = keys.ShiftLeft || keys.ShiftRight || params.has('correr');
  const armed = DRAW.state !== 'sheathed';
  // correndo dá para golpear à vontade; andando com a espada sacada, fica em guarda
  // rezando com o terço, anda devagar
  const target = (ix || iz) ? (running ? RUN : armed ? KAMAE_WALK : WALK) * GAME.slow * (SHIELD.praying ? 0.3 : 1) : 0;
  player.vel = lerp(player.vel, target, 1 - Math.exp(-dt * (player.air ? 0.5 : target > player.vel ? 4 : 6)));
  if (ix || iz) {
    const baseYaw = DEMO && params.has('lado') ? 0 : cam.yaw;   // teste: direção fixa para filmar de lado
    const fwd = new V3(-Math.sin(baseYaw), 0, -Math.cos(baseYaw));
    const right = new V3(-fwd.z, 0, fwd.x);
    const dir = fwd.multiplyScalar(iz).addScaledVector(right, ix).normalize();
    let d = Math.atan2(dir.x, dir.z) - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    player.yaw += d * (1 - Math.exp(-dt * (player.air ? 3 : 8)));
  }
  // pulo (Espaço): mais alto e longo quanto mais rápido estiver correndo
  if ((keys.Space || (params.has('pular') && !player.air && t % 3 < 0.1)) && !player.air && player.jumpReady !== false && !GAME.dead && GAME.mode === 'play' && !GAME.ui) {
    player.vy = 6.4 + Math.min(player.vel, RUN) * 0.06; player.air = true; player.jumpReady = false;
  }
  if (!keys.Space) player.jumpReady = true;
  // sub-passos: em alta velocidade não atravessa troncos
  const AB = attackBody();
  const stepLen = (player.vel + AB.lunge) * dt, nSub = Math.max(1, Math.ceil(stepLen / 0.25));
  const stepV = new V3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(stepLen / nSub);
  for (let i = 0; i < nSub; i++) {
    const ox = player.pos.x, oz = player.pos.z;
    player.pos.add(stepV);
    for (const c of colliders) {
      const dx = player.pos.x - c.x, dz = player.pos.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.3;
      if (d < r && d > 1e-4) { player.pos.x = c.x + dx / d * r; player.pos.z = c.z + dz / d * r; }
    }
    // degraus sobem; paredes da plataforma bloqueiam (dá para pular nela); da beirada, cai
    const g = groundAt(player.pos.x, player.pos.z);
    if (g - player.pos.y > (player.air ? 0.02 : 0.45)) { player.pos.x = ox; player.pos.z = oz; break; }
    if (!player.air) { if (player.pos.y - g > 0.6) { player.air = true; player.vy = 0; } else player.pos.y = g; }
  }
  const lim = 185, dl = Math.hypot(player.pos.x, player.pos.z);
  if (dl > lim) { player.pos.x *= lim / dl; player.pos.z *= lim / dl; }
  const ground = groundAt(player.pos.x, player.pos.z);
  if (player.air) {
    player.vy -= 20 * dt; player.pos.y += player.vy * dt;
    if (player.pos.y <= ground) { player.pos.y = ground; player.air = false; player.land = Math.min(1, -player.vy / 10); FX.shake = Math.max(FX.shake, 0.03 * player.land); }
  } else player.pos.y = ground;
  player.land = Math.max(0, (player.land || 0) - dt * 4);
  player.airW = lerp(player.airW, player.air ? 1 : 0, 1 - Math.exp(-dt * 12));

  if (hero) {
    hero.position.copy(player.pos);
    // inclina para dentro da curva, proporcional à velocidade (como uma moto)
    let dy = player.yaw - (player.prevYaw ?? player.yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    player.prevYaw = player.yaw;
    const bankT = clamp(-(dt > 0 ? dy / dt : 0) * smooth(2, 12, player.vel) * 0.04, -0.45, 0.45);
    player.bank = lerp(player.bank || 0, bankT, 1 - Math.exp(-dt * 6));
    hero.rotation.set(0, player.yaw, player.bank, 'YXZ');
    stepDraw(dt);
    stepAttack(dt);
    const P = drawParams();
    P.turn += AB.turn; P.lean += AB.lean; P.crouch += AB.crouch;
    P.air = player.airW; P.land = player.land; P.dead = smooth(0, 1.2, GAME.dead ? GAME.deadT : 0);
    const runNow = smooth(2.6, 4.4, player.vel);
    P.runHold = P.kamae * runNow * (1 - P.dead);                 // correndo com a espada: guarda para trás, uma mão
    setGuard(P.runHold > 0.01 ? blendMat(CHUDAN, RUN_HOLD, ease(P.runHold)) : CHUDAN);
    poseBody(dt, t, player.vel, P);
    applyKatana(P);
    hero.updateMatrixWorld(true);
    armsAndSword(P);
    const striking = ATK.active && ATK.t > TW - 0.01 && ATK.t < TE + 0.03;
    trail.update(t, ATK.active && ATK.t > TW && ATK.t < TE + 0.04);
    updateEnemies(dt, t, striking);
    updateSouls(dt, t);
    flowers.bloom(smooth(0, FLOWER_FULL_RED, prog.kills), dt);   // flores avermelham com as sombras mortas
    updateScarf(t, player.vel);
    updateTemple(dt, t);
    tomb.update(t, BOSS.state !== 'none' && BOSS.state !== 'dead');
    updateBoss(dt, t, striking);
    updateRosary(dt, t);
    INTERACT.current = (GAME.mode === 'play' && !GAME.ui && !GAME.dead) ? nearestInteract() : null;
    document.getElementById('prompt').classList.toggle('on', !!INTERACT.current);
    if (INTERACT.current) document.getElementById('promptLabel').textContent = INTERACT.current.label;
    // bússola: ângulo entre para onde a câmera olha e a direção do alvo
    {
      const alive = BOSS.state !== 'none' && BOSS.state !== 'dead';
      const tx = (alive ? BOSS.pos.x : TOMB.x) - player.pos.x, tz = (alive ? BOSS.pos.z : TOMB.z) - player.pos.z, L = Math.hypot(tx, tz) || 1;
      const fwd = (tx * -Math.sin(cam.yaw) + tz * -Math.cos(cam.yaw)) / L, side = (tx * Math.cos(cam.yaw) + tz * -Math.sin(cam.yaw)) / L;
      const ang = Math.atan2(side, fwd);                       // 0 = bem à frente
      const bus = document.getElementById('bussola'), pt = document.getElementById('bussolaPonto');
      pt.style.left = (50 + clamp(ang / (Math.PI / 2), -1, 1) * 50) + '%';
      pt.style.opacity = Math.abs(ang) < Math.PI / 2 ? 1 : 0.25;
      bus.classList.toggle('mira', Math.abs(ang) < 0.14);
      bus.style.opacity = GAME.ui ? 0 : '';
    }
    // cachecol: cinza com vida cheia, vai ficando vermelho conforme o dano
    updateScarfColor();
  }

  if (DEMO) cam.dYaw = player.yaw + Math.PI + (params.has('lado') ? 1.57 : 0.5);
  if (GAME.mode === 'menu') { cam.dYaw += rdt * 0.07; cam.dPitch = 0.04; cam.dDist = 3.9; }
  const k = 1 - Math.exp(-dt * 8);
  cam.yaw = lerp(cam.yaw, cam.dYaw, k); cam.pitch = lerp(cam.pitch, cam.dPitch, k); cam.dist = lerp(cam.dist, cam.dDist, k);
  const look = player.pos.clone().add(new V3(0, 1.45 - 0.6 * smooth(0, 1.5, GAME.dead ? GAME.deadT : 0), 0));
  const want = look.clone().add(new V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist));
  want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.4);
  if (insideHall(player.pos.x, player.pos.z)) {   // dentro do salão a câmera não atravessa paredes nem o teto
    want.x = clamp(want.x, T0.x - 7.5, T0.x + 7.5); want.z = clamp(want.z, T0.z - 5.0, T0.z + 5.2); want.y = Math.min(want.y, T0.y + PH + 4.5);
  }
  if (GAME.mode === 'menu') { const sh = new V3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)).multiplyScalar(-1.15); look.add(sh); want.add(sh); }
  if (first) { camPos.copy(want); camLook.copy(look); first = false; }
  const follow = 10 + player.vel * 1.5;                           // câmera acompanha mais firme em alta velocidade
  camPos.lerp(want, 1 - Math.exp(-rdt * follow)); camLook.lerp(look, 1 - Math.exp(-rdt * (follow + 4)));
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (FX.shake > 0) { camera.position.add(new V3(rand() - .5, rand() - .5, rand() - .5).multiplyScalar(FX.shake * 0.5)); FX.shake = Math.max(0, FX.shake - rdt * 0.8); }
  const fov = 50 + 14 * smooth(5, RUN, player.vel);              // abre o campo de visão na corrida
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
