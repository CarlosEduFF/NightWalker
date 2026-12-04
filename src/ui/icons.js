// ---------------------------------------------------------------- ícones (traço de pincel, SVG em linha)
// Traço na cor do texto; o que é `.ac` sai em vermelho e `.ch` é preenchido (contas do terço, brilho).
const svg = (body) => `<svg class="ic" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const beads = (cx, cy, r, n, rb, skip = -1) => Array.from({ length: n }, (_, i) => {
  if (i === skip) return '';
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return `<circle class="ch" cx="${(cx + Math.cos(a) * r).toFixed(1)}" cy="${(cy + Math.sin(a) * r).toFixed(1)}" r="${rb}"/>`;
}).join('');

export const ICON = {
  // vida: coração em traço de pincel, com o vermelho do cachecol por dentro
  vida: svg(`<path d="M24 41C12 32 5 25 5 16.5 5 11 9 7 14 7c4 0 7.5 2.5 10 6 2.5-3.5 6-6 10-6 5 0 9 4 9 9.5C43 25 36 32 24 41z" />
    <path class="ch ac" d="M24 33c-7-5.5-11-10-11-15 0-2.8 2-5 4.6-5 2.6 0 4.6 1.8 6.4 4.6 1.8-2.8 3.8-4.6 6.4-4.6 2.6 0 4.6 2.2 4.6 5 0 5-4 9.5-11 15z" opacity=".9" />`),
  // oração: lanterna de papel acesa
  reza: svg(`<path d="M19 9h10M19 39h10M24 5v4" /><ellipse cx="24" cy="24" rx="11" ry="14" />
    <path d="M24 10v28M17 12c-2 7-2 17 0 24M31 12c2 7 2 17 0 24" opacity=".5" /><circle class="ch ac" cx="24" cy="25" r="3.2" />`),
  // terço · recarga: contas em roda com uma seta
  rec: svg(`${beads(24, 24, 16, 12, 2.6, 3)}<path class="ac" d="M40 19a16 16 0 0 1-3 16" stroke-width="2.8" /><path class="ac" d="M42 29l-5 6-6-2" stroke-width="2.8" />`),
  // terço · resistência: escudo com a cruz de contas
  res: svg(`<path d="M24 5l15 6v11c0 10-7 17-15 21C16 39 9 32 9 22V11z" />
    <circle class="ch ac" cx="24" cy="15" r="2" /><circle class="ch ac" cx="24" cy="21" r="2" /><circle class="ch ac" cx="24" cy="27" r="2" /><circle class="ch ac" cx="18" cy="21" r="2" /><circle class="ch ac" cx="30" cy="21" r="2" />`),
  // aparar: duas lâminas que se cruzam com faísca
  aparar: svg(`<path d="M8 40L34 10l5-2-2 5L11 43" /><path d="M40 40L14 10 9 8l2 5 26 30" opacity=".6" />
    <path class="ac" d="M24 19v-6M30 24h6M18 24h-6M24 29v4" />`),
  // avanço: o vulto disparando, rastro de fumaça
  avanco: svg(`<path class="ac" d="M24 14l12 10-12 10" /><path d="M30 14l12 10-12 10" opacity=".5" /><path d="M6 18h12M4 24h16M6 30h12" />`),
  // saque carregado: a katana saindo da bainha com o arco do corte
  iai: svg(`<path class="ac" d="M6 34c8-20 26-26 38-22" opacity=".9" /><path d="M10 40L36 14" /><path d="M8 38l4 4M13 37l-2-2" /><path d="M36 14l6-4" />`),
  // itens
  terco: svg(`${beads(24, 19, 14, 14, 2.2)}<path d="M24 32v6" /><path class="ac" d="M21 38h6M24 38v6" />`),
  verso: svg(`<path d="M12 10h24v28H12z" /><path d="M9 8h4v4M39 8h-4v4M9 40h4v-4M39 40h-4v-4" /><path d="M17 17h14M17 22h14M17 27h8" opacity=".6" /><path class="ac" d="M31 34l-4-4" />`),
  // trancado / desconhecido
  tranca: svg(`<rect x="12" y="21" width="24" height="18" rx="2" /><path d="M17 21v-5a7 7 0 0 1 14 0v5" /><circle class="ch" cx="24" cy="30" r="2" />`),
};
