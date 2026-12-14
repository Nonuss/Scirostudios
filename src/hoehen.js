// Höhen des Gebirges, einmal je Bergnummer auf dem Prozessor gerechnet (doppelte Genauigkeit).
// Die Grafikkarte bekommt fertige Höhen und Normalen und muss pro Bild fast nichts mehr tun.

// 2D-Simplex-Rauschen (Ashima Arts, MIT), gleiche Rechnung wie die frühere Shader-Fassung
const C0 = 0.211324865405187, C1 = 0.366025403784439, C2 = -0.577350269189626, C3 = 0.024390243902439;
const mod289 = (x) => x - Math.floor(x / 289) * 289;
const permute = (x) => mod289((x * 34 + 1) * x);
const fract = (x) => x - Math.floor(x);

export function snoise(vx, vy) {
  const s = (vx + vy) * C1;
  let ix = Math.floor(vx + s), iy = Math.floor(vy + s);
  const t = (ix + iy) * C0;
  const x0x = vx - ix + t, x0y = vy - iy + t;
  const i1x = x0x > x0y ? 1 : 0, i1y = 1 - i1x;
  const x1x = x0x + C0 - i1x, x1y = x0y + C0 - i1y;
  const x2x = x0x + C2, x2y = x0y + C2;
  ix = mod289(ix); iy = mod289(iy);
  const p0 = permute(permute(iy) + ix);
  const p1 = permute(permute(iy + i1y) + ix + i1x);
  const p2 = permute(permute(iy + 1) + ix + 1);
  let m0 = Math.max(0.5 - (x0x * x0x + x0y * x0y), 0);
  let m1 = Math.max(0.5 - (x1x * x1x + x1y * x1y), 0);
  let m2 = Math.max(0.5 - (x2x * x2x + x2y * x2y), 0);
  m0 *= m0; m0 *= m0; m1 *= m1; m1 *= m1; m2 *= m2; m2 *= m2;
  const g = (p, m, ax, ay) => {
    const x = 2 * fract(p * C3) - 1;
    const h = Math.abs(x) - 0.5;
    const a0 = x - Math.floor(x + 0.5);
    return m * (1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h)) * (a0 * ax + h * ay);
  };
  return 130 * (g(p0, m0, x0x, x0y) + g(p1, m1, x1x, x1y) + g(p2, m2, x2x, x2y));
}

// Kleiner Versatz je Bergnummer statt seed*17: große Zahlen machten die Grate fleckig
function versatz(seed) {
  const a = fract(Math.sin(seed * 12.9898) * 43758.5453);
  const b = fract(Math.sin(seed * 78.233) * 12543.1234);
  return [a * 140 - 70, b * 140 - 70];
}

// Grate wie in den Kalkalpen: gefaltetes Rauschen, Gewicht folgt dem letzten Grat
function ridged(px, py, oktaven) {
  let sum = 0, amp = 0.55, freq = 1, w = 1;
  for (let i = 0; i < oktaven; i++) {
    let n = 1 - Math.abs(snoise(px * freq, py * freq));
    n *= n;
    sum += n * amp * w;
    w = Math.min(1, Math.max(0, n * 1.6));
    const nx = 0.8 * px + 0.6 * py, ny = -0.6 * px + 0.8 * py; // Drehung wie im Shader (mat2 spaltenweise)
    px = nx; py = ny;
    freq *= 2.03; amp *= 0.5;
  }
  return sum;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function hoehe(x, z, seed, oktaven, off = versatz(seed)) {
  const [ox, oy] = off;
  // leichte Verwirbelung, damit Grate nicht im Raster laufen
  let qx = x * 0.0105 + ox, qy = z * 0.0105 + oy;
  const wx = snoise(qx * 0.6 + 3.1, qy * 0.6 + 3.1), wy = snoise(qx * 0.6 - 7.7, qy * 0.6 - 7.7);
  qx += wx * 0.22; qy += wy * 0.22;
  const r = ridged(qx, qy, oktaven);
  const big = snoise(x * 0.0048 + ox * 0.37, z * 0.0048 + oy * 0.37) * 0.5 + 0.5;
  // Hülle: vorne Tal, nach hinten immer höhere Ketten
  const far = smooth(4, -165, z);
  const amp = 2.5 + (50 - 2.5) * Math.pow(far, 1.15);
  const side = 1 - 0.42 * Math.exp(-(x * x) / (2 * 34 * 34)) * smooth(-160, -30, z);
  // ein Massiv seitlich im Mittelgrund, Seite wechselt mit der Nummer
  const sx = seed % 2 < 1 ? -1 : 1;
  const mx = x - sx * 62, mz = z + 62;
  const massif = Math.exp(-(mx * mx + mz * mz) / (2 * 30 * 30));
  const h = (r * 0.8 + big * 0.4) * (amp * side + massif * 26);
  const floorHills = (snoise(x * 0.03 + ox, z * 0.03 + oy) * 0.5 + 0.5) * 1.4;
  return h + floorHills - 1;
}

// Ganzes Raster: Höhen und Normalen. Die Normale kommt aus zwei Nachbarpunkten im Abstand e,
// feiner als das Raster: so bleibt der Fels zwischen den Rasterpunkten kantig.
export function raster(pos, anzahl, seed, oktaven, hOut, nOut, e = 0.55) {
  const off = versatz(seed);
  for (let i = 0; i < anzahl; i++) {
    const x = pos[i * 3], z = pos[i * 3 + 2];
    const h = hoehe(x, z, seed, oktaven, off);
    const hx = hoehe(x + e, z, seed, oktaven, off);
    const hz = hoehe(x, z + e, seed, oktaven, off);
    hOut[i] = h;
    const nx = h - hx, nz = h - hz, len = Math.hypot(nx, e, nz);
    nOut[i * 3] = nx / len; nOut[i * 3 + 1] = e / len; nOut[i * 3 + 2] = nz / len;
  }
}

// Feine Körnung für Fels und Schneegrenze, hängt nur vom Ort ab: einmal beim Start
export function koernung(pos, n, out) {
  for (let i = 0; i < n; i++) out[i] = snoise(pos[i * 3] * 0.22, pos[i * 3 + 2] * 0.22) * 0.5;
}
