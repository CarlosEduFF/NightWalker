import { V3 } from '../core/math.js';

// Estado compartilhado do jogo: andarilho, vida, efeitos, teclas.
export const WALK = 1.6, RUN = 4.8 * 7, KAMAE_WALK = 1.2, KAMAE_FAST = 2.3;
export const player = { pos: new V3(0, 0, 0), yaw: Math.PI, vel: 0, phase: 0, airW: 0 };

export const HURT = { v: 0 }, FX = { hitStop: 0, shake: 0, kills: 0 };
export const GAME = { hp: 100, dead: false, deadT: 0, lastHurt: -99, slow: 1, time: 0 };

export const keys = {};
// objeto interativo mais próximo (pergaminho, lápide), atualizado a cada quadro
export const INTERACT = { current: null };
