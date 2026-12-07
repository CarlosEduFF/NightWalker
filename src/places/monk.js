import * as THREE from 'three';
import { LANTERNS } from '../config.js';
import { V3 } from '../core/math.js';
import { player } from '../game/state.js';
import { prog, saveProg } from '../game/souls.js';
import { phase } from '../game/phase.js';
import { interactables } from '../systems/interaction.js';
import { talk } from '../ui/dialog.js';
import { PH, T0, glowSprite, temple } from './temple.js';

// ---------------------------------------------------------------- Shiro, o monge fantasma
// Uma silhueta branca (o avesso das sombras) sentada no salão do templo. Explica a fase e,
// a cada conversa, aponta o que ainda falta para a escada branca descer.
const ghostMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){ vec3 p = position; p.x += sin(p.y * 6.0 + uTime * 1.3) * 0.012; vY = p.y;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
    void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
      float a = (0.07 + f * 0.75) * (0.85 + 0.15 * sin(uTime * 2.0 + vY * 8.0)) * smoothstep(-0.05, 0.25, vY);
      gl_FragColor = vec4(vec3(0.92, 0.94, 1.0) * a, 1.0); }`,
});
const g = new THREE.Group(); g.position.set(0, PH, -1.3); temple.add(g);
{
  const add = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, ghostMat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const V = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));
  // seiza: pernas dobradas sob o manto (base larga e baixa) e o tronco ereto por cima
  add(new THREE.LatheGeometry(V([[0, 0], [0.56, 0.02], [0.6, 0.1], [0.52, 0.22], [0.36, 0.3], [0, 0.31]]), 28).scale(1, 1, 0.85));
  add(new THREE.LatheGeometry(V([[0, 0.24], [0.3, 0.26], [0.27, 0.42], [0.25, 0.6], [0.27, 0.7], [0.2, 0.79], [0.07, 0.83], [0, 0.84]]), 24).scale(1, 1, 0.72));
  // gola cruzada do kimono e a faixa do kesa (diagonal, do ombro esquerdo à cintura)
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), s * 0.06, 0.66, 0.17, 0.15, 0, s * 0.5);
  add(new THREE.TorusGeometry(0.29, 0.03, 6, 28, Math.PI * 0.9), 0, 0.55, 0.0, 0, 0, -0.75).scale.set(1, 1, 0.75);
  // mangas largas que descem dos ombros até as mãos unidas (gasshō)
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.1, 12, 10).scale(1.1, 0.9, 1), s * 0.25, 0.73, 0.0);                        // ombro
    add(new THREE.CapsuleGeometry(0.075, 0.24, 4, 10), s * 0.21, 0.6, 0.13, 0.75, 0, s * 0.35);                // braço
    add(new THREE.ConeGeometry(0.13, 0.22, 12, 1, true), s * 0.12, 0.46, 0.27, -0.9, 0, -s * 0.25);            // boca da manga
  }
  add(new THREE.BoxGeometry(0.06, 0.16, 0.05), 0, 0.55, 0.33, -0.35);                                          // palmas unidas
  // juzu: contas em volta do pescoço e caindo sobre o peito
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, drop = Math.max(0, Math.cos(a)) * 0.13;
    add(new THREE.SphereGeometry(0.019, 6, 5), Math.sin(a) * 0.16, 0.79 - drop, Math.cos(a) * 0.12 + 0.02);
  }
  // pescoço, cabeça raspada, orelhas longas e o rosto sereno (nariz e sobrancelhas)
  add(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), 0, 0.88, 0.01);
  add(new THREE.SphereGeometry(0.13, 20, 14).scale(1, 1.12, 1.02), 0, 1.0, 0.02);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.022, 0.06, 3, 6), s * 0.135, 0.98, 0.0, 0, 0, s * 0.1);
    add(new THREE.CapsuleGeometry(0.008, 0.04, 2, 4), s * 0.045, 1.04, 0.125, 0, 0, Math.PI / 2 - s * 0.2);
  }
  add(new THREE.ConeGeometry(0.018, 0.05, 6), 0, 0.99, 0.14, Math.PI / 2 + 0.3);
  // shakujō: o bastão de argolas, encostado ao lado
  const staff = new THREE.Group(); staff.position.set(0.62, 0, 0.05); staff.rotation.z = 0.12; g.add(staff);
  const sAdd = (geo, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, ghostMat); m.position.set(x, y, z); m.rotation.x = rx; staff.add(m); };
  sAdd(new THREE.CylinderGeometry(0.014, 0.018, 1.75, 8), 0, 0.88, 0);
  sAdd(new THREE.TorusGeometry(0.09, 0.008, 6, 20), 0, 1.84, 0);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) sAdd(new THREE.TorusGeometry(0.028, 0.005, 5, 12), s * (0.07 + k * 0.012), 1.76 - k * 0.05, 0, Math.PI / 2);
  const halo = glowSprite(new THREE.Color(0.9, 0.92, 1.0), 2.6); halo.position.set(0, 0.7, -0.1); halo.material.opacity = 0.35; g.add(halo);
}
const where = new V3(T0.x, T0.y + PH, T0.z - 1.3);
interactables.push({ pos: where.clone().add(new V3(0, 0, 1.2)), r: 1.9, label: 'falar com o monge', action: () => talk('白 Shiro · o monge', monkLines(), () => { prog.monge++; saveProg(); }) });

// as dicas são enigmas: apontam o rumo sem dizer o caminho
function monkLines() {
  if (prog.monge === 0) return [
    '…Não se assuste. Eu também já fui uma sombra.',
    'Sou Shiro. Guardo este templo desde que a noite esqueceu de ir embora.',
    'Há uma cólera enterrada sob a floresta. Enquanto ela não dormir, ninguém acorda deste sonho.',
    'Contam que o céu desce uma escada quando quatro luzes ardem, a fúria se cala e as flores bebem o bastante.',
    'A luz não se acende de graça. Ajoelhe-se diante dela (C) e ofereça o que você colheu das sombras.',
    'As pedras pequenas de telhado (祠) guardam quem descansa. É nelas que as almas viram força.',
    'Quando a memória falhar, escreva. Seu diário lembra por você.',
  ];
  const ph = phase();
  if (ph.done) return ['Você voltou… mas a porta lá em cima já conhece seu nome.', 'Do outro lado, a noite é outra.'];
  if (ph.open) return ['Está ouvindo o sino? Algo desceu do céu sobre as flores.', 'Suba sem olhar para trás. O chão lá embaixo não sente sua falta.'];
  const out = [];
  if (!prog.frag[0]) out.push('Palavras dormem atrás de mim, amarradas em vermelho. Nem todo laço guarda o que você procura.');
  else if (!prog.frag[1]) out.push('O que cai fundo demais vira eco. Siga a água até onde ela some na terra, além do rio.');
  else if (!prog.frag[2]) out.push('Há uma sombra que rouba e não luta. Ela vê quem caminha… mas não quem chega como o vento.');
  else if (!prog.ikari) out.push('As palavras estão inteiras. Uma pedra chora entre as flores do leste: ela quer ouvi-las.');
  const n = LANTERNS.filter((_, i) => !prog.lanterns[i]).length;
  if (n) out.push(n === 1 ? 'Uma luz ainda dorme. Ela espera sua oração… e um pouco do que você carrega.' : `${n} luzes ainda dormem. Cada uma pede uma oração… e um pouco do que você carrega.`);
  if (!ph.red) out.push('As flores ainda estão pálidas. Elas bebem o que você corta.');
  out.push(['Rezar não é fraqueza. É só a única hora em que você para de fugir.', 'A lâmina que não sai da bainha também corta. Pergunte ao seu próprio domínio.', 'As sombras não entram aqui. Fique o quanto quiser.'][prog.monge % 3]);
  return out;
}
export function updateMonk(t) {
  ghostMat.uniforms.uTime.value = t;
  g.rotation.y = Math.atan2(player.pos.x - where.x, player.pos.z - where.z) * 0.15;   // vira de leve para quem chega
  g.position.y = PH + Math.sin(t * 1.1) * 0.02;
}
