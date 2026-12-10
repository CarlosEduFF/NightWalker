import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import modelUrl from '../../assets/models/andarilho.glb?url';
import { scene } from '../core/renderer.js';

// ---------------------------------------------------------------- personagem

export let hero = null, LEFT_REST = null;
export const B = {}, REST = {};
new GLTFLoader().load(modelUrl, (g) => {
  hero = g.scene;
  hero.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    if (o.isSkinnedMesh) o.frustumCulled = false;   // a esfera de corte vem da pose de descanso; com os ossos mexendo, cortaria errado
    if (o.name) { B[o.name] = o; REST[o.name] = { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() }; }
  });
  if (B.MaoPunho_R) B.MaoPunho_R.visible = false;
  scene.add(hero);
  hero.updateMatrixWorld(true);
  // onde a mão esquerda descansa no cabo, relativo à katana (mantida por IK enquanto anda)
  LEFT_REST = B.Katana.matrixWorld.clone().invert().multiply(B.Hand_L.matrixWorld);
  document.getElementById('load').style.opacity = 0;
  setTimeout(() => document.getElementById('load').remove(), 1300);
}, undefined, (e) => { document.getElementById('load').textContent = 'Erro ao carregar o personagem: ' + e.message; });
