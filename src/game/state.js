import { V3 } from '../core/math.js';

// Estado compartilhado do jogo: andarilho, vida, efeitos, teclas.
export const WALK = 1.6, KAMAE_WALK = 1.2, KAMAE_FAST = 2.3;   // a corrida e o trote dependem do atributo Velocidade (game/souls.js)
export const player = { pos: new V3(0, 0, 0), yaw: Math.PI, vel: 0, phase: 0, airW: 0, crouch: false, crouchK: 0, trot: false };

export const HURT = { v: 0, slowT: 0 }, FX = { hitStop: 0, shake: 0, kills: 0, slowmo: 0 };
export const GAME = { hp: 100, dead: false, deadT: 0, lastHurt: -99, slow: 1, time: 0 };

export const keys = {};
// objeto interativo mais próximo (pergaminho, lápide), atualizado a cada quadro; openAltar: pedido de um santuário
export const INTERACT = { current: null, openAltar: false };
// Escudo de Bênção (terço, segunda mão): a lógica e o visual ficam em player/rosary.js; o dano é absorvido em game/health.js
export const SHIELD = { owned: false, charged: true, active: false, hits: 0, charge: 0, flash: 0, broke: 0 };
// oração (tecla C, segurar): ajoelha, cura e acende as lanternas (player/prayer.js)
export const PRAYER = { active: false, k: 0, t: 0 };
// abertura do jogo (ui/intro.js): lie = deitado (0..1), kneel = de joelhos (0..1)
export const INTRO = { on: false, t: 0, fase: '', lie: 0, kneel: 0 };
// onde o andarilho está: caverna, labirinto (0..1), céu (0..1), santuário próximo (índice ou -1)
export const WORLD = { cave: false, maze: 0, sky: 0, shrine: -1, ocean: false, roll: 0 };   // ocean: Capítulo II · roll: giro da câmera ao virar o mar
// ondas das lanternas: as sombras nascem perto de `center` (só os tipos em `kinds`);
// a cada onda nova `wave` aumenta e cada tipo de inimigo traz para perto os que estão longe
export const SPAWN = { center: null, kinds: null, wave: 0 };
export const spawnsHere = (kind) => !!SPAWN.center && (!SPAWN.kinds || SPAWN.kinds.includes(kind));
// técnicas do Altar (árvore em player/skills.js)
export const SKILL = {
  unlocked: { avanco: false, aparar: false, combo3: false, corrida: false, rasteiro: false, fincar: false, mergulho: false, iai: false, chicote: false, contas: false, circulo: false },
  dashT: 0, dashCool: 0, inv: 0, parryFlash: 0,
  mouseHeld: false, mouseMoved: 0, holdT: 0, iaiCharge: 0,
  sweep: null,   // golpe em área do saque carregado: { origin, dir, r, fire }
};
