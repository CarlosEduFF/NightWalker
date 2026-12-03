import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { params } from '../core/params.js';
import { camera, renderer, scene } from '../core/renderer.js';

// ---------------------------------------------------------------- pós-processamento: P&B
export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
export const bw = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRed: { value: 0 }, uHurt: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uRed; uniform float uHurt; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      l = smoothstep(0.0, 0.93, l);                        // contraste
      l = pow(l, 0.92);
      vec3 col = vec3(l);
      float red = clamp((c.r - max(c.g, c.b)) * 4.0, 0.0, 1.0) * uRed;
      col = mix(col, vec3(min(1.0, l * 2.4 + 0.05), l * 0.18, l * 0.2), red);
      float v = smoothstep(0.92, 0.3, length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 0.85));
      col *= mix(0.5, 1.0, v);
      col = mix(col, vec3(0.55, 0.0, 0.02), uHurt * (1.0 - v * 0.7) * 0.75);   // dano: borda vermelha                            // vinheta
      col += (h(vUv * uRes + fract(uTime) * 91.7) - 0.5) * 0.06;   // grão de filme
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(bw);
bw.uniforms.uRed.value = params.has('bw') ? 0 : 1;   // vermelho ligado por padrão (R alterna)
