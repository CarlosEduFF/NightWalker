import * as THREE from 'three';
import { FLOWERS_FULL_RED, LANTERNS } from '../config.js';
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
  // seiza: manto largo na base, ombros estreitos, cabeça raspada com capuz caído
  const prof = [[0.0, 0.0], [0.58, 0.02], [0.62, 0.12], [0.5, 0.3], [0.36, 0.5], [0.3, 0.68], [0.25, 0.78], [0.1, 0.84], [0.0, 0.85]].map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.Mesh(new THREE.LatheGeometry(prof, 28).scale(1, 1, 0.8), ghostMat); g.add(robe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14).scale(1, 1.1, 1), ghostMat); head.position.set(0, 0.98, 0.02); g.add(head);
  const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 20).rotateX(Math.PI / 2), ghostMat); hood.position.set(0, 0.84, -0.02); g.add(hood);
  const hands = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10).scale(1.4, 0.7, 1), ghostMat); hands.position.set(0, 0.38, 0.33); g.add(hands);
  const halo = glowSprite(new THREE.Color(0.9, 0.92, 1.0), 2.6); halo.position.set(0, 0.7, -0.1); halo.material.opacity = 0.35; g.add(halo);
}
const where = new V3(T0.x, T0.y + PH, T0.z - 1.3);
interactables.push({ pos: where.clone().add(new V3(0, 0, 1.2)), r: 1.9, label: 'falar com o monge', action: () => talk('白 Shiro · o monge', monkLines(), () => { prog.monge++; saveProg(); }) });

function monkLines() {
  if (prog.monge === 0) return [
    '…Não se assuste. Eu também já fui uma sombra.',
    'Sou Shiro, o último monge deste templo. A noite caiu sobre a floresta e nunca mais se levantou.',
    'A cólera de Ikari prende todos nós aqui. Enquanto ela não dormir, ninguém sai.',
    'Dizem que uma escada branca desce do céu quando a floresta fica em paz: as quatro lanternas acesas, a cólera silenciada e cada flor tingida pelo que você cortou.',
    'Para acender uma lanterna, reze diante dela. Segure C: você se ajoelha e a vida volta ao corpo. Mas a oração faz barulho para as sombras.',
    'Descanse nos santuários de pedra (祠). Só lá o Altar das Almas responde, e é lá que você acorda se cair.',
    'Comece pela estante atrás de mim. E quando se perder, abra o seu diário (J).',
  ];
  const ph = phase();
  if (ph.done) return ['Você voltou? O portão lá em cima ainda espera.', 'Do outro lado, a noite é outra. Vá quando quiser.'];
  if (ph.open) return ['O céu se abriu. A escada branca desceu sobre o campo de flores, ao sul da clareira.', 'Suba, andarilho. E não olhe para baixo por muito tempo.'];
  const out = [];
  if (!prog.frag[0]) out.push('Na estante atrás de mim, um pergaminho de cordão vermelho fala de um último verso. Comece por ele.');
  else if (!prog.frag[1]) out.push('Um pedaço do verso desceu ao poço velho, a oeste, além do rio. Atravesse pela ponte vermelha.');
  else if (!prog.frag[2]) out.push('O último pedaço está com uma sombra que foge, entre a clareira e a colina a leste. Ela some quando você chega perto… a não ser que você chegue rápido demais.');
  else if (!prog.ikari) out.push('O verso está inteiro. Diga-o à pedra no campo de flores, a leste da clareira. Ikari vai acordar.');
  const apag = LANTERNS.filter((_, i) => !prog.lanterns[i]).map((l) => l.name);
  if (apag.length) out.push(`${apag.length === 1 ? 'Resta uma lanterna apagada' : `Restam ${apag.length} lanternas apagadas`}: ${apag.join(', ')}.`);
  if (!ph.red) out.push(`As flores ainda não sangraram o bastante. (${prog.kills} de ${FLOWERS_FULL_RED} sombras)`);
  out.push(['Rezar não é fraqueza. É só a única hora em que você para de fugir.', 'No altar, as almas que você junta viram técnica. Aparar, avançar, sacar com tudo.', 'As sombras não entram aqui. Fique o quanto quiser.'][prog.monge % 3]);
  return out;
}
export function updateMonk(t) {
  ghostMat.uniforms.uTime.value = t;
  g.rotation.y = Math.atan2(player.pos.x - where.x, player.pos.z - where.z) * 0.15;   // vira de leve para quem chega
  g.position.y = PH + Math.sin(t * 1.1) * 0.02;
}
