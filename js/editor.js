// SVG-Zeichenfläche mit CAD-Werkzeugen, Fang, Ortho und Maßeingabe
import { store, uid } from './state.js';
import * as G from './geometry.js';
import { patternId, patternSVG, treeGradient, shade, rng, isTreePat, layersFor } from './materials.js';
import { layOf, layedSVG } from './paving.js';
import * as U from './ucs.js';
import { stairInfo, stairSVG, STAIR_DEFAULT } from './stairs.js';
import { dialog, toast, esc } from './ui.js';
import { isShown, isEditable, orderedShapes, levelOf, levelById, levelLocked } from './levels.js';
import * as K from './constraints.js';

const NS = 'http://www.w3.org/2000/svg';
const FONT = 'Inter, Segoe UI, system-ui, sans-serif';

export const ed = {
  tool: 'select', draft: null, labelHits: [], raw: { x: 0, y: 0 }, cur: { x: 0, y: 0 }, snap: null, drag: null,
  shift: false, alt: false, space: false, mouseIn: false, treeD: 1.5, pathW: 1.2, exporting: false, vw: 800, vh: 600, hover: null,
};

let svg, $ = {}, cmd, hintEl, coordEl, onTool = () => {};

const TOOLS = ['select', 'line', 'poly', 'rect', 'circle', 'free', 'path', 'tree', 'dim', 'dist', 'calib', 'ucs', 'stair'];
const KEYS = { v: 'select', l: 'line', p: 'poly', r: 'rect', c: 'circle', f: 'free', w: 'path', b: 'tree', d: 'dim', a: 'dist', k: 'ucs', t: 'stair' };

// ---------- Ansicht ----------
const V = () => store.project.view;
const SX = x => x * V().s + V().ox;
const SY = y => y * V().s + V().oy;
const S = p => ({ x: SX(p.x), y: SY(p.y) });
function toWorld(e) {
  const r = svg.getBoundingClientRect(), v = V();
  return { x: (e.clientX - r.left - v.ox) / v.s, y: (e.clientY - r.top - v.oy) / v.s };
}
const n2 = v => Math.round(v * 100) / 100;

export function initEditor({ svgEl, cmdEl, hint, coords, toolChanged }) {
  svg = svgEl; cmd = cmdEl; hintEl = hint; coordEl = coords; onTool = toolChanged || onTool;
  svg.setAttribute('xmlns', NS);
  svg.innerHTML = `<defs id="pg-defs"></defs>
    <rect id="pg-paper" x="0" y="0" width="100%" height="100%" fill="#fbfcf8"/>
    <g id="pg-bg"><image id="pg-bgimg" preserveAspectRatio="none" display="none"/></g>
    <path id="pg-grid" fill="none" stroke="#e3e8df" stroke-width="1" shape-rendering="crispEdges"/>
    <path id="pg-grid2" fill="none" stroke="#cfd8cb" stroke-width="1" shape-rendering="crispEdges"/>
    <g id="pg-shapes"></g>
    <g id="pg-labels"></g>
    <g id="pg-overlay"></g>`;
  for (const id of ['defs', 'paper', 'bg', 'bgimg', 'grid', 'grid2', 'shapes', 'labels', 'overlay']) $[id] = svg.querySelector('#pg-' + id);

  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  svg.addEventListener('pointerleave', () => { ed.mouseIn = false; renderOverlay(); });
  svg.addEventListener('pointerenter', () => { ed.mouseIn = true; });
  svg.addEventListener('dblclick', onDbl);
  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', e => {
    if (e.key === ' ') ed.space = false;
    if (e.key === 'Shift' || e.key === 'Alt') { ed.shift = e.shiftKey; ed.alt = e.altKey; refreshCursor(); }
  });
  new ResizeObserver(() => render()).observe(svg);

  store.on('change', render);
  store.on('selection', render);
  updateHint();
}

// ---------- Werkzeuge ----------
export function setTool(t) {
  if (!TOOLS.includes(t)) return;
  ed.draft = null; ed.drag = null; ed.hover = null;
  ed.tool = t;
  svg.dataset.tool = t;
  if (t !== 'select' && t !== 'calib' && t !== 'dist' && t !== 'ucs') store.select(null);
  updateHint();
  renderOverlay();
  onTool(t);
}

function updateHint() {
  const d = ed.draft, t = ed.tool;
  const H = {
    select: 'Klicken = auswählen · ziehen = verschieben · Beschriftung einer gewählten Fläche ziehen = verschieben · Punkte ziehen · Doppelklick auf Kante = Punkt einfügen · Alt+Klick auf Punkt = löschen · leere Fläche ziehen = Ansicht verschieben',
    line: d ? 'Nächster Punkt: klicken oder eingeben – Länge (3.5), Länge<Winkel (5<90), @dx;dy · Enter/Rechtsklick = fertig · C = schließen · U = Punkt zurück' : 'Linie: Startpunkt klicken oder x;y eingeben. Am Endpunkt einer Linie ansetzen = verbinden',
    poly: d ? 'Nächster Punkt: klicken oder Länge / Länge<Winkel / @dx;dy eingeben · Startpunkt anklicken oder Enter = Fläche schließen' : 'Fläche: Startpunkt klicken oder x;y eingeben',
    stair: d ? 'Treppe: gegenüberliegende Ecke klicken oder Breite x Lauflänge eingeben (z. B. 1.2x2.4) – die Treppe steigt in Richtung der zweiten Ecke (längere Seite) · Richtung rechts umkehren/drehen' : 'Treppe: erste Ecke am unteren Austritt klicken oder x;y eingeben',
    rect: d ? 'Gegenüberliegende Ecke klicken oder Maße eingeben: Breite x Tiefe (z. B. 4x3)' : 'Rechteck: erste Ecke klicken oder x;y eingeben',
    circle: d ? 'Radius klicken oder eingeben (d3 = Durchmesser 3 m)' : 'Kreis: Mittelpunkt klicken oder x;y eingeben',
    path: d?.type === 'path' ? `Weg (Breite ${G.fmt(ed.pathW)} m): nächsten Punkt der Mittellinie klicken · am Ende Punkt/Kante eines Objekts anklicken = Anschluss · Enter/Rechtsklick = fertig · U = Punkt zurück` : `Weg zeichnen (Breite ${G.fmt(ed.pathW)} m – Zahl tippen ändert sie): Startpunkt der Mittellinie – frei oder auf Punkt/Mitte/Kante eines Objekts`,
    free: 'Freihand: mit gedrückter Maustaste zeichnen · Ende nahe am Start = geschlossene Fläche',
    tree: `Pflanze setzen: klicken · Kronendurchmesser ${G.fmt(ed.treeD)} m (Zahl eingeben zum Ändern)`,
    dim: (store.project.settings.dimDrive !== false ? 'Verändernde Bemaßung' : 'Anzeigende Bemaßung') + (d ? ': zweiten Punkt, Mitte oder Kante klicken' : ': ersten Punkt, Mitte oder Kante eines Objekts klicken (freie Punkte = einfaches Maß)') + ' · Umschalten unten rechts',
    dist: d?.type === 'dist' ? `Abstand: jetzt den Bezug anklicken – Punkt, Mitte oder Kante eines anderen Objekts oder der Grundstücksgrenze (${K.refLabel(d.a)} wird verschoben)` : 'Abstand: zuerst Punkt, Mitte oder Kante des Objekts anklicken, das verschoben werden soll',
    ucs: d?.type === 'ucs' ? 'Bezugssystem: Punkt in Richtung der X-Achse klicken oder Winkel eintippen (z. B. 30) · Enter = Winkel beibehalten' : 'Bezugssystem festlegen: Ursprung klicken (Punkt/Mitte fangen) oder eine Kante anklicken = Ursprung am Kantenanfang, X-Achse entlang der Kante · Eingabe x;y = Ursprung',
    calib: d ? 'Kalibrieren: zweiten Punkt der bekannten Strecke klicken' : 'Grundriss kalibrieren: ersten Punkt einer Strecke mit bekannter Länge klicken (z. B. Hauswand)',
  };
  if (hintEl) hintEl.textContent = H[t] || '';
}

// ---------- Fang ----------
function findSnap(p, exclude) {
  const tol = 12 / V().s;
  let best = null, bestScore = Infinity;
  const consider = (pt, kind, penalty) => {
    const d = G.dist(p, pt);
    if (d > tol) return;
    const sc = d + penalty * tol;
    if (sc < bestScore) { bestScore = sc; best = { pt: { x: pt.x, y: pt.y }, kind }; }
  };
  const d = ed.draft;
  if (U.ucsOn()) consider(U.origin(), 'center', 0);
  if (d?.points) d.points.forEach(q => consider(q, 'end', 0));
  if (d?.a) consider(d.a, 'end', 0);
  if (d?.c) consider(d.c, 'center', 0);
  for (const s of store.project.shapes) {
    if (!isShown(s)) continue;
    if (exclude && ((exclude.id === s.id && exclude.idx == null) || exclude.ids?.has(s.id))) continue;
    const ex = exclude && exclude.id === s.id ? exclude.idx : -1;
    if (s.type === 'poly') {
      const pts = s.points, n = pts.length;
      pts.forEach((q, i) => { if (i !== ex) consider(q, 'end', 0); });
      if (s.smooth) continue;
      const segs = n - 1 + (s.closed ? 1 : 0);
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % n;
        if (i === ex || j === ex) continue;
        const a = pts[i], b = pts[j];
        consider({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, 'mid', 0.25);
        consider(G.closestOnSeg(p, a, b).pt, 'edge', 0.6);
      }
    } else if (s.type === 'circle') {
      if (ex === -1 || ex !== 'center') consider({ x: s.cx, y: s.cy }, 'center', 0);
      if (ex === 'radius' || ex === 'center') continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) consider({ x: s.cx + dx * s.r, y: s.cy + dy * s.r }, 'end', 0.1);
      const dd = G.dist(p, { x: s.cx, y: s.cy });
      if (dd > 1e-9) consider({ x: s.cx + ((p.x - s.cx) / dd) * s.r, y: s.cy + ((p.y - s.cy) / dd) * s.r }, 'edge', 0.6);
    } else if (s.type === 'dim') {
      if (ex !== 'a') consider(s.a, 'end', 0);
      if (ex !== 'b') consider(s.b, 'end', 0);
    }
  }
  return best;
}

function snapPoint(raw, { base = null, exclude = null } = {}) {
  const st = store.project.settings;
  ed.snap = null;
  const ortho = base && st.ortho !== ed.shift;
  const obj = st.snapObj && !ed.alt ? findSnap(raw, exclude) : null;
  let p = raw;
  if (obj) { ed.snap = obj; p = obj.pt; }
  if (ortho) {
    // Ortho relativ zur X-Achse des Bezugssystems
    const dx = p.x - base.x, dy = p.y - base.y, a0 = -U.ucsAngle() * Math.PI / 180;
    const q = a0 + Math.round((Math.atan2(dy, dx) - a0) / (Math.PI / 4)) * (Math.PI / 4);
    const ux = Math.cos(q), uy = Math.sin(q);
    let len = dx * ux + dy * uy;
    if (!obj && st.snapGrid) len = Math.round(len / st.grid) * st.grid;
    return G.rp({ x: base.x + ux * len, y: base.y + uy * len });
  }
  if (obj) return G.rp(p);
  if (st.snapGrid && !ed.alt) {
    const g = st.grid;
    ed.snap = { kind: 'grid' };
    if (U.ucsOn() && U.ucs().grid !== false) {
      const q = U.toUcs(p);
      return G.rp(U.fromUcs({ x: Math.round(q.x / g) * g, y: Math.round(q.y / g) * g }));
    }
    return G.rp({ x: Math.round(p.x / g) * g, y: Math.round(p.y / g) * g });
  }
  return G.rp(p);
}

function lastPoint() {
  const d = ed.draft;
  if (!d) return null;
  if (d.points) return d.points[d.points.length - 1];
  if (d.type === 'dist') return null;
  return d.a || d.c || null;
}

// ---------- Trefferprüfung ----------
function hitShape(s, p, tol) {
  if (s.type === 'circle') return G.dist(p, { x: s.cx, y: s.cy }) <= s.r + tol;
  if (s.type === 'dim') return G.closestOnSeg(p, s.a, s.b).d < tol * 1.5;
  if (s.type === 'poly') {
    const pts = G.outline(s);
    if (s.closed && pts.length > 2 && interiorHit(s) && G.pointInPolygon(p, pts)) return true;
    const w = s.closed ? 0 : (s.width || 0) / 2;
    const n = pts.length, segs = n - 1 + (s.closed ? 1 : 0);
    for (let i = 0; i < segs; i++) if (G.closestOnSeg(p, pts[i], pts[(i + 1) % n]).d < tol + w) return true;
  }
  return false;
}

// Grundstück und vorhandener Untergrund liegen unter allem: von innen nur anklickbar, wenn ihre Ebene aktiv ist
function interiorHit(s) {
  const lv = levelOf(s);
  return !(lv === 'grundstueck' || lv === 'untergrund') || store.project.settings.activeLevel === lv;
}

function hitTest(p) {
  const tol = 6 / V().s;
  const shapes = orderedShapes();
  // Bemaßungen und Linien zuerst (liegen optisch oben / sind schmal)
  for (let pass = 0; pass < 2; pass++)
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i];
      if (!isEditable(s)) continue;
      const thin = s.type === 'dim' || (s.type === 'poly' && !s.closed);
      if ((pass === 0) !== thin) continue;
      if (hitShape(s, p, tol)) return s;
    }
  return null;
}

function handlesOf(s) {
  if (s.type === 'poly') return s.points.map((pt, idx) => ({ kind: 'vertex', idx, pt }));
  if (s.type === 'circle') return [{ kind: 'center', idx: 'center', pt: { x: s.cx, y: s.cy } }, { kind: 'radius', idx: 'radius', pt: { x: s.cx + s.r, y: s.cy } }];
  if (s.type === 'dim') return [{ kind: 'a', idx: 'a', pt: s.a }, { kind: 'b', idx: 'b', pt: s.b }];
  return [];
}

function handleAt(s, sp) {
  let best = null, bd = 9;
  for (const h of handlesOf(s)) {
    const d = G.dist(sp, S(h.pt));
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

// ---------- Formen erzeugen ----------
function pickMaterial(kind) {
  const p = store.project;
  let m = store.mat(store.activeMaterial) || p.materials[0];
  if (kind === 'tree' && !isTreePat(m.pattern)) m = p.materials.find(x => isTreePat(x.pattern)) || m;
  if (kind === 'stair' && m.calc !== 'stair') m = store.mat('treppe_blockbeton') || p.materials.find(x => x.calc === 'stair') || m;
  // Weg: nur Belagsmaterial (Volumen/Fläche, keine Pflanzen/Gebäude), sonst Zierkies
  if (kind === 'path' && (!['volume', 'area'].includes(m.calc) || ['plants', 'veg', 'grass', 'water', 'roof', 'plot'].includes(m.pattern) || isTreePat(m.pattern))) m = store.mat('zierkies') || m;
  return m;
}

function addShape(base, kind) {
  const m = pickMaterial(kind);
  const st = store.project.settings;
  const level = kind === 'tree' ? 'pflanzen' : kind === 'path' || (kind === 'stair' && !['belaege', 'bauten'].includes(st.activeLevel)) ? 'belaege' : st.activeLevel;
  if (st.levelHidden?.[level]) { st.levelHidden[level] = false; store.emit('settings'); }
  const s = {
    id: uid(), name: '', hidden: false, locked: false, opacity: 1, color: null, excavate: false, level,
    layers: base.type === 'dim' ? [] : kind === 'tree' || base.type === 'poly' && !base.closed && !base.path ? [{ materialId: m.id, thickness: m.thickness || 0 }] : layersFor(m, id => !!store.mat(id)),
    ...base,
  };
  if (s.type === 'poly' && !s.closed && s.width == null) s.width = m.calc === 'length' ? 0.05 : 0.5;
  store.checkpoint();
  store.project.shapes.push(s);
  store.setSel(s.id);
  store.changed();
  store.emit('selection');
  if (level === 'grundstueck' && G.isClosed(s)) store.emit('plot', s);
  return s;
}

function dedupe(pts) {
  const out = [];
  for (const p of pts) if (!out.length || G.dist(out[out.length - 1], p) > 1e-6) out.push(p);
  return out;
}

const same = (a, b) => G.dist(a, b) < 1e-6;

function createPath(pts, closed, opts = {}) {
  pts = dedupe(pts);
  if (closed && pts.length > 2 && same(pts[0], pts[pts.length - 1])) pts.pop();
  if (closed && pts.length < 3) return;
  if (!closed && pts.length < 2) return;
  if (!closed && ed.tool === 'line' && tryConnect(pts)) return;
  addShape({ type: 'poly', points: pts, closed, ...opts });
}

// Neue Linie an bestehende offene Linie anhängen ("verbinden")
function tryConnect(pts) {
  const first = pts[0], last = pts[pts.length - 1];
  for (const s of store.project.shapes) {
    if (s.type !== 'poly' || s.closed || !isEditable(s) || s.smooth || levelOf(s) !== store.project.settings.activeLevel) continue;
    const a = s.points[0], b = s.points[s.points.length - 1];
    let merged = null;
    if (same(b, first)) merged = [...s.points, ...pts.slice(1)];
    else if (same(a, last)) merged = [...pts, ...s.points.slice(1)];
    else if (same(a, first)) merged = [...pts.slice().reverse(), ...s.points.slice(1)];
    else if (same(b, last)) merged = [...s.points, ...pts.slice(0, -1).reverse()];
    if (!merged) continue;
    store.checkpoint();
    if (merged.length > 3 && same(merged[0], merged[merged.length - 1])) {
      merged.pop();
      s.closed = true;
      toast('Linien verbunden und zur Fläche geschlossen');
    } else toast('Mit bestehender Linie verbunden');
    s.points = merged;
    store.setSel(s.id);
    store.changed();
    store.emit('selection');
    return true;
  }
  return false;
}

export function finishDraft(forceClose) {
  const d = ed.draft;
  if (!d) return;
  ed.draft = null;
  if (d.type === 'line' || d.type === 'poly') {
    const closed = forceClose === true || d.type === 'poly';
    createPath(d.points, closed && d.points.length >= 3);
  }
  if (d.type === 'path') createWay(d);
  if (d.type === 'ucs') setUcs(d.a, U.ucs().on ? U.ucsAngle() : 0);
  updateHint();
  render();
}

function addPathPoint(p) {
  const d = ed.draft;
  if (!d) { ed.draft = { type: ed.tool, points: [p] }; return; }
  const pts = d.points;
  if (d.type !== 'path' && pts.length >= 3 && G.dist(S(p), S(pts[0])) < 8) { finishDraft(true); return; }
  if (same(pts[pts.length - 1], p)) return;
  pts.push(p);
}

function createRect(a, c) {
  const A = U.toUcs(a), C = U.toUcs(c);
  if (Math.abs(C.x - A.x) < 1e-6 || Math.abs(C.y - A.y) < 1e-6) return;
  // Rechteck achsparallel zum Bezugssystem (ohne BKS = Weltsystem)
  const pts = G.rectCorners(A, C).map(q => G.rp(U.fromUcs(q)));
  addShape({ type: 'poly', points: pts, closed: true, rect: true });
}

// Treppe: Rechteck, steigt in Richtung der zweiten Ecke entlang der längeren Seite
function createStair(a, c) {
  const A = U.toUcs(a), C = U.toUcs(c);
  const w = Math.abs(C.x - A.x), h = Math.abs(C.y - A.y);
  if (w < 1e-6 || h < 1e-6) return;
  const pts = G.rectCorners(A, C).map(q => G.rp(U.fromUcs(q)));
  // Kanten: 0 = auf Höhe von a, 1 = bei c.x, 2 = auf Höhe von c, 3 = bei a.x
  const s = addShape({ type: 'poly', points: pts, closed: true, rect: true, stair: { ...STAIR_DEFAULT, up: h >= w ? 2 : 1 } }, 'stair');
  const I = stairInfo(s);
  if (I) toast(`Treppe ${I.n} Stufen · ${G.fmt(I.rise * 100, 0)}/${G.fmt(I.tread * 100, 0)} cm · Höhe ${G.fmt(I.height)} m – Werte rechts anpassen`, 'ok');
}

function createCircle(c, r, kind) {
  if (r < 1e-4) return;
  addShape({ type: 'circle', cx: c.x, cy: c.y, r: G.r6(r) }, kind);
}

function createDim(a, b) {
  if (same(a, b)) return;
  if (store.project.settings.dimsVisible === false) { store.project.settings.dimsVisible = true; store.emit('settings'); }
  addShape({ type: 'dim', a, b });
}

async function doCalibrate(a, b) {
  const bg = store.project.background;
  if (!bg) { toast('Kein Grundriss geladen', 'warn'); return; }
  const measured = G.dist(a, b);
  const hasShapes = store.project.shapes.length > 0;
  const r = await dialog({
    title: 'Grundriss kalibrieren',
    body: `<p>Gemessene Strecke im Plan: <b>${G.fmt(measured)} m</b>. Wie lang ist diese Strecke in Wirklichkeit?</p>
      <label class="field"><span>Tatsächliche Länge (m)</span><input name="len" value="${G.fmt(measured)}" inputmode="decimal"></label>
      ${hasShapes ? '<label class="check"><input type="checkbox" name="withShapes"> Bereits gezeichnete Formen mitskalieren</label>' : ''}`,
    buttons: [{ label: 'Kalibrieren', value: true, primary: true }, { label: 'Abbrechen', value: false }],
  });
  if (r.value !== true) return;
  const real = G.parseNum(r.data.len);
  if (!(real > 0) || measured < 1e-9) { toast('Ungültige Länge', 'warn'); return; }
  const f = real / measured;
  store.checkpoint();
  bg.x = a.x + (bg.x - a.x) * f; bg.y = a.y + (bg.y - a.y) * f;
  bg.width *= f; bg.height *= f;
  if (r.data.withShapes) {
    const sc = p => G.rp({ x: a.x + (p.x - a.x) * f, y: a.y + (p.y - a.y) * f });
    for (const s of store.project.shapes) {
      if (s.type === 'poly') s.points = s.points.map(sc);
      else if (s.type === 'circle') { const c = sc({ x: s.cx, y: s.cy }); s.cx = c.x; s.cy = c.y; s.r *= f; }
      else if (s.type === 'dim') { s.a = sc(s.a); s.b = sc(s.b); }
    }
  }
  bg.calibrated = true;
  store.changed();
  setTool('select');
  zoomFit();
  toast(`Grundriss kalibriert (Faktor ${G.fmt(f, 3)})`, 'ok');
}

// ---------- Eingabe ----------
function onDown(e) {
  svg.focus({ preventScroll: true });
  ed.shift = e.shiftKey; ed.alt = e.altKey;
  const raw = toWorld(e);
  ed.raw = raw;
  if (e.button === 1 || (e.button === 0 && ed.space)) { startPan(e); return; }
  if (e.button === 2) { if (ed.draft) finishDraft(); else if (ed.tool !== 'select') setTool('select'); return; }
  if (e.button !== 0) return;
  svg.setPointerCapture(e.pointerId);
  if (ed.tool === 'select') return selectDown(e, raw);
  if (ed.tool === 'dist') return distDown(raw);
  if (ed.tool === 'ucs') return ucsDown(raw);
  const lv = ed.tool === 'tree' ? 'pflanzen' : ed.tool === 'path' || (ed.tool === 'stair' && !['belaege', 'bauten'].includes(store.project.settings.activeLevel)) ? 'belaege' : store.project.settings.activeLevel;
  if (ed.tool !== 'calib' && levelLocked(lv)) { toast(`Ebene „${levelById(lv).name}“ ist gesperrt – zum Zeichnen links entsperren`, 'warn'); return; }

  const d = ed.draft;
  const p = snapPoint(raw, { base: lastPoint() });
  switch (ed.tool) {
    case 'line': case 'poly': addPathPoint(p); break;
    case 'path': wayDown(raw, p); break;
    case 'rect': if (!d) ed.draft = { type: 'rect', a: p }; else { ed.draft = null; createRect(d.a, p); } break;
    case 'stair': if (!d) ed.draft = { type: 'rect', a: p, stair: true }; else { ed.draft = null; createStair(d.a, p); } break;
    case 'circle': if (!d) ed.draft = { type: 'circle', c: p }; else { ed.draft = null; createCircle(d.c, G.dist(d.c, p)); } break;
    case 'tree': createCircle(p, ed.treeD / 2, 'tree'); break;
    case 'dim': dimDown(raw, p); break;
    case 'calib': if (!d) ed.draft = { type: 'calib', a: p }; else { ed.draft = null; doCalibrate(d.a, p); } break;
    case 'free': ed.draft = { type: 'free', points: [raw] }; ed.drag = { kind: 'free' }; break;
  }
  ed.cur = p;
  updateHint();
  renderOverlay();
}

function startPan(e) {
  const v = V();
  ed.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: v.ox, oy: v.oy };
  svg.setPointerCapture(e.pointerId);
  svg.classList.add('panning');
}

function nearestVertex(s, p) {
  const hs = handlesOf(s);
  if (s.type === 'circle') return { x: s.cx, y: s.cy };
  let best = hs[0]?.pt || p, bd = Infinity;
  for (const h of hs) { const d = G.dist(h.pt, p); if (d < bd) { bd = d; best = h.pt; } }
  return { ...best };
}

// ---------- Weg als Spline ----------
// Anschluss-Bezug unter dem Cursor: Punkt, Mitte oder Kante eines Objekts (kein Kreisrand)
function wayFeature(raw) {
  const shapes = orderedShapes().slice().reverse().filter(s => isShown(s) && !(s.path && ed.draft?.type === 'path'));
  const f = K.featureAt(raw, 10 / V().s, shapes);
  return f && f.ref.kind !== 'rim' ? f : null;
}

function wayDown(raw, p) {
  const f = wayFeature(raw);
  const pt = f ? G.rp(featurePoint(f, raw)) : p;
  const d = ed.draft;
  if (!d) { ed.draft = { type: 'path', points: [pt], refs: [f?.ref || null] }; return; }
  if (same(d.points[d.points.length - 1], pt)) return;
  d.points.push(pt); (d.refs ||= []).push(f?.ref || null);
}

function createWay(d) {
  const pts = dedupe(d.points);
  if (pts.length < 2) return;
  const refs = d.refs || [];
  const s = addShape({ type: 'poly', points: pts, closed: false, smooth: pts.length > 2, path: true, width: ed.pathW }, 'path');
  // Start- und Endpunkt an Referenzpunkte/-kanten anbinden
  const r0 = refs[0], r1 = refs[d.points.length - 1];
  let n = 0;
  if (r0 && r0.id !== s.id) { K.addConstraint({ id: s.id, kind: 'vertex', idx: 0 }, r0, 0, { mode: 'point', kind: 'attach' }); n++; }
  if (r1 && r1.id !== s.id) { K.addConstraint({ id: s.id, kind: 'vertex', idx: pts.length - 1 }, r1, 0, { mode: 'point', kind: 'attach' }); n++; }
  store.changed();
  toast(`Weg ${G.fmt(G.shapeLength(s))} m × ${G.fmt(ed.pathW)} m angelegt${n ? ` – ${n === 2 ? 'beide Enden' : 'ein Ende'} angeschlossen` : ''}`, 'ok');
}

/** Kantengerade, an der ein Wegende angeschlossen ist (für den Anschnitt) */
function wayEndLine(s, idx) {
  const c = (store.project.constraints || []).find(c => c.kind === 'attach' && c.a.id === s.id && c.a.idx === idx);
  if (!c || c.b.kind !== 'edge') return null;
  const g = K.refGeom(c.b);
  return g?.a ? g : null;
}

// ---------- Bezugssystem festlegen ----------
function ucsDown(raw) {
  const d = ed.draft;
  if (!d) {
    const shapes = orderedShapes().slice().reverse().filter(isShown);
    const f = K.featureAt(raw, 10 / V().s, shapes);
    if (f && f.ref.kind === 'edge') { const g = K.refGeom(f.ref); setUcs(g.a, G.angleDeg(g.a, g.b), `an ${K.refLabel(f.ref)}`); return; }
    const p = f?.geom.pt ? G.rp(f.geom.pt) : snapPoint(raw);
    ed.draft = { type: 'ucs', a: p };
    updateHint(); renderOverlay();
    return;
  }
  const p = snapPoint(raw, { base: d.a });
  if (same(p, d.a)) return;
  ed.draft = null;
  setUcs(d.a, G.angleDeg(d.a, p));
}

/** Bezugssystem setzen: Ursprung o (Welt), Winkel der X-Achse in Grad */
export function setUcs(o, a, how = '') {
  store.checkpoint();
  store.project.ucs = { ...(store.project.ucs || {}), on: true, x: G.r6(o.x), y: G.r6(o.y), a: G.r6(((a % 360) + 360) % 360) };
  if (ed.tool === 'ucs') setTool('select');
  store.changed();
  store.emit('settings');
  toast(`Bezugssystem ${how ? how + ' ' : ''}gesetzt – X-Achse ${G.fmt(store.project.ucs.a, 1)}°. Koordinaten, Raster, Ortho und Maßeingaben gelten jetzt im Bezugssystem`, 'ok');
}

// ---------- Bemaßung (verändernd / anzeigend) ----------
function dimFeature(raw) {
  const shapes = orderedShapes().slice().reverse().filter(isShown);
  return K.featureAt(raw, 10 / V().s, shapes, U.ucsOn());
}

function featurePoint(f, raw) {
  if (f.geom.pt) return { ...f.geom.pt };
  if (f.geom.a) return G.closestOnSeg(raw, f.geom.a, f.geom.b).pt;
  if (f.geom.circle) { const c = f.geom.circle, l = G.dist(raw, { x: c.cx, y: c.cy }) || 1; return { x: c.cx + (raw.x - c.cx) / l * c.r, y: c.cy + (raw.y - c.cy) / l * c.r }; }
  return raw;
}

function dimDown(raw, p) {
  const f = dimFeature(raw);
  const d = ed.draft;
  if (!d) { ed.draft = { type: 'dim', a: f ? featurePoint(f, raw) : p, ra: f?.ref || null }; return; }
  ed.draft = null;
  if (d.ra && f && JSON.stringify(d.ra) !== JSON.stringify(f.ref)) createAssocDim(d.ra, f.ref);
  else createDim(d.a, f ? featurePoint(f, raw) : p);
}

/** Bemaßung zwischen zwei Bezügen an Objekten anlegen */
function createAssocDim(ra, rb) {
  if (K.isUcsRef(ra)) {
    if (K.isUcsRef(rb)) { toast('Bitte mindestens einen Bezug an einem Objekt wählen', 'warn'); return; }
    [ra, rb] = [rb, ra]; // Bezugssystem ist immer der feste Bezug
  }
  const drive = store.project.settings.dimDrive !== false;
  const m = K.measure({ a: ra, b: rb, side: 0 });
  if (!m) { toast('Maß lässt sich nicht bestimmen', 'warn'); return; }
  store.checkpoint();
  const c = K.addConstraint(ra, rb, Math.max(0, m.cur), { kind: 'dim', ref: true });
  if (!c) { store.undoStack.pop(); return; }
  let note = '';
  if (drive) {
    const err = K.makeDriving(c);
    if (err) note = ` (anzeigend – ${err})`; else c.ref = false;
  }
  store.selectCon(c.id);
  store.changed();
  toast(c.ref ? `Anzeigendes Maß ${G.fmt(m.cur)} m${note}` : `Maß ${G.fmt(m.cur)} m – Wert rechts ändern, um die Geometrie anzupassen`, note ? 'warn' : 'ok');
  setTimeout(() => { const i = document.getElementById('conVal'); if (i) { i.focus(); i.select(); } }, 30);
}

// ---------- Abstand festlegen ----------
function distFeature(raw) {
  const d = ed.draft;
  const shapes = orderedShapes().slice().reverse().filter(s => (d ? isShown(s) && !K.sameBody(s.id, d.a.id) : isEditable(s)));
  return K.featureAt(raw, 12 / V().s, shapes, !!d && U.ucsOn());
}

function distDown(raw) {
  const f = distFeature(raw);
  if (!f) { toast(ed.draft ? 'Kein Bezug getroffen – Punkt, Mitte oder Kante anklicken' : 'Kein Objekt getroffen', 'warn'); return; }
  if (!ed.draft) {
    const s = store.byId(f.ref.id);
    if (!K.canTranslate(s)) { toast('Dieses Objekt ist fixiert (gesperrt oder Punkte/Kanten-Lage fixiert) und kann nicht verschoben werden', 'warn'); return; }
    ed.draft = { type: 'dist', a: f.ref };
    updateHint(); renderOverlay();
    return;
  }
  const a = ed.draft.a;
  ed.draft = null; ed.hover = null;
  updateHint();
  distDialog(a, f.ref);
}

async function distDialog(a, bClicked) {
  const anchor = store.byId(bClicked.id);
  const matId = anchor?.layers?.[0]?.materialId;
  const mats = store.project.materials.filter(m => store.project.shapes.some(s => G.isClosed(s) && !K.sameBody(s.id, a.id) && s.layers?.[0]?.materialId === m.id));
  const curOf = b => K.measure({ a, b, side: 0 })?.cur;
  const cur0 = curOf(bClicked);
  if (cur0 == null) { toast('Abstand lässt sich nicht bestimmen', 'warn'); return; }
  const aEdge = a.kind === 'edge', partial = a.kind === 'vertex' || a.kind === 'edge';
  const edgeCase = b => aEdge && ['edge', 'mat', 'ucsx', 'ucsy'].includes(b.kind);
  const grouped = !!store.byId(a.id)?.group;
  const r = await dialog({
    title: 'Abstand festlegen',
    body: `<p><b>Verschoben wird:</b> ${esc(K.refLabel(a))}</p>
      <div class="radio-list"><b>Bezug:</b>
        <label class="check"><input type="radio" name="bt" value="obj" checked> ${esc(K.refLabel(bClicked))}</label>
        ${mats.length ? `<label class="check"><input type="radio" name="bt" value="mat"> nächste Kante einer Fläche mit Material
          <select name="mat">${mats.map(m => `<option value="${m.id}"${m.id === matId ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` : ''}
      </div>
      <div class="radio-list" id="alignBox" ${edgeCase(bClicked) ? '' : 'hidden'}><b>Zwei Kanten:</b>
        <label class="check"><input type="radio" name="align" value="on" ${Math.abs(cur0) < 0.3 ? 'checked' : ''}> Kanten aufeinanderlegen (deckungsgleich auf einer Linie)</label>
        <label class="check"><input type="radio" name="align" value="par" ${Math.abs(cur0) < 0.3 ? '' : 'checked'}> parallel ausrichten im Abstand</label>
        <label class="check"><input type="radio" name="align" value=""> nur Abstand der Kantenmitte (ohne Ausrichten)</label>
      </div>
      <p class="muted">Aktueller Abstand: <b id="distCur">${G.fmt(cur0)} m</b></p>
      <label class="field" id="distField"><span>Abstand (m)</span><input name="dist" value="${G.fmt(Math.max(0, cur0))}" inputmode="decimal"></label>
      ${partial ? `<div class="radio-list"><b>Bewegen:</b>
        <label class="check"><input type="radio" name="mode" value="" checked> ${grouped ? 'die ganze Gruppe' : 'das ganze Objekt'} – dreht sich bei Bedarf mit</label>
        <label class="check"><input type="radio" name="mode" value="point"> nur ${aEdge ? 'diese Kante' : 'diesen Punkt'} – die Form wird angepasst</label></div>` : ''}
      <label class="check"><input type="checkbox" name="hold" checked> Dauerhaft halten – folgt, wenn der Bezug verschoben wird</label>`,
    buttons: [{ label: 'Festlegen', value: true, primary: true }, { label: 'Abbrechen', value: false }],
    onOpen: dlg => {
      const upd = () => {
        const bt = dlg.querySelector('input[name=bt]:checked')?.value;
        const b = bt === 'mat' ? { kind: 'mat', mat: dlg.querySelector('select[name=mat]').value } : bClicked;
        const c = curOf(b);
        dlg.querySelector('#distCur').textContent = c == null ? '–' : `${G.fmt(c)} m`;
        const box = dlg.querySelector('#alignBox');
        box.hidden = !edgeCase(b);
        const al = box.hidden ? '' : dlg.querySelector('input[name=align]:checked')?.value;
        dlg.querySelector('#distField').hidden = al === 'on';
      };
      dlg.addEventListener('change', upd);
      upd();
    },
  });
  if (r.value !== true) return;
  const b = r.data.bt === 'mat' ? { kind: 'mat', mat: r.data.mat } : bClicked;
  const align = edgeCase(b) ? r.data.align || null : null;
  const D = align === 'on' ? 0 : G.parseNum(r.data.dist);
  if (!isFinite(D)) { toast('Ungültiger Abstand', 'warn'); return; }
  if (b.id && K.dependsOn(b.id, a.id)) { toast('Nicht möglich: der Bezug gehört zur selben Gruppe oder hängt bereits von diesem Objekt ab', 'warn'); return; }
  const mode = partial && r.data.mode === 'point' ? 'point' : null;
  const s = store.byId(a.id);
  store.checkpoint();
  const c = K.addConstraint(a, b, D, { align, mode });
  if (!c) { store.undoStack.pop(); toast('Abstand lässt sich nicht bestimmen', 'warn'); return; }
  K.solveConstraints();
  K.slideToOverlap(c);
  // nur einmal anwenden: Bindung nach dem Lösen wieder entfernen
  if (!r.data.hold) store.project.constraints = store.project.constraints.filter(x => x !== c);
  store.setSel(s.id);
  setTool('select');
  store.changed();
  store.emit('selection');
  const what = align === 'on' ? 'Kanten aufeinandergelegt' : align === 'par' ? `Kanten parallel im Abstand ${G.fmt(D)} m` : `Abstand ${G.fmt(D)} m`;
  if (K.conflicts.has(c.id)) toast(`${what} – lässt sich mit den übrigen Bindungen und Sperren nicht ganz erfüllen`, 'warn');
  else toast(r.data.hold ? `${what} festgelegt und gebunden` : `${what} – einmalig ausgerichtet`, 'ok');
}

// Maßlinien der Bindungen (Weltkoordinaten)
function constraintLines() {
  const out = [];
  if (store.project.settings.dimsVisible === false) return out;
  for (const c of store.project.constraints || []) {
    const s = store.byId(c.a.id);
    if (!s || !isShown(s)) continue;
    let m;
    if (c.align) {
      const g = K.alignGeom(c);
      if (!g) continue;
      const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
      m = c.align === 'on' ? { p1: g.a1, p2: g.a2, g } : { p1: mid(g.f1, g.f2), p2: mid(g.a1, g.a2), g };
    } else m = K.measure(c);
    if (m) out.push({ c, m, s });
  }
  return out;
}

function selectDown(e, raw) {
  const sel = store.selected();
  const sp = S(raw);
  if (sel && isEditable(sel)) {
    const h = handleAt(sel, sp);
    if (h) {
      if (e.altKey && h.kind === 'vertex') { removeVertex(sel, h.idx); return; }
      if ((h.kind === 'vertex' && K.isLocked(sel, 'pts', h.idx)) || (h.kind === 'center' && K.isLocked(sel, 'c'))) { toast('Dieser Punkt ist fixiert', 'warn'); return; }
      ed.drag = { kind: 'handle', h, id: sel.id, started: false };
      return;
    }
  }
  // Beschriftung einer gewählten Fläche ziehen = Beschriftung verschieben
  const lh = !e.ctrlKey && !e.metaKey && labelAt(sp);
  if (lh && store.isSel(lh.id) && isEditable(store.byId(lh.id))) {
    const s = store.byId(lh.id), c = G.shapeCenter(s);
    const w = { x: (lh.x - V().ox) / V().s, y: (lh.y - V().oy) / V().s };
    ed.drag = { kind: 'label', id: s.id, start: raw, off0: { x: w.x - c.x, y: w.y - c.y }, started: false };
    if (store.selIds.length > 1) store.selectOnly(s.id);
    return;
  }
  const hit = hitTest(raw);
  if (e.ctrlKey || e.metaKey) {
    // Strg+Klick: Mehrfachauswahl
    if (hit) store.toggleSelect(hit.id);
    return;
  }
  for (const { c, m } of constraintLines()) {
    if (c.kind !== 'attach' && G.closestOnSeg(sp, S(m.p1), S(m.p2)).d < 6) { store.selectCon(c.id); return; }
  }
  if (hit) {
    if (!store.isSel(hit.id)) store.select(hit.id);
    // Gruppen bewegen sich immer als Ganzes
    const ids = [...new Set(store.selIds.flatMap(id => store.groupIds(id)))];
    ed.drag = { kind: 'move', id: hit.id, ids, start: raw, orig: ids.map(id => JSON.parse(JSON.stringify(store.byId(id)))), ref: nearestVertex(hit, raw), started: false };
    return;
  }
  const bg = store.project.background;
  if (bg && bg.visible && !bg.locked && raw.x >= bg.x && raw.x <= bg.x + bg.width && raw.y >= bg.y && raw.y <= bg.y + bg.height) {
    store.select(null);
    ed.drag = { kind: 'bg', start: raw, ox: bg.x, oy: bg.y, started: false };
    return;
  }
  store.select(null);
  startPan(e);
}

function onMove(e) {
  ed.mouseIn = true;
  ed.shift = e.shiftKey; ed.alt = e.altKey;
  const raw = toWorld(e);
  ed.raw = raw;
  const d = ed.drag;
  if (d) {
    if (d.kind === 'pan') {
      const v = V();
      v.ox = d.ox + (e.clientX - d.sx); v.oy = d.oy + (e.clientY - d.sy);
      render();
      store.emit('view');
      return;
    }
    if (d.kind === 'free') {
      const pts = ed.draft.points;
      if (G.dist(S(pts[pts.length - 1]), S(raw)) > 3) pts.push(raw);
      renderOverlay();
      return;
    }
    dragEdit(d, raw);
    return;
  }
  if (ed.tool === 'dist') { ed.cur = raw; ed.hover = distFeature(raw); }
  else if (ed.tool === 'path') { ed.hover = wayFeature(raw); ed.cur = ed.hover ? featurePoint(ed.hover, raw) : snapPoint(raw, { base: lastPoint() }); }
  else if (ed.tool === 'dim') { ed.hover = dimFeature(raw); ed.cur = ed.hover ? featurePoint(ed.hover, raw) : snapPoint(raw, { base: lastPoint() }); }
  else if (ed.tool !== 'select') ed.cur = snapPoint(raw, { base: lastPoint() });
  else ed.cur = raw;
  updateCoords();
  renderOverlay();
}

function dragEdit(d, raw) {
  if (d.kind === 'bg') {
    const bg = store.project.background;
    if (!d.started) { store.checkpoint(); d.started = true; }
    bg.x = d.ox + raw.x - d.start.x; bg.y = d.oy + raw.y - d.start.y;
    render();
    return;
  }
  const s = store.byId(d.id);
  if (!s) return;
  if (d.kind === 'label') {
    if (!d.started) { if (G.dist(S(raw), S(d.start)) < 3) return; store.checkpoint(); d.started = true; }
    s.labelPos = 'free';
    s.labelOff = { x: G.r6(d.off0.x + raw.x - d.start.x), y: G.r6(d.off0.y + raw.y - d.start.y) };
    render();
    return;
  }
  if (d.kind === 'move') {
    if (d.blocked) return;
    if (!d.started) {
      if (G.dist(S(raw), S(d.start)) < 3) return;
      const shapes = d.ids.map(id => store.byId(id)).filter(Boolean);
      if (shapes.some(x => K.hasPosLock(x))) { d.blocked = true; toast('Verschieben nicht möglich: Punkte oder Kanten-Lage sind fixiert', 'warn'); return; }
      if (shapes.some(x => !isEditable(x))) { d.blocked = true; toast('Verschieben nicht möglich: ein Objekt der Auswahl ist gesperrt oder ausgeblendet', 'warn'); return; }
      store.checkpoint(); d.started = true;
    }
    const target = { x: d.ref.x + raw.x - d.start.x, y: d.ref.y + raw.y - d.start.y };
    const sn = snapPoint(target, { base: d.ref, exclude: { ids: new Set(d.ids) } });
    d.ids.forEach((id, i) => {
      const x = store.byId(id), o = d.orig[i];
      if (!x) return;
      if (x.type === 'poly') x.points = o.points.map(p => ({ ...p }));
      else if (x.type === 'circle') { x.cx = o.cx; x.cy = o.cy; }
      else if (x.type === 'dim') { x.a = { ...o.a }; x.b = { ...o.b }; }
      G.translateShape(x, sn.x - d.ref.x, sn.y - d.ref.y);
    });
    ed.cur = sn;
  } else if (d.kind === 'handle') {
    if (!d.started) { store.checkpoint(); d.started = true; }
    const h = d.h;
    if (s.type === 'poly') {
      const n = s.points.length;
      const base = s.closed || h.idx > 0 ? s.points[(h.idx - 1 + n) % n] : n > 1 ? s.points[1] : null;
      let p = snapPoint(raw, { base, exclude: { id: s.id, idx: h.idx } });
      const prev = s.points.map(q => ({ ...q }));
      if (s.rect && n === 4) {
        G.moveRectCorner(s, h.idx, p);
        if (K.lockViolation(s)) s.points = prev;
      } else {
        p = K.constrainVertex(s, h.idx, p);
        if (p) { s.points[h.idx] = p; if (K.lockViolation(s)) s.points = prev; }
      }
      ed.cur = p || ed.cur;
    } else if (s.type === 'circle') {
      if (h.kind === 'center') {
        const p = snapPoint(raw, { exclude: { id: s.id, idx: 'center' } });
        s.cx = p.x; s.cy = p.y; ed.cur = p;
      } else {
        const c = { x: s.cx, y: s.cy };
        const p = snapPoint(raw, { exclude: { id: s.id, idx: 'radius' } });
        s.r = Math.max(0.01, G.r6(G.dist(c, p)));
        ed.cur = p;
      }
    } else if (s.type === 'dim') {
      const other = h.kind === 'a' ? s.b : s.a;
      const p = snapPoint(raw, { base: other, exclude: { id: s.id, idx: h.kind } });
      s[h.kind] = p; ed.cur = p;
    }
  }
  K.solveConstraints();
  updateCoords();
  render();
  store.emit('live');
}

function onUp(e) {
  const d = ed.drag;
  ed.drag = null;
  svg.classList.remove('panning');
  try { svg.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  if (!d) return;
  if (d.kind === 'pan') { store.emit('view'); return; }
  if (d.kind === 'free') {
    const raw = ed.draft.points;
    ed.draft = null;
    let pts = G.simplify(raw, 2 / V().s).map(G.rp);
    const closed = pts.length >= 3 && G.dist(S(pts[0]), S(pts[pts.length - 1])) < 25;
    if (closed && pts.length > 3) pts.pop();
    if (pts.length >= 2) addShape({ type: 'poly', points: pts, closed, smooth: true });
    render();
    return;
  }
  if (d.started) store.changed();
}

function onDbl(e) {
  if (ed.draft && (ed.tool === 'line' || ed.tool === 'poly')) { finishDraft(); return; }
  if (ed.tool !== 'select') return;
  const s = store.selected();
  if (!s || s.type !== 'poly' || !isEditable(s)) return;
  const raw = toWorld(e);
  const pts = s.points, n = pts.length, segs = n - 1 + (s.closed ? 1 : 0);
  let best = -1, bd = 8 / V().s, bp = null;
  for (let i = 0; i < segs; i++) {
    const c = G.closestOnSeg(raw, pts[i], pts[(i + 1) % n]);
    if (c.d < bd && c.t > 0.01 && c.t < 0.99) { bd = c.d; best = i; bp = c.pt; }
  }
  if (best < 0) return;
  store.checkpoint();
  const err = K.onInsertVertex(s, best);
  if (err) { store.undoStack.pop(); toast(err, 'warn'); return; }
  pts.splice(best + 1, 0, G.rp(bp));
  s.rect = false;
  store.changed();
  toast('Punkt eingefügt');
}

function removeVertex(s, idx) {
  if (s.type !== 'poly') return;
  const min = s.closed ? 3 : 2;
  if (s.points.length <= min) { toast('Zu wenige Punkte', 'warn'); return; }
  store.checkpoint();
  const err = K.onRemoveVertex(s, idx);
  if (err) { store.undoStack.pop(); toast(err, 'warn'); return; }
  s.points.splice(idx, 1);
  s.rect = false;
  store.changed();
}

function onWheel(e) {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  const k = Math.pow(1.0015, -e.deltaY * (e.deltaMode === 1 ? 30 : 1));
  zoomAt(e.clientX - r.left, e.clientY - r.top, k);
}

export function zoomAt(sx, sy, k) {
  const v = V();
  const ns = Math.max(1, Math.min(3000, v.s * k));
  const wx = (sx - v.ox) / v.s, wy = (sy - v.oy) / v.s;
  v.s = ns; v.ox = sx - wx * ns; v.oy = sy - wy * ns;
  render();
  store.emit('view');
}

export function zoomBy(k) { zoomAt(svg.clientWidth / 2, svg.clientHeight / 2, k); }

function contentBounds() {
  const p = store.project;
  let b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = o => { b.minX = Math.min(b.minX, o.minX); b.minY = Math.min(b.minY, o.minY); b.maxX = Math.max(b.maxX, o.maxX); b.maxY = Math.max(b.maxY, o.maxY); };
  for (const s of p.shapes) if (isShown(s)) add(G.shapeBBox(s));
  if (p.background?.visible) { const g = p.background; add({ minX: g.x, minY: g.y, maxX: g.x + g.width, maxY: g.y + g.height }); }
  if (!isFinite(b.minX)) b = { minX: -1, minY: -15, maxX: 20, maxY: 1 };
  return b;
}

export function zoomFit() {
  const b = contentBounds();
  const W = svg.clientWidth || 800, H = svg.clientHeight || 600;
  const bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY);
  const v = V();
  v.s = Math.min((W - 80) / bw, (H - 140) / bh);
  v.ox = W / 2 - ((b.minX + b.maxX) / 2) * v.s;
  v.oy = (H - 60) / 2 - ((b.minY + b.maxY) / 2) * v.s;
  render();
  store.emit('view');
}

// ---------- Tastatur & Befehlszeile ----------
function isPlanActive() { return svg && svg.offsetParent !== null; }

function onKey(e) {
  if (!isPlanActive()) return;
  if (document.querySelector('dialog[open]')) return;
  const tg = e.target;
  const inField = (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable) && tg !== cmd;
  if (inField) return;
  const k = e.key;
  if (k === 'Shift' || k === 'Alt') {
    ed.shift = e.shiftKey; ed.alt = e.altKey;
    if (k === 'Alt') e.preventDefault();
    refreshCursor();
    return;
  }

  if (tg === cmd) {
    if (k === 'Enter') { e.preventDefault(); const t = cmd.value; cmd.value = ''; runCommand(t); }
    else if (k === 'Escape') { e.preventDefault(); if (cmd.value) cmd.value = ''; else cancel(); svg.focus(); }
    else if (k === 'Backspace' && cmd.value === '' && ed.draft?.points) { e.preventDefault(); undoPoint(); }
    return;
  }

  if (e.ctrlKey || e.metaKey) {
    const kk = k.toLowerCase();
    if (kk === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); }
    else if (kk === 'y' || (kk === 'z' && e.shiftKey)) { e.preventDefault(); store.redo(); }
    else if (kk === 'd') { e.preventDefault(); duplicateSelected(); }
    else if (kk === 'g' && !e.shiftKey) { e.preventDefault(); groupSelected(); }
    else if (kk === 'g' && e.shiftKey) { e.preventDefault(); ungroupSelected(); }
    else if (kk === 'a' && ed.tool === 'select') { e.preventDefault(); store.selIds = store.project.shapes.filter(isEditable).map(x => x.id); store.selectedId = store.selIds[0] || null; store.emit('selection'); }
    return;
  }
  if (k === ' ') { ed.space = true; e.preventDefault(); return; }
  if (k === 'Escape') { cancel(); return; }
  if (k === 'Enter') { if (ed.draft) { e.preventDefault(); finishDraft(); } return; }
  if (k === 'Delete' || k === 'Backspace') {
    e.preventDefault();
    if (ed.draft?.points) undoPoint(); else deleteSelected();
    return;
  }
  if (k === 'F8') { e.preventDefault(); toggleSetting('ortho'); return; }
  if (k === 'F9') { e.preventDefault(); toggleSetting('snapGrid'); return; }
  if (k === 'F3') { e.preventDefault(); toggleSetting('snapObj'); return; }
  if (k.startsWith('Arrow') && store.selIds.length && ed.tool === 'select') {
    e.preventDefault();
    const shapes = [...new Set(store.selIds.flatMap(id => store.groupIds(id)))].map(id => store.byId(id));
    if (!shapes.every(isEditable)) return;
    const st = e.shiftKey ? store.project.settings.grid / 10 : store.project.settings.grid;
    const dx = k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0;
    const dy = k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0;
    store.checkpoint(); shapes.forEach(x => G.translateShape(x, dx, dy)); store.changed();
    return;
  }
  const printable = k.length === 1 && !e.altKey;
  // Während gezeichnet wird, gehen alle Eingaben in die Befehlszeile
  if (printable && (ed.draft || (ed.tool !== 'select' && /[0-9.,\-@<;]/.test(k)))) {
    e.preventDefault();
    cmd.focus();
    cmd.value += k;
    return;
  }
  if (printable && KEYS[k.toLowerCase()]) { setTool(KEYS[k.toLowerCase()]); return; }
}

export function toggleSetting(key) {
  const st = store.project.settings;
  st[key] = !st[key];
  store.emit('settings');
  render();
}

function refreshCursor() {
  if (ed.tool !== 'select' && !ed.drag) ed.cur = snapPoint(ed.raw, { base: lastPoint() });
  renderOverlay();
}

function undoPoint() {
  const d = ed.draft;
  d.points.pop();
  d.refs?.pop();
  if (!d.points.length) ed.draft = null;
  updateHint();
  renderOverlay();
}

export function cancel() {
  if (ed.draft) { ed.draft = null; updateHint(); renderOverlay(); return; }
  if (ed.tool !== 'select') { setTool('select'); return; }
  store.select(null);
}

export function deleteSelected() {
  if (store.selCon) {
    store.checkpoint();
    store.project.constraints = store.project.constraints.filter(c => c.id !== store.selCon);
    store.selCon = null;
    store.changed(); store.emit('selection');
    return;
  }
  const ids = new Set(store.selIds);
  if (!ids.size) return;
  store.checkpoint();
  store.project.shapes = store.project.shapes.filter(x => !ids.has(x.id));
  store.setSel(null);
  store.changed();
  store.emit('selection');
}

export function duplicateSelected() {
  const sel = store.selection();
  if (!sel.length) return;
  const off = store.project.settings.grid || 0.5;
  const gmap = {};
  store.checkpoint();
  const copies = sel.map(s => {
    const c = JSON.parse(JSON.stringify(s));
    c.id = uid();
    if (c.lk) c.lk = { len: c.lk.len || {} }; // Positionssperren gelten nicht für die Kopie
    if (c.group) {
      // Kopie einer Gruppe bekommt eine eigene Gruppe
      if (!gmap[c.group]) { gmap[c.group] = uid(); store.project.groups[gmap[c.group]] = { name: (store.project.groups[c.group]?.name || 'Gruppe') + ' (Kopie)' }; }
      c.group = gmap[c.group];
    }
    G.translateShape(c, off, off);
    store.project.shapes.push(c);
    return c;
  });
  store.selectedId = copies[0].id;
  store.selIds = copies.map(c => c.id);
  store.changed();
  store.emit('selection');
}

// ---------- Gruppen ----------
export function groupSelected() {
  const sel = store.selection();
  if (sel.length < 2) { toast('Zum Gruppieren mindestens zwei Objekte mit Strg+Klick auswählen', 'warn'); return; }
  store.checkpoint();
  const gid = uid(), p = store.project;
  const old = new Set(sel.map(s => s.group).filter(Boolean));
  const n = Object.keys(p.groups).length + 1;
  p.groups[gid] = { name: `Gruppe ${n}` };
  for (const s of p.shapes) if (store.isSel(s.id) || (s.group && old.has(s.group))) s.group = gid;
  for (const g of old) delete p.groups[g];
  // Bindungen innerhalb der Gruppe sind jetzt sinnlos
  const ids = new Set(p.shapes.filter(s => s.group === gid).map(s => s.id));
  p.constraints = (p.constraints || []).filter(c => !(ids.has(c.a.id) && ids.has(c.b.id)));
  store.setSel(sel[0].id);
  store.changed();
  store.emit('selection');
  toast(`${ids.size} Objekte gruppiert`, 'ok');
}

export function ungroupSelected() {
  const groups = new Set(store.selection().map(s => s.group).filter(Boolean));
  if (!groups.size) { toast('Keine Gruppe ausgewählt', 'warn'); return; }
  store.checkpoint();
  const p = store.project;
  for (const s of p.shapes) if (groups.has(s.group)) delete s.group;
  for (const g of groups) delete p.groups[g];
  store.changed();
  store.emit('selection');
  toast('Gruppierung aufgehoben', 'ok');
}

function splitPair(t, commaIsSep) {
  let parts;
  if (/[;x×*]/i.test(t)) parts = t.split(/[;x×*]/i);
  else if (commaIsSep && (t.match(/,/g) || []).length === 1) parts = t.split(',');
  else if ((t.match(/,/g) || []).length === 1 && t.includes('.')) parts = t.split(',');
  else return null;
  if (parts.length !== 2) return null;
  const a = G.parseNum(parts[0]), b = G.parseNum(parts[1]);
  return isFinite(a) && isFinite(b) ? [a, b] : null;
}

// Punkt aus Texteingabe relativ zum Basispunkt
function parsePoint(text, base) {
  let t = text.replace(/\s+/g, '');
  const rel = t.startsWith('@');
  if (rel) t = t.slice(1);
  if (t.includes('<')) {
    if (!base) return null;
    const [ls, as] = t.split('<');
    const L = G.parseNum(ls), A = G.parseNum(as);
    if (!isFinite(L) || !isFinite(A)) return null;
    const r = ((A + U.ucsAngle()) * Math.PI) / 180; // Winkel relativ zur X-Achse des Bezugssystems
    return G.rp({ x: base.x + Math.cos(r) * L, y: base.y - Math.sin(r) * L });
  }
  const pair = splitPair(t, !base || rel);
  if (pair) {
    if (rel) { if (!base) return null; const v = U.vecFromUcs(pair[0], pair[1]); return G.rp({ x: base.x + v.x, y: base.y + v.y }); }
    return G.rp(U.fromUcs({ x: pair[0], y: pair[1] }));
  }
  const L = G.parseNum(t);
  if (isFinite(L) && base) {
    let dir = { x: ed.cur.x - base.x, y: ed.cur.y - base.y };
    const dl = Math.hypot(dir.x, dir.y);
    dir = dl > 1e-9 ? { x: dir.x / dl, y: dir.y / dl } : { x: 1, y: 0 };
    return G.rp({ x: base.x + dir.x * L, y: base.y + dir.y * L });
  }
  return null;
}

export function runCommand(text) {
  text = (text || '').trim();
  const t = ed.tool, d = ed.draft;
  const low = text.toLowerCase();
  if (text === '') { if (d) finishDraft(); return; }
  if (KEYS[low] && !d) { setTool(KEYS[low]); return; }
  if (d?.points && ['c', 's', 'close'].includes(low)) { finishDraft(true); return; }
  if (d?.points && ['u', 'z', 'undo'].includes(low)) { undoPoint(); return; }
  const bad = () => toast(`Eingabe nicht verstanden: „${text}“`, 'warn');

  if (t === 'path' && !d) {
    const n = G.parseNum(text);
    if (isFinite(n) && n > 0 && !/[;x<@]/.test(text)) { ed.pathW = n; store.emit('pathW'); updateHint(); renderOverlay(); toast(`Wegbreite ${G.fmt(n)} m`); return; }
  }
  if (t === 'tree') {
    const n = G.parseNum(text);
    if (isFinite(n) && n > 0 && !/[;x<@]/.test(text)) { ed.treeD = n; updateHint(); renderOverlay(); return; }
    const p = parsePoint(text, null);
    if (p) createCircle(p, ed.treeD / 2, 'tree'); else bad();
    return;
  }
  if ((t === 'rect' || t === 'stair') && d) {
    let pair = splitPair(text.replace(/\s+/g, ''), true);
    if (!pair) { const n = G.parseNum(text); if (isFinite(n)) pair = [n, n]; }
    if (!pair) return bad();
    const A = U.toUcs(d.a), C = U.toUcs(ed.cur);
    const sx = Math.sign(C.x - A.x) || 1, sy = Math.sign(C.y - A.y) || -1;
    ed.draft = null;
    (t === 'stair' ? createStair : createRect)(d.a, G.rp(U.fromUcs({ x: A.x + pair[0] * sx, y: A.y + pair[1] * sy })));
    updateHint();
    return;
  }
  if (t === 'circle' && d) {
    let r;
    if (/^[dØø]/i.test(text)) r = G.parseNum(text.slice(1)) / 2; else r = G.parseNum(text);
    if (!(r > 0)) return bad();
    ed.draft = null;
    createCircle(d.c, r);
    updateHint();
    return;
  }
  if (t === 'select') { bad(); return; }
  if (t === 'ucs' && d) {
    const n = G.parseNum(text.replace(/^</, '').replace('°', ''));
    if (isFinite(n) && !/[;x@]/i.test(text)) { ed.draft = null; setUcs(d.a, n); updateHint(); return; }
  }

  const p = parsePoint(text, lastPoint());
  if (!p) return bad();
  ed.cur = p;
  switch (t) {
    case 'line': case 'poly': addPathPoint(p); break;
    case 'path': if (!d) ed.draft = { type: 'path', points: [p], refs: [null] }; else if (!same(d.points[d.points.length - 1], p)) { d.points.push(p); (d.refs ||= []).push(null); } break;
    case 'rect': ed.draft = { type: 'rect', a: p }; break;
    case 'stair': ed.draft = { type: 'rect', a: p, stair: true }; break;
    case 'circle': ed.draft = { type: 'circle', c: p }; break;
    case 'dim': if (!d) ed.draft = { type: 'dim', a: p }; else { ed.draft = null; createDim(d.a, p); } break;
    case 'calib': if (!d) ed.draft = { type: 'calib', a: p }; else { ed.draft = null; doCalibrate(d.a, p); } break;
    case 'ucs': if (!d) ed.draft = { type: 'ucs', a: p }; else { ed.draft = null; setUcs(d.a, G.angleDeg(d.a, p)); } break;
  }
  updateHint();
  renderOverlay();
}

function updateCoords() {
  if (!coordEl) return;
  const p = ed.cur, q = U.toUcs(p);
  let s = `${U.ucsOn() ? 'BKS  ' : ''}X ${G.fmt(q.x)}  Y ${G.fmt(q.y)}`;
  const b = lastPoint();
  if (b && ed.tool !== 'select') s += `   ·   L ${G.fmt(G.dist(b, p))} m  ∠ ${G.fmt(U.relAngle(G.angleDeg(b, p)), 1)}°`;
  coordEl.textContent = s;
}

// ---------- Darstellung ----------
function topMat(s) { return store.mat(s.layers?.[0]?.materialId); }

function gridPaths() {
  const st = store.project.settings, v = V();
  let g = st.grid || 0.5;
  while (g * v.s < 9) g *= g * v.s < 3 ? 10 : 2;
  const major = g * 5;
  const isMaj = t => Math.abs(t / major - Math.round(t / major)) < 1e-6;
  if (U.ucsOn() && U.ucs().grid !== false && (U.ucsAngle() || U.origin().x || U.origin().y)) {
    // Raster im Bezugssystem (gedreht / verschoben)
    const cs = [[0, 0], [ed.vw, 0], [0, ed.vh], [ed.vw, ed.vh]].map(([sx, sy]) => U.toUcs({ x: (sx - v.ox) / v.s, y: (sy - v.oy) / v.s }));
    const u0 = Math.min(...cs.map(c => c.x)), u1 = Math.max(...cs.map(c => c.x)), w0 = Math.min(...cs.map(c => c.y)), w1 = Math.max(...cs.map(c => c.y));
    let a = '', b = '';
    const seg = (p, q) => { const P = S(U.fromUcs(p)), Q = S(U.fromUcs(q)); return `M${n2(P.x)} ${n2(P.y)}L${n2(Q.x)} ${n2(Q.y)}`; };
    for (let u = Math.floor(u0 / g) * g; u <= u1; u += g) { const l = seg({ x: u, y: w0 }, { x: u, y: w1 }); if (isMaj(u)) b += l; else a += l; }
    for (let w = Math.floor(w0 / g) * g; w <= w1; w += g) { const l = seg({ x: u0, y: w }, { x: u1, y: w }); if (isMaj(w)) b += l; else a += l; }
    return [a, b];
  }
  const x0 = -v.ox / v.s, y0 = -v.oy / v.s, x1 = (ed.vw - v.ox) / v.s, y1 = (ed.vh - v.oy) / v.s;
  let a = '', b = '';
  for (let x = Math.floor(x0 / g) * g; x <= x1; x += g) {
    const isMajor = Math.abs(x / major - Math.round(x / major)) < 1e-6;
    const sx = Math.round(SX(x)) + 0.5;
    (isMajor ? (b += `M${sx} 0V${ed.vh}`) : (a += `M${sx} 0V${ed.vh}`));
  }
  for (let y = Math.floor(y0 / g) * g; y <= y1; y += g) {
    const isMajor = Math.abs(y / major - Math.round(y / major)) < 1e-6;
    const sy = Math.round(SY(y)) + 0.5;
    (isMajor ? (b += `M0 ${sy}H${ed.vw}`) : (a += `M0 ${sy}H${ed.vw}`));
  }
  return [a, b];
}

function fillFor(s, present, need) {
  const m = topMat(s);
  const color = s.color || m?.color || '#9e9e9e';
  const pat = m?.pattern || 'none';
  if (present && pat !== 'none') {
    const id = patternId(pat, color, m?.bloom);
    if (!need.has(id)) need.set(id, patternSVG(id, pat, color, m?.bloom));
    return { fill: `url(#${id})`, color, pat, bloom: m?.bloom };
  }
  return { fill: color, color, pat, bloom: m?.bloom };
}

const ROOF_DEFAULT = { haus: 'gable', gartenhaus_b: 'gable', gartenhaus: 'gable', garage: 'flat', nebengebaeude: 'flat' };
export const roofOf = s => s.roof || ROOF_DEFAULT[s.layers?.[0]?.materialId] || 'flat';

function isRectLike(pts) {
  if (pts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4], c = pts[(i + 2) % 4];
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    const l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    if (!l || Math.abs(ux * vx + uy * vy) / l > 0.02) return false;
  }
  return true;
}

// Dachaufsicht: Firstlinien und Dachflächen-Schattierung (nur bei rechteckigen Grundrissen)
function roofSVG(s, stroke, pat) {
  const pts = s.points;
  const ln = (a, b) => `M${a.x} ${a.y}L${b.x} ${b.y}`;
  const line = d => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.1" vector-effect="non-scaling-stroke" stroke-linecap="round"/>`;
  const face = (poly, o) => `<path d="M${poly.map(p => `${p.x} ${p.y}`).join('L')}Z" fill="#1b2a14" fill-opacity="${o}" stroke="none"/>`;
  if (pat === 'carport' || pat === 'glass') {
    if (pat === 'glass' || !isRectLike(pts)) return '';
    // Pfosten an den Ecken
    const k = 0.12;
    return pts.map(p => `<rect x="${p.x - k / 2}" y="${p.y - k / 2}" width="${k}" height="${k}" fill="${stroke}"/>`).join('');
  }
  const roof = roofOf(s);
  if (s.smooth || !isRectLike(pts)) return '';
  if (roof === 'flat') {
    // Attika: umlaufend eingerückte Kante
    const c = G.centroid(pts);
    const inset = pts.map(p => { const dx = c.x - p.x, dy = c.y - p.y, l = Math.hypot(dx, dy) || 1, k = Math.min(0.35, l * 0.15) * Math.SQRT2; return { x: p.x + (dx / l) * k, y: p.y + (dy / l) * k }; });
    return line(G.lineD(inset, true));
  }
  // Längsrichtung bestimmen: p0→p1 ist die lange Seite?
  let [a, b, c, d] = pts;
  if (G.dist(a, b) < G.dist(b, c)) [a, b, c, d] = [b, c, d, a];
  const L = G.dist(a, b), W = G.dist(b, c);
  const m1 = { x: (d.x + a.x) / 2, y: (d.y + a.y) / 2 }, m2 = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
  if (roof === 'pent') {
    // Pultdach: Gefälle über die kurze Seite, Schraffur-Andeutung
    let o = '';
    for (let i = 1; i < 6; i++) {
      const t = i / 6, p = { x: a.x + (d.x - a.x) * t, y: a.y + (d.y - a.y) * t }, q = { x: b.x + (c.x - b.x) * t, y: b.y + (c.y - b.y) * t };
      o += line(ln(p, q)).replace('stroke-width="1.1"', 'stroke-width="0.6" opacity="0.6"');
    }
    return face([d, c, { x: (b.x + c.x * 2) / 3, y: (b.y + c.y * 2) / 3 }, { x: (a.x + d.x * 2) / 3, y: (a.y + d.y * 2) / 3 }], 0.08) + o;
  }
  if (roof === 'hip') {
    const ux = (m2.x - m1.x) / L, uy = (m2.y - m1.y) / L;
    const k = Math.min(W / 2, L / 2);
    const r1 = { x: m1.x + ux * k, y: m1.y + uy * k }, r2 = { x: m2.x - ux * k, y: m2.y - uy * k };
    return face([d, c, r2, r1], 0.16) + face([b, c, r2], 0.07) + face([a, d, r1], 0.07)
      + line(ln(r1, r2) + ln(a, r1) + ln(d, r1) + ln(b, r2) + ln(c, r2));
  }
  // Satteldach
  return face([m1, m2, c, d], 0.15) + line(ln(m1, m2));
}

// Verlegemuster (Steine/Platten/Dielen) einer Fläche, zwischengespeichert je Form
const layCache = new Map();
function layFill(s, lay, poly, color, present, need) {
  color = lay.color || color;
  const clipId = 'lc-' + s.id;
  const key = JSON.stringify([poly, s.points?.[lay.origin | 0], lay, color, present, Math.round(Math.log2(V().s) * 2)]);
  let r = layCache.get(s.id);
  if (!r || r.key !== key) {
    if (layCache.size > 300) layCache.clear();
    r = { key, ...layedSVG({ s, lay, poly, color, clipId, pxPerM: V().s, present }) };
    layCache.set(s.id, r);
  }
  need.set(clipId, r.clip);
  return `<g clip-path="url(#${clipId})"${present ? '' : ' opacity="0.8"'}>${r.body}</g>`;
}

function shapeSVG(s, present, need) {
  const { fill, color, pat } = fillFor(s, present, need);
  const stroke = shade(color, -0.4);
  const op = s.opacity ?? 1;
  if (s.type === 'poly') {
    const d = s.smooth ? G.smoothD(s.points, s.closed) : G.lineD(s.points, s.closed);
    if (s.closed) {
      if (pat === 'plot') {
        // Grundstücksgrenze: Strich-Punkt-Linie wie im Lageplan
        return `<g opacity="${op}"><path d="${d}" fill="${fill}" fill-opacity="${present ? 1 : 0.45}" stroke="none"/>`
          + `<path d="${d}" fill="none" stroke="#8d3b2f" stroke-width="2.2" stroke-dasharray="16 5 3 5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></g>`;
      }
      const isBuilding = pat === 'roof' || pat === 'glass' || pat === 'carport';
      if (s.stair && s.points.length === 4) {
        // Treppe: Fläche, Stufenlinien, Lauflinie mit Pfeil nach oben
        return `<g opacity="${op}"><path d="${d}" fill="${fill}" fill-opacity="${present ? 1 : 0.6}" stroke="${stroke}" stroke-width="${present ? 1.4 : 1.6}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${stairSVG(s, stroke, present)}</g>`;
      }
      const lay = !isBuilding && layOf(s, topMat(s));
      if (lay) return `<g opacity="${op}">${layFill(s, lay, G.outline(s), color, present, need)}<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${present ? 1.2 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></g>`;
      const shadow = present && (pat === 'roof' || pat === 'hedge' || pat === 'glass') ? ' filter="url(#pg-shadow)"' : '';
      const dash = pat === 'carport' ? ' stroke-dasharray="8 4"' : '';
      return `<g opacity="${op}"><path d="${d}" fill="${fill}" fill-opacity="${present || isBuilding ? (pat === 'glass' ? 0.8 : 1) : 0.6}" stroke="${stroke}" stroke-width="${present ? 1.2 : 1.5}"${dash} vector-effect="non-scaling-stroke" stroke-linejoin="round"${shadow}/>`
        + (isBuilding ? roofSVG(s, stroke, pat) : '') + `</g>`;
    }
    if (s.path) {
      // Weg: Fläche aus der Mittellinie, Enden an Kanten angeschnitten
      const center = s.smooth ? G.flattenSmooth(s.points, false) : s.points;
      const poly = G.pathOutline(center, Math.max(s.width || 1, 0.05), wayEndLine(s, 0), wayEndLine(s, s.points.length - 1));
      const pd = G.lineD(poly, true);
      const lay = layOf(s, topMat(s));
      if (lay) return `<g opacity="${op}">${layFill(s, lay, poly, color, present, need)}<path d="${pd}" fill="none" stroke="${stroke}" stroke-width="${present ? 1.2 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></g>`;
      return `<g opacity="${op}"><path d="${pd}" fill="${fill}" fill-opacity="${present ? 1 : 0.6}" stroke="${stroke}" stroke-width="${present ? 1.2 : 1.5}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`
        + (present ? '' : `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="10 4 2 4" opacity="0.8"/>`) + '</g>';
    }
    const w = Math.max(s.width || 0.05, 0.005);
    return `<g opacity="${op}"><path d="${d}" fill="none" stroke="${present ? fill : color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${present && pat === 'hedge' ? ' filter="url(#pg-shadow-l)"' : ''}/>`
      + `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="${present ? 'none' : '6 3'}" opacity="${present ? 0.35 : 0.9}"/></g>`;
  }
  if (s.type === 'circle') {
    if (isTreePat(pat)) return plantSVG(s, pat, color, stroke, op, present, need, topMat(s)?.bloom);
    const lay = layOf(s, topMat(s));
    if (lay) return `<g opacity="${op}">${layFill(s, lay, G.outline(s), color, present, need)}<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="none" stroke="${stroke}" stroke-width="${present ? 1 : 1.5}" vector-effect="non-scaling-stroke"/></g>`;
    return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${fill}" fill-opacity="${present ? 1 : 0.6}" stroke="${stroke}" stroke-width="${present ? 1 : 1.5}" vector-effect="non-scaling-stroke" opacity="${op}"/>`;
  }
  return '';
}

// Einzelpflanze in Draufsicht: Laubbaum, Nadelbaum, Obstbaum, Strauch
function plantSVG(s, pat, color, stroke, op, present, need, bloom) {
  const { cx, cy, r } = s;
  const R = rng(parseInt(s.id.replace(/[^0-9a-z]/gi, '').slice(0, 7), 36) || 7);
  if (!present) {
    // Planzeichen: Kronenumriss + Stammkreuz, Nadelbaum mit Zacken, Obstbaum mit Punkten
    const k = r * 0.18;
    let o = `<g opacity="${op}">`;
    if (pat === 'conifer') {
      const n = 14; let d = '';
      for (let i = 0; i <= 2 * n; i++) { const a = (i / (2 * n)) * Math.PI * 2, rr = i % 2 ? r * 0.78 : r; d += `${i ? 'L' : 'M'}${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr}`; }
      o += `<path d="${d}Z" fill="${color}" fill-opacity="0.45" stroke="${stroke}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`;
    } else o += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" fill-opacity="0.45" stroke="${stroke}" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-dasharray="${pat === 'shrub' ? '2 2' : '4 3'}"/>`;
    if (pat === 'fruit' && bloom) for (let i = 0; i < 5; i++) { const a = R() * 6.28, d = r * (0.3 + R() * 0.45); o += `<circle cx="${cx + Math.cos(a) * d}" cy="${cy + Math.sin(a) * d}" r="${Math.max(r * 0.07, 0.04)}" fill="${bloom}"/>`; }
    return o + `<path d="M${cx - k} ${cy}H${cx + k}M${cx} ${cy - k}V${cy + k}" stroke="${stroke}" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>`;
  }
  const gid = 'tg-' + color.replace('#', '');
  if (!need.has(gid)) need.set(gid, treeGradient(gid, color));
  let o = `<g opacity="${op}" filter="url(#pg-shadow)">`;
  if (pat === 'conifer') {
    // Nadelbaum: Stern aus Zweigen, radiale Linien
    const n = 16; let d = '';
    for (let i = 0; i <= 2 * n; i++) { const a = (i / (2 * n)) * Math.PI * 2 + R() * 0.05, rr = i % 2 ? r * (0.62 + R() * 0.08) : r * (0.95 + R() * 0.05); d += `${i ? 'L' : 'M'}${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr}`; }
    o += `<path d="${d}Z" fill="url(#${gid})"/>`;
    let lines = '';
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; lines += `M${cx} ${cy}L${cx + Math.cos(a) * r * 0.9} ${cy + Math.sin(a) * r * 0.9}`; }
    o += `<path d="${lines}" stroke="${shade(color, -0.35)}" stroke-width="${Math.max(r * 0.03, 0.015)}" opacity="0.6"/>`;
    o += `<circle cx="${cx}" cy="${cy}" r="${r * 0.4}" fill="${shade(color, 0.15)}" opacity="0.35"/>`;
  } else {
    // Laubbaum / Obstbaum / Strauch: Kronen-Blasen
    const n = pat === 'shrub' ? 7 : 9, sz = pat === 'shrub' ? 0.4 : 0.34;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.5;
      const rr = r * (sz + R() * 0.1), dd = r - rr * 0.95;
      o += `<circle cx="${cx + Math.cos(a) * dd}" cy="${cy + Math.sin(a) * dd}" r="${rr}" fill="url(#${gid})"/>`;
    }
    o += `<circle cx="${cx}" cy="${cy}" r="${r * 0.62}" fill="url(#${gid})"/>`;
    if (bloom) {
      // Blüten (Strauch/Zierbaum) bzw. Früchte (Obstbaum)
      const cnt = pat === 'fruit' ? 9 : 14, fr = pat === 'fruit' ? 0.075 : 0.05;
      for (let i = 0; i < cnt; i++) {
        const a = R() * Math.PI * 2, d = r * Math.sqrt(R()) * 0.82;
        o += `<circle cx="${cx + Math.cos(a) * d}" cy="${cy + Math.sin(a) * d}" r="${Math.max(r * fr, 0.025)}" fill="${bloom}" stroke="${shade(bloom, -0.3)}" stroke-width="${Math.max(r * 0.01, 0.004)}"/>`;
      }
    }
    if (pat !== 'shrub') o += `<circle cx="${cx}" cy="${cy}" r="${Math.max(r * 0.06, 0.03)}" fill="${shade(color, -0.5)}" opacity="0.5"/>`;
  }
  return o + '</g>';
}

const TXT = (x, y, str, { size = 12, weight = 500, fill = '#24311f', anchor = 'middle', rot = 0, halo = '#ffffff' } = {}) =>
  `<text x="${n2(x)}" y="${n2(y)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle" stroke="${halo}" stroke-width="2.6" stroke-opacity="0.85" stroke-linejoin="round" paint-order="stroke"${rot ? ` transform="rotate(${n2(rot)} ${n2(x)} ${n2(y)})"` : ''}>${esc(str)}</text>`;

function uprightAngle(a, b) {
  let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (ang > 90) ang -= 180;
  if (ang < -90) ang += 180;
  return ang;
}

function edgeLabels(pts, closed, center, color = '#37474f', shp = null) {
  let out = '';
  const n = pts.length, segs = n - 1 + (closed ? 1 : 0);
  for (let i = 0; i < segs; i++) {
    const a = S(pts[i]), b = S(pts[(i + 1) % n]);
    const L = G.dist(pts[i], pts[(i + 1) % n]);
    if (G.dist(a, b) < 36) continue;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
    if (center) {
      const c = S(center);
      if ((m.x + nx - c.x) ** 2 + (m.y + ny - c.y) ** 2 < (m.x - c.x) ** 2 + (m.y - c.y) ** 2) { nx = -nx; ny = -ny; }
    }
    const lockedLen = shp && K.isLocked(shp, 'len', i);
    out += TXT(m.x + nx * 11, m.y + ny * 11, `${lockedLen ? '🔒 ' : ''}${G.fmt(L)} m`, { size: 11, fill: lockedLen ? '#b45309' : color, weight: lockedLen ? 700 : 500, rot: uprightAngle(a, b) });
  }
  return out;
}

function dimSVG(s, sel) {
  const a = S(s.a), b = S(s.b);
  const L = G.dist(s.a, s.b);
  const col = sel ? '#1e7b4f' : '#37474f';
  let dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const nx = -dy, ny = dx;
  const tick = p => `M${n2(p.x - 5 * (dx - nx))} ${n2(p.y - 5 * (dy - ny))}L${n2(p.x + 5 * (dx - nx))} ${n2(p.y + 5 * (dy - ny))}`;
  const ext = p => `M${n2(p.x - nx * 7)} ${n2(p.y - ny * 7)}L${n2(p.x + nx * 7)} ${n2(p.y + ny * 7)}`;
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const up = ny > 0 || (Math.abs(ny) < 1e-9 && nx > 0) ? -1 : 1;
  return `<path d="M${n2(a.x)} ${n2(a.y)}L${n2(b.x)} ${n2(b.y)}${tick(a)}${tick(b)}${ext(a)}${ext(b)}" stroke="${col}" stroke-width="1.2" fill="none"/>`
    + TXT(m.x + nx * 11 * up, m.y + ny * 11 * up, `${G.fmt(L)} m`, { size: 12, weight: 600, fill: col, rot: uprightAngle(a, b) });
}

// Bildschirmposition der Flächenbeschriftung: Zentrum, Ecke (nw/ne/sw/se) oder frei verschoben
function labelAnchor(s, pos) {
  const c = G.shapeCenter(s);
  if (pos === 'free') return S({ x: c.x + (s.labelOff?.x || 0), y: c.y + (s.labelOff?.y || 0) });
  const sc = S(c);
  if (!['nw', 'ne', 'sw', 'se'].includes(pos)) return sc;
  const b = G.shapeBBox(s);
  const corner = { x: pos[1] === 'w' ? b.minX : b.maxX, y: pos[0] === 'n' ? b.minY : b.maxY };
  let best = null, bd = Infinity;
  for (const p of G.outline(s)) { const d = G.dist(p, corner); if (d < bd) { bd = d; best = p; } }
  const q = S(best || c), L = G.dist(q, sc) || 1, k = Math.min(48, L * 0.5);
  return { x: q.x + ((sc.x - q.x) / L) * k, y: q.y + ((sc.y - q.y) / L) * k };
}
// Trefferflächen der Beschriftungen (Bildschirm) zum Verschieben mit der Maus
function labelHit(s, x, y, w, h) { if (!ed.exporting) ed.labelHits.push({ id: s.id, x, y, w, h }); }
function labelAt(sp) {
  for (let i = ed.labelHits.length - 1; i >= 0; i--) {
    const h = ed.labelHits[i];
    if (Math.abs(sp.x - h.x) <= h.w / 2 + 3 && Math.abs(sp.y - h.y) <= h.h / 2 + 3) return h;
  }
  return null;
}

// Achsen des Bezugssystems
function ucsSVG() {
  if (!U.ucsOn() || ed.exporting) return '';
  const o = S(U.origin()), { ux, uy } = U.axes(), far = 20000;
  const line = (u, col) => `<line x1="${n2(o.x - u.x * far)}" y1="${n2(o.y - u.y * far)}" x2="${n2(o.x + u.x * far)}" y2="${n2(o.y + u.y * far)}" stroke="${col}" stroke-width="1" stroke-dasharray="12 4 2 4" opacity="0.5"/>`;
  const arrow = (u, col, lab) => {
    const L = 62, e = { x: o.x + u.x * L, y: o.y + u.y * L }, nx = -u.y, ny = u.x;
    return `<line x1="${n2(o.x)}" y1="${n2(o.y)}" x2="${n2(e.x)}" y2="${n2(e.y)}" stroke="${col}" stroke-width="2.4"/>`
      + `<path d="M${n2(e.x + u.x * 10)} ${n2(e.y + u.y * 10)}L${n2(e.x + nx * 5)} ${n2(e.y + ny * 5)}L${n2(e.x - nx * 5)} ${n2(e.y - ny * 5)}Z" fill="${col}"/>`
      + TXT(e.x + u.x * 22, e.y + u.y * 22, lab, { size: 12.5, weight: 700, fill: col });
  };
  return line(ux, '#c62828') + line(uy, '#2e7d32') + arrow(ux, '#c62828', "X'") + arrow(uy, '#2e7d32', "Y'")
    + `<rect x="${n2(o.x - 4.5)}" y="${n2(o.y - 4.5)}" width="9" height="9" fill="#fff" stroke="#24311f" stroke-width="1.6"/>`;
}

function labelsSVG(present) {
  const p = store.project, st = p.settings;
  let out = '';
  ed.labelHits = [];
  for (const s of orderedShapes(p.shapes)) {
    if (!isShown(s)) continue;
    const sel = store.selIds.length === 1 && s.id === store.selectedId;
    if (s.type === 'dim') { out += dimSVG(s, store.isSel(s.id)); continue; }
    const m = topMat(s);
    const b = G.shapeBBox(s);
    const sw = (b.maxX - b.minX) * V().s, sh = (b.maxY - b.minY) * V().s;
    const showDims = (st.showDims || sel) && !ed.exporting && st.dimsVisible !== false;
    if (G.isClosed(s)) {
      const c = G.shapeCenter(s);
      const sc = S(c);
      const A = G.shapeArea(s);
      const isTree = isTreePat(m?.pattern) && s.type === 'circle';
      const SI = stairInfo(s);
      if (SI && st.labelsVisible !== false && s.labelPos !== 'none') {
        // „unten“ / „oben“ außen an den Austritten
        const mb = S({ x: (SI.bottom[0].x + SI.bottom[1].x) / 2, y: (SI.bottom[0].y + SI.bottom[1].y) / 2 });
        const mt = S({ x: (SI.top[0].x + SI.top[1].x) / 2, y: (SI.top[0].y + SI.top[1].y) / 2 });
        const L = G.dist(mb, mt) || 1, ux = (mt.x - mb.x) / L, uy = (mt.y - mb.y) / L;
        out += TXT(mt.x + ux * 12, mt.y + uy * 12, 'oben', { size: 11.5, weight: 700, fill: '#1e5b3a' });
        out += TXT(mb.x - ux * 12, mb.y - uy * 12, 'unten', { size: 11, weight: 600, fill: '#5d4037' });
      }
      const lp = s.labelPos || 'auto', plot = levelOf(s) === 'grundstueck';
      const labOn = st.labelsVisible !== false && lp !== 'none';
      if (!labOn) { /* Beschriftung ausgeblendet */ }
      else if (plot && lp === 'auto') {
        // Grundstücksbeschriftung unten links außerhalb, damit sie nicht unter anderen Flächen liegt
        const bl = S({ x: b.minX, y: b.maxY });
        const txt = `${s.name || m?.name || 'Grundstück'} · ${G.fmt(A, 1)} m²`;
        out += TXT(bl.x + 6, bl.y + 12, txt, { size: 11.5, weight: 600, fill: '#8d3b2f', anchor: 'start' });
        labelHit(s, bl.x + 6 + txt.length * 3.3, bl.y + 12, txt.length * 6.6, 16);
      } else if (isTree && lp === 'auto') {
        if (showDims || (present && sw > 60)) out += TXT(sc.x, sc.y + sh / 2 + 10, `${s.name || m?.name || ''}${showDims ? ' · Ø ' + G.fmt(s.r * 2) + ' m' : ''}`, { size: 11, fill: '#2b3a26' });
      } else if ((sw > 46 && sh > 26) || lp !== 'auto') {
        let an = labelAnchor(s, lp === 'auto' ? 'center' : lp);
        if (SI && lp === 'auto') {
          // Treppe: Info neben die Lauflinie
          const a = S(SI.bottom[0]), b = S(SI.bottom[1]), L = G.dist(a, b) || 1;
          an = { x: an.x + ((b.x - a.x) / L) * L * 0.25, y: an.y + ((b.y - a.y) / L) * L * 0.25 };
        }
        const name = s.name || (present || lp !== 'auto' || plot ? m?.name : '') || '';
        const col = plot ? '#8d3b2f' : '#24311f';
        const sub = SI ? `${SI.n} Stg. ${G.fmt(SI.rise * 100, 0)}/${G.fmt(SI.tread * 100, 0)} · ↑ ${G.fmt(SI.height)} m` : `${G.fmt(A)} m²`;
        if ((name || SI) && (sw > 80 || lp !== 'auto' || SI)) {
          if (name) out += TXT(an.x, an.y - 8, name, { size: 12, weight: 600, fill: col });
          out += TXT(an.x, an.y + (name ? 8 : 0), sub, { size: 11, fill: plot ? col : '#4a5a44', weight: SI ? 600 : 400 });
          labelHit(s, an.x, an.y, Math.max(name.length * 7, 60), 34);
        } else { out += TXT(an.x, an.y, `${G.fmt(A)} m²`, { size: 11, weight: 600, fill: col }); labelHit(s, an.x, an.y, 60, 18); }
      }
      if (showDims) {
        if (s.type === 'poly' && !s.smooth) out += edgeLabels(s.points, true, c, undefined, s);
        else if (s.type === 'circle' && !isTree) out += TXT(sc.x, sc.y + 22, `r = ${G.fmt(s.r)} m`, { size: 11, fill: '#37474f' });
        else if (s.smooth) out += TXT(sc.x, sc.y + 22, `Umfang ${G.fmt(G.shapeLength(s))} m`, { size: 11, fill: '#37474f' });
      }
    } else if (s.type === 'poly') {
      if (showDims && !s.smooth) out += edgeLabels(s.points, false, null, undefined, s);
      else if (showDims || (present && s.name && st.labelsVisible !== false && s.labelPos !== 'none')) {
        const pts = s.points, k = Math.floor((pts.length - 1) / 2);
        const a = S(pts[k]), bb = S(pts[k + 1] || pts[k]);
        out += TXT((a.x + bb.x) / 2, (a.y + bb.y) / 2 - 12, `${s.name || m?.name || ''} ${G.fmt(G.shapeLength(s))} m`, { size: 11, rot: uprightAngle(a, bb) });
      }
    }
  }
  out += ucsSVG();
  out += constraintsSVG(present);
  out += scaleBar(present);
  return out;
}

const CON = '#7b3fbf';
function constraintsSVG(present) {
  if (store.project.settings.dimsVisible === false) return '';
  let out = '';
  const dot = (p, col) => `<circle cx="${n2(p.x)}" cy="${n2(p.y)}" r="2.6" fill="${col}"/>`;
  const dline = (p, q, col, w) => G.dist(p, q) > 0.5 ? `<line x1="${n2(p.x)}" y1="${n2(p.y)}" x2="${n2(q.x)}" y2="${n2(q.y)}" stroke="${col}" stroke-width="${w}" stroke-dasharray="5 3"/>` : '';
  for (const { c, m, s } of constraintLines()) {
    if (c.kind === 'attach') {
      if (store.isSel(s.id) && !ed.exporting) { const q = S(m.p2); out += `<rect x="${n2(q.x - 5)}" y="${n2(q.y - 5)}" width="10" height="10" transform="rotate(45 ${n2(q.x)} ${n2(q.y)})" fill="#7b3fbf" stroke="#fff" stroke-width="1.5"/>`; }
      continue;
    }
    if (c.kind === 'dim') { out += assocDimSVG(c, m); continue; }
    if (ed.exporting) continue;
    const sel = store.isSel(s.id) || store.isSel(c.b.id) || store.selCon === c.id;
    if (present && !sel) continue;
    const bad = K.conflicts.has(c.id);
    const col = bad ? '#c62828' : CON, w = sel ? 1.8 : 1.2;
    const warn = bad ? '⚠ ' : '';
    out += `<g opacity="${sel || !present ? 1 : 0.8}">`;
    if (c.align === 'on') {
      // Kanten aufeinander: gemeinsame Linie hervorheben
      const a = S(m.g.a1), b = S(m.g.a2), L = G.dist(a, b);
      let nx = -(b.y - a.y) / (L || 1), ny = (b.x - a.x) / (L || 1);
      if (ny > 0) { nx = -nx; ny = -ny; }
      out += `<line x1="${n2(a.x)}" y1="${n2(a.y)}" x2="${n2(b.x)}" y2="${n2(b.y)}" stroke="${col}" stroke-width="${sel ? 7 : 5}" stroke-opacity="0.28" stroke-linecap="round"/>`
        + `<line x1="${n2(a.x)}" y1="${n2(a.y)}" x2="${n2(b.x)}" y2="${n2(b.y)}" stroke="${col}" stroke-width="${w}" stroke-dasharray="2 4"/>` + dot(a, col) + dot(b, col);
      out += TXT((a.x + b.x) / 2 + nx * 12, (a.y + b.y) / 2 + ny * 12, `${warn}≡ aufeinander`, { size: 11, weight: 700, fill: col, rot: L > 60 ? uprightAngle(a, b) : 0 });
    } else if (c.align === 'par') {
      const f1 = S(m.g.f1), f2 = S(m.g.f2), a1 = S(m.g.a1), a2 = S(m.g.a2);
      out += dline(f1, a1, col, w) + dline(f2, a2, col, w) + dot(f1, col) + dot(a1, col) + dot(f2, col) + dot(a2, col);
      const p = S(m.p1), q = S(m.p2), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      out += TXT(mx, my, `${warn}parallel ${G.fmt(c.dist)} m`, { size: 11, weight: 700, fill: col });
    } else {
      const a = S(m.p1), b = S(m.p2), L = G.dist(a, b);
      out += dot(a, col) + dot(b, col) + dline(a, b, col, w);
      out += TXT((a.x + b.x) / 2, (a.y + b.y) / 2 - 9, `${warn || '⛓ '}${G.fmt(c.dist)} m${c.mode === 'point' ? ' ·' : ''}`, { size: 11, weight: 700, fill: col, rot: L > 30 ? uprightAngle(a, b) : 0 });
    }
    out += '</g>';
  }
  return out;
}

// Bemaßung an Objekten: verändernd (fest, dunkel) oder anzeigend (grau, Wert in Klammern)
function assocDimSVG(c, m) {
  const a = S(m.p1), b = S(m.p2);
  const sel = store.selCon === c.id;
  const bad = K.conflicts.has(c.id);
  const col = bad ? '#c62828' : sel ? ACC : c.ref ? '#78909c' : '#24311f';
  let dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const nx = -dy, ny = dx;
  const tick = p => `M${n2(p.x - 5 * (dx - nx))} ${n2(p.y - 5 * (dy - ny))}L${n2(p.x + 5 * (dx - nx))} ${n2(p.y + 5 * (dy - ny))}`;
  const ext = p => `M${n2(p.x - nx * 7)} ${n2(p.y - ny * 7)}L${n2(p.x + nx * 7)} ${n2(p.y + ny * 7)}`;
  const up = ny > 0 || (Math.abs(ny) < 1e-9 && nx > 0) ? -1 : 1;
  const val = G.dist(m.p1, m.p2);
  const txt = c.ref ? `(${G.fmt(val)} m)` : `${bad ? '⚠ ' : ''}${G.fmt(c.dist)} m`;
  return `<path d="M${n2(a.x)} ${n2(a.y)}L${n2(b.x)} ${n2(b.y)}${tick(a)}${tick(b)}${ext(a)}${ext(b)}" stroke="${col}" stroke-width="${sel ? 1.8 : 1.2}" fill="none"${c.ref ? ' stroke-dasharray="4 2"' : ''}/>`
    + TXT((a.x + b.x) / 2 + nx * 11 * up, (a.y + b.y) / 2 + ny * 11 * up, txt, { size: 12, weight: c.ref ? 500 : 700, fill: col, rot: l > 30 ? uprightAngle(a, b) : 0 });
}

function scaleBar(present) {
  const s = V().s;
  const target = 110 / s;
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
  const L = steps.find(x => x >= target) || 1000;
  const px = L * s;
  const x = 20, y = 34;
  let out = `<g><rect x="${x - 10}" y="${y - 22}" width="${n2(px + 52)}" height="36" rx="9" fill="#ffffff" opacity="0.88"/>`;
  out += `<rect x="${x}" y="${y}" width="${n2(px / 2)}" height="5" fill="#24311f"/><rect x="${n2(x + px / 2)}" y="${y}" width="${n2(px / 2)}" height="5" fill="#ffffff" stroke="#24311f" stroke-width="1"/>`;
  out += `<text x="${x}" y="${y - 8}" font-family="${FONT}" font-size="10.5" fill="#24311f" text-anchor="middle">0</text><text x="${n2(x + px)}" y="${y - 8}" font-family="${FONT}" font-size="10.5" fill="#24311f" text-anchor="middle">${G.fmt(L, L < 1 ? 1 : 0)} m</text></g>`;
  if (present || ed.exporting) {
    const nx = n2(x + px + 76), ny = 32;
    out += `<g transform="translate(${nx} ${ny})"><circle r="21" fill="#ffffff" opacity="0.9" stroke="#24311f" stroke-width="1"/><path d="M0 -15 L7 6 L0 2 L-7 6 Z" fill="#24311f"/><text y="14" font-family="${FONT}" font-size="9.5" font-weight="700" text-anchor="middle" fill="#24311f">N</text></g>`;
  }
  return out;
}

function baseDefs() {
  return `<filter id="pg-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0.12" dy="0.18" stdDeviation="0.12" flood-color="#1b2a14" flood-opacity="0.35"/></filter>`
    + `<filter id="pg-shadow-l" filterUnits="userSpaceOnUse" x="-5000" y="-5000" width="10000" height="10000"><feDropShadow dx="0.1" dy="0.15" stdDeviation="0.1" flood-color="#1b2a14" flood-opacity="0.35"/></filter>`;
}

function renderBackground() {
  const bg = store.project.background, img = $.bgimg;
  if (!bg || !bg.visible || !bg.src) { img.setAttribute('display', 'none'); return; }
  img.removeAttribute('display');
  if (img._src !== bg.src) { img.setAttribute('href', bg.src); img._src = bg.src; }
  img.setAttribute('x', bg.x); img.setAttribute('y', bg.y);
  img.setAttribute('width', bg.width); img.setAttribute('height', bg.height);
  img.setAttribute('opacity', bg.opacity ?? 0.6);
}

export function render() {
  if (!svg) return;
  const p = store.project, v = p.view, st = p.settings;
  if (!ed.exporting) { ed.vw = svg.clientWidth || 800; ed.vh = svg.clientHeight || 600; }
  const present = st.mode === 'present';
  svg.classList.toggle('present', present);
  $.paper.setAttribute('fill', present ? '#f4f1e6' : '#fbfcf8');
  const tf = `translate(${v.ox} ${v.oy}) scale(${v.s})`;
  $.bg.setAttribute('transform', tf);
  $.shapes.setAttribute('transform', tf);
  renderBackground();
  if (present || ed.exporting || !st.showGrid) { $.grid.setAttribute('d', ''); $.grid2.setAttribute('d', ''); }
  else { const [a, b] = gridPaths(); $.grid.setAttribute('d', a); $.grid2.setAttribute('d', b); }
  const need = new Map();
  let html = '';
  for (const s of orderedShapes(p.shapes)) if (isShown(s)) html += shapeSVG(s, present, need);
  $.shapes.innerHTML = html;
  $.defs.innerHTML = baseDefs() + [...need.values()].join('');
  $.labels.innerHTML = labelsSVG(present);
  renderOverlay();
}

const ACC = '#1e7b4f';

export function renderOverlay() {
  if (!svg) return;
  if (ed.exporting) { $.overlay.innerHTML = ''; return; }
  let o = '';
  o += selectionOverlay();
  const sel = store.selected();
  if (sel && isShown(sel)) {
    if (sel.type === 'poly') {
      const sp = sel.points.map(p => ({ x: n2(SX(p.x)), y: n2(SY(p.y)) }));
      const d = sel.smooth ? G.smoothD(sp, sel.closed) : G.lineD(sp, sel.closed);
      o += `<path d="${d}" fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="6 4"/>`;
      if (sel.smooth) o += `<path d="${G.lineD(sel.points.map(S), sel.closed)}" fill="none" stroke="${ACC}" stroke-width="0.8" opacity="0.5"/>`;
    } else if (sel.type === 'circle') {
      const c = S({ x: sel.cx, y: sel.cy });
      o += `<circle cx="${c.x}" cy="${c.y}" r="${sel.r * V().s}" fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="6 4"/>`;
      o += `<line x1="${c.x}" y1="${c.y}" x2="${c.x + sel.r * V().s}" y2="${c.y}" stroke="${ACC}" stroke-width="1" stroke-dasharray="3 3"/>`;
    }
    if (sel.type === 'poly' && sel.lk?.line) for (const e of Object.keys(sel.lk.line)) {
      if (+e >= K.edgeCount(sel)) continue;
      const a = S(sel.points[+e]), b = S(sel.points[(+e + 1) % sel.points.length]);
      o += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#b45309" stroke-width="4" stroke-opacity="0.55" stroke-linecap="round"/>`;
    }
    if (isShown(sel)) for (const h of handlesOf(sel)) {
      const p = S(h.pt);
      const fixed = (h.kind === 'vertex' && K.isLocked(sel, 'pts', h.idx)) || (h.kind === 'center' && K.isLocked(sel, 'c'));
      if (fixed) { o += `<rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" rx="1" fill="#b45309" stroke="#fff" stroke-width="1.5"/>`; continue; }
      if (!isEditable(sel)) continue;
      o += h.kind === 'center'
        ? `<circle cx="${p.x}" cy="${p.y}" r="5" fill="#fff" stroke="${ACC}" stroke-width="2"/>`
        : `<rect x="${p.x - 4.5}" y="${p.y - 4.5}" width="9" height="9" rx="2" fill="#fff" stroke="${ACC}" stroke-width="2"/>`;
    }
  }
  const d = ed.draft, c = S(ed.cur);
  const live = (a, b) => {
    const L = G.dist(a, b);
    if (L < 1e-9) return '';
    const sa = S(a), sb = S(b);
    return TXT((sa.x + sb.x) / 2, (sa.y + sb.y) / 2 - 12, `${G.fmt(L)} m · ${G.fmt(U.relAngle(G.angleDeg(a, b)), 1)}°`, { size: 12, weight: 600, fill: ACC, rot: uprightAngle(sa, sb) });
  };
  if (d) {
    if (d.type === 'path') {
      const pts = [...d.points, ed.cur];
      const center = pts.length > 2 ? G.flattenSmooth(pts, false) : pts;
      o += `<path d="${G.lineD(center.map(S), false)}" fill="none" stroke="${ACC}" stroke-opacity="0.22" stroke-width="${ed.pathW * V().s}" stroke-linejoin="round"/>`;
      o += `<path d="${G.lineD(center.map(S), false)}" fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="10 4 2 4"/>`;
      d.points.forEach((p, i) => { const q = S(p); o += `<circle cx="${q.x}" cy="${q.y}" r="${d.refs?.[i] ? 5 : 3.5}" fill="${d.refs?.[i] ? '#7b3fbf' : ACC}" stroke="#fff" stroke-width="1.5"/>`; });
      o += live(d.points[d.points.length - 1], ed.cur);
    } else if (d.points && d.type !== 'free') {
      const pts = [...d.points, ed.cur];
      o += `<path d="${G.lineD(pts.map(S), false)}" fill="${d.type === 'poly' ? 'rgba(30,123,79,0.08)' : 'none'}" stroke="${ACC}" stroke-width="2"/>`;
      if (d.type === 'poly' && d.points.length >= 2) { const f = S(d.points[0]); o += `<line x1="${c.x}" y1="${c.y}" x2="${f.x}" y2="${f.y}" stroke="${ACC}" stroke-width="1" stroke-dasharray="4 4"/>`; }
      d.points.forEach((p, i) => { const q = S(p); o += `<circle cx="${q.x}" cy="${q.y}" r="${i === 0 ? 5 : 3.5}" fill="${i === 0 ? '#fff' : ACC}" stroke="${ACC}" stroke-width="2"/>`; });
      o += live(d.points[d.points.length - 1], ed.cur);
    } else if (d.type === 'free') {
      o += `<path d="${G.lineD(d.points.map(S), false)}" fill="none" stroke="${ACC}" stroke-width="2.5" stroke-linecap="round"/>`;
    } else if (d.type === 'rect') {
      const a = S(d.a);
      o += `<rect x="${Math.min(a.x, c.x)}" y="${Math.min(a.y, c.y)}" width="${Math.abs(c.x - a.x)}" height="${Math.abs(c.y - a.y)}" fill="rgba(30,123,79,0.08)" stroke="${ACC}" stroke-width="2"/>`;
      o += TXT((a.x + c.x) / 2, Math.min(a.y, c.y) - 12, `${G.fmt(Math.abs(ed.cur.x - d.a.x))} m`, { size: 12, weight: 600, fill: ACC });
      o += TXT(Math.max(a.x, c.x) + 10, (a.y + c.y) / 2, `${G.fmt(Math.abs(ed.cur.y - d.a.y))} m`, { size: 12, weight: 600, fill: ACC, anchor: 'start' });
    } else if (d.type === 'circle') {
      const a = S(d.c), r = G.dist(a, c);
      o += `<circle cx="${a.x}" cy="${a.y}" r="${r}" fill="rgba(30,123,79,0.08)" stroke="${ACC}" stroke-width="2"/><line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="${ACC}" stroke-dasharray="4 4"/>`;
      o += TXT((a.x + c.x) / 2, (a.y + c.y) / 2 - 12, `r = ${G.fmt(G.dist(d.c, ed.cur))} m`, { size: 12, weight: 600, fill: ACC });
    } else if (d.type === 'dim' || d.type === 'calib' || d.type === 'ucs') {
      const a = S(d.a);
      o += `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="${d.type === 'calib' ? '#d84315' : ACC}" stroke-width="2" stroke-dasharray="${d.type === 'calib' ? '6 4' : 'none'}"/>`;
      o += live(d.a, ed.cur);
    }
  }
  if (ed.tool === 'dist') o += distOverlay();
  if (ed.tool === 'path' && ed.mouseIn) {
    if (ed.hover) { o += featureSVG(ed.hover.ref, '#7b3fbf', false); o += TXT(c.x + 14, c.y + 20, `Anschluss: ${K.refLabel(ed.hover.ref)}`, { size: 11.5, weight: 600, fill: '#7b3fbf', anchor: 'start' }); }
    else if (!ed.draft) o += `<circle cx="${c.x}" cy="${c.y}" r="${(ed.pathW / 2) * V().s}" fill="rgba(30,123,79,0.12)" stroke="${ACC}" stroke-dasharray="4 3"/>`;
  }
  if (ed.tool === 'dim' && ed.hover && ed.mouseIn) {
    o += featureSVG(ed.hover.ref, ACC, false);
    o += TXT(c.x + 14, c.y + 20, K.refLabel(ed.hover.ref), { size: 11.5, weight: 600, fill: ACC, anchor: 'start' });
  }
  if (ed.tool === 'tree' && ed.mouseIn) o += `<circle cx="${c.x}" cy="${c.y}" r="${(ed.treeD / 2) * V().s}" fill="rgba(67,160,71,0.15)" stroke="${ACC}" stroke-dasharray="4 3"/>`;
  if (ed.tool !== 'select' && ed.tool !== 'dist' && ed.mouseIn) {
    const sn = (ed.tool === 'dim' || ed.tool === 'path') && ed.hover ? null : ed.snap;
    if (sn && sn.kind !== 'grid') {
      const col = '#e65100';
      if (sn.kind === 'end') o += `<rect x="${c.x - 6}" y="${c.y - 6}" width="12" height="12" fill="none" stroke="${col}" stroke-width="2"/>`;
      else if (sn.kind === 'mid') o += `<path d="M${c.x} ${c.y - 7}L${c.x + 7} ${c.y + 5}L${c.x - 7} ${c.y + 5}Z" fill="none" stroke="${col}" stroke-width="2"/>`;
      else if (sn.kind === 'center') o += `<circle cx="${c.x}" cy="${c.y}" r="6" fill="none" stroke="${col}" stroke-width="2"/>`;
      else o += `<path d="M${c.x - 5} ${c.y - 5}L${c.x + 5} ${c.y + 5}M${c.x + 5} ${c.y - 5}L${c.x - 5} ${c.y + 5}" stroke="${col}" stroke-width="2"/>`;
    }
    o += `<path d="M${c.x - 14} ${c.y}H${c.x - 4}M${c.x + 4} ${c.y}H${c.x + 14}M${c.x} ${c.y - 14}V${c.y - 4}M${c.x} ${c.y + 4}V${c.y + 14}" stroke="#24311f" stroke-width="1"/>`;
  }
  $.overlay.innerHTML = o;
}

// Mehrfachauswahl / Gruppe: Umrisse und gemeinsamer Rahmen
function selectionOverlay() {
  const ids = store.selIds;
  const one = ids.length === 1 ? store.byId(ids[0]) : null;
  const groupOf = one?.group;
  if (ids.length < 2 && !groupOf) return '';
  const shapes = (ids.length > 1 ? store.selection() : store.project.shapes.filter(x => x.group === groupOf)).filter(isShown);
  if (!shapes.length) return '';
  let o = '';
  if (ids.length > 1) for (const x of shapes) {
    const pts = G.outline(x).map(S);
    if (pts.length > 1) o += `<path d="${G.lineD(pts, G.isClosed(x))}" fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="6 4"/>`;
  }
  const b = shapes.map(G.shapeBBox).reduce((a, c) => ({ minX: Math.min(a.minX, c.minX), minY: Math.min(a.minY, c.minY), maxX: Math.max(a.maxX, c.maxX), maxY: Math.max(a.maxY, c.maxY) }));
  const p = S({ x: b.minX, y: b.minY }), q = S({ x: b.maxX, y: b.maxY }), pad = 8;
  const gids = new Set(shapes.map(x => x.group));
  const isGroup = gids.size === 1 && !gids.has(undefined);
  const col = isGroup ? '#7b3fbf' : ACC;
  const label = isGroup ? `▣ ${store.project.groups[[...gids][0]]?.name || 'Gruppe'}${ids.length === 1 ? ' · Einzelbearbeitung' : ''}` : `${shapes.length} Objekte ausgewählt`;
  o += `<rect x="${p.x - pad}" y="${p.y - pad}" width="${q.x - p.x + 2 * pad}" height="${q.y - p.y + 2 * pad}" rx="6" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="${isGroup ? '10 3 2 3' : '4 4'}" opacity="${ids.length === 1 ? 0.5 : 1}"/>`;
  o += TXT(p.x - pad + 4, p.y - pad - 9, label, { size: 11.5, weight: 700, fill: col, anchor: 'start' });
  return o;
}

function featureSVG(ref, col, strong) {
  if (K.isUcsRef(ref)) {
    const g = K.refGeom(ref);
    if (g.pt) { const c = S(g.pt); return `<circle cx="${c.x}" cy="${c.y}" r="8" fill="none" stroke="${col}" stroke-width="2.5"/>`; }
    const a = S(g.a), u = { x: g.b.x - g.a.x, y: g.b.y - g.a.y }, l = Math.hypot(u.x, u.y) || 1, f = 20000;
    return `<line x1="${n2(a.x - u.x / l * f)}" y1="${n2(a.y - u.y / l * f)}" x2="${n2(a.x + u.x / l * f)}" y2="${n2(a.y + u.y / l * f)}" stroke="${col}" stroke-width="3" opacity="0.7"/>`;
  }
  const g = K.refGeom(ref);
  const s = store.byId(ref.id);
  if (!g || !s) return '';
  if (ref.kind === 'rim') { const c = S(g.pt); return `<circle cx="${c.x}" cy="${c.y}" r="${s.r * V().s}" fill="none" stroke="${col}" stroke-width="${strong ? 3 : 2.5}"/>`; }
  if (g.a) { const a = S(g.a), b = S(g.b); return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="${strong ? 4 : 3.5}" stroke-linecap="round" opacity="0.85"/>`; }
  const p = S(g.pt);
  return `<circle cx="${p.x}" cy="${p.y}" r="7" fill="${strong ? col : '#fff'}" fill-opacity="${strong ? 0.25 : 0.9}" stroke="${col}" stroke-width="2.5"/>`;
}

function distOverlay() {
  let o = '';
  const d = ed.draft;
  if (d?.a) o += featureSVG(d.a, '#2e7d32', true);
  const h = ed.hover;
  if (h && ed.mouseIn) {
    o += featureSVG(h.ref, CON, false);
    const c = S(ed.cur);
    let txt = K.refLabel(h.ref);
    if (d?.a) {
      const m = K.measure({ a: d.a, b: h.ref, side: 0 });
      if (m) {
        const a = S(m.p1), b = S(m.p2);
        o += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${CON}" stroke-width="1.5" stroke-dasharray="5 3"/>`;
        txt += ` · Abstand ${G.fmt(m.cur)} m`;
      }
    }
    o += TXT(c.x + 14, c.y + 20, txt, { size: 12, weight: 600, fill: CON, anchor: 'start' });
  }
  return o;
}

// ---------- Export ----------
export function exportSVGString(widthPx = 2400) {
  const b = contentBounds();
  const pad = 1;
  const bw = b.maxX - b.minX + pad * 2, bh = b.maxY - b.minY + pad * 2;
  const W = widthPx, H = Math.round((W * bh) / bw) + 0;
  const v = V(), saved = { ...v }, selSaved = [store.selectedId, store.selIds];
  v.s = W / bw; v.ox = -(b.minX - pad) * v.s; v.oy = -(b.minY - pad) * v.s;
  store.selectedId = null; store.selIds = [];
  ed.exporting = true; ed.vw = W; ed.vh = H;
  render();
  const clone = svg.cloneNode(true);
  ed.exporting = false;
  Object.assign(v, saved);
  [store.selectedId, store.selIds] = selSaved;
  render();
  clone.removeAttribute('class'); clone.removeAttribute('tabindex'); clone.removeAttribute('data-tool'); clone.removeAttribute('id');
  clone.setAttribute('width', W); clone.setAttribute('height', H);
  clone.setAttribute('viewBox', `0 0 ${W} ${H}`);
  clone.querySelector('#pg-overlay')?.remove();
  clone.querySelector('#pg-bgimg[display="none"]')?.remove();
  return { svg: new XMLSerializer().serializeToString(clone), W, H };
}

export function exportPNG(widthPx = 3000) {
  const { svg: str, W, H } = exportSVGString(widthPx);
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml' }));
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      cv.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      cv.toBlob(b => res(b), 'image/png');
    };
    img.onerror = e => { URL.revokeObjectURL(url); rej(e); };
    img.src = url;
  });
}
