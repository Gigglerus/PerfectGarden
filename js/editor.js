// SVG-Zeichenfläche mit CAD-Werkzeugen, Fang, Ortho und Maßeingabe
import { store, uid } from './state.js';
import * as G from './geometry.js';
import { patternId, patternSVG, treeGradient, shade, rng } from './materials.js';
import { dialog, toast, esc } from './ui.js';
import { isShown, isEditable, orderedShapes, levelOf, levelById, levelLocked } from './levels.js';
import * as K from './constraints.js';

const NS = 'http://www.w3.org/2000/svg';
const FONT = 'Inter, Segoe UI, system-ui, sans-serif';

export const ed = {
  tool: 'select', draft: null, raw: { x: 0, y: 0 }, cur: { x: 0, y: 0 }, snap: null, drag: null,
  shift: false, alt: false, space: false, mouseIn: false, treeD: 1.5, exporting: false, vw: 800, vh: 600, hover: null,
};

let svg, $ = {}, cmd, hintEl, coordEl, onTool = () => {};

const TOOLS = ['select', 'line', 'poly', 'rect', 'circle', 'free', 'tree', 'dim', 'dist', 'calib'];
const KEYS = { v: 'select', l: 'line', p: 'poly', r: 'rect', c: 'circle', f: 'free', b: 'tree', d: 'dim', a: 'dist' };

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
  if (t !== 'select' && t !== 'calib' && t !== 'dist') store.select(null);
  updateHint();
  renderOverlay();
  onTool(t);
}

function updateHint() {
  const d = ed.draft, t = ed.tool;
  const H = {
    select: 'Klicken = auswählen · ziehen = verschieben · Punkte ziehen · Doppelklick auf Kante = Punkt einfügen · Alt+Klick auf Punkt = löschen · leere Fläche ziehen = Ansicht verschieben',
    line: d ? 'Nächster Punkt: klicken oder eingeben – Länge (3.5), Länge<Winkel (5<90), @dx;dy · Enter/Rechtsklick = fertig · C = schließen · U = Punkt zurück' : 'Linie: Startpunkt klicken oder x;y eingeben. Am Endpunkt einer Linie ansetzen = verbinden',
    poly: d ? 'Nächster Punkt: klicken oder Länge / Länge<Winkel / @dx;dy eingeben · Startpunkt anklicken oder Enter = Fläche schließen' : 'Fläche: Startpunkt klicken oder x;y eingeben',
    rect: d ? 'Gegenüberliegende Ecke klicken oder Maße eingeben: Breite x Tiefe (z. B. 4x3)' : 'Rechteck: erste Ecke klicken oder x;y eingeben',
    circle: d ? 'Radius klicken oder eingeben (d3 = Durchmesser 3 m)' : 'Kreis: Mittelpunkt klicken oder x;y eingeben',
    free: 'Freihand: mit gedrückter Maustaste zeichnen · Ende nahe am Start = geschlossene Fläche',
    tree: `Pflanze setzen: klicken · Kronendurchmesser ${G.fmt(ed.treeD)} m (Zahl eingeben zum Ändern)`,
    dim: d ? 'Bemaßung: zweiten Punkt klicken oder Länge eingeben' : 'Bemaßung: ersten Punkt klicken',
    dist: d?.type === 'dist' ? `Abstand: jetzt den Bezug anklicken – Punkt, Mitte oder Kante eines anderen Objekts oder der Grundstücksgrenze (${K.refLabel(d.a)} wird verschoben)` : 'Abstand: zuerst Punkt, Mitte oder Kante des Objekts anklicken, das verschoben werden soll',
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
  if (d?.points) d.points.forEach(q => consider(q, 'end', 0));
  if (d?.a) consider(d.a, 'end', 0);
  if (d?.c) consider(d.c, 'center', 0);
  for (const s of store.project.shapes) {
    if (!isShown(s)) continue;
    if (exclude && exclude.id === s.id && exclude.idx == null) continue;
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
    const dx = p.x - base.x, dy = p.y - base.y;
    const q = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const ux = Math.cos(q), uy = Math.sin(q);
    let len = dx * ux + dy * uy;
    if (!obj && st.snapGrid) len = Math.round(len / st.grid) * st.grid;
    return G.rp({ x: base.x + ux * len, y: base.y + uy * len });
  }
  if (obj) return G.rp(p);
  if (st.snapGrid && !ed.alt) {
    const g = st.grid;
    ed.snap = { kind: 'grid' };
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
  if (kind === 'tree' && m.calc !== 'count' && m.pattern !== 'tree') m = p.materials.find(x => x.calc === 'count') || m;
  return m;
}

function addShape(base, kind) {
  const m = pickMaterial(kind);
  const st = store.project.settings;
  const level = kind === 'tree' ? 'pflanzen' : st.activeLevel;
  if (st.levelHidden?.[level]) { st.levelHidden[level] = false; store.emit('settings'); }
  const s = {
    id: uid(), name: '', hidden: false, locked: false, opacity: 1, color: null, excavate: false, level,
    layers: base.type === 'dim' ? [] : [{ materialId: m.id, thickness: m.thickness || 0 }],
    ...base,
  };
  if (s.type === 'poly' && !s.closed && s.width == null) s.width = m.calc === 'length' ? 0.05 : 0.5;
  store.checkpoint();
  store.project.shapes.push(s);
  store.selectedId = s.id;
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
    store.selectedId = s.id;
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
  updateHint();
  render();
}

function addPathPoint(p) {
  const d = ed.draft;
  if (!d) { ed.draft = { type: ed.tool, points: [p] }; return; }
  const pts = d.points;
  if (pts.length >= 3 && G.dist(S(p), S(pts[0])) < 8) { finishDraft(true); return; }
  if (same(pts[pts.length - 1], p)) return;
  pts.push(p);
}

function createRect(a, c) {
  if (Math.abs(c.x - a.x) < 1e-6 || Math.abs(c.y - a.y) < 1e-6) return;
  addShape({ type: 'poly', points: G.rectCorners(a, c).map(G.rp), closed: true, rect: true });
}

function createCircle(c, r, kind) {
  if (r < 1e-4) return;
  addShape({ type: 'circle', cx: c.x, cy: c.y, r: G.r6(r) }, kind);
}

function createDim(a, b) {
  if (same(a, b)) return;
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
  const lv = ed.tool === 'tree' ? 'pflanzen' : store.project.settings.activeLevel;
  if (ed.tool !== 'calib' && levelLocked(lv)) { toast(`Ebene „${levelById(lv).name}“ ist gesperrt – zum Zeichnen links entsperren`, 'warn'); return; }

  const d = ed.draft;
  const p = snapPoint(raw, { base: lastPoint() });
  switch (ed.tool) {
    case 'line': case 'poly': addPathPoint(p); break;
    case 'rect': if (!d) ed.draft = { type: 'rect', a: p }; else { ed.draft = null; createRect(d.a, p); } break;
    case 'circle': if (!d) ed.draft = { type: 'circle', c: p }; else { ed.draft = null; createCircle(d.c, G.dist(d.c, p)); } break;
    case 'tree': createCircle(p, ed.treeD / 2, 'tree'); break;
    case 'dim': if (!d) ed.draft = { type: 'dim', a: p }; else { ed.draft = null; createDim(d.a, p); } break;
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

// ---------- Abstand festlegen ----------
function distFeature(raw) {
  const d = ed.draft;
  const shapes = orderedShapes().slice().reverse().filter(s => (d ? isShown(s) && s.id !== d.a.id : isEditable(s)));
  return K.featureAt(raw, 12 / V().s, shapes);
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
  const mats = store.project.materials.filter(m => store.project.shapes.some(s => G.isClosed(s) && s.id !== a.id && s.layers?.[0]?.materialId === m.id));
  const curOf = b => K.measure({ a, b, side: 0 })?.cur;
  const cur0 = curOf(bClicked);
  if (cur0 == null) { toast('Abstand lässt sich nicht bestimmen', 'warn'); return; }
  const r = await dialog({
    title: 'Abstand festlegen',
    body: `<p><b>Verschoben wird:</b> ${esc(K.refLabel(a))}</p>
      <div class="radio-list"><b>Bezug:</b>
        <label class="check"><input type="radio" name="bt" value="obj" checked> ${esc(K.refLabel(bClicked))}</label>
        ${mats.length ? `<label class="check"><input type="radio" name="bt" value="mat"> nächste Kante einer Fläche mit Material
          <select name="mat">${mats.map(m => `<option value="${m.id}"${m.id === matId ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` : ''}
      </div>
      <p class="muted">Aktueller Abstand: <b id="distCur">${G.fmt(cur0)} m</b></p>
      <label class="field"><span>Abstand (m)</span><input name="dist" value="${G.fmt(Math.max(0, cur0))}" inputmode="decimal"></label>
      <label class="check"><input type="checkbox" name="hold" checked> Abstand dauerhaft halten – das Objekt folgt, wenn der Bezug verschoben wird</label>`,
    buttons: [{ label: 'Festlegen', value: true, primary: true }, { label: 'Abbrechen', value: false }],
    onOpen: dlg => {
      const upd = () => {
        const bt = dlg.querySelector('input[name=bt]:checked')?.value;
        const b = bt === 'mat' ? { kind: 'mat', mat: dlg.querySelector('select[name=mat]').value } : bClicked;
        const c = curOf(b);
        dlg.querySelector('#distCur').textContent = c == null ? '–' : `${G.fmt(c)} m`;
      };
      dlg.addEventListener('change', upd);
    },
  });
  if (r.value !== true) return;
  const D = G.parseNum(r.data.dist);
  if (!isFinite(D)) { toast('Ungültiger Abstand', 'warn'); return; }
  const b = r.data.bt === 'mat' ? { kind: 'mat', mat: r.data.mat } : bClicked;
  if (b.id && K.dependsOn(b.id, a.id)) { toast('Nicht möglich: der Bezug hängt bereits von diesem Objekt ab (Kreisbezug)', 'warn'); return; }
  const s = store.byId(a.id);
  store.checkpoint();
  if (r.data.hold) {
    if (!K.addConstraint(a, b, D)) { store.undoStack.pop(); toast('Abstand lässt sich nicht bestimmen', 'warn'); return; }
  } else {
    const m = K.measure({ a, b, side: 0 });
    const mv = m.move(D);
    G.translateShape(s, mv.x, mv.y);
  }
  store.selectedId = s.id;
  setTool('select');
  store.changed();
  store.emit('selection');
  toast(r.data.hold ? `Abstand ${G.fmt(D)} m festgelegt und gebunden` : `Auf ${G.fmt(D)} m verschoben`, 'ok');
}

// Maßlinien der Bindungen (Weltkoordinaten)
function constraintLines() {
  const out = [];
  for (const c of store.project.constraints || []) {
    const s = store.byId(c.a.id);
    if (!s || !isShown(s)) continue;
    const m = K.measure(c);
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
  for (const { m, s } of constraintLines()) {
    if (G.closestOnSeg(sp, S(m.p1), S(m.p2)).d < 6) { store.select(s.id); return; }
  }
  const hit = hitTest(raw);
  if (hit) {
    store.select(hit.id);
    ed.drag = { kind: 'move', id: hit.id, start: raw, orig: JSON.parse(JSON.stringify(hit)), ref: nearestVertex(hit, raw), started: false };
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
  if (d.kind === 'move') {
    if (d.blocked) return;
    if (!d.started) {
      if (G.dist(S(raw), S(d.start)) < 3) return;
      if (K.hasPosLock(s)) { d.blocked = true; toast('Verschieben nicht möglich: Punkte oder Kanten-Lage sind fixiert', 'warn'); return; }
      store.checkpoint(); d.started = true;
    }
    const target = { x: d.ref.x + raw.x - d.start.x, y: d.ref.y + raw.y - d.start.y };
    const sn = snapPoint(target, { base: d.ref, exclude: { id: s.id } });
    const o = d.orig;
    if (s.type === 'poly') s.points = o.points.map(p => ({ ...p }));
    else if (s.type === 'circle') { s.cx = o.cx; s.cy = o.cy; }
    else if (s.type === 'dim') { s.a = { ...o.a }; s.b = { ...o.b }; }
    G.translateShape(s, sn.x - d.ref.x, sn.y - d.ref.y);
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
  if (k.startsWith('Arrow') && store.selected() && isEditable(store.selected()) && ed.tool === 'select') {
    e.preventDefault();
    const st = e.shiftKey ? store.project.settings.grid / 10 : store.project.settings.grid;
    const dx = k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0;
    const dy = k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0;
    store.checkpoint(); G.translateShape(store.selected(), dx, dy); store.changed();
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
  const s = store.selected();
  if (!s) return;
  store.checkpoint();
  store.project.shapes = store.project.shapes.filter(x => x !== s);
  store.selectedId = null;
  store.changed();
  store.emit('selection');
}

export function duplicateSelected() {
  const s = store.selected();
  if (!s) return;
  const c = JSON.parse(JSON.stringify(s));
  c.id = uid();
  if (c.lk) c.lk = { len: c.lk.len || {} }; // Positionssperren gelten nicht für die Kopie
  const off = store.project.settings.grid || 0.5;
  G.translateShape(c, off, off);
  store.checkpoint();
  store.project.shapes.push(c);
  store.selectedId = c.id;
  store.changed();
  store.emit('selection');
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
    const r = (A * Math.PI) / 180;
    return G.rp({ x: base.x + Math.cos(r) * L, y: base.y - Math.sin(r) * L });
  }
  const pair = splitPair(t, !base || rel);
  if (pair) {
    if (rel) return base ? G.rp({ x: base.x + pair[0], y: base.y - pair[1] }) : null;
    return G.rp({ x: pair[0], y: -pair[1] });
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

  if (t === 'tree') {
    const n = G.parseNum(text);
    if (isFinite(n) && n > 0 && !/[;x<@]/.test(text)) { ed.treeD = n; updateHint(); renderOverlay(); return; }
    const p = parsePoint(text, null);
    if (p) createCircle(p, ed.treeD / 2, 'tree'); else bad();
    return;
  }
  if (t === 'rect' && d) {
    let pair = splitPair(text.replace(/\s+/g, ''), true);
    if (!pair) { const n = G.parseNum(text); if (isFinite(n)) pair = [n, n]; }
    if (!pair) return bad();
    const sx = Math.sign(ed.cur.x - d.a.x) || 1, sy = Math.sign(ed.cur.y - d.a.y) || 1;
    ed.draft = null;
    createRect(d.a, G.rp({ x: d.a.x + pair[0] * sx, y: d.a.y + pair[1] * sy }));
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

  const p = parsePoint(text, lastPoint());
  if (!p) return bad();
  ed.cur = p;
  switch (t) {
    case 'line': case 'poly': addPathPoint(p); break;
    case 'rect': ed.draft = { type: 'rect', a: p }; break;
    case 'circle': ed.draft = { type: 'circle', c: p }; break;
    case 'dim': if (!d) ed.draft = { type: 'dim', a: p }; else { ed.draft = null; createDim(d.a, p); } break;
    case 'calib': if (!d) ed.draft = { type: 'calib', a: p }; else { ed.draft = null; doCalibrate(d.a, p); } break;
  }
  updateHint();
  renderOverlay();
}

function updateCoords() {
  if (!coordEl) return;
  const p = ed.cur;
  let s = `X ${G.fmt(p.x)}  Y ${G.fmt(-p.y)}`;
  const b = lastPoint();
  if (b && ed.tool !== 'select') s += `   ·   L ${G.fmt(G.dist(b, p))} m  ∠ ${G.fmt(G.angleDeg(b, p), 1)}°`;
  coordEl.textContent = s;
}

// ---------- Darstellung ----------
function topMat(s) { return store.mat(s.layers?.[0]?.materialId); }

function gridPaths() {
  const st = store.project.settings, v = V();
  let g = st.grid || 0.5;
  while (g * v.s < 9) g *= g * v.s < 3 ? 10 : 2;
  const major = g * 5;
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
    const id = patternId(pat, color);
    if (!need.has(id)) need.set(id, patternSVG(id, pat, color));
    return { fill: `url(#${id})`, color, pat };
  }
  return { fill: color, color, pat };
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
      const shadow = present && (pat === 'roof' || pat === 'hedge' || pat === 'glass') ? ' filter="url(#pg-shadow)"' : '';
      const dash = pat === 'carport' ? ' stroke-dasharray="8 4"' : '';
      return `<g opacity="${op}"><path d="${d}" fill="${fill}" fill-opacity="${present || isBuilding ? (pat === 'glass' ? 0.8 : 1) : 0.6}" stroke="${stroke}" stroke-width="${present ? 1.2 : 1.5}"${dash} vector-effect="non-scaling-stroke" stroke-linejoin="round"${shadow}/>`
        + (isBuilding ? roofSVG(s, stroke, pat) : '') + `</g>`;
    }
    const w = Math.max(s.width || 0.05, 0.005);
    return `<g opacity="${op}"><path d="${d}" fill="none" stroke="${present ? fill : color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${present && pat === 'hedge' ? ' filter="url(#pg-shadow-l)"' : ''}/>`
      + `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="${present ? 'none' : '6 3'}" opacity="${present ? 0.35 : 0.9}"/></g>`;
  }
  if (s.type === 'circle') {
    if (pat === 'tree') {
      if (!present) {
        const k = s.r * 0.18;
        return `<g opacity="${op}"><circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${color}" fill-opacity="0.45" stroke="${stroke}" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-dasharray="4 3"/>`
          + `<path d="M${s.cx - k} ${s.cy}H${s.cx + k}M${s.cx} ${s.cy - k}V${s.cy + k}" stroke="${stroke}" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>`;
      }
      const gid = 'tg-' + color.replace('#', '');
      if (!need.has(gid)) need.set(gid, treeGradient(gid, color));
      const R = rng(parseInt(s.id.replace(/[^0-9a-z]/gi, '').slice(0, 7), 36) || 7);
      let blobs = '';
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R() * 0.5;
        const rr = s.r * (0.34 + R() * 0.1), dd = s.r - rr * 0.95;
        blobs += `<circle cx="${s.cx + Math.cos(a) * dd}" cy="${s.cy + Math.sin(a) * dd}" r="${rr}" fill="url(#${gid})"/>`;
      }
      return `<g opacity="${op}" filter="url(#pg-shadow)">${blobs}<circle cx="${s.cx}" cy="${s.cy}" r="${s.r * 0.62}" fill="url(#${gid})"/>`
        + `<circle cx="${s.cx}" cy="${s.cy}" r="${Math.max(s.r * 0.06, 0.03)}" fill="${shade(color, -0.5)}" opacity="0.5"/></g>`;
    }
    return `<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${fill}" fill-opacity="${present ? 1 : 0.6}" stroke="${stroke}" stroke-width="${present ? 1 : 1.5}" vector-effect="non-scaling-stroke" opacity="${op}"/>`;
  }
  return '';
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

function labelsSVG(present) {
  const p = store.project, st = p.settings;
  let out = '';
  for (const s of orderedShapes(p.shapes)) {
    if (!isShown(s)) continue;
    const sel = s.id === store.selectedId;
    if (s.type === 'dim') { out += dimSVG(s, sel); continue; }
    const m = topMat(s);
    const b = G.shapeBBox(s);
    const sw = (b.maxX - b.minX) * V().s, sh = (b.maxY - b.minY) * V().s;
    const showDims = (st.showDims || sel) && !ed.exporting;
    if (G.isClosed(s)) {
      const c = G.shapeCenter(s);
      const sc = S(c);
      const A = G.shapeArea(s);
      const isTree = m?.pattern === 'tree' && s.type === 'circle';
      if (levelOf(s) === 'grundstueck') {
        // Grundstücksbeschriftung unten links außerhalb, damit sie nicht unter anderen Flächen liegt
        const bl = S({ x: b.minX, y: b.maxY });
        out += TXT(bl.x + 6, bl.y + 12, `${s.name || m?.name || 'Grundstück'} · ${G.fmt(A, 1)} m²`, { size: 11.5, weight: 600, fill: '#8d3b2f', anchor: 'start' });
      } else if (isTree) {
        if (showDims || (present && sw > 60)) out += TXT(sc.x, sc.y + sh / 2 + 10, `${s.name || m?.name || ''}${showDims ? ' · Ø ' + G.fmt(s.r * 2) + ' m' : ''}`, { size: 11, fill: '#2b3a26' });
      } else if (sw > 46 && sh > 26) {
        const name = s.name || (present ? m?.name : '') || '';
        if (name && sw > 80) {
          out += TXT(sc.x, sc.y - 8, name, { size: 12, weight: 600 });
          out += TXT(sc.x, sc.y + 8, `${G.fmt(A)} m²`, { size: 11, fill: '#4a5a44' });
        } else out += TXT(sc.x, sc.y, `${G.fmt(A)} m²`, { size: 11, weight: 600 });
      }
      if (showDims) {
        if (s.type === 'poly' && !s.smooth) out += edgeLabels(s.points, true, c, undefined, s);
        else if (s.type === 'circle' && !isTree) out += TXT(sc.x, sc.y + 22, `r = ${G.fmt(s.r)} m`, { size: 11, fill: '#37474f' });
        else if (s.smooth) out += TXT(sc.x, sc.y + 22, `Umfang ${G.fmt(G.shapeLength(s))} m`, { size: 11, fill: '#37474f' });
      }
    } else if (s.type === 'poly') {
      if (showDims && !s.smooth) out += edgeLabels(s.points, false, null, undefined, s);
      else if (showDims || (present && s.name)) {
        const pts = s.points, k = Math.floor((pts.length - 1) / 2);
        const a = S(pts[k]), bb = S(pts[k + 1] || pts[k]);
        out += TXT((a.x + bb.x) / 2, (a.y + bb.y) / 2 - 12, `${s.name || m?.name || ''} ${G.fmt(G.shapeLength(s))} m`, { size: 11, rot: uprightAngle(a, bb) });
      }
    }
  }
  out += constraintsSVG(present);
  out += scaleBar(present);
  return out;
}

const CON = '#7b3fbf';
function constraintsSVG(present) {
  if (ed.exporting) return '';
  let out = '';
  for (const { c, m, s } of constraintLines()) {
    const sel = store.selectedId === s.id || store.selectedId === c.b.id;
    if (present && !sel) continue;
    const a = S(m.p1), b = S(m.p2);
    const bad = K.conflicts.has(c.id);
    const col = bad ? '#c62828' : CON;
    const L = G.dist(a, b);
    out += `<g opacity="${sel || !present ? 1 : 0.8}"><circle cx="${n2(a.x)}" cy="${n2(a.y)}" r="2.6" fill="${col}"/><circle cx="${n2(b.x)}" cy="${n2(b.y)}" r="2.6" fill="${col}"/>`;
    if (L > 0.5) out += `<line x1="${n2(a.x)}" y1="${n2(a.y)}" x2="${n2(b.x)}" y2="${n2(b.y)}" stroke="${col}" stroke-width="${sel ? 1.8 : 1.2}" stroke-dasharray="5 3"/>`;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    out += TXT(mx, my - 9, `${bad ? '⚠ ' : '⛓ '}${G.fmt(c.dist)} m`, { size: 11, weight: 700, fill: col, rot: L > 30 ? uprightAngle(a, b) : 0 }) + '</g>';
  }
  return out;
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
    return TXT((sa.x + sb.x) / 2, (sa.y + sb.y) / 2 - 12, `${G.fmt(L)} m · ${G.fmt(G.angleDeg(a, b), 1)}°`, { size: 12, weight: 600, fill: ACC, rot: uprightAngle(sa, sb) });
  };
  if (d) {
    if (d.points && d.type !== 'free') {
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
    } else if (d.type === 'dim' || d.type === 'calib') {
      const a = S(d.a);
      o += `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="${d.type === 'calib' ? '#d84315' : ACC}" stroke-width="2" stroke-dasharray="${d.type === 'calib' ? '6 4' : 'none'}"/>`;
      o += live(d.a, ed.cur);
    }
  }
  if (ed.tool === 'dist') o += distOverlay();
  if (ed.tool === 'tree' && ed.mouseIn) o += `<circle cx="${c.x}" cy="${c.y}" r="${(ed.treeD / 2) * V().s}" fill="rgba(67,160,71,0.15)" stroke="${ACC}" stroke-dasharray="4 3"/>`;
  if (ed.tool !== 'select' && ed.tool !== 'dist' && ed.mouseIn) {
    const sn = ed.snap;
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

function featureSVG(ref, col, strong) {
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
  const v = V(), saved = { ...v }, selSaved = store.selectedId;
  v.s = W / bw; v.ox = -(b.minX - pad) * v.s; v.oy = -(b.minY - pad) * v.s;
  store.selectedId = null;
  ed.exporting = true; ed.vw = W; ed.vh = H;
  render();
  const clone = svg.cloneNode(true);
  ed.exporting = false;
  Object.assign(v, saved);
  store.selectedId = selSaved;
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
