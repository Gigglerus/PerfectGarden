// Treppen: Rechteck (4 Punkte) mit Laufrichtung, Stufen, Auftritt und Steigung.
// s.stair = { up: Index der oberen Kante (0–3), tread: Auftritt cm, rise: Steigung cm, steps: Stufenzahl oder null (automatisch) }
import * as G from './geometry.js';

export const STAIR_DEFAULT = { up: 2, tread: 32, rise: 16, steps: null };
export const STAIR_CALC = { len: 'Stufenlänge (Stufen × Breite)', area: 'Belag Tritt + Setzstufe (m²)', vol: 'Betonvolumen massiv', count: 'Anzahl Stufen' };

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const mid = (a, b) => lerp(a, b, 0.5);

/** Kenngrößen einer Treppe oder null */
export function stairInfo(s) {
  if (!s?.stair || s.type !== 'poly' || s.points.length !== 4) return null;
  const st = { ...STAIR_DEFAULT, ...s.stair };
  const p = s.points, up = ((st.up | 0) % 4 + 4) % 4, lo = (up + 2) % 4;
  // untere Kante p[lo]→p[lo+1], obere Kante p[up]→p[up+1]; p[lo] liegt gegenüber von p[up+1]
  const b0 = p[lo], b1 = p[(lo + 1) % 4], t0 = p[(up + 1) % 4], t1 = p[up];
  const run = G.dist(mid(b0, b1), mid(t0, t1));
  const width = (G.dist(b0, b1) + G.dist(t0, t1)) / 2;
  const tread = Math.max(5, +st.tread || 30) / 100;
  const n = Math.max(1, st.steps > 0 ? Math.round(st.steps) : Math.round(run / tread) || 1);
  const rise = Math.max(1, +st.rise || 16) / 100;
  const lines = [];
  for (let k = 1; k < n; k++) lines.push([lerp(b0, t0, k / n), lerp(b1, t1, k / n)]);
  const realTread = run / n;
  return {
    n, run, width, tread: realTread, rise, height: n * rise, lines, up,
    bottom: [b0, b1], top: [t0, t1],
    start: lerp(mid(b0, b1), mid(t0, t1), 0.5 / n), end: lerp(mid(b0, b1), mid(t0, t1), 1 - 0.25 / n),
    pace: 2 * rise * 100 + realTread * 100, // Schrittmaß 2 s + a (cm), ideal 59–65
  };
}

/** Stufenlinien, Lauflinie und Pfeil (Weltkoordinaten) */
export function stairSVG(s, stroke, present) {
  const I = stairInfo(s);
  if (!I) return '';
  const ln = (a, b) => `M${a.x} ${a.y}L${b.x} ${b.y}`;
  const steps = I.lines.map(([a, b]) => ln(a, b)).join('');
  const dx = I.end.x - I.start.x, dy = I.end.y - I.start.y, L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const ah = Math.min(I.width * 0.22, Math.max(0.12, I.run * 0.12)), aw = ah * 0.55;
  const tip = I.end, base = { x: tip.x - ux * ah, y: tip.y - uy * ah };
  const head = `M${tip.x} ${tip.y}L${base.x + nx * aw} ${base.y + ny * aw}L${base.x - nx * aw} ${base.y - ny * aw}Z`;
  const r = Math.min(0.07, I.width * 0.06);
  const col = present ? stroke : '#24311f';
  return `<path d="${steps}" fill="none" stroke="${stroke}" stroke-width="${present ? 1.1 : 1}" vector-effect="non-scaling-stroke"/>`
    + `<path d="${ln(I.start, base)}" fill="none" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`
    + `<circle cx="${I.start.x}" cy="${I.start.y}" r="${r}" fill="#fff" stroke="${col}" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`
    + `<path d="${head}" fill="${col}"/>`;
}
