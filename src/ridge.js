// Grate als 2D-Linie: dieselbe Idee wie im Gebirge, für Kanten, Masken und Silhouetten.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Höhen 0..1 an n+1 Stellen: ein paar Hauptgipfel, dazwischen Zacken
export function ridgeHeights(seed, n = 48) {
  const r = rng(seed);
  const peaks = Array.from({ length: 3 + Math.floor(r() * 3) }, () => ({ x: r(), h: 0.55 + r() * 0.45, w: 0.08 + r() * 0.14 }));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    let h = 0.18;
    for (const p of peaks) {
      const d = Math.abs(x - p.x) / p.w;
      h = Math.max(h, p.h * Math.max(0, 1 - d * d * 0.7) ** 1.4 + 0.12);
    }
    h += (r() - 0.5) * 0.11 * (0.4 + h);
    out.push(Math.min(1, Math.max(0, h)));
  }
  return out;
}

// SVG-Pfad in einem viewBox w x h, Grat oben, Fläche unten
export function ridgePath(seed, w = 1200, h = 200, n = 48, flip = false) {
  const hs = ridgeHeights(seed, n);
  const pts = hs.map((v, i) => [ (i / n) * w, flip ? v * h : h - v * h ]);
  const base = flip ? 0 : h;
  return `M0 ${base} L${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')} L${w} ${base} Z`;
}
