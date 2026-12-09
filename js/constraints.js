// Abstandsbindungen zwischen Objekten und Sperren für Punkte/Kanten
//
// Bindung c = { id, a: ref, b: ref, dist, side }
//   a = Bezug am abhängigen Objekt (wird verschoben), b = Bezug am festen Objekt
//   ref = { id, kind: 'vertex'|'mid'|'edge'|'center'|'rim', idx }  oder  { mat, kind: 'mat' } (nächste Kante einer Fläche mit Material)
// Sperren je Form: s.lk = { pts: {i: {x,y}}, len: {e: L}, line: {e: {a,b}}, c: {x,y} }
import { store, uid } from './state.js';
import * as G from './geometry.js';

const EPS = 1e-4;

// ---------- Referenzen ----------
export function edgeCount(s) {
  if (s.type !== 'poly') return 0;
  return s.points.length - 1 + (s.closed ? 1 : 0);
}
const edgePts = (s, i) => [s.points[i], s.points[(i + 1) % s.points.length]];

/** Geometrie einer Referenz: { pt, off } (Punkt, optional mit Radius-Versatz) oder { a, b } (Kante) */
export function refGeom(ref) {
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
export const canTranslate = s => !s.locked && !hasPosLock(s) && !(store.project.settings.levelLocked || {})[s.level];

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
export const conflicts = new Set();

export function dependsOn(fromId, toId, seen = new Set()) {
  if (fromId === toId) return true;
  if (seen.has(fromId)) return false;
  seen.add(fromId);
  return (store.project.constraints || []).some(c => c.a.id === fromId && c.b.id && dependsOn(c.b.id, toId, seen));
}

export function addConstraint(a, b, dist) {
  const c = { id: uid(), a, b, dist, side: 0 };
  const m = measure(c);
  if (!m) return null;
  c.side = m.side;
  (store.project.constraints ||= []).push(c);
  return c;
}

/** Alle Bindungen erfüllen: abhängige Objekte verschieben (mehrere Durchläufe für Ketten) */
export function solveConstraints() {
  const p = store.project;
  if (!p.constraints?.length) { conflicts.clear(); return; }
  p.constraints = p.constraints.filter(c => store.byId(c.a.id) && (c.b.kind === 'mat' || store.byId(c.b.id)));
  conflicts.clear();
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (const c of p.constraints) {
      const s = store.byId(c.a.id), m = measure(c);
      if (!m) continue;
      const mv = m.move(c.dist);
      if (Math.hypot(mv.x, mv.y) < 1e-6) { conflicts.delete(c.id); continue; }
      if (!canTranslate(s)) { conflicts.add(c.id); continue; }
      G.translateShape(s, mv.x, mv.y);
      moved = true;
    }
    if (!moved) break;
  }
}

/** Wählbare Bezüge eines Objekts in der Nähe von p (Weltkoordinaten), tol in m */
export function featureAt(p, tol, shapes) {
  let best = null, bs = Infinity;
  const consider = (ref, d, pen, geom) => {
    if (d > tol) return;
    const sc = d + pen * tol;
    if (sc < bs) { bs = sc; best = { ref, geom }; }
  };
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
