import * as THREE from 'three';
import { RIVER, STAIR, TOMB } from '../config.js';
import { LOW } from '../core/params.js';
import { fbm, hash2, smooth } from '../core/math.js';
import { scene } from '../core/renderer.js';
import { heightAt, riverDist } from './terrain.js';
import { grassUniforms } from './grass.js';

// ---------------------------------------------------------------- lírios-aranha vermelhos (higanbana)
export const flowers = (() => {
  const V = THREE.Vector3, TAU = Math.PI * 2, H = 0.42;
  const pos = [], col = [], uvs = [], idx = [];
  const STEM = [0.06, 0.08, 0.05], PET = [0.72, 0.02, 0.04], STA = [0.85, 0.05, 0.07];
  // fita fina ao longo de pontos; a largura fica perpendicular à tangente e a `nrm`
  const strip = (pts, wFn, nrm, c) => {
    const base = pos.length / 3;
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1);
      const T = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      const side = new V().crossVectors(T, nrm).normalize().multiplyScalar(wFn(t) / 2);
      for (const sg of [-1, 1]) { pos.push(p.x + side.x * sg, p.y + side.y * sg, p.z + side.z * sg); col.push(...c); uvs.push(0, p.y / H); }
    });
    for (let i = 0; i < pts.length - 1; i++) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  };
  for (const a of [0, Math.PI / 2]) strip([new V(0, 0, 0), new V(0.005, H * 0.5, 0), new V(0, H, 0)], () => 0.006, new V(Math.cos(a), 0, Math.sin(a)), STEM);
  const top = new V(0, H, 0);
  for (let f = 0; f < 5; f++) {
    const a = f / 5 * TAU + 0.4;
    const axis = new V(Math.cos(a) * 0.85, 0.5, Math.sin(a) * 0.85).normalize();
    const c = top.clone().addScaledVector(axis, 0.014);
    const u = new V().crossVectors(axis, new V(0, 1, 0)).normalize(), w = new V().crossVectors(axis, u);
    for (let k = 0; k < 6; k++) {                       // pétalas estreitas e enroladas para trás
      const b = k / 6 * TAU, rad = u.clone().multiplyScalar(Math.cos(b)).addScaledVector(w, Math.sin(b));
      const pts = [];
      for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push(c.clone().addScaledVector(axis, 0.024 * t - 0.03 * t * t).addScaledVector(rad, 0.006 + 0.03 * t)); }
      strip(pts, (t) => 0.0065 * (1 - t * 0.55), axis, PET);
    }
    for (let k = 0; k < 5; k++) {                       // estames longos curvados para cima
      const b = k / 5 * TAU + 0.3, rad = u.clone().multiplyScalar(Math.cos(b)).addScaledVector(w, Math.sin(b));
      const pts = [];
      for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push(c.clone().addScaledVector(axis, 0.055 * t).addScaledVector(rad, 0.022 * t).add(new V(0, 0.028 * t * t, 0))); }
      strip(pts, () => 0.0016, u, STA);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75, emissive: '#000000' });
  // uBloom: 0 = flores em preto e branco (pétalas brancas, caule escuro) · 1 = lírios vermelhos
  const bloomU = { value: 0 }, EMISSIVE_RED = new THREE.Color('#2a0000');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, grassUniforms);
    sh.uniforms.uBloom = bloomU;
    sh.fragmentShader = 'uniform float uBloom;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float L = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 pb = vec3(mix(L * 0.8, 0.86, smoothstep(0.1, 0.2, L)));   // pétalas viram branco, caule continua escuro
      diffuseColor.rgb = mix(pb, diffuseColor.rgb, uBloom);`);
    sh.vertexShader = 'uniform float uTime; uniform vec3 uPlayer;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vec4 wp = instanceMatrix * vec4(transformed, 1.0);
      vec3 base = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float h = uv.y;
      float w = sin(uTime * 1.5 + base.x * 0.4 + base.z * 0.3) * 0.6 + sin(uTime * 2.7 + base.z * 0.8) * 0.3;
      wp.x += w * 0.05 * h * h; wp.z += w * 0.03 * h * h;
      vec2 d = base.xz - uPlayer.xz; float push = smoothstep(0.9, 0.1, length(d));
      wp.xz += normalize(d + 0.0001) * push * 0.3 * h; wp.y -= push * 0.12 * h;
      vec4 mvPosition = modelViewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const N = LOW ? 900 : 2400, R = LOW ? 30 : 42, SP = 0.5;
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.count = 0;
  scene.add(mesh);
  const center = new THREE.Vector2(1e9, 1e9), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  return {
    // avermelha aos poucos até o alvo (0..1), conforme as sombras morrem
    bloom(target, dt) {
      if (this.started) bloomU.value += (target - bloomU.value) * Math.min(1, dt * 0.8);
      else { bloomU.value = target; this.started = true; }      // ao abrir o jogo, já começa na cor certa
      mat.emissive.copy(EMISSIVE_RED).multiplyScalar(bloomU.value);
    },
    update(px, pz) {
      if (Math.hypot(px - center.x, pz - center.y) < R * 0.3) return;
      center.set(px, pz);
      let n = 0;
      const i0 = Math.floor((px - R) / SP), i1 = Math.ceil((px + R) / SP), j0 = Math.floor((pz - R) / SP), j1 = Math.ceil((pz + R) / SP);
      for (let i = i0; i <= i1 && n < N; i++) for (let j = j0; j <= j1 && n < N; j++) {
        const x = i * SP + (hash2(i, j) - 0.5) * SP, z = j * SP + (hash2(j + 7, i) - 0.5) * SP;
        if ((x - px) ** 2 + (z - pz) ** 2 > R * R) continue;
        // manchas de flores (mais densas perto da clareira inicial)
        const d = fbm(x * 0.045 + 100, z * 0.045 - 50) + 0.3 * smooth(22, 6, Math.hypot(x, z)) + 0.45 * smooth(16, 4, Math.hypot(x - TOMB.x, z - TOMB.z))
          + 0.4 * smooth(14, 4, Math.hypot(x - STAIR.x, z - STAIR.z));                        // campo ao pé da escada
        if (d < 0.5 || hash2(i * 3 + 1, j * 5 + 2) > smooth(0.5, 0.7, d) * 0.85) continue;
        if (riverDist(x, z) < RIVER.half + 0.8) continue;                  // nada dentro d'água
        const sc = 0.75 + hash2(i, j * 3) * 0.55;
        q.setFromEuler(new THREE.Euler((hash2(i, j + 3) - 0.5) * 0.25, hash2(i + 9, j) * 6.28, (hash2(i + 2, j) - 0.5) * 0.25));
        s.set(sc, sc * (0.85 + hash2(j, i + 4) * 0.4), sc);
        m4.compose(new THREE.Vector3(x, heightAt(x, z) - 0.02, z), q, s);
        mesh.setMatrixAt(n++, m4);
      }
      mesh.count = n;
      window.__dbg = Object.assign(window.__dbg || {}, { flores: n });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
})();
