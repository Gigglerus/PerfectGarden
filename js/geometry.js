// Geometrie-Hilfsfunktionen. Weltkoordinaten in Metern, y zeigt nach unten (Bildschirm),
// angezeigt wird y jedoch nach oben (wie im CAD): Anzeige-Y = -y.

export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const r6 = v => Math.round(v * 1e6) / 1e6;
export const rp = p => ({ x: r6(p.x), y: r6(p.y) });

export function signedArea(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
export const polygonArea = pts => Math.abs(signedArea(pts));

export function pathLength(pts, closed) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) L += dist(pts[pts.length - 1], pts[0]);
  return L;
}

export function centroid(pts) {
  const A = signedArea(pts);
  if (Math.abs(A) < 1e-9) {
    const b = bbox(pts);
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  }
  let cx = 0, cy = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const f = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}

export function closestOnSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const q = { x: a.x + dx * t, y: a.y + dy * t };
  return { pt: q, t, d: dist(p, q) };
}

export function pointInPolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// Ramer-Douglas-Peucker
export function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let md = 0, mi = -1;
    for (let i = s + 1; i < e; i++) {
      const d = closestOnSeg(pts[i], pts[s], pts[e]).d;
      if (d > md) { md = d; mi = i; }
    }
    if (md > eps && mi > 0) { keep[mi] = 1; stack.push([s, mi], [mi, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function bbox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export const rectCorners = (a, c) => [
  { x: a.x, y: a.y }, { x: c.x, y: a.y }, { x: c.x, y: c.y }, { x: a.x, y: c.y },
];

export function circlePts(cx, cy, r, n = 64) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

export function lineD(pts, closed) {
  return pts.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join('') + (closed ? 'Z' : '');
}

function catmull(pts, closed) {
  const n = pts.length;
  const get = i => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const segs = [];
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    segs.push([
      p1,
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ]);
  }
  return segs;
}

export function smoothD(pts, closed) {
  if (pts.length < 3) return lineD(pts, closed);
  const segs = catmull(pts, closed);
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (const [, c1, c2, p2] of segs) d += ` C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p2.x} ${p2.y}`;
  return d + (closed ? 'Z' : '');
}

export function flattenSmooth(pts, closed, steps = 10) {
  if (pts.length < 3) return pts.slice();
  const out = [];
  for (const [p1, c1, c2, p2] of catmull(pts, closed)) {
    for (let k = 0; k < steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push({
        x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
        y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y,
      });
    }
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

// ---------- Formen ----------

export function outline(s) {
  if (s.type === 'poly') return s.smooth ? flattenSmooth(s.points, s.closed) : s.points;
  if (s.type === 'circle') return circlePts(s.cx, s.cy, s.r, 72);
  if (s.type === 'dim') return [s.a, s.b];
  return [];
}

export const isClosed = s => s.type === 'circle' || (s.type === 'poly' && s.closed);

export function shapeArea(s) {
  if (s.type === 'circle') return Math.PI * s.r * s.r;
  if (s.type === 'poly' && s.closed && s.points.length >= 3) return polygonArea(outline(s));
  return 0;
}

export function shapeLength(s) {
  if (s.type === 'circle') return 2 * Math.PI * s.r;
  if (s.type === 'dim') return dist(s.a, s.b);
  if (s.type === 'poly') return pathLength(outline(s), s.closed);
  return 0;
}

export function shapeBBox(s) {
  if (s.type === 'circle') return { minX: s.cx - s.r, minY: s.cy - s.r, maxX: s.cx + s.r, maxY: s.cy + s.r };
  return bbox(outline(s));
}

export function shapeCenter(s) {
  if (s.type === 'circle') return { x: s.cx, y: s.cy };
  if (isClosed(s)) return centroid(outline(s));
  const b = shapeBBox(s);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

export function translateShape(s, dx, dy) {
  if (s.type === 'poly') s.points = s.points.map(p => rp({ x: p.x + dx, y: p.y + dy }));
  else if (s.type === 'circle') { s.cx = r6(s.cx + dx); s.cy = r6(s.cy + dy); }
  else if (s.type === 'dim') { s.a = rp({ x: s.a.x + dx, y: s.a.y + dy }); s.b = rp({ x: s.b.x + dx, y: s.b.y + dy }); }
}

// deg: gegen den Uhrzeigersinn in Anzeige-Koordinaten
export function rotateShape(s, deg, c = shapeCenter(s)) {
  const a = (-deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const rot = p => rp({ x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin, y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos });
  if (s.type === 'poly') s.points = s.points.map(rot);
  else if (s.type === 'circle') { const q = rot({ x: s.cx, y: s.cy }); s.cx = q.x; s.cy = q.y; }
  else if (s.type === 'dim') { s.a = rot(s.a); s.b = rot(s.b); }
}

// Winkel einer Strecke in Grad (Anzeige: 0° = Osten, gegen Uhrzeigersinn)
export function angleDeg(a, b) {
  let d = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
  d = (d + 360) % 360;
  return d > 359.95 || Math.abs(d) < 0.05 ? 0 : d;
}

// Kantenlänge setzen: nachfolgende Punkte werden mitverschoben (CAD-typisch)
export function setEdgeLength(s, i, L) {
  const pts = s.points, n = pts.length, j = (i + 1) % n;
  const a = pts[i], b = pts[j];
  const cur = dist(a, b);
  const ux = cur > 1e-9 ? (b.x - a.x) / cur : 1, uy = cur > 1e-9 ? (b.y - a.y) / cur : 0;
  moveFrom(s, j, { x: a.x + ux * L, y: a.y + uy * L });
}

export function setEdgeAngle(s, i, deg) {
  const pts = s.points, n = pts.length, j = (i + 1) % n;
  const a = pts[i], L = dist(a, pts[j]);
  const r = (deg * Math.PI) / 180;
  moveFrom(s, j, { x: a.x + Math.cos(r) * L, y: a.y - Math.sin(r) * L });
}

// Offene Linie: alle folgenden Punkte verschieben.
// Geschlossene Fläche: Punkte bis zur nächsten gegenläufig-parallelen Kante verschieben
// (Rechteck bleibt Rechteck); gibt es keine, nur den Endpunkt der Kante.
function moveFrom(s, j, target) {
  const pts = s.points, n = pts.length;
  const i = (j - 1 + n) % n;
  const dx = target.x - pts[j].x, dy = target.y - pts[j].y;
  let set = [];
  if (!s.closed) for (let k = j; k < n; k++) set.push(k);
  else {
    const ei = { x: pts[j].x - pts[i].x, y: pts[j].y - pts[i].y };
    const li = Math.hypot(ei.x, ei.y) || 1;
    let found = false;
    for (let k = j; k !== i; k = (k + 1) % n) {
      set.push(k);
      const nk = (k + 1) % n;
      if (nk === i) break;
      const ek = { x: pts[nk].x - pts[k].x, y: pts[nk].y - pts[k].y };
      const lk = Math.hypot(ek.x, ek.y) || 1;
      if ((ei.x * ek.x + ei.y * ek.y) / (li * lk) < -0.999) { found = true; break; }
    }
    if (!found) set = [j];
  }
  for (const k of set) pts[k] = rp({ x: pts[k].x + dx, y: pts[k].y + dy });
}

export function rectSize(s) {
  const p = s.points;
  return { w: dist(p[0], p[1]), h: dist(p[1], p[2]) };
}

export function setRectSize(s, w, h) {
  const p = s.points;
  const { w: w0, h: h0 } = rectSize(s);
  const u = w0 > 1e-9 ? { x: (p[1].x - p[0].x) / w0, y: (p[1].y - p[0].y) / w0 } : { x: 1, y: 0 };
  const v = h0 > 1e-9 ? { x: (p[2].x - p[1].x) / h0, y: (p[2].y - p[1].y) / h0 } : { x: 0, y: 1 };
  const o = p[0];
  s.points = [
    rp(o),
    rp({ x: o.x + u.x * w, y: o.y + u.y * w }),
    rp({ x: o.x + u.x * w + v.x * h, y: o.y + u.y * w + v.y * h }),
    rp({ x: o.x + v.x * h, y: o.y + v.y * h }),
  ];
}

// Rechteck-Ecke ziehen, gegenüberliegende Ecke bleibt fest
export function moveRectCorner(s, i, c) {
  const p = s.points;
  const o = p[(i + 2) % 4];
  const e = dist(p[0], p[1]);
  const u = e > 1e-9 ? { x: (p[1].x - p[0].x) / e, y: (p[1].y - p[0].y) / e } : { x: 1, y: 0 };
  const v = { x: -u.y, y: u.x };
  const d = { x: c.x - o.x, y: c.y - o.y };
  const du = d.x * u.x + d.y * u.y, dv = d.x * v.x + d.y * v.y;
  const alongU = { x: o.x + u.x * du, y: o.y + u.y * du };
  const alongV = { x: o.x + v.x * dv, y: o.y + v.y * dv };
  const n1 = p[(i + 1) % 4];
  const n1u = Math.abs((n1.x - o.x) * u.x + (n1.y - o.y) * u.y) > Math.abs((n1.x - o.x) * v.x + (n1.y - o.y) * v.y);
  p[i] = rp(c);
  p[(i + 1) % 4] = rp(n1u ? alongU : alongV);
  p[(i + 3) % 4] = rp(n1u ? alongV : alongU);
}

const nfCache = {};
export function fmt(v, d = 2) {
  if (v == null || !isFinite(v)) return '–';
  const f = (nfCache[d] ||= new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return f.format(v);
}

// Zahl mit Komma oder Punkt, optional Einheit (m, cm, mm)
export function parseNum(str) {
  if (str == null) return NaN;
  let t = String(str).trim().toLowerCase().replace(/\s/g, '');
  let f = 1;
  if (t.endsWith('mm')) { f = 0.001; t = t.slice(0, -2); }
  else if (t.endsWith('cm')) { f = 0.01; t = t.slice(0, -2); }
  else if (t.endsWith('m')) { t = t.slice(0, -1); }
  t = t.replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return parseFloat(t) * f;
}

/** Vier Punkte mit rechten Winkeln? (z. B. Rechteck nach Bearbeitung noch rechteckig) */
export function isRectLike(pts) {
  if (!pts || pts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4], c = pts[(i + 2) % 4];
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    const l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    if (!l || Math.abs(ux * vx + uy * vy) / l > 0.002) return false;
  }
  return true;
}

/**
 * Umriss eines Weges aus seiner Mittellinie (Breite w). startLine/endLine = {a,b}:
 * das Wegende wird entlang dieser Linie abgeschnitten (Anschluss an eine Kante), sonst rechtwinklig.
 */
export function pathOutline(pts, w, startLine = null, endLine = null) {
  const n = pts.length, h = w / 2;
  if (n < 2) return [];
  const unit = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    let m, k = 1;
    if (i === 0 || i === n - 1) {
      const d = i === 0 ? unit(pts[0], pts[1]) : unit(pts[n - 2], pts[n - 1]);
      m = { x: -d.y, y: d.x };
    } else {
      const d1 = unit(pts[i - 1], pts[i]), d2 = unit(pts[i], pts[i + 1]);
      const n1 = { x: -d1.y, y: d1.x }, n2 = { x: -d2.y, y: d2.x };
      const mx = n1.x + n2.x, my = n1.y + n2.y, ml = Math.hypot(mx, my);
      m = ml < 1e-9 ? n1 : { x: mx / ml, y: my / ml };
      k = 1 / Math.max(0.25, m.x * n1.x + m.y * n1.y); // Gehrung, begrenzt
    }
    L.push({ x: pts[i].x + m.x * h * k, y: pts[i].y + m.y * h * k });
    R.push({ x: pts[i].x - m.x * h * k, y: pts[i].y - m.y * h * k });
  }
  // Enden an Kanten anschneiden: Randlinie bis zur Kantengeraden verlängern/kürzen
  const cut = (p, d, line) => {
    const e = unit(line.a, line.b), den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 0.05) return p;
    const t = ((line.a.x - p.x) * e.y - (line.a.y - p.y) * e.x) / den;
    return Math.abs(t) > 3 * w ? p : { x: p.x + d.x * t, y: p.y + d.y * t };
  };
  if (startLine) { const d = unit(pts[0], pts[1]); L[0] = cut(L[0], d, startLine); R[0] = cut(R[0], d, startLine); }
  if (endLine) { const d = unit(pts[n - 2], pts[n - 1]); L[n - 1] = cut(L[n - 1], d, endLine); R[n - 1] = cut(R[n - 1], d, endLine); }
  return [...L, ...R.reverse()];
}
