import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LOW } from './params.js';

// ---------------------------------------------------------------- renderer / cena
export const renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.55;
document.body.appendChild(renderer.domElement);

export const FOG = new THREE.Color('#7c8086');
export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(FOG, 0.03);
export const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
// reflexos suaves (aço da lâmina, laca da máscara)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
