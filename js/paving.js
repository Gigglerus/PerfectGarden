// Verlegemuster für Pflaster, Platten, Dielen: Standardformate, Verbände, Steine erzeugen, Stückzahl
import { shade, rng } from './materials.js';
import * as G from './geometry.js';

/** Materialmuster, die aus einzelnen Steinen/Platten bestehen */
export const LAYABLE = ['paving', 'slabs', 'wood', 'grid', 'clinker', 'cobble'];
export const isLayable = m => !!m && LAYABLE.includes(m.pattern);

export const BONDS = {
  stack: 'Kreuzfuge (Reihenverband)',
  running: 'Läuferverband (versetzt)',
  herring90: 'Fischgrätverband 90°',
  herring45: 'Fischgrätverband 45°',
  basket: 'Blockverband / Parkett',
  wild: 'Wilder Verband (freie Längen)',
  roman: 'Römischer Verband (Mehrformat)',
};

// Gängige Standardmaße: [Bezeichnung, Länge cm, Breite cm, Dicke cm]
export const FORMATS = {
  'Betonpflaster': [
    ['Rechteckpflaster 20 × 10', 20, 10, 8], ['Rechteckpflaster 20 × 10 (Gehweg)', 20, 10, 6], ['Quadratpflaster 20 × 20', 20, 20, 8],
    ['Rechteckpflaster 30 × 20', 30, 20, 8], ['Rechteckpflaster 24 × 16', 24, 16, 8], ['Rechteckpflaster 21 × 14', 21, 14, 8],
    ['Quadratpflaster 16 × 16', 16, 16, 8], ['Quadratpflaster 14 × 14', 14, 14, 8], ['Verbundpflaster (Doppel-T) ≈ 20 × 16,5', 20, 16.5, 8],
    ['Großformat 40 × 20', 40, 20, 8], ['Großformat 60 × 30', 60, 30, 10],
  ],
  'Naturstein & Klinker': [
    ['Mosaikpflaster 4/6', 5, 5, 6], ['Kleinpflaster 8/10', 9, 9, 9], ['Kleinpflaster 9/11', 10, 10, 10],
    ['Großpflaster 15/17', 16, 16, 16], ['Großpflaster 16/18', 17, 17, 17], ['Pflasterklinker 20 × 10', 20, 10, 5.2],
    ['Pflasterklinker 24 × 11,8', 24, 11.8, 7.1], ['Pflasterklinker 21 × 10', 21, 10, 5.2],
  ],
  'Terrassenplatten': [
    ['30 × 30', 30, 30, 4], ['40 × 40', 40, 40, 4], ['50 × 50', 50, 50, 5], ['60 × 30', 60, 30, 4], ['60 × 40', 60, 40, 4],
    ['60 × 60', 60, 60, 4], ['80 × 40', 80, 40, 4], ['80 × 80', 80, 80, 4], ['90 × 45', 90, 45, 3], ['100 × 50', 100, 50, 4],
    ['Feinsteinzeug 60 × 60 × 2', 60, 60, 2], ['Feinsteinzeug 90 × 45 × 2', 90, 45, 2], ['Feinsteinzeug 120 × 40 × 2', 120, 40, 2],
    ['Feinsteinzeug 120 × 60 × 2', 120, 60, 2], ['Waschbeton 40 × 40 × 4', 40, 40, 4],
  ],
  'Terrassendielen': [
    ['WPC 14,5 × 400', 400, 14.5, 2.5], ['WPC 14,5 × 300', 300, 14.5, 2.5], ['Lärche/Douglasie 14,5 × 400', 400, 14.5, 2.8],
    ['Lärche/Douglasie 14,5 × 300', 300, 14.5, 2.8], ['Bangkirai 14,5 × 305', 305, 14.5, 2.5], ['Kiefer KDI 12 × 400', 400, 12, 2.8],
  ],
  'Rasen- & Ökopflaster': [
    ['Rasengitterstein 60 × 40', 60, 40, 8], ['Rasengitterstein 60 × 40 (befahrbar 10 cm)', 60, 40, 10],
    ['Rasenfugenpflaster 24 × 16', 24, 16, 8], ['Rasenfugenpflaster 20 × 20', 20, 20, 8],
  ],
};

/** Standard-Verlegemuster je Materialtextur */
export function layDefault(m) {
  const p = m?.pattern;
  const base = { bond: 'running', w: 20, h: 10, joint: 4, angle: 0, offset: 0.5, origin: 0, vary: 0.12, color2: '', mix: 0, jointColor: '', formats: '' };
  if (p === 'slabs') return { ...base, bond: 'stack', w: 60, h: 60, joint: 5, vary: 0.05 };
  if (p === 'wood') return { ...base, bond: 'wild', w: 400, h: 14.5, joint: 7, vary: 0.1, formats: '100, 200, 300, 400' };
  if (p === 'grid') return { ...base, bond: 'stack', w: 60, h: 40, joint: 6, vary: 0.04, jointColor: '#6f9f45' };
  if (p === 'cobble') return { ...base, bond: 'running', w: 10, h: 10, joint: 10, vary: 0.35 };
  if (p === 'clinker') return { ...base, bond: 'herring45', w: 20, h: 10, joint: 3, vary: 0.2 };
  return base;
}

/** Wirksames Verlegemuster einer Form: Form > Material > Standard */
export function layOf(s, m) {
  if (!isLayable(m)) return null;
  return { ...layDefault(m), ...(m.lay || {}), ...(s?.lay || {}) };
}

/** Formate der Mehrformat-/Wildverbände als [[L, B], …] in cm */
export function parseFormats(lay) {
  const out = [];
  for (const part of String(lay.formats || '').split(/[,;\n]+/)) {
    const m = part.trim().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(?:[x×*]\s*(\d+(?:\.\d+)?))?$/i);
    if (m) out.push([+m[1], m[2] ? +m[2] : null]);
  }
  return out;
}

// Ganzzahliges Verhältnis für den Läufer-Versatz (½, ⅓, ¼ …)
const frac = o => { for (let n = 1; n <= 8; n++) { const k = Math.round(o * n); if (Math.abs(o * n - k) < 0.02) return [k, n]; } return [Math.round(o * 8), 8]; };

function hash3(a, b, c) {
  let h = 2166136261 ^ (a * 73856093) ^ (b * 19349663) ^ (c * 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Mehrformat-Modul: M×M Raster­einheiten mit Steinen der erlaubten Formate füllen */
function romanModule(lay) {
  const fm = parseFormats(lay).filter(f => f[1]);
  const all = fm.length ? fm : [[60, 40], [40, 40], [40, 20], [20, 20]];
  const gcd = (a, b) => (b < 0.5 ? a : gcd(b, a % b));
  let u = all.reduce((g, [a, b]) => gcd(gcd(g, Math.round(a)), Math.round(b)), Math.round(all[0][0]));
  u = Math.max(u, 1);
  const sizes = [];
  for (const [a, b] of all) { const p = [Math.round(a / u), Math.round(b / u)]; sizes.push(p); if (p[0] !== p[1]) sizes.push([p[1], p[0]]); }
  const M = Math.max(6, Math.min(16, Math.max(...sizes.flat()) * 3));
  const R = rng(1234567 + M * 31 + sizes.length);
  const used = Array.from({ length: M }, () => new Array(M).fill(false));
  const stones = [];
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    if (used[y][x]) continue;
    const order = sizes.map(s => [s, R() * (1 + s[0] * s[1] * 0.35)]).sort((a, b) => b[1] - a[1]).map(a => a[0]);
    let pick = [1, 1];
    for (const [w, h] of order) {
      if (x + w > M || y + h > M) continue;
      let ok = true;
      for (let yy = y; yy < y + h && ok; yy++) for (let xx = x; xx < x + w; xx++) if (used[yy][xx]) { ok = false; break; }
      if (ok) { pick = [w, h]; break; }
    }
    for (let yy = y; yy < y + pick[1]; yy++) for (let xx = x; xx < x + pick[0]; xx++) used[yy][xx] = true;
    stones.push([x, y, pick[0], pick[1]]);
  }
  return { u, M, stones };
}

/**
 * Gitter (Translationen v1, v2) und Motiv (Steine je Gitterpunkt) eines Verbands in Metern.
 * Steine = [x, y, w, h] im lokalen System (x = Verlegerichtung), inklusive halber Fuge Abstand.
 */
function lattice(lay) {
  const j = Math.max(0, +lay.joint || 0) / 1000;
  const L = Math.max(0.01, (+lay.w || 20) / 100), S = Math.max(0.01, (+lay.h || 10) / 100);
  const A = L + j, B = S + j;
  const st = (x, y, w, h) => [x + j / 2, y + j / 2, w - j, h - j];
  switch (lay.bond) {
    case 'stack': return { v1: [A, 0], v2: [0, B], motif: [st(0, 0, A, B)] };
    case 'herring90': case 'herring45': {
      const a = Math.max(A, B), b = Math.min(A, B);
      return { v1: [b, b], v2: [a, -a], motif: [st(0, 0, a, b), st(0, b, b, a)] };
    }
    case 'basket': {
      const a = Math.max(A, B), b = Math.min(A, B), k = Math.max(1, Math.round(a / b)), Q = Math.max(a, k * b);
      const motif = [];
      for (let i = 0; i < k; i++) motif.push(st(0, i * b, a, b), st(Q + i * b, 0, b, a));
      return { v1: [2 * Q, 0], v2: [Q, Q], motif };
    }
    case 'roman': {
      const { u, M, stones } = romanModule(lay);
      const U = u / 100 + j, W = M * U;
      return { v1: [W, 0], v2: [Math.round(M / 2) * U, W], motif: stones.map(([x, y, w, h]) => st(x * U, y * U, w * U, h * U)) };
    }
    default: { // Läuferverband
      const [k, n] = frac(Math.min(0.95, Math.max(0, +lay.offset || 0)));
      return { v1: [A, 0], v2: [(k / n) * A, B], motif: [st(0, 0, A, B)] };
    }
  }
}

/** Stück je m² (Mittelwert) */
export function piecesPerM2(lay) {
  if (lay.bond === 'wild') {
    const j = (+lay.joint || 0) / 1000, B = (+lay.h || 10) / 100 + j;
    const lens = wildLengths(lay);
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    return 1 / (avg * B);
  }
  const { v1, v2, motif } = lattice(lay);
  return motif.length / Math.abs(v1[0] * v2[1] - v1[1] * v2[0]);
}

/** Anzahl je Format (für Mehrformat), Anteil je m² */
export function formatMix(lay) {
  if (lay.bond !== 'roman') return null;
  const { u, M, stones } = romanModule(lay);
  const j = (+lay.joint || 0) / 1000, area = (M * (u / 100 + j)) ** 2;
  const by = {};
  for (const [, , w, h] of stones) { const k = `${Math.max(w, h) * u} × ${Math.min(w, h) * u}`; by[k] = (by[k] || 0) + 1; }
  return Object.entries(by).map(([k, n]) => ({ fmt: k, perM2: n / area })).sort((a, b) => b.perM2 - a.perM2);
}

function wildLengths(lay) {
  const l = parseFormats(lay).map(f => f[0] / 100).filter(x => x > 0);
  const L = (+lay.w || 100) / 100;
  return l.length ? l : [L, L * 0.75, L * 0.5];
}

/**
 * Steine für eine Fläche erzeugen.
 * box = lokale Begrenzung (im Verlegesystem, m). Liefert { stones: [[x,y,w,h,bucket]], count } oder null wenn zu viele.
 */
export function layStones(lay, box, max = 30000) {
  const out = [];
  const bucket = (a, b, c) => {
    let k = Math.floor(hash3(a, b, c) * 7);
    if (lay.color2 && hash3(c + 7, a, b) * 100 < (+lay.mix || 0)) k += 7;
    return k;
  };
  const [x0, y0, x1, y1] = box;
  if (lay.bond === 'wild') {
    const j = (+lay.joint || 0) / 1000, B = (+lay.h || 10) / 100 + j;
    const lens = wildLengths(lay).map(l => l + j);
    const r0 = Math.floor(y0 / B) - 1, r1 = Math.ceil(y1 / B) + 1;
    if ((r1 - r0) * ((x1 - x0) / Math.min(...lens) + 4) > max) return null;
    for (let r = r0; r <= r1; r++) {
      // nach rechts ab 0, nach links ab 0 – unabhängig vom Ausschnitt, damit sich nichts verschiebt
      const R = rng((r * 2654435761) >>> 0 || 1), Rl = rng(((r + 99991) * 2246822519) >>> 0 || 3);
      let x = -hash3(r, 3, 5) * lens[0], i = 0;
      while (x < x1) { const l = lens[Math.floor(R() * lens.length)]; if (x + l > x0) out.push([x + j / 2, r * B + j / 2, l - j, B - j, bucket(r, i, 1)]); x += l; i++; }
      x = -hash3(r, 3, 5) * lens[0]; i = -1;
      while (x > x0) { const l = lens[Math.floor(Rl() * lens.length)]; x -= l; if (x < x1) out.push([x + j / 2, r * B + j / 2, l - j, B - j, bucket(r, i, 1)]); i--; }
    }
    return { stones: out, count: out.length };
  }
  const { v1, v2, motif } = lattice(lay);
  // Gitterindizes, die den Ausschnitt abdecken
  const det = v1[0] * v2[1] - v1[1] * v2[0];
  const inv = (x, y) => [(x * v2[1] - y * v2[0]) / det, (v1[0] * y - v1[1] * x) / det];
  let ext = 0;
  for (const [x, y, w, h] of motif) ext = Math.max(ext, Math.hypot(x + w, y + h), Math.hypot(x, y));
  const cs = [[x0 - ext, y0 - ext], [x1 + ext, y0 - ext], [x0 - ext, y1 + ext], [x1 + ext, y1 + ext]].map(([x, y]) => inv(x, y));
  const i0 = Math.floor(Math.min(...cs.map(c => c[0]))) - 1, i1 = Math.ceil(Math.max(...cs.map(c => c[0]))) + 1;
  const k0 = Math.floor(Math.min(...cs.map(c => c[1]))) - 1, k1 = Math.ceil(Math.max(...cs.map(c => c[1]))) + 1;
  const est = (i1 - i0 + 1) * (k1 - k0 + 1) * motif.length;
  if (est > max * 4) return null;
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const ox = i * v1[0] + k * v2[0], oy = i * v1[1] + k * v2[1];
    motif.forEach(([x, y, w, h], q) => {
      const X = ox + x, Y = oy + y;
      if (X > x1 || Y > y1 || X + w < x0 || Y + h < y0) return;
      out.push([X, Y, w, h, bucket(i, k, q)]);
    });
    if (out.length > max) return null;
  }
  return { stones: out, count: out.length };
}

/** Winkel des Verlegesystems in Grad (Bildschirm, gegen den Uhrzeigersinn) */
export const layAngle = lay => (+lay.angle || 0) + (lay.bond === 'herring45' ? 45 : 0);

/** Ursprung und Achsen des Verlegesystems für eine Form (Welt, y nach unten) */
export function layFrame(s, lay) {
  const pts = s.type === 'poly' ? s.points : null;
  const o = pts?.length ? pts[Math.min(Math.max(0, lay.origin | 0), pts.length - 1)] : s.type === 'circle' ? { x: s.cx - s.r, y: s.cy - s.r } : { x: 0, y: 0 };
  const a = (layAngle(lay) * Math.PI) / 180;
  return { o, ux: { x: Math.cos(a), y: -Math.sin(a) }, uy: { x: Math.sin(a), y: Math.cos(a) }, deg: -layAngle(lay) };
}

const r4 = v => Math.round(v * 10000) / 10000;

/**
 * SVG der Steine für eine Fläche mit Umriss poly (Welt). present = Präsentationsmodus.
 * pxPerM = Zoom – sind die Steine zu klein, wird nur flächig gefüllt.
 */
export function layedSVG({ s, lay, poly, color, clipId, pxPerM, present, opacity = 1 }) {
  const jc = lay.jointColor || shade(color, -0.45);
  const minStone = Math.min(+lay.w || 20, +lay.h || 10) / 100 * pxPerM;
  const d = G.lineD(poly, true);
  const clip = `<clipPath id="${clipId}"><path d="${d}"/></clipPath>`;
  const base = `<path d="${d}" fill="${present ? jc : shade(color, 0.25)}" stroke="none"/>`;
  if (minStone < 2.2) return { clip, body: `<path d="${d}" fill="${color}" stroke="none"/>`, count: 0 };
  const F = layFrame(s, lay);
  // Umriss ins lokale Verlegesystem
  const loc = poly.map(p => { const dx = p.x - F.o.x, dy = p.y - F.o.y; return [dx * F.ux.x + dy * F.ux.y, dx * F.uy.x + dy * F.uy.y]; });
  const box = [Math.min(...loc.map(q => q[0])), Math.min(...loc.map(q => q[1])), Math.max(...loc.map(q => q[0])), Math.max(...loc.map(q => q[1]))];
  const res = layStones(lay, box);
  if (!res) return { clip, body: `<path d="${d}" fill="${color}" stroke="none"/>`, count: 0 };
  const vary = Math.max(0, Math.min(1, +lay.vary || 0));
  const fills = [];
  for (let k = 0; k < 14; k++) {
    const c = k < 7 ? color : lay.color2 || color;
    fills.push(shade(c, ((k % 7) - 3) / 3 * vary * 0.28));
  }
  const paths = fills.map(() => []);
  for (const [x, y, w, h, b] of res.stones) paths[b].push(`M${r4(x)} ${r4(y)}h${r4(w)}v${r4(h)}h${r4(-w)}z`);
  const tf = `matrix(${r4(F.ux.x)} ${r4(F.ux.y)} ${r4(F.uy.x)} ${r4(F.uy.y)} ${r4(F.o.x)} ${r4(F.o.y)})`;
  const edge = present && minStone > 10 ? ` stroke="${shade(color, -0.3)}" stroke-opacity="0.35" stroke-width="0.004"` : '';
  const body = base + `<g transform="${tf}"${present ? '' : ' opacity="0.85"'}>` + paths.map((p, k) => (p.length ? `<path d="${p.join('')}" fill="${fills[k]}"${edge}/>` : '')).join('') + '</g>';
  return { clip, body, count: res.count, opacity };
}

/** Beschreibung eines Musters in einer Zeile */
export function laySummary(lay) {
  const f = lay.bond === 'roman' ? 'Mehrformat' : lay.bond === 'wild' ? `Breite ${G.fmt(+lay.h, 1)} cm, freie Längen` : `${G.fmt(+lay.w, 1)} × ${G.fmt(+lay.h, 1)} cm`;
  return `${BONDS[lay.bond] || lay.bond} · ${f} · Fuge ${G.fmt(+lay.joint || 0, 0)} mm${+lay.angle ? ` · ${G.fmt(+lay.angle, 1)}°` : ''}`;
}
