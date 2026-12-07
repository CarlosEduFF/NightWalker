import * as THREE from 'three';
import { rand } from '../core/math.js';
import { canvasTex } from '../core/textures.js';
import { scene } from '../core/renderer.js';

// Texturas de fumaça/olhos e partículas compartilhadas.
export const smokeTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
export const eyeTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#ff3a2a'); gr.addColorStop(0.45, 'rgba(255,20,10,.35)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });

// Olho das sombras: fenda afiada com pupila vertical e um halo fraco. makeEye(lado) inclina cada um (cenho franzido).
export const evilEyeTex = canvasTex(128, 128, (g, w) => {
  const c = w / 2;
  const halo = g.createRadialGradient(c, c, 0, c, c, c); halo.addColorStop(0, 'rgba(255,30,15,.55)'); halo.addColorStop(0.45, 'rgba(255,10,5,.16)'); halo.addColorStop(1, 'rgba(255,0,0,0)');
  g.fillStyle = halo; g.fillRect(0, 0, w, w);
  const iris = g.createRadialGradient(c, c + 5, 2, c, c + 5, 50); iris.addColorStop(0, '#ffb09a'); iris.addColorStop(0.35, '#ff3a22'); iris.addColorStop(1, '#a00000');
  g.fillStyle = iris;
  g.beginPath(); g.moveTo(8, c); g.quadraticCurveTo(c, c - 12, 120, c - 6); g.quadraticCurveTo(c + 8, c + 36, 8, c); g.fill();
  g.fillStyle = '#000'; g.beginPath(); g.ellipse(c, c + 4, 4.5, 17, 0, 0, Math.PI * 2); g.fill();
});
export function makeEye(side, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: evilEyeTex, color: new THREE.Color(4, 0.3, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, rotation: side * 0.42 }));
  if (side < 0) { sp.material.map = evilEyeTexL; }
  sp.scale.set(size, size, 1); sp.renderOrder = 3; return sp;
}
const evilEyeTexL = canvasTex(128, 128, (g, w) => { g.translate(w, 0); g.scale(-1, 1); g.drawImage(evilEyeTex.image, 0, 0); });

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
