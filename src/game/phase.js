import { FLOWERS_FULL_RED, LANTERNS, VERSE } from '../config.js';
import { prog, saveProg } from './souls.js';

// ---------------------------------------------------------------- Fase 1: objetivos
// A escada branca desce quando as quatro lanternas estão acesas, Ikari foi silenciado e o campo está todo vermelho.
export function phase() {
  const lit = prog.lanterns.filter(Boolean).length, frags = prog.frag.filter(Boolean).length;
  const red = prog.kills >= FLOWERS_FULL_RED;
  return { lit, frags, red, ikari: prog.ikari, open: lit === LANTERNS.length && prog.ikari && red, done: prog.fim };
}
// o verso como o andarilho o conhece até agora: «A cólera … até o fim....»
export const knownVerse = () => VERSE.map((p, i) => (prog.frag[i] ? p : '…')).join(' ');

export function gainFragment(i) {
  if (prog.frag[i]) return false;
  prog.frag[i] = true; saveProg();
  return true;
}
