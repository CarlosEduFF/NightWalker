// Posições do mundo e constantes de jogo.
export const TEMPLE = { x: -13.5, z: -128 }, TOMB = { x: 78, z: 34 };   // templo ao fim da trilha (norte), lápide a leste

// rio que corta o oeste do mapa de norte a sul; a ponte fica em BRIDGE.z
export const riverX = (z) => -42 + 9 * Math.sin(z * 0.017) + 4 * Math.sin(z * 0.045 + 1.3);
export const RIVER = { half: 4.2, bank: 6.8, depth: 2.4, level: 1.05 };   // água funda até `half`; margens até `bank`
export const BRIDGE = { z: 12, half: 8.2, width: 1.35 };

// bambuzal-labirinto (além do rio), poço velho com a caverna, escada branca (o fim da fase)
export const MAZE = { x: -95, z: -20, cells: 7, cell: 5 };
export const WELL = { x: -85, z: 62 };
export const STAIR = { x: 8, z: 40, dx: 0, dz: 1, steps: 210, rise: 0.32, run: 0.42, half: 1.7 };

// as quatro lanternas apagadas: acendem com a oração; cada uma chama sombras de um tipo
export const LANTERNS = [
  { name: 'Lanterna do Cemitério', x: 68, z: 43, kinds: ['sombra', 'rastejante'] },
  { name: 'Lanterna da Ponte', x: -47, z: 17, kinds: ['sombra', 'arqueira'] },
  { name: 'Lanterna do Bambuzal', x: MAZE.x, z: MAZE.z, kinds: ['sombra', 'espelho'] },
  { name: 'Lanterna da Colina', x: 62, z: -72, kinds: ['sombra', 'rastejante', 'arqueira'] },
];
// santuários (祠): descansar, salvar, usar o Altar das Almas e renascer
export const SHRINES = [
  { name: 'Santuário da Clareira', x: -5, z: -5 },
  { name: 'Santuário do Templo', x: -3, z: -117 },
  { name: 'Santuário do Cemitério', x: 89, z: 27 },
  { name: 'Santuário da Margem', x: -47, z: 3 },
];
// Capítulo II: o mar invertido (逆さの海), muito acima do mundo. H: distância entre a superfície e o fundo
export const OCEAN = { x: 0, z: 0, y: 900, H: 34, R: 80 };
export const THIEF_HOME = { x: 36, z: -34 };           // a sombra que foge com o último fragmento
export const FLOWERS_FULL_RED = 60;                     // sombras mortas para os lírios ficarem totalmente vermelhos
export const VERSE = ['A cólera', 'me dominou', 'até o fim....'];   // o verso da lápide, rasgado em três
