// Abstandsbindungen zwischen Objekten und Sperren für Punkte/Kanten
//
// Bindung c = { id, a: ref, b: ref, dist, side }
//   a = Bezug am abhängigen Objekt (wird verschoben), b = Bezug am festen Objekt
//   ref = { id, kind: 'vertex'|'mid'|'edge'|'center'|'rim', idx }  oder  { mat, kind: 'mat' } (nächste Kante einer Fläche mit Material)
// Sperren je Form: s.lk = { pts: {i: {x,y}}, len: {e: L}, line: {e: {a,b}}, c: {x,y} }
import { store, uid } from './state.js';
import * as G from './geometry.js';
import { rawFrame } from './ucs.js';

const EPS = 1e-4;

// ---------- Referenzen ----------
export function edgeCount(s) {
  if (s.type !== 'poly') return 0;
  return s.points.length - 1 + (s.closed ? 1 : 0);
}
const edgePts = (s, i) => [s.points[i], s.points[(i + 1) % s.points.length]];

/** Geometrie einer Referenz: { pt, off } (Punkt, optional mit Radius-Versatz) oder { a, b } (Kante) */
/** Bezug auf das Bezugskoordinatensystem: X-Achse, Y-Achse oder Ursprung */
export const isUcsRef = r => !!r && (r.kind === 'ucsx' || r.kind === 'ucsy' || r.kind === 'ucso');
/** Bezug, der sich nie bewegt (Material-Fläche oder Bezugssystem) */
export const isFixedRef = r => r.kind === 'mat' || isUcsRef(r);

export function refGeom(ref) {
  if (isUcsRef(ref)) {
    const { o, ux, uy } = rawFrame();
    if (ref.kind === 'ucso') return { pt: o, off: 0 };
    const u = ref.kind === 'ucsx' ? ux : uy;
    return { a: o, b: { x: o.x + u.x * 10, y: o.y + u.y * 10 }, axis: true };
  }
  const s = store.byId(ref.id);
  if (!s) return null;
  switch (ref.kind) {
    case 'vertex': { const p = s.points?.[ref.idx]; return p ? { pt: p, off: 0 } : null; }
    case 'mid': {
      if (!(ref.idx < edgeCount(s))) return null;
      const [a, b] = edgePts(s, ref.idx); return { pt: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, off: 0 };
    }
    case 'edge': {
      if (!(ref.idx < edgeCount(s))) return null;
      const [a, b] = edgePts(s, ref.idx); return G.dist(a, b) > 1e-9 ? { a, b } : null;
    }
    case 'center': return { pt: G.shapeCenter(s), off: 0 };
    case 'rim': return s.type === 'circle' ? { pt: { x: s.cx, y: s.cy }, off: s.r } : null;
  }
  return null;
}

const shapeName = s => s ? (s.name || store.mat(s.layers?.[0]?.materialId)?.name || 'Objekt') : '?';

export function refLabel(ref, withName = true) {
  if (ref.kind === 'mat') return `nächste Kante: ${store.mat(ref.mat)?.name || ref.mat}`;
  if (isUcsRef(ref)) return { ucsx: 'X-Achse (Bezugssystem)', ucsy: 'Y-Achse (Bezugssystem)', ucso: 'Ursprung (Bezugssystem)' }[ref.kind];
  const s = store.byId(ref.id);
  const k = {
    vertex: `Punkt ${ref.idx + 1}`, mid: `Kantenmitte ${ref.idx + 1}`, edge: `Kante ${ref.idx + 1}`,
    center: s?.type === 'circle' ? 'Mittelpunkt' : 'Mitte', rim: 'Kreisrand',
  }[ref.kind] || ref.kind;
  return withName ? `${k} von „${shapeName(s)}“` : k;
}

/** Nächste Kante (oder Kreisrand) einer Fläche mit dem Material zum Punkt p */
function nearestMat(matId, p, excludeId) {
  let best = null, bd = Infinity;
  for (const s of store.project.shapes) {
    if (s.id === excludeId || !G.isClosed(s) || s.layers?.[0]?.materialId !== matId) continue;
    if (s.type === 'circle') {
      const d = Math.abs(G.dist(p, { x: s.cx, y: s.cy }) - s.r);
      if (d < bd) { bd = d; best = { pt: { x: s.cx, y: s.cy }, off: s.r }; }
      continue;
    }
    const pts = G.outline(s), n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (G.dist(a, b) < 1e-9) continue;
      const d = G.closestOnSeg(p, a, b).d;
      if (d < bd) { bd = d; best = { a, b }; }
    }
  }
  return best;
}

const unitNormal = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return { x: -dy / l, y: dx / l }; };
const dot = (u, v) => u.x * v.x + u.y * v.y;
const sub = (u, v) => ({ x: u.x - v.x, y: u.y - v.y });
const add = (u, v, k = 1) => ({ x: u.x + v.x * k, y: u.y + v.y * k });

/**
 * Misst eine (auch hypothetische) Bindung.
 * Liefert { cur, side, move(D), p1, p2 } – cur = aktueller Abstand, move(D) = Verschiebung des abhängigen Objekts für Abstand D,
 * p1/p2 = Endpunkte der Maßlinie (Bezug → abhängiges Objekt).
 */
export function measure(c) {
  const A = refGeom(c.a);
  if (!A) return null;
  const aPt = A.pt || { x: (A.a.x + A.b.x) / 2, y: (A.a.y + A.b.y) / 2 };
  const isMat = c.b.kind === 'mat';
  const B = isMat ? nearestMat(c.b.mat, aPt, c.a.id) : refGeom(c.b);
  if (!B) return null;
  const offA = A.off || 0, offB = B.off || 0;

  if (B.pt && A.pt) {
    // Punkt – Punkt: Abstand entlang der aktuellen Verbindungslinie
    const v = sub(A.pt, B.pt), len = Math.hypot(v.x, v.y);
    const u = len > 1e-9 ? { x: v.x / len, y: v.y / len } : (c.dir || { x: 1, y: 0 });
    return {
      cur: len - offA - offB, side: 1, dir: u,
      move: D => sub(add(B.pt, u, D + offA + offB), A.pt),
      p1: add(B.pt, u, offB), p2: add(A.pt, u, -offA),
    };
  }
  if (B.a) {
    // Punkt (oder Kantenmitte) – Kante B: senkrechter Abstand zur Geraden durch B
    const n = unitNormal(B.a, B.b), s = dot(n, sub(aPt, B.a));
    const side = isMat || !c.side ? (Math.sign(s) || c.side || 1) : c.side;
    const foot = add(aPt, n, -s);
    return {
      cur: side * s - offA, side,
      move: D => ({ x: n.x * side * (D + offA - side * s), y: n.y * side * (D + offA - side * s) }),
      p1: foot, p2: add(aPt, n, -side * offA),
    };
  }
  // Kante A – Punkt B: die Kante wird senkrecht zu sich selbst verschoben
  const n = unitNormal(A.a, A.b), s = dot(n, sub(B.pt, A.a));
  const side = c.side || Math.sign(s) || 1;
  const foot = add(B.pt, n, -s);
  return {
    cur: side * s - offB, side,
    move: D => ({ x: n.x * (s - side * (D + offB)), y: n.y * (s - side * (D + offB)) }),
    p1: add(B.pt, n, -side * offB), p2: foot,
  };
}

// ---------- Sperren ----------
const lk = s => (s.lk ||= {});
export const hasPosLock = s => !!(s.lk && (Object.keys(s.lk.pts || {}).length || Object.keys(s.lk.line || {}).length || s.lk.c));
export const canTranslate = s => !!s && !s.locked && !hasPosLock(s) && !(store.project.settings.levelLocked || {})[s.level];

export function toggleLock(s, kind, i) {
  const L = lk(s);
  if (kind === 'c') { L.c = L.c ? null : { x: s.cx, y: s.cy }; return !!L.c; }
  const map = (L[kind] ||= {});
  if (map[i] != null) { delete map[i]; return false; }
  if (kind === 'pts') map[i] = { ...s.points[i] };
  else if (kind === 'len') { const [a, b] = edgePts(s, i); map[i] = G.dist(a, b); }
  else if (kind === 'line') { const [a, b] = edgePts(s, i); map[i] = { a: { ...a }, b: { ...b } }; }
  return true;
}
export const isLocked = (s, kind, i) => kind === 'c' ? !!s.lk?.c : s.lk?.[kind]?.[i] != null;

const onLine = (p, l) => Math.abs(dot(unitNormal(l.a, l.b), sub(p, l.a))) < EPS;

/** Prüft alle Sperren einer Form; liefert Text der ersten Verletzung oder '' */
export function lockViolation(s) {
  const L = s.lk;
  if (!L) return '';
  if (L.c && s.type === 'circle' && G.dist(L.c, { x: s.cx, y: s.cy }) > EPS) return 'Mittelpunkt ist fixiert';
  if (s.type !== 'poly') return '';
  const n = s.points.length, ec = edgeCount(s);
  for (const [i, p] of Object.entries(L.pts || {})) {
    if (+i >= n) continue;
    if (G.dist(p, s.points[+i]) > EPS) return `Punkt ${+i + 1} ist fixiert`;
  }
  for (const [e, len] of Object.entries(L.len || {})) {
    if (+e >= ec) continue;
    const [a, b] = edgePts(s, +e);
    if (Math.abs(G.dist(a, b) - len) > EPS * 10) return `Länge von Kante ${+e + 1} ist gesperrt`;
  }
  for (const [e, l] of Object.entries(L.line || {})) {
    if (+e >= ec) continue;
    const [a, b] = edgePts(s, +e);
    if (!onLine(a, l) || !onLine(b, l)) return `Lage von Kante ${+e + 1} ist gesperrt`;
  }
  return '';
}

/**
 * Zielpunkt für das Ziehen von Punkt idx unter Beachtung der Sperren der angrenzenden Kanten.
 * Liefert den nächstgelegenen zulässigen Punkt oder null, wenn der Punkt nicht bewegt werden kann.
 */
export function constrainVertex(s, idx, p) {
  const L = s.lk || {};
  if (L.pts?.[idx]) return null;
  const n = s.points.length, cons = [];
  const edges = [];
  if (s.closed || idx > 0) edges.push([(idx - 1 + n) % n, (idx - 1 + n) % n]);
  if (s.closed || idx < n - 1) edges.push([idx, (idx + 1) % n]);
  for (const [e, other] of edges) {
    if (L.len?.[e] != null) cons.push({ c: s.points[other], r: L.len[e] });
    if (L.line?.[e]) cons.push({ a: L.line[e].a, b: L.line[e].b });
  }
  if (!cons.length) return p;
  const proj = k => k.c
    ? (() => { const v = sub(p, k.c), l = Math.hypot(v.x, v.y) || 1; return add(k.c, v, k.r / l); })()
    : add(p, unitNormal(k.a, k.b), -dot(unitNormal(k.a, k.b), sub(p, k.a)));
  if (cons.length === 1) return G.rp(proj(cons[0]));
  if (cons.length > 2) return null;
  const cand = intersect(cons[0], cons[1]);
  if (!cand.length) return null;
  return G.rp(cand.reduce((a, b) => (G.dist(a, p) <= G.dist(b, p) ? a : b)));
}

function intersect(k1, k2) {
  if (k1.a && k2.a) {
    const d1 = sub(k1.b, k1.a), d2 = sub(k2.b, k2.a), den = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(den) < 1e-12) return [];
    const t = ((k2.a.x - k1.a.x) * d2.y - (k2.a.y - k1.a.y) * d2.x) / den;
    return [add(k1.a, d1, t)];
  }
  if (k1.c && k2.c) {
    const d = G.dist(k1.c, k2.c);
    if (d < 1e-12 || d > k1.r + k2.r || d < Math.abs(k1.r - k2.r)) return [];
    const a = (k1.r ** 2 - k2.r ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, k1.r ** 2 - a * a));
    const u = { x: (k2.c.x - k1.c.x) / d, y: (k2.c.y - k1.c.y) / d }, m = add(k1.c, u, a);
    return [{ x: m.x - u.y * h, y: m.y + u.x * h }, { x: m.x + u.y * h, y: m.y - u.x * h }];
  }
  const c = k1.c ? k1 : k2, l = k1.c ? k2 : k1;
  const n = unitNormal(l.a, l.b), s = dot(n, sub(c.c, l.a));
  if (Math.abs(s) > c.r) return [];
  const foot = add(c.c, n, -s), dir = { x: n.y, y: -n.x }, h = Math.sqrt(c.r * c.r - s * s);
  return [add(foot, dir, h), add(foot, dir, -h)];
}

// ---------- Indizes nach Einfügen/Löschen von Punkten anpassen ----------
function shiftMap(m, fn) {
  if (!m) return m;
  const out = {};
  for (const [k, v] of Object.entries(m)) { const j = fn(+k); if (j != null) out[j] = v; }
  return out;
}

/** Punkt wird nach Kante e eingefügt (neuer Index e+1). Liefert Fehlertext oder '' */
export function onInsertVertex(s, e) {
  if (s.lk?.len?.[e] != null) return `Länge von Kante ${e + 1} ist gesperrt`;
  if (s.lk) {
    const line = s.lk.line?.[e];
    s.lk.pts = shiftMap(s.lk.pts, i => (i > e ? i + 1 : i));
    s.lk.len = shiftMap(s.lk.len, i => (i > e ? i + 1 : i));
    s.lk.line = shiftMap(s.lk.line, i => (i > e ? i + 1 : i));
    if (line) s.lk.line[e + 1] = line;
  }
  remapRefs(s.id, i => (i > e ? i + 1 : i), i => (i > e ? i + 1 : i));
  return '';
}

/** Punkt idx wird gelöscht. Liefert Fehlertext oder '' */
export function onRemoveVertex(s, idx) {
  const n = s.points.length, prev = (idx - 1 + n) % n;
  const L = s.lk || {};
  if (L.pts?.[idx]) return `Punkt ${idx + 1} ist fixiert`;
  for (const e of [prev, idx]) if (L.len?.[e] != null || L.line?.[e]) return `Kante ${e + 1} ist gesperrt`;
  const fp = i => (i === idx ? null : i > idx ? i - 1 : i);
  const fe = i => (i === idx || i === prev ? (i === prev && idx > 0 ? i : null) : i > idx ? i - 1 : i);
  if (s.lk) { s.lk.pts = shiftMap(L.pts, fp); s.lk.len = shiftMap(L.len, fe); s.lk.line = shiftMap(L.line, fe); }
  remapRefs(s.id, fp, fe);
  return '';
}

function remapRefs(id, fp, fe) {
  const cs = store.project.constraints || [];
  store.project.constraints = cs.filter(c => {
    for (const r of [c.a, c.b]) {
      if (r.id !== id || r.idx == null) continue;
      const j = r.kind === 'vertex' ? fp(r.idx) : fe(r.idx);
      if (j == null) return false;
      r.idx = j;
    }
    return true;
  });
}

/** Sperren und Bezüge für Kante e entfernen (z. B. wenn eine Fläche geöffnet wird) */
export function dropEdge(s, e) {
  if (s.lk) { delete s.lk.len?.[e]; delete s.lk.line?.[e]; }
  store.project.constraints = (store.project.constraints || []).filter(c => ![c.a, c.b].some(r => r.id === s.id && (r.kind === 'edge' || r.kind === 'mid') && r.idx === e));
}

// ---------- Bindungen ----------
// c.align: 'on' (Kanten aufeinander), 'par' (Kanten parallel im Abstand) – sonst einfacher Abstand
// c.mode:  'point' = nur den Punkt bzw. die Kante bewegen (Form wird angepasst), 'edgelen' = Kantenlänge (wie im CAD:
//          folgende Punkte wandern mit) – sonst das ganze Objekt bzw. die Gruppe
// c.kind:  'dim' = Bemaßung (eigene Darstellung) – sonst Abstandsbindung
// c.ref:   true = anzeigendes Maß (misst nur, verändert nichts)
export const conflicts = new Set();

/** Alle Formen, die sich gemeinsam bewegen (Gruppe oder Einzelform) */
export function bodyOf(id) {
  const s = store.byId(id);
  if (!s) return [];
  return s.group ? store.project.shapes.filter(x => x.group === s.group) : [s];
}
const bodyKey = s => (s.group ? 'g:' + s.group : s.id);
export const sameBody = (id1, id2) => { const a = store.byId(id1), b = store.byId(id2); return !!a && !!b && bodyKey(a) === bodyKey(b); };

export function dependsOn(fromId, toId, seen = new Set()) {
  if (sameBody(fromId, toId)) return true;
  const key = bodyKey(store.byId(fromId) || { id: fromId });
  if (seen.has(key)) return false;
  seen.add(key);
  const ids = new Set(bodyOf(fromId).map(s => s.id));
  return (store.project.constraints || []).some(c => ids.has(c.a.id) && c.b.id && dependsOn(c.b.id, toId, seen));
}

/** Geometrie für Kanten-Ausrichtung: Endpunkte von A, Fußpunkte auf der Geraden B */
export function alignGeom(c) {
  const A = refGeom(c.a);
  if (!A?.a) return null;
  const mid = { x: (A.a.x + A.b.x) / 2, y: (A.a.y + A.b.y) / 2 };
  const B = c.b.kind === 'mat' ? nearestMat(c.b.mat, mid, c.a.id) : refGeom(c.b);
  if (!B?.a) return null;
  const n = unitNormal(B.a, B.b);
  const s1 = dot(n, sub(A.a, B.a)), s2 = dot(n, sub(A.b, B.a));
  return { a1: A.a, a2: A.b, f1: add(A.a, n, -s1), f2: add(A.b, n, -s2), n, s1, s2, B };
}

/** Abweichungen einer Bindung vom Sollwert (0 = erfüllt) */
export function residuals(c) {
  if (c.align === 'on' || c.align === 'par') {
    const g = alignGeom(c);
    if (!g) return null;
    const side = c.side || 1, D = c.align === 'on' ? 0 : c.dist;
    return c.align === 'on' ? [g.s1, g.s2] : [side * g.s1 - D, side * g.s2 - D];
  }
  const m = measure(c);
  return m ? [m.cur - c.dist] : null;
}

export function addConstraint(a, b, dist, { align = null, mode = null, kind = null, ref = false, edge = null } = {}) {
  const c = { id: uid(), a, b, dist: align === 'on' ? 0 : dist, side: 0 };
  if (align) c.align = align;
  if (mode) c.mode = mode;
  if (kind) c.kind = kind;
  if (ref) c.ref = true;
  if (edge != null) c.edge = edge;
  // neue Maße/Bindungen sichtbar machen, falls alle Maße ausgeblendet sind
  if (kind !== 'attach' && store.project.settings.dimsVisible === false) { store.project.settings.dimsVisible = true; store.emit('settings'); }
  if (align) {
    const g = alignGeom(c);
    if (!g) return null;
    c.side = Math.sign(g.s1 + g.s2) || 1;
  } else {
    const m = measure(c);
    if (!m) return null;
    c.side = m.side;
  }
  (store.project.constraints ||= []).push(c);
  return c;
}

// --- Geometrie-Hilfen für den Löser (ohne Rundung) ---
const getGeo = s => s.type === 'poly' ? s.points.map(p => ({ ...p })) : s.type === 'circle' ? { cx: s.cx, cy: s.cy } : { a: { ...s.a }, b: { ...s.b } };
function setGeo(s, g) {
  if (s.type === 'poly') s.points = g.map(p => ({ ...p }));
  else if (s.type === 'circle') { s.cx = g.cx; s.cy = g.cy; }
  else { s.a = { ...g.a }; s.b = { ...g.b }; }
}
function xform(s, [dx, dy, th = 0], c) {
  const cos = Math.cos(th), sin = Math.sin(th);
  const f = p => ({ x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin + dx, y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos + dy });
  if (s.type === 'poly') s.points = s.points.map(f);
  else if (s.type === 'circle') { const q = f({ x: s.cx, y: s.cy }); s.cx = q.x; s.cy = q.y; }
  else { s.a = f(s.a); s.b = f(s.b); }
}
const norm2 = r => r.reduce((a, v) => a + v * v, 0);

function solveLinear(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    if (Math.abs(M[i][i]) < 1e-18) return null;
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let v = M[i][n]; for (let j = i + 1; j < n; j++) v -= M[i][j] * x[j]; x[i] = v / M[i][i]; }
  return x;
}

/** Levenberg-Marquardt: minimiert |f(x)|² */
function lm(f, x0) {
  let x = x0.slice(), r = f(x), e = norm2(r), lam = 1e-3;
  const n = x.length;
  for (let it = 0; it < 60 && e > 1e-16; it++) {
    const J = [];
    for (let j = 0; j < n; j++) {
      const h = 1e-7, xp = x.slice(); xp[j] += h;
      const rp = f(xp); J.push(rp.map((v, i) => (v - r[i]) / h));
    }
    const A = [], g = [];
    for (let i = 0; i < n; i++) {
      A.push([]); g.push(J[i].reduce((a, v, k) => a + v * r[k], 0));
      for (let j = 0; j < n; j++) A[i].push(J[i].reduce((a, v, k) => a + v * J[j][k], 0));
    }
    let ok = false;
    for (let k = 0; k < 10; k++) {
      const M = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lam) + 1e-12 : v)));
      const d = solveLinear(M, g.map(v => -v));
      if (!d) { lam *= 10; continue; }
      const xn = x.map((v, i) => v + d[i]), rn = f(xn), en = norm2(rn);
      if (en < e) { x = xn; r = rn; e = en; lam = Math.max(lam / 10, 1e-12); ok = true; break; }
      lam *= 10;
    }
    if (!ok) break;
  }
  f(x);
  return { x, e };
}

/** Alle Bindungen eines Körpers gemeinsam erfüllen: erst nur verschieben, bei Bedarf zusätzlich drehen */
function solveBody(cs) {
  const shapes = bodyOf(cs[0].a.id);
  const res = () => cs.flatMap(c => residuals(c) || []);
  const r0 = res();
  if (norm2(r0) < 1e-12) { cs.forEach(c => conflicts.delete(c.id)); return false; }
  if (!shapes.every(canTranslate)) { cs.forEach(c => conflicts.add(c.id)); return false; }
  const base = shapes.map(getGeo);
  const bb = shapes.map(G.shapeBBox).reduce((a, b) => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }));
  const ctr = { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 };
  const apply = x => shapes.forEach((s, i) => { setGeo(s, base[i]); xform(s, x, ctr); });
  const at = x => { apply(x); return res(); };
  let x;
  if (r0.length === 1 && !cs[0].align) {
    // ein einzelner Abstand: exakt und ohne Drehung
    const m = measure(cs[0]), mv = m.move(cs[0].dist);
    x = [mv.x, mv.y, 0]; apply(x);
  } else {
    const t = lm(v => at([v[0], v[1], 0]), [0, 0]);
    x = [t.x[0], t.x[1], 0];
    if (t.e > 1e-10) { const t3 = lm(at, x); x = t3.e < t.e ? t3.x : x; apply(x); }
  }
  shapes.forEach(s => G.translateShape(s, 0, 0)); // runden
  for (const c of cs) { const r = residuals(c); if (r && norm2(r) > 1e-6) conflicts.add(c.id); else conflicts.delete(c.id); }
  return Math.hypot(x[0], x[1]) > 1e-7 || Math.abs(x[2] || 0) > 1e-9;
}

/** Kantenlänge festhalten: wie eine Eingabe unter „Segmente“ (folgende Punkte wandern mit) */
function solveEdgeLen(c) {
  const s = store.byId(c.a.id);
  if (!s || s.type !== 'poly' || !(c.edge < edgeCount(s))) return false;
  const [a, b] = edgePts(s, c.edge);
  if (Math.abs(G.dist(a, b) - c.dist) < 1e-7) { conflicts.delete(c.id); return false; }
  if (s.locked || !(c.dist > 0)) { conflicts.add(c.id); return false; }
  const prev = s.points.map(p => ({ ...p })), rect = s.rect;
  G.setEdgeLength(s, c.edge, c.dist);
  if (lockViolation(s)) { s.points = prev; s.rect = rect; conflicts.add(c.id); return false; }
  conflicts.delete(c.id);
  return true;
}

/** Nur den Punkt bzw. die Kante bewegen (Form wird angepasst) */
function solvePoint(c) {
  const s = store.byId(c.a.id);
  if (!s || s.type !== 'poly') return false;
  const r = residuals(c);
  if (!r || norm2(r) < 1e-12) { conflicts.delete(c.id); return false; }
  const prev = s.points.map(p => ({ ...p }));
  const n = s.points.length;
  const idxs = c.a.kind === 'vertex' ? [c.a.idx] : [c.a.idx, (c.a.idx + 1) % n];
  if (idxs.some(i => isLocked(s, 'pts', i)) || s.locked) { conflicts.add(c.id); return false; }
  if (c.align) {
    const g = alignGeom(c), D = c.align === 'on' ? 0 : c.dist * (c.side || 1);
    s.points[idxs[0]] = G.rp(add(s.points[idxs[0]], g.n, D - g.s1));
    s.points[idxs[1]] = G.rp(add(s.points[idxs[1]], g.n, D - g.s2));
  } else {
    const mv = measure(c).move(c.dist);
    for (const i of idxs) s.points[i] = G.rp(add(s.points[i], mv));
  }
  s.rect = false;
  if (lockViolation(s)) { s.points = prev; conflicts.add(c.id); return false; }
  conflicts.delete(c.id);
  return true;
}

/** Alle Bindungen erfüllen (mehrere Durchläufe für Ketten) */
export function solveConstraints() {
  const p = store.project;
  if (!p.constraints?.length) { conflicts.clear(); return; }
  p.constraints = p.constraints.filter(c => store.byId(c.a.id) && (isFixedRef(c.b) || store.byId(c.b.id)));
  conflicts.clear();
  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    const bodies = new Map();
    for (const c of p.constraints) {
      if (c.ref) { conflicts.delete(c.id); continue; } // anzeigendes Maß
      if (c.mode === 'edgelen') { if (solveEdgeLen(c)) moved = true; continue; }
      if (c.mode === 'point') { if (solvePoint(c)) moved = true; continue; }
      const k = bodyKey(store.byId(c.a.id));
      (bodies.get(k) || bodies.set(k, []).get(k)).push(c);
    }
    for (const cs of bodies.values()) if (solveBody(cs)) moved = true;
    if (!moved) break;
  }
}

/** Wählbare Bezüge eines Objekts in der Nähe von p (Weltkoordinaten), tol in m */
export function featureAt(p, tol, shapes, withUcs = false) {
  let best = null, bs = Infinity;
  const consider = (ref, d, pen, geom) => {
    if (d > tol) return;
    const sc = d + pen * tol;
    if (sc < bs) { bs = sc; best = { ref, geom }; }
  };
  if (withUcs) {
    // Ursprung und Achsen des Bezugssystems (Achsen = unendliche Geraden)
    const { o } = rawFrame();
    consider({ kind: 'ucso' }, G.dist(p, o), 0, { pt: o });
    for (const k of ['ucsx', 'ucsy']) {
      const g = refGeom({ kind: k }), n = unitNormal(g.a, g.b);
      const d = Math.abs(dot(n, sub(p, g.a)));
      consider({ kind: k }, d, 0.7, { a: add(p, n, -dot(n, sub(p, g.a))), b: add(add(p, n, -dot(n, sub(p, g.a))), sub(g.b, g.a), 0.1), axis: true });
    }
  }
  for (const s of shapes) {
    if (s.type === 'dim') continue;
    if (s.type === 'circle') {
      const c = { x: s.cx, y: s.cy };
      consider({ id: s.id, kind: 'center' }, G.dist(p, c), 0, { pt: c });
      consider({ id: s.id, kind: 'rim' }, Math.abs(G.dist(p, c) - s.r), 0.5, { circle: s });
      continue;
    }
    if (G.isClosed(s) || s.points.length > 1) {
      const c = G.shapeCenter(s);
      consider({ id: s.id, kind: 'center' }, G.dist(p, c), 0.05, { pt: c });
    }
    if (s.smooth) continue;
    s.points.forEach((q, i) => consider({ id: s.id, kind: 'vertex', idx: i }, G.dist(p, q), 0, { pt: q }));
    for (let i = 0; i < edgeCount(s); i++) {
      const [a, b] = edgePts(s, i);
      consider({ id: s.id, kind: 'mid', idx: i }, G.dist(p, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), 0.15, { pt: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
      consider({ id: s.id, kind: 'edge', idx: i }, G.closestOnSeg(p, a, b).d, 0.55, { a, b });
    }
  }
  return best;
}

/** Nach dem Ausrichten zweier Kanten: liegt Kante A neben Kante B (ohne Überdeckung), entlang der Linie zur Mitte von B schieben */
export function slideToOverlap(c) {
  if (!c.align || isFixedRef(c.b)) return;
  const g = alignGeom(c);
  if (!g) return;
  const L = G.dist(g.B.a, g.B.b), dir = { x: (g.B.b.x - g.B.a.x) / L, y: (g.B.b.y - g.B.a.y) / L };
  const t1 = dot(dir, sub(g.a1, g.B.a)), t2 = dot(dir, sub(g.a2, g.B.a));
  if (Math.max(t1, t2) > 1e-6 && Math.min(t1, t2) < L - 1e-6) return; // überdecken sich bereits
  const shapes = c.mode === 'point' ? [] : bodyOf(c.a.id);
  if (!shapes.length || !shapes.every(canTranslate)) return;
  const k = L / 2 - (t1 + t2) / 2;
  shapes.forEach(s => G.translateShape(s, dir.x * k, dir.y * k));
}

// ---------- Bemaßung verändernd machen / Richtung tauschen ----------
const partialRef = r => r.kind === 'vertex' || r.kind === 'edge';

function resetSide(c) {
  c.side = 0;
  if (c.align) { const g = alignGeom(c); c.side = g ? Math.sign(g.s1 + g.s2) || 1 : 1; }
  else { const m = measure(c); c.side = m ? m.side : 1; }
}

/** Bezug a (wird bewegt) und b tauschen. Liefert Fehlertext oder '' */
/** f ausführen, während Bindung c nicht mitzählt (für Kreisbezug-Prüfungen) */
function without(c, f) {
  const all = store.project.constraints;
  store.project.constraints = all.filter(x => x !== c);
  try { return f(); } finally { store.project.constraints = all; }
}

export function swapCon(c) { return without(c, () => swapCon_(c)); }
function swapCon_(c) {
  if (c.mode === 'edgelen') return 'Kantenlänge: es wird immer die Kante selbst verändert';
  if (c.mode === 'point' && !partialRef(c.b)) return 'Der andere Bezug ist kein Punkt und keine Kante';
  if (c.align && c.b.kind !== 'edge') return 'Der andere Bezug ist keine Kante';
  if (c.b.kind === 'mat') return 'Eine Material-Fläche kann nicht bewegt werden';
  if (isUcsRef(c.b)) return 'Das Bezugssystem wird nicht bewegt';
  if (!c.mode && (!canTranslate(store.byId(c.b.id)) || dependsOn(c.a.id, c.b.id))) return 'Das andere Objekt ist fixiert oder hängt bereits von diesem ab';
  [c.a, c.b] = [c.b, c.a];
  resetSide(c);
  return '';
}

/** Art „verändernd“ einrichten: bestimmt, was bewegt wird. Liefert Fehlertext oder '' */
export function makeDriving(c) { return without(c, () => makeDriving_(c)); }
function makeDriving_(c) {
  if (isUcsRef(c.a)) { if (isUcsRef(c.b)) return 'zwischen Achsen nicht möglich'; [c.a, c.b] = [c.b, c.a]; }
  if (!c.mode && sameBody(c.a.id, c.b.id)) {
    const s = store.byId(c.a.id);
    if (c.a.id === c.b.id && c.a.kind === 'vertex' && c.b.kind === 'vertex') {
      const n = s.points.length, i = c.a.idx, j = c.b.idx;
      const e = j === (i + 1) % n && (s.closed || j > i) ? i : i === (j + 1) % n && (s.closed || i > j) ? j : null;
      if (e != null) { c.mode = 'edgelen'; c.edge = e; } else c.mode = 'point';
    } else if (partialRef(c.a)) c.mode = 'point';
    else if (partialRef(c.b)) { [c.a, c.b] = [c.b, c.a]; c.mode = 'point'; }
    else return 'innerhalb eines Objekts nicht veränderbar';
  } else if (!c.mode && (!canTranslate(store.byId(c.a.id)) || dependsOn(c.b.id, c.a.id))) {
    if (!isFixedRef(c.b) && canTranslate(store.byId(c.b.id)) && !dependsOn(c.a.id, c.b.id)) [c.a, c.b] = [c.b, c.a];
    else return 'kein beteiligtes Objekt ist verschiebbar';
  }
  resetSide(c);
  return '';
}
