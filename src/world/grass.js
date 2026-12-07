import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { fbm, rand, smooth } from '../core/math.js';
import { mergeGeoms } from '../core/geometry.js';
import { scene } from '../core/renderer.js';
import { heightAt, riverDist } from './terrain.js';
import { RIVER } from '../config.js';

// ---------------------------------------------------------------- grama (segue o jogador, balança com o vento, abre passagem)
export const grassUniforms = { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3() } };
export const GRASS_R = LOW ? 28 : 40, GRASS_N = LOW ? 18000 : 42000;
export const grass = (() => {
  const blades = [];
  for (let b = 0; b < 6; b++) {
    const h = 0.35 + rand() * 0.45, w = 0.035 + rand() * 0.02, ox = (rand() - .5) * 0.35, oz = (rand() - .5) * 0.35, a = rand() * Math.PI, lean = (rand() - .5) * 0.25;
    const pos = [], uv = [], idx = [];
    const segs = 4;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, ww = w * (1 - t) * 0.5;
      const bend = lean * t * t * h;
      for (const s of [-1, 1]) {
        const lx = s * ww;
        pos.push(ox + Math.cos(a) * lx + Math.sin(a) * bend, t * h, oz + Math.sin(a) * lx - Math.cos(a) * bend);
        uv.push((s + 1) / 2, t);
      }
    }
    for (let i = 0; i < segs; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    blades.push(g);
  }
  const geo = mergeGeoms(blades);
  // normais "para cima" deixam a grama com iluminação macia
  const nr = geo.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#8a8f86', roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, grassUniforms);
    sh.vertexShader = 'uniform float uTime; uniform vec3 uPlayer; varying float vH;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = instanceMatrix * vec4(transformed, 1.0);
      vec3 base = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float h = uv.y; vH = h;
      float gust = sin(uTime * 0.6 + base.x * 0.05) * 0.5 + 0.5;
      float w = sin(uTime * 1.8 + base.x * 0.35 + base.z * 0.27) * 0.6 + sin(uTime * 3.3 + base.x * 0.9 - base.z * 0.4) * 0.25;
      wp.x += w * (0.06 + 0.12 * gust) * h * h;
      wp.z += w * 0.05 * h * h;
      vec2 d = base.xz - uPlayer.xz; float dist = length(d);
      float push = smoothstep(1.1, 0.15, dist);
      wp.xz += normalize(d + 0.0001) * push * 0.35 * h;
      wp.y -= push * 0.25 * h;
      vec4 mvPosition = modelViewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.5, 1.25, vH);');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, GRASS_N);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const center = new THREE.Vector2(1e9, 1e9);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const offs = Array.from({ length: GRASS_N }, () => { const r = Math.sqrt(rand()) * GRASS_R, a = rand() * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, rand() * Math.PI * 2, 0.6 + rand() * 0.8]; });
  return {
    update(px, pz) {
      if (Math.hypot(px - center.x, pz - center.y) < GRASS_R * 0.3) return;
      center.set(Math.round(px / 4) * 4, Math.round(pz / 4) * 4);
      offs.forEach(([ox, oz, ry, sc], i) => {
        const x = center.x + ox, z = center.y + oz;
        // menos grama perto dos troncos e na trilha
        const dens = fbm(x * 0.07, z * 0.07);
        const k = dens < 0.2 || riverDist(x, z) < RIVER.half + 1 ? 0 : sc * smooth(0.2, 0.42, dens);
        q.setFromAxisAngle(up, ry); s.set(k, k * (0.8 + dens * 0.6), k);
        m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.02, z), q, s);
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
})();
