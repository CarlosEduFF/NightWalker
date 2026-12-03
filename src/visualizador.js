// Visualizador do personagem (andarilho.glb): girar, sacar a espada, testar a caminhada.
// Abra em `npm run dev` → http://localhost:5173/visualizador.html
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../assets/models/andarilho.glb?url';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a2a2e');
scene.fog = new THREE.Fog('#2a2a2e', 4, 12);
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 100);
camera.position.set(1.6, 1.4, 3.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.0, 0);
controls.enableDamping = true;
controls.update();

scene.add(new THREE.HemisphereLight('#c8ccd8', '#202018', 1.2));
const key = new THREE.DirectionalLight('#ffffff', 2.4);
key.position.set(2, 4, 3); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2.5, bottom: -0.5 });
scene.add(key);
const rim = new THREE.DirectionalLight('#ff6060', 1.5);
rim.position.set(-2, 2, -3); scene.add(rim);

const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: '#232326', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

let model = null, bones = {}, rest = {};
function show(buffer) {
  new GLTFLoader().parse(buffer, '', (g) => {
    if (model) scene.remove(model);
    model = g.scene; bones = {}; rest = {};
    model.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      if (o.name) { bones[o.name] = o; rest[o.name] = o.rotation.clone(); }
      if (o.name === 'MaoPunho_R') o.visible = false;
    });
    if (bones.Espada) rest.EspadaPos = bones.Espada.position.clone();
    scene.add(model);
  }, (e) => alert('Erro ao ler o modelo: ' + e.message));
}
fetch(modelUrl).then((r) => r.arrayBuffer()).then(show);

addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) f.arrayBuffer().then(show); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const $ = (id) => document.getElementById(id);
let drawT = 0;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta(), t = clock.elapsedTime;
  if (model && $('spin').checked) model.rotation.y += dt * 0.4;
  // Sacar: desliza a Espada (tsuba + cabo + lâmina) para fora da saya.
  drawT = THREE.MathUtils.clamp(drawT + ($('draw').checked ? dt : -dt) * 1.5, 0, 1);
  if (bones.Espada) bones.Espada.position.z = rest.EspadaPos.z + drawT * 0.72;
  // Caminhada simples girando os ossos (mostra que a hakama acompanha as pernas).
  const w = $('walk').checked ? 1 : 0, s = Math.sin(t * 5) * w;
  const set = (n, x) => { if (bones[n]) bones[n].rotation.x = rest[n].x + x; };
  set('UpperLeg_L', s * 0.5); set('UpperLeg_R', -s * 0.5);
  set('Shin_L', Math.max(0, -s) * 0.7); set('Shin_R', Math.max(0, s) * 0.7);
  set('UpperArm_R', s * 0.35);
  if (bones.Hips) bones.Hips.position.y = 0.92 + Math.abs(Math.cos(t * 5)) * 0.02 * w;
  controls.update();
  renderer.render(scene, camera);
});
