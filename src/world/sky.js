import * as THREE from 'three';
import { LOW } from '../core/params.js';
import { canvasTex } from '../core/textures.js';
import { FOG, scene } from '../core/renderer.js';

// Céu: gradiente que termina na cor da névoa no horizonte
// uLift (0..1): céu acima das nuvens, quando o andarilho sobe a escada branca
export const skyDome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color('#2a2c30') }, hor: { value: FOG }, uLift: { value: 0 } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform float uLift; varying vec3 vP;
    void main(){ float t = smoothstep(-0.05, 0.55, vP.y);
      vec3 c = mix(hor, top, t);
      c = mix(c, mix(vec3(0.62, 0.63, 0.66), vec3(0.16, 0.17, 0.2), smoothstep(-0.25, 0.6, vP.y)), uLift);   // acima das nuvens
      gl_FragColor = vec4(c, 1.); }`,
}));
scene.add(skyDome);

// Lua grande e brilhante (alimenta o bloom)
export const moonDir = new THREE.Vector3(-0.35, 0.42, -1).normalize();
export const moon = new THREE.Sprite(new THREE.SpriteMaterial({
  map: canvasTex(256, 256, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.36, '#f4f4f0'); gr.addColorStop(0.4, 'rgba(240,240,235,0.55)');
    gr.addColorStop(0.6, 'rgba(220,220,220,0.12)'); gr.addColorStop(1, 'rgba(200,200,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.globalAlpha = 0.07; g.fillStyle = '#555';
    for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(w / 2 + (Math.random() - .5) * 70, w / 2 + (Math.random() - .5) * 70, 6 + Math.random() * 18, 0, 7); g.fill(); }
  }), fog: false, depthWrite: false, transparent: true,
}));
moon.scale.set(110, 110, 1);
scene.add(moon);

// Luz
export const hemi = new THREE.HemisphereLight('#aab0ba', '#3a3a3c', 1.7);
scene.add(hemi);
// luz suave vinda do lado da câmera: mantém o personagem legível
export const fill = new THREE.DirectionalLight('#d0d4dc', 0.9);
scene.add(fill, fill.target);
export const moonLight = new THREE.DirectionalLight('#dfe4ee', 3.2);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048);
Object.assign(moonLight.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 160 });
moonLight.shadow.bias = -0.0004;
moonLight.shadow.normalBias = 0.04;
scene.add(moonLight, moonLight.target);
