import * as THREE from 'three';
import { LANTERNS, MAZE } from '../config.js';
import { DEV } from '../core/params.js';
import { scene } from '../core/renderer.js';
import { heightAt } from '../world/terrain.js';
import { WORLD, player } from '../game/state.js';
import { prog } from '../game/souls.js';
import { mazePath } from './bamboo.js';

// ---------------------------------------------------------------- rastro dev (?dev)
// Pontos no chão do andarilho até cada lanterna e um facho sobre ela, visíveis através de tudo.
// Vermelho: apagada · branco: acesa. No bambuzal o rastro segue a entrada e os corredores.
const STEP = 0.8, MAX = 600, BEAM = 60;
const OFF = new THREE.Color(3, 0.25, 0.15), ON = new THREE.Color(1.6, 1.6, 1.6);
const look = { transparent: true, depthTest: false, depthWrite: false, fog: false };

const trails = LANTERNS.map((L) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
  const dots = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, ...look }));
  const base = heightAt(L.x, L.z);
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(L.x, base, L.z), new THREE.Vector3(L.x, base + BEAM, L.z)]), new THREE.LineBasicMaterial(look));
  dots.frustumCulled = false; dots.renderOrder = beam.renderOrder = 10;
  scene.add(dots, beam);
  return { L, dots, beam };
});

export function updateDevTrail() {
  trails.forEach(({ L, dots, beam }, i) => {
    dots.visible = beam.visible = DEV.on && !WORLD.cave && !WORLD.ocean;
    if (!dots.visible) return;
    const color = prog.lanterns[i] ? ON : OFF;
    dots.material.color.copy(color); beam.material.color.copy(color);
    const { x, z } = player.pos;
    const path = L.x === MAZE.x && L.z === MAZE.z ? mazePath(x, z) : [[x, z], [L.x, L.z]];
    const pos = dots.geometry.attributes.position;
    let n = 0;
    for (let k = 1; k < path.length; k++) {
      const [ax, az] = path[k - 1], [bx, bz] = path[k], steps = Math.ceil(Math.hypot(bx - ax, bz - az) / STEP);
      for (let s = 1; s <= steps && n < MAX; s++) {
        const px = ax + (bx - ax) * s / steps, pz = az + (bz - az) * s / steps;
        pos.setXYZ(n++, px, heightAt(px, pz) + 0.25, pz);
      }
    }
    dots.geometry.setDrawRange(0, n); pos.needsUpdate = true;
  });
}
