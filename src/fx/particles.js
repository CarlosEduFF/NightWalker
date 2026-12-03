import * as THREE from 'three';
import { rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';

// Texturas de fumaça/olhos e partículas compartilhadas.
export const smokeTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
export const eyeTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#ff3a2a'); gr.addColorStop(0.45, 'rgba(255,20,10,.35)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });

// Partículas de explosão (fumaça preta + faíscas vermelhas), compartilhadas
export function particlePool(N, mat) {
  const pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  const P = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), life: 0 }));
  let next = 0;
  return {
    emit(at, n, speed, up, life) {
      for (let i = 0; i < n; i++) {
        const q = P[next]; next = (next + 1) % N;
        q.p.copy(at).add(new THREE.Vector3((rand() - .5) * 0.5, (rand() - .2) * 1.2, (rand() - .5) * 0.5));
        q.v.set((rand() - .5), rand() * up, (rand() - .5)).normalize().multiplyScalar(speed * (0.3 + rand()));
        q.life = life * (0.6 + rand() * 0.6);
      }
    },
    update(dt, drag, lift) {
      for (let i = 0; i < N; i++) {
        const q = P[i];
        if (q.life > 0) { q.life -= dt; q.v.multiplyScalar(Math.exp(-drag * dt)); q.v.y += lift * dt; q.p.addScaledVector(q.v, dt); }
        else q.p.y = -999;
        pos[i * 3] = q.p.x; pos[i * 3 + 1] = q.p.y; pos[i * 3 + 2] = q.p.z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
export const smokeBurst = particlePool(500, new THREE.PointsMaterial({ map: smokeTex, color: '#050505', size: 0.55, transparent: true, opacity: 0.75, depthWrite: false }));
export const sparks = particlePool(200, new THREE.PointsMaterial({ map: smokeTex, color: new THREE.Color(3, 0.15, 0.1), size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
