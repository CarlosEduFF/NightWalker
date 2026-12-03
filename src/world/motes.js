import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';
import { heightAt } from './terrain.js';

// ---------------------------------------------------------------- partículas de luz flutuando
export const motes = (() => {
  const N = LOW ? 250 : 500, R = 26;
  const pos = new Float32Array(N * 3), seeds = [];
  for (let i = 0; i < N; i++) seeds.push([(rand() - .5) * 2 * R, rand() * 6 + 0.3, (rand() - .5) * 2 * R, rand() * 10, 0.2 + rand() * 0.5]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffffff',
    map: canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }),
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  return {
    update(t, px, pz) {
      for (let i = 0; i < N; i++) {
        const [sx, sy, sz, ph, sp] = seeds[i];
        let x = sx + Math.sin(t * sp * 0.3 + ph) * 1.5, z = sz + Math.cos(t * sp * 0.25 + ph) * 1.5;
        x = ((x - px) % (2 * R) + 3 * R) % (2 * R) - R + px;   // envolve em volta do jogador
        z = ((z - pz) % (2 * R) + 3 * R) % (2 * R) - R + pz;
        pos[i * 3] = x; pos[i * 3 + 1] = heightAt(x, z) + sy + Math.sin(t * sp + ph) * 0.4; pos[i * 3 + 2] = z;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.65 + Math.sin(t * 2) * 0.1;
    },
  };
})();
