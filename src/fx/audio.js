// Som sintetizado (sem arquivos): o sino de templo, usado quando uma lanterna acende e quando a escada desce.
let ctx = null;
export function bell(freq = 196, dur = 5, vol = 0.22) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime, out = ctx.createGain();
    out.gain.value = vol; out.connect(ctx.destination);
    // parciais inarmônicos de um sino de bronze, cada um decaindo no seu tempo
    [[1, 1, 1], [2.76, 0.55, 0.6], [5.4, 0.3, 0.35], [8.93, 0.18, 0.2], [0.5, 0.4, 1.3]].forEach(([k, a, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * k;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur * d + 0.1);
    });
  } catch { /* sem áudio: segue em silêncio */ }
}
