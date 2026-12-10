// Eigenschaften-Panel (rechts) für ausgewählte Form bzw. Projekt
import { store } from './state.js';
import * as G from './geometry.js';
import { layerQuantity, CALC, ROOFS, layersFor } from './materials.js';
import { layOf, laySummary, piecesPerM2 } from './paving.js';
import { openPaveEditor } from './paveEditor.js';
import * as U from './ucs.js';
import { stairInfo, STAIR_CALC } from './stairs.js';
import { LEVELS, levelOf, levelById, isShown } from './levels.js';
import * as K from './constraints.js';
import { shapeGeo, layPieces } from './shopping.js';
import { esc, toast } from './ui.js';
import { setTool, duplicateSelected, deleteSelected, zoomFit, roofOf, groupSelected, ungroupSelected } from './editor.js';

let el, actions = {};

export function initProps(panel, acts) {
  el = panel; actions = acts || {};
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  el.addEventListener('input', e => {
    const k = e.target.dataset.k;
    if (k === 'opacity' || k === 'bg.opacity') onChange(e, true);
  });
  store.on('selection', render);
  store.on('materials', render);
  store.on('loaded', render);
  store.on('change', () => (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' ? updateLive() : render()));
  store.on('live', () => updateLive());
  store.on('locked', () => { lockedAt = Date.now(); }); // während des Ziehens in der Zeichnung
  el.addEventListener('input', e => e.target.classList.remove('adjusted'));
}

const TYPE = s => s.stair ? 'Treppe' : s.path ? 'Weg (Spline-Mittellinie)' : s.type === 'circle' ? 'Kreis' : s.type === 'dim' ? 'Bemaßung' : s.type === 'poly'
  ? (s.rect ? 'Rechteck' : s.smooth ? (s.closed ? 'Freiform-Fläche' : 'Freihand-Linie') : s.closed ? 'Fläche' : 'Linie') : 'Objekt';

const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const lockBtn = (s, kind, i, label, title) => {
  const on = K.isLocked(s, kind, i);
  return `<button class="lk${on ? ' on' : ''}" data-act="lk" data-kind="${kind}" data-i="${i}" title="${title}${on ? ' – gesperrt, klicken zum Lösen' : ''}">${LOCK}${label}</button>`;
};
const inp = (k, v, attrs = '') => `<input data-k="${k}" value="${esc(v)}" ${attrs}>`;
const numInp = (k, v, d = 2, attrs = '') => inp(k, G.fmt(v, d), `inputmode="decimal" class="num" ${attrs}`);
const matOptions = cur => {
  const groups = {};
  for (const m of store.project.materials) (groups[m.category || 'Sonstiges'] ||= []).push(m);
  return Object.entries(groups).map(([g, ms]) => `<optgroup label="${esc(g)}">${ms.map(m => `<option value="${m.id}"${m.id === cur ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('');
};

export function render() {
  if (!el) return;
  const s = store.selected(), c = store.con();
  el.innerHTML = c ? conPanel(c) : s ? shapePanel(s) : store.selIds.length > 1 ? multiPanel(store.selection()) : projectPanel();
  updateLive(true);
}

function quantitiesHTML(s) {
  const geo = shapeGeo(s);
  return (s.layers || []).map(l => {
    const m = store.mat(l.materialId);
    if (!m || m.calc === 'none') return '';
    const q = layerQuantity(m, l.thickness, geo);
    let t = '';
    if (m.calc === 'volume') t = `${G.fmt(q.vf, 3)} m³ eingebaut · ${G.fmt(q.vl, 3)} m³ lose${q.w ? ` · ${G.fmt(q.w, 2)} t` : ''}`;
    else if (m.calc === 'area') { const pc = layPieces(s, (s.layers || []).indexOf(l), m, geo); t = `${G.fmt(q.area)} m²${pc ? ` · ≈ ${G.fmt(Math.ceil(pc), 0)} Stk` : ''}${q.w ? ` · ${G.fmt(q.w, 2)} t` : ''}`; }
    else if (m.calc === 'length') t = `${G.fmt(q.length)} m`;
    else t = '1 Stück';
    return `<li><span class="sw" style="background:${esc(m.color)}"></span><b>${esc(m.name)}</b><span>${t}</span></li>`;
  }).join('');
}

/** Anzeigewert eines Eingabefelds aus der aktuellen Geometrie (für den Abgleich Zeichnung ⇄ Panel) */
function fieldValue(s, k) {
  const [a, b, c] = k.split('.');
  if (a === 'con') { const x = (store.project.constraints || []).find(q => q.id === k.slice(4)); return x && !x.ref ? [x.dist, 2] : null; }
  if (!s) return null;
  const P = s.points, n = P?.length;
  switch (a) {
    case 'dimlen': return [G.dist(s.a, s.b), 2];
    case 'dimang': return [G.angleDeg(s.a, s.b), 1];
    case 'rw': return s.rect && n === 4 ? [G.rectSize(s).w, 2] : null;
    case 'rh': return s.rect && n === 4 ? [G.rectSize(s).h, 2] : null;
    case 'r': return [s.r, 2];
    case 'd': return [s.r * 2, 2];
    case 'width': return [(s.width || 0) * 100, 1];
    case 'edge': return +b < K.edgeCount(s) ? [G.dist(P[+b], P[(+b + 1) % n]), 2] : null;
    case 'eang': return +b < K.edgeCount(s) ? [U.relAngle(G.angleDeg(P[+b], P[(+b + 1) % n])), 1] : null;
    case 'vx': return P?.[+b] ? [U.toUcs(P[+b]).x, 2] : null;
    case 'vy': return P?.[+b] ? [U.toUcs(P[+b]).y, 2] : null;
    case 'layer': return c === 't' && s.layers[+b] ? [s.layers[+b].thickness, 1] : null;
  }
  return null;
}

/** Alle Zahlenfelder mit der Geometrie abgleichen; das gerade bearbeitete Feld nur mit force */
function syncFields(s, force) {
  // Anzahl der Punkte/Kanten geändert → Panel neu aufbauen
  if (s?.type === 'poly' && el.querySelectorAll('[data-k^="vx."]').length && el.querySelectorAll('[data-k^="vx."]').length !== s.points.length) { render(); return; }
  for (const inpEl of el.querySelectorAll('input[data-k].num')) {
    if (!force && inpEl === document.activeElement) continue;
    const fv = fieldValue(s, inpEl.dataset.k);
    if (!fv) continue;
    const txt = G.fmt(fv[0], fv[1]);
    if (inpEl.value !== txt) inpEl.value = txt;
  }
  const cm = el.querySelector('[data-live="conMeas"]');
  if (cm) { const c = store.con(); const m = c && (c.align ? null : K.measure(c)); if (m) cm.textContent = `${G.fmt(m.cur)} m`; }
}

function updateLive(force = false) {
  const s = store.selected();
  syncFields(s, force);
  if (!s) {
    const tot = el.querySelector('[data-live="stats"]');
    if (tot) tot.innerHTML = statsHTML();
    return;
  }
  const set = (k, v) => { const n = el.querySelector(`[data-live="${k}"]`); if (n) n.innerHTML = v; };
  set('area', `${G.fmt(G.shapeArea(s))} m²`);
  set('len', `${G.fmt(G.shapeLength(s))} m`);
  set('qty', quantitiesHTML(s));
  const swatch = el.querySelector('.props-head .sw');
  const m = store.mat(s.layers?.[0]?.materialId);
  if (swatch) swatch.style.background = s.color || m?.color || '#999';
}

function shapePanel(s) {
  const m = store.mat(s.layers?.[0]?.materialId);
  const closed = G.isClosed(s);
  let h = `<div class="props-head"><span class="sw big"></span><div><small>${TYPE(s)}</small>${inp('name', s.name || '', `placeholder="${esc(m?.name || 'Name')}"`)}</div></div>`;
  if (s.group) h += `<div class="group-note">▣ Teil von <b>${esc(store.project.groups[s.group]?.name || 'Gruppe')}</b> – Einzelbearbeitung. Verschieben bewegt die ganze Gruppe. <button class="btn sm ghost" data-act="gsel">Ganze Gruppe wählen</button></div>`;
  const lv = levelById(levelOf(s));
  h += `<section><div class="kv"><label>Ebene</label><select data-k="level">${LEVELS.map((l, i) => `<option value="${l.id}"${l.id === lv.id ? ' selected' : ''}>${i + 1}. ${esc(l.name)}</option>`).join('')}</select></div>`
    + (!lv.shop && s.type !== 'dim' ? `<p class="muted tiny level-note">Bestand – wird nicht in die Einkaufsliste übernommen.</p>` : '') + `</section>`;

  // Maße
  h += `<section><h5>Maße</h5><div class="kv">`;
  if (s.type === 'dim') {
    h += `<label>Länge</label><div class="unit-in">${numInp('dimlen', G.dist(s.a, s.b))}<span>m</span></div>`;
    h += `<label>Winkel</label><div class="unit-in">${numInp('dimang', G.angleDeg(s.a, s.b), 1)}<span>°</span></div>`;
  } else {
    if (closed) h += `<label>Fläche</label><b data-live="area"></b>`;
    h += `<label>${closed ? 'Umfang' : 'Länge'}</label><b data-live="len"></b>`;
    if (s.rect && s.points.length === 4) {
      const { w, h: hh } = G.rectSize(s);
      h += `<label>Breite</label><div class="unit-in">${numInp('rw', w)}<span>m</span></div>`;
      h += `<label>Tiefe</label><div class="unit-in">${numInp('rh', hh)}<span>m</span></div>`;
    }
    if (s.type === 'circle') {
      h += `<label>Radius</label><div class="unit-in">${numInp('r', s.r)}<span>m</span></div>`;
      h += `<label>Durchmesser</label><div class="unit-in">${numInp('d', s.r * 2)}<span>m</span></div>`;
      h += `<label>Mittelpunkt</label><div>${lockBtn(s, 'c', 0, K.isLocked(s, 'c') ? 'fixiert' : 'fixieren', 'Position des Mittelpunkts sperren')}</div>`;
    }
    if (s.type === 'poly' && !s.closed) h += `<label>Breite</label><div class="unit-in">${numInp('width', (s.width || 0) * 100, 1)}<span>cm</span></div>`;
  }
  h += `</div>`;
  const SI = stairInfo(s);
  if (SI) {
    const pc = SI.pace, ok = pc >= 59 && pc <= 65;
    h += `<div class="stair-box"><h5>Treppe</h5><div class="kv">
      <label>Stufen</label><div class="unit-in">${numInp('st.steps', SI.n, 0)}<span>Stk</span></div>
      <label>Steigung</label><div class="unit-in">${numInp('st.rise', SI.rise * 100, 1)}<span>cm</span></div>
      <label>Auftritt</label><div class="unit-in">${numInp('st.tread', SI.tread * 100, 1)}<span>cm</span></div>
      <label>Höhe gesamt</label><div class="unit-in">${numInp('st.height', SI.height, 2)}<span>m</span></div>
      <label>Lauflänge</label><b>${G.fmt(SI.run)} m</b>
      <label>Breite</label><b>${G.fmt(SI.width)} m</b>
      <label>Schrittmaß</label><b class="${ok ? '' : 'warn'}">${G.fmt(pc, 0)} cm ${ok ? '✓' : '(ideal 59–65)'}</b>
    </div>
    <label class="check"><input type="checkbox" data-k="st.auto" ${s.stair.steps > 0 ? '' : 'checked'}> Stufenzahl automatisch aus Lauflänge ÷ Auftritt</label>
    <div class="btnrow"><button class="btn sm" data-act="stflip" title="oben und unten tauschen">⇅ Richtung umkehren</button><button class="btn sm ghost" data-act="strot" title="Laufrichtung um 90° drehen">↻ Laufrichtung 90°</button></div>
    ${m?.calc === 'stair' ? `<p class="muted tiny">Menge: ${STAIR_CALC[m.stairCalc || 'len']}. Pfeil = Laufrichtung nach oben, Kreis = Antritt unten.</p>` : `<p class="muted tiny">Pfeil = Laufrichtung nach oben. Für die Mengenberechnung ein Treppen-Material wählen.</p>`}</div>`;
  }
  if (s.type !== 'circle') h += `<div class="rot"><label>Drehen um</label><div class="unit-in">${numInp('rotateBy', 0, 1, 'id="rotVal"')}<span>°</span></div><button class="btn sm" data-act="rotate">Drehen</button><button class="btn sm ghost" data-act="rot90">↺ 90°</button></div>`;
  h += `</section>`;

  if (s.type !== 'dim') {
    // Schichten
    h += `<section><h5>Aufbau / Schichten <small>oben → unten</small></h5><div class="layers">`;
    (s.layers || []).forEach((l, i) => {
      const lm = store.mat(l.materialId);
      h += `<div class="layer"><span class="sw" style="background:${esc(lm?.color || '#999')}"></span>
        <select data-k="layer.${i}.mat">${matOptions(l.materialId)}</select>
        <div class="unit-in">${numInp(`layer.${i}.t`, l.thickness, 1, 'title="Dicke"')}<span>cm</span></div>
        <div class="layer-btns">
          <button class="icon-btn" data-act="lup" data-i="${i}" title="nach oben" ${i ? '' : 'disabled'}>↑</button>
          <button class="icon-btn danger" data-act="ldel" data-i="${i}" title="entfernen">✕</button>
        </div></div>`;
    });
    h += `</div><button class="btn sm ghost" data-act="ladd">+ Schicht hinzufügen</button>`;
    h += `<ul class="qty" data-live="qty"></ul>`;
    if (m && m.calc !== 'none') h += `<p class="muted tiny">Berechnung: ${CALC[m.calc]}</p>`;
    h += `</section>`;

    // Darstellung
    h += `<section><h5>Darstellung</h5><div class="kv">
      <label>Farbe</label><div class="color-row"><input type="color" data-k="color" value="${esc(s.color || m?.color || '#9e9e9e')}">${s.color ? '<button class="btn sm ghost" data-act="colreset">Materialfarbe</button>' : '<small class="muted">Materialfarbe</small>'}</div>
      <label>Deckkraft</label><input type="range" min="0.1" max="1" step="0.05" data-k="opacity" value="${s.opacity ?? 1}">
    </div>`;
    if (s.type === 'poly' && m?.pattern === 'roof') h += `<div class="kv"><label>Dachform</label><select data-k="roof">${Object.entries(ROOFS).map(([k, v]) => `<option value="${k}"${k === roofOf(s) ? ' selected' : ''}>${v}</option>`).join('')}</select></div><p class="muted tiny">First und Dachflächen werden bei rechteckigen Gebäuden gezeichnet.</p>`;
    if (s.type === 'poly') h += `<label class="check"><input type="checkbox" data-k="smooth" ${s.smooth ? 'checked' : ''}> Kanten glätten (organische Form)</label>`;
    h += `</section>`;
    const lay = layOf(s, m);
    if (lay) h += `<section><h5>Verlegemuster</h5><p class="lay-sum">${esc(laySummary(lay))}${s.lay ? '' : ' <span class="tag">Material-Standard</span>'}</p>
      <p class="muted tiny">≈ ${G.fmt(piecesPerM2(lay), 2)} Stück je m²</p>
      <div class="btnrow"><button class="btn sm primary" data-act="pave">Muster-Editor …</button>${s.lay ? '<button class="btn sm ghost" data-act="pavereset">Material-Standard</button>' : ''}</div></section>`;
    if (closed) {
      const LP = { auto: 'Standard (Mitte)', center: 'Zentrum', nw: 'Ecke oben links', ne: 'Ecke oben rechts', sw: 'Ecke unten links', se: 'Ecke unten rechts', free: 'frei verschoben', none: 'ausgeblendet' };
      const cur = s.labelPos || 'auto';
      h += `<section><h5>Beschriftung</h5><div class="kv"><label>Position</label><select data-k="labelPos">${Object.entries(LP).filter(([k]) => k !== 'free' || cur === 'free').map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
        <p class="muted tiny">Beschriftung der gewählten Fläche mit der Maus ziehen = frei verschieben.${store.project.settings.labelsVisible === false ? ' <b>Alle Beschriftungen sind ausgeblendet</b> (Schalter „Beschriftung“ unten).' : ''}</p></section>`;
    }

    h += `<section><h5>Optionen</h5>
      ${closed ? `<label class="check"><input type="checkbox" data-k="excavate" ${s.excavate ? 'checked' : ''}> Aushub berechnen (Fläche × Gesamtdicke)</label>` : ''}
      <label class="check"><input type="checkbox" data-k="locked" ${s.locked ? 'checked' : ''}> Sperren (nicht verschiebbar)</label>
      ${s.type === 'poly' && !s.closed && s.points.length > 2 ? '<button class="btn sm ghost" data-act="close">Zu Fläche schließen</button>' : ''}
      ${s.type === 'poly' && s.closed && !s.rect ? '<button class="btn sm ghost" data-act="open">Fläche öffnen (Linie)</button>' : ''}
    </section>`;
  }

  if (s.type !== 'dim') h += constraintsHTML(s);

  // Segmente
  if (s.type === 'poly' && !s.smooth) {
    const n = s.points.length, segs = n - 1 + (s.closed ? 1 : 0);
    h += `<section><details ${n <= 8 ? 'open' : ''}><summary><h5>Segmente &amp; Punkte</h5></summary><table class="segs"><thead><tr><th>#</th><th>Länge m</th><th>Winkel °</th><th>Sperre</th></tr></thead><tbody>`;
    for (let i = 0; i < segs; i++) {
      const a = s.points[i], b = s.points[(i + 1) % n];
      h += `<tr><td>${i + 1}</td><td>${numInp(`edge.${i}`, G.dist(a, b))}</td><td>${numInp(`eang.${i}`, U.relAngle(G.angleDeg(a, b)), 1)}</td>
        <td class="lks">${lockBtn(s, 'len', i, 'L', `Länge von Kante ${i + 1} sperren`)}${lockBtn(s, 'line', i, 'Lage', `Lage von Kante ${i + 1} sperren – die Kante bleibt auf ihrer Linie`)}</td></tr>`;
    }
    h += `</tbody></table><table class="segs"><thead><tr><th>Pkt</th><th>X${U.ucsOn() ? "'" : ''}</th><th>Y${U.ucsOn() ? "'" : ''}</th><th>Sperre</th></tr></thead><tbody>`;
    s.points.forEach((p, i) => { const q = U.toUcs(p); h += `<tr><td>${i + 1}</td><td>${numInp(`vx.${i}`, q.x)}</td><td>${numInp(`vy.${i}`, q.y)}</td><td class="lks">${lockBtn(s, 'pts', i, 'fix', `Position von Punkt ${i + 1} sperren`)}</td></tr>`; });
    const allFixed = s.points.every((_, i) => K.isLocked(s, 'pts', i));
    h += `</tbody></table><div class="btnrow"><button class="btn sm ghost" data-act="lkall">${allFixed ? 'Alle Punkte lösen' : 'Alle Punkte fixieren'}</button></div>
      <p class="muted tiny">Länge ändern verschiebt die folgenden Punkte mit – wie im CAD. <b>L</b> = Kantenlänge gesperrt, <b>Lage</b> = Kante bleibt auf ihrer Linie (Länge frei), <b>fix</b> = Punkt bleibt an seiner Position. Fixierte Punkte oder Kantenlagen verhindern das Verschieben des ganzen Objekts.</p></details></section>`;
  }

  h += `<div class="btnrow">
    <button class="btn sm" data-act="dup" title="Strg+D">Duplizieren</button>
    <button class="btn sm" data-act="front">Nach vorne</button>
    <button class="btn sm" data-act="back">Nach hinten</button>
    <button class="btn sm danger" data-act="del" title="Entf">Löschen</button></div>`;
  return h;
}

function constraintsHTML(s, idSet = new Set([s.id])) {
  const cs = (store.project.constraints || []).filter(c => idSet.has(c.a.id) || idSet.has(c.b.id));
  let h = `<section><h5>Maße, Abstände &amp; Bindungen</h5>`;
  if (cs.length) {
    h += `<div class="cons">`;
    for (const c of cs) {
      const dep = idSet.has(c.a.id);
      const bad = K.conflicts.has(c.id);
      h += `<div class="con${bad ? ' bad' : ''}"><div class="con-txt">${dep
        ? `<b>${esc(K.refLabel(c.a, idSet.size > 1))}</b> → ${esc(K.refLabel(c.b))}${c.align === 'on' ? ' <span class="tag">aufeinander</span>' : c.align === 'par' ? ' <span class="tag">parallel</span>' : ''}${c.mode === 'point' && c.kind !== 'attach' ? ' <span class="tag">nur Punkt/Kante</span>' : ''}${c.kind === 'attach' ? ' <span class="tag">Anschluss</span>' : ''}${c.kind === 'dim' ? ` <span class="tag${c.ref ? ' ref' : ''}">${c.ref ? 'anzeigendes Maß' : 'Maß'}</span>` : ''}`
        : `<span class="muted">Bezug für</span> ${esc(K.refLabel(c.a))} <span class="muted">(${esc(K.refLabel(c.b, false))})</span>`}
        ${bad ? '<small class="warn">Kann nicht eingehalten werden – das abhängige Objekt ist fixiert.</small>' : ''}</div>
        ${c.kind === 'attach' ? '<span class="muted tiny">angeschlossen</span>' : c.align === 'on' ? '<span class="muted tiny">0 m</span>' : c.ref ? `<span class="muted tiny">(${G.fmt(K.measure(c)?.cur ?? 0)} m)</span>` : `<div class="unit-in">${numInp(`con.${c.id}`, c.dist)}<span>m</span></div>`}
        <button class="icon-btn danger" data-act="cdel" data-id="${c.id}" title="Bindung lösen">✕</button></div>`;
    }
    h += `</div>`;
  } else h += `<p class="muted tiny">Keine Bindungen. Lege fest, wie weit ein Punkt, die Mitte oder eine Kante von einem anderen Objekt, der Grundstücksgrenze oder einer Material-Fläche entfernt sein soll.</p>`;
  h += `<button class="btn sm ghost" data-act="dist">+ Abstand festlegen (A)</button></section>`;
  return h;
}

function multiPanel(list) {
  const gids = new Set(list.map(s => s.group));
  const gid = gids.size === 1 && !gids.has(undefined) ? [...gids][0] : null;
  const grp = gid ? store.project.groups[gid] : null;
  const anyGroup = list.some(s => s.group);
  const area = list.filter(G.isClosed).reduce((a, s) => a + G.shapeArea(s), 0);
  const levels = new Set(list.map(levelOf));
  const mats = new Set(list.filter(s => s.type !== 'dim').map(s => s.layers?.[0]?.materialId));
  let h = `<div class="props-head"><span class="logo-sw grp">▣</span><div><small>${grp ? 'Gruppe' : 'Mehrfachauswahl'} · ${list.length} Objekte</small>${grp ? inp('gname', grp.name || '', 'placeholder="Gruppenname"') : `<b>${list.length} Objekte ausgewählt</b>`}</div></div>`;
  h += `<section><div class="kv"><label>Fläche gesamt</label><b>${G.fmt(area)} m²</b>
    <label>Ebene</label><select data-k="glevel">${levels.size > 1 ? '<option value="">– gemischt –</option>' : ''}${LEVELS.map((l, i) => `<option value="${l.id}"${levels.size === 1 && levels.has(l.id) ? ' selected' : ''}>${i + 1}. ${esc(l.name)}</option>`).join('')}</select>
    <label>Material</label><select data-k="gmat">${mats.size !== 1 ? '<option value="">– gemischt –</option>' : ''}${matOptions(mats.size === 1 ? [...mats][0] : '')}</select>
  </div><p class="muted tiny">Ebene und Material (oberste Schicht) gelten für alle ausgewählten Objekte.</p>
  <div class="rot"><label>Drehen um</label><div class="unit-in">${numInp('grot', 0, 1, 'id="grotVal"')}<span>°</span></div><button class="btn sm" data-act="grot">Drehen</button><button class="btn sm ghost" data-act="grot90">↺ 90°</button></div></section>`;
  h += `<section><h5>Objekte</h5><ul class="members">${list.map(s => {
    const m = store.mat(s.layers?.[0]?.materialId);
    return `<li data-act="member" data-id="${s.id}" title="Einzeln bearbeiten"><span class="sw" style="background:${esc(s.color || m?.color || '#999')}"></span>${esc(s.name || m?.name || 'Objekt')}<small>${G.isClosed(s) ? G.fmt(G.shapeArea(s), 1) + ' m²' : G.fmt(G.shapeLength(s), 1) + ' m'}</small><span class="edit">✎</span></li>`;
  }).join('')}</ul><p class="muted tiny">${grp ? 'Die Gruppe verhält sich wie ein einzelnes Objekt. Klick auf ein Objekt = einzeln bearbeiten (Material, Punkte).' : 'Mit Strg+Klick weitere Objekte hinzufügen oder entfernen.'}</p></section>`;
  h += constraintsHTML(list[0], new Set(list.map(s => s.id)));
  h += `<div class="btnrow">
    ${grp ? '' : '<button class="btn sm primary" data-act="group" title="Strg+G">Gruppieren</button>'}
    ${anyGroup ? '<button class="btn sm" data-act="ungroup" title="Strg+Umschalt+G">Gruppierung aufheben</button>' : ''}
    <button class="btn sm" data-act="dup" title="Strg+D">Duplizieren</button>
    <button class="btn sm danger" data-act="del" title="Entf">Löschen</button></div>`;
  return h;
}

function statsHTML() {
  const by = new Map();
  for (const s of store.project.shapes) {
    if (!G.isClosed(s) || !isShown(s) || levelOf(s) === 'grundstueck') continue;
    const m = store.mat(s.layers?.[0]?.materialId);
    if (!m) continue;
    by.set(m, (by.get(m) || 0) + G.shapeArea(s));
  }
  if (!by.size) return '<p class="muted">Noch keine Flächen gezeichnet.</p>';
  return `<ul class="qty">${[...by].sort((a, b) => b[1] - a[1]).map(([m, a]) => `<li><span class="sw" style="background:${esc(m.color)}"></span><b>${esc(m.name)}</b><span>${G.fmt(a)} m²</span></li>`).join('')}</ul>`;
}

function projectPanel() {
  const p = store.project, st = p.settings, bg = p.background;
  let h = `<div class="props-head"><span class="logo-sw">🌿</span><div><small>Projekt</small><b>${esc(p.name)}</b></div></div>`;
  h += `<section><h5>Flächenübersicht</h5><div data-live="stats"></div></section>`;
  h += `<section><h5>Raster</h5><div class="kv">
    <label>Rasterweite</label><select data-k="set.grid">${[0.05, 0.1, 0.25, 0.5, 1, 2, 5].map(g => `<option value="${g}"${g === st.grid ? ' selected' : ''}>${G.fmt(g, g < 1 ? 2 : 0)} m</option>`).join('')}</select>
  </div><label class="check"><input type="checkbox" data-k="set.gridAuto" ${st.gridAuto ? 'checked' : ''}> Automatisch an Grundstücksgröße anpassen</label>
  <label class="check"><input type="checkbox" data-k="set.showGrid" ${st.showGrid ? 'checked' : ''}> Raster anzeigen</label></section>`;
  const u = p.ucs || {};
  h += `<section><h5>Bezugssystem (BKS)</h5>
    <label class="check"><input type="checkbox" data-k="ucs.on" ${u.on ? 'checked' : ''}> Bezugssystem verwenden</label>
    <div class="kv">
      <label>Ursprung X</label><div class="unit-in">${numInp('ucs.x', u.x || 0)}<span>m</span></div>
      <label>Ursprung Y</label><div class="unit-in">${numInp('ucs.y', u.y ? -u.y : 0)}<span>m</span></div>
      <label>Winkel X-Achse</label><div class="unit-in">${numInp('ucs.a', u.a || 0, 2)}<span>°</span></div>
    </div>
    <label class="check"><input type="checkbox" data-k="ucs.grid" ${u.grid !== false ? 'checked' : ''}> Raster am Bezugssystem ausrichten</label>
    <div class="btnrow"><button class="btn sm primary" data-act="ucsTool" title="K">Im Plan festlegen</button><button class="btn sm ghost" data-act="ucsReset">Weltsystem</button></div>
    <p class="muted tiny">Ursprung + Richtung klicken oder eine Kante (z. B. Hauswand) anklicken. Koordinaten, Raster, Ortho, Rechtecke und Maßeingaben (<code>x;y</code>, <code>@dx;dy</code>, <code>L&lt;Winkel</code>) gelten dann im BKS. Mit den Werkzeugen „Maß“ (D) und „Abstand“ (A) lassen sich Punkte und Kanten gegen die Achsen und den Ursprung bemaßen und binden.</p></section>`;
  h += `<section><h5>Grundriss / Hintergrund</h5>`;
  if (bg) {
    h += `<p class="muted tiny">${esc(bg.name || 'Plan')}${bg.calibrated ? ' · kalibriert ✓' : ' · <b class="warn">nicht kalibriert</b>'}</p>
      <div class="kv">
        <label>Deckkraft</label><input type="range" min="0.05" max="1" step="0.05" data-k="bg.opacity" value="${bg.opacity ?? 0.6}">
        <label>Breite</label><div class="unit-in">${numInp('bg.width', bg.width)}<span>m</span></div>
        <label>Position X</label><div class="unit-in">${numInp('bg.x', bg.x)}<span>m</span></div>
        <label>Position Y</label><div class="unit-in">${numInp('bg.y', -bg.y)}<span>m</span></div>
      </div>
      <label class="check"><input type="checkbox" data-k="bg.visible" ${bg.visible ? 'checked' : ''}> Anzeigen</label>
      <label class="check"><input type="checkbox" data-k="bg.locked" ${bg.locked ? 'checked' : ''}> Gesperrt (sonst mit der Maus verschiebbar)</label>
      <div class="btnrow"><button class="btn sm primary" data-act="calib">Maßstab kalibrieren</button><button class="btn sm danger" data-act="bgdel">Entfernen</button></div>`;
  } else {
    h += `<p class="muted">Lade einen Grundriss (PDF oder Bild), auf dem Haus und Grundstück zu sehen sind, und zeichne darauf.</p>
      <button class="btn sm primary" data-act="bgload">PDF / Bild laden</button>`;
  }
  h += `</section>`;
  h += `<section class="tips"><h5>Schnellstart</h5><ol>
    <li>Den <b>Planungsassistent</b> (Datei-Menü) starten oder den Grundriss laden und kalibrieren.</li>
    <li>Links die <b>Ebene</b> wählen (Grundstück → Gebäude → Untergrund → Neue Untergründe → Pflanzen → Bauten), dann ein Material, dann Fläche (P), Rechteck (R), Kreis (C) oder Freihand (F) zeichnen.</li>
    <li>Maße direkt tippen: <code>4.5</code> Enter, <code>4x3</code>, <code>5&lt;90</code>, <code>@2;1</code></li>
    <li>Rechts Schichten mit Dicke festlegen – die Einkaufsliste rechnet automatisch.</li>
  </ol></section>`;
  return h;
}

function onChange(e, live = false) {
  const t = e.target, k = t.dataset.k;
  if (!k) return;
  const val = t.type === 'checkbox' ? t.checked : t.value;
  const num = () => { const v = G.parseNum(val); if (!isFinite(v)) { toast('Bitte eine gültige Zahl eingeben', 'warn'); render(); throw new Error('nan'); } return v; };
  const p = store.project;
  try {
    if (k.startsWith('set.')) {
      const key = k.slice(4);
      p.settings[key] = key === 'grid' ? +val : val;
      if (key === 'grid') p.settings.gridAuto = false;
      if (key === 'gridAuto' && val) actions.autoGrid?.();
      store.emit('settings');
      store.changed();
      return;
    }
    if (k.startsWith('ucs.')) {
      const key = k.slice(4), u = (p.ucs ||= { on: false, x: 0, y: 0, a: 0, grid: true });
      store.checkpoint();
      if (key === 'on' || key === 'grid') u[key] = val;
      else if (key === 'x') u.x = num();
      else if (key === 'y') u.y = -num();
      else if (key === 'a') u.a = ((num() % 360) + 360) % 360;
      if (key !== 'on' && key !== 'grid') u.on = true;
      store.changed();
      store.emit('settings');
      render();
      return;
    }
    if (k.startsWith('bg.')) {
      const bg = p.background, key = k.slice(3);
      if (!live) store.checkpoint();
      if (key === 'opacity') bg.opacity = +val;
      else if (key === 'visible' || key === 'locked') bg[key] = val;
      else if (key === 'width') { const w = num(); if (w > 0) { bg.height *= w / bg.width; bg.width = w; } }
      else if (key === 'x') bg.x = num();
      else if (key === 'y') bg.y = -num();
      store.changed();
      return;
    }
    if (k.startsWith('con.') || k === 'cref') {
      const c = (p.constraints || []).find(x => x.id === (k === 'cref' ? store.selCon : k.slice(4)));
      if (!c) return;
      store.checkpoint();
      if (k === 'cref') {
        if (val === 'ref') c.ref = true;
        else {
          const err = K.makeDriving(c);
          if (err) { store.undoStack.pop(); toast(`Nicht möglich: ${err}`, 'warn'); render(); return; }
          c.ref = false;
          const m = c.align ? null : K.measure(c); if (m) c.dist = Math.max(0, m.cur);
        }
      }
      else c.dist = num();
      store.changed();
      if (k === 'cref') render(); else checkBack(t, k, c.dist);
      return;
    }
    if (k === 'gname' || k === 'glevel' || k === 'gmat') {
      const list = store.selection();
      if (!list.length) return;
      if (k === 'grot') return;
      store.checkpoint();
      if (k === 'gname') { const g = list[0].group; if (g) p.groups[g] = { ...(p.groups[g] || {}), name: val.trim() || 'Gruppe' }; }
      else if (k === 'glevel' && val) { list.forEach(x => { x.level = val; }); p.settings.levelHidden[val] = false; store.emit('settings'); }
      else if (k === 'gmat' && val) {
        const m = store.mat(val);
        list.filter(x => x.type !== 'dim').forEach(x => { if (x.layers.length) x.layers[0] = { materialId: m.id, thickness: m.thickness || x.layers[0].thickness }; else x.layers.push({ materialId: m.id, thickness: m.thickness }); });
      }
      store.changed();
      render();
      return;
    }
    const s = store.selected();
    if (!s) return;
    if (!live) store.checkpoint();
    const [a, b, c] = k.split('.');
    switch (a) {
      case 'name': s.name = val.trim(); break;
      case 'level': s.level = val; p.settings.levelHidden[val] = false; store.emit('settings'); break;
      case 'roof': s.roof = val; break;
      case 'color': s.color = val; break;
      case 'opacity': s.opacity = +val; break;
      case 'smooth': s.smooth = val; if (val) s.rect = false; break;
      case 'excavate': case 'locked': s[a] = val; break;
      case 'width': s.width = Math.max(0, num() / 100); break;
      case 'rw': { const { h } = G.rectSize(s); G.setRectSize(s, Math.max(0.001, num()), h); break; }
      case 'rh': { const { w } = G.rectSize(s); G.setRectSize(s, w, Math.max(0.001, num())); break; }
      case 'r': s.r = Math.max(0.001, num()); break;
      case 'd': s.r = Math.max(0.001, num() / 2); break;
      case 'dimlen': { const L = num(), cur = G.dist(s.a, s.b) || 1; s.b = G.rp({ x: s.a.x + ((s.b.x - s.a.x) / cur) * L, y: s.a.y + ((s.b.y - s.a.y) / cur) * L }); break; }
      case 'dimang': { const r = (num() * Math.PI) / 180, L = G.dist(s.a, s.b); s.b = G.rp({ x: s.a.x + Math.cos(r) * L, y: s.a.y - Math.sin(r) * L }); break; }
      // Rechteck-Kennzeichen nur entfernen, wenn die Form wirklich nicht mehr rechteckig ist
      case 'edge': G.setEdgeLength(s, +b, Math.max(0.001, num())); s.rect = s.rect && G.isRectLike(s.points); break;
      case 'eang': G.setEdgeAngle(s, +b, num() + U.ucsAngle()); s.rect = s.rect && G.isRectLike(s.points); break;
      case 'vx': { const q = U.toUcs(s.points[+b]); s.points[+b] = G.rp(U.fromUcs({ x: num(), y: q.y })); s.rect = s.rect && G.isRectLike(s.points); break; }
      case 'vy': { const q = U.toUcs(s.points[+b]); s.points[+b] = G.rp(U.fromUcs({ x: q.x, y: num() })); s.rect = s.rect && G.isRectLike(s.points); break; }
      case 'st': {
        const I = stairInfo(s), st = s.stair;
        if (b === 'auto') { st.steps = val ? null : I.n; break; }
        const v = num();
        if (b === 'steps') st.steps = Math.max(1, Math.round(v));
        else if (b === 'rise') st.rise = Math.max(1, v);
        else if (b === 'tread') { st.tread = Math.max(5, v); if (st.steps > 0) st.steps = null; }
        else if (b === 'height') { st.rise = Math.max(1, (v * 100) / I.n); }
        if (t.tagName === 'INPUT' && t.type !== 'checkbox') { store.changed(); render(); return; }
        break;
      }
      case 'labelPos': s.labelPos = val; if (val !== 'free') delete s.labelOff; break;
      case 'layer': {
        const l = s.layers[+b];
        if (c === 'mat') {
          const m = store.mat(val);
          if (+b === 0 && s.layers.length <= 1 && m?.stack && G.isClosed(s)) { s.layers = layersFor(m, id => !!store.mat(id)); break; }
          l.materialId = val;
          if (m && (!l.thickness || +b === 0)) l.thickness = m.thickness || l.thickness;
        } else if (c === 't') l.thickness = Math.max(0, num());
        break;
      }
      case 'rotateBy': return;
      default: return;
    }
    store.changed();
    if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'color') render();
    else if (t.classList.contains('num')) checkBack(t, k, G.parseNum(val));
  } catch (err) { if (err.message !== 'nan') throw err; }
}

// ---------- Rückprüfung: Eingabe ⇄ tatsächliche Geometrie ----------
let lockedAt = 0;
function checkBack(t, k, typed) {
  updateLive(true); // alle Felder (auch das eben bearbeitete) aus der Geometrie neu lesen
  const fld = el.querySelector(`input[data-k="${k}"]`) || t;
  const fv = fieldValue(store.selected(), k);
  if (!fv || !isFinite(typed)) return;
  let diff = Math.abs(fv[0] - typed);
  if (/^(eang|dimang)/.test(k)) diff = Math.min(diff % 360, 360 - (diff % 360));
  if (diff > 0.005) {
    fld.classList.add('adjusted');
    fld.title = `Eingegeben: ${G.fmt(typed, fv[1])} – angepasst auf ${G.fmt(fv[0], fv[1])}`;
    if (Date.now() - lockedAt > 500) toast(`Wert angepasst auf ${G.fmt(fv[0], fv[1])} – eine Bemaßung, Bindung oder Sperre legt die Geometrie fest`, 'warn');
  }
}

function conPanel(c) {
  const isDim = c.kind === 'dim';
  const sA = store.byId(c.a.id);
  const m = c.align ? null : K.measure(c);
  const bad = K.conflicts.has(c.id);
  const mode = c.mode === 'edgelen' ? 'Kantenlänge (folgende Punkte wandern mit)' : c.mode === 'point' ? 'nur Punkt/Kante – Form wird angepasst' : sA?.group ? 'die ganze Gruppe' : 'das ganze Objekt';
  let h = `<div class="props-head"><span class="logo-sw con-ico${c.ref ? ' ref' : ''}">${isDim ? '↔' : '⛓'}</span><div><small>${isDim ? 'Bemaßung' : 'Abstand / Bindung'}${c.align === 'on' ? ' · aufeinander' : c.align === 'par' ? ' · parallel' : ''}</small><b>${c.ref ? 'anzeigend' : 'verändernd'}</b></div></div>`;
  h += `<section><div class="kv">
    <label>Von</label><span>${esc(K.refLabel(c.a))}</span>
    <label>Bis</label><span>${esc(K.refLabel(c.b))}</span>
    <label>Gemessen</label><b data-live="conMeas">${m ? G.fmt(m.cur) + ' m' : '–'}</b>`;
  if (!c.ref && c.align !== 'on') h += `<label>Sollwert</label><div class="unit-in">${numInp(`con.${c.id}`, c.dist, 2, 'id="conVal"')}<span>m</span></div>`;
  h += `</div>${bad ? '<p class="warn tiny">Kann nicht eingehalten werden – das Objekt ist fixiert oder andere Maße widersprechen.</p>' : ''}</section>`;
  h += `<section><h5>Art</h5><div class="radio-list">
    <label class="check"><input type="radio" name="cref" data-k="cref" value="drive" ${c.ref ? '' : 'checked'}> <span><b>verändernd</b> – der Wert legt die Geometrie fest</span></label>
    <label class="check"><input type="radio" name="cref" data-k="cref" value="ref" ${c.ref ? 'checked' : ''}> <span><b>anzeigend</b> – misst nur mit, verändert nichts</span></label></div>
    ${c.ref ? '' : `<p class="muted tiny">Bewegt wird: ${esc(mode)}${c.mode ? '' : ` („${esc(sA?.name || store.mat(sA?.layers?.[0]?.materialId)?.name || 'Objekt')}“)`}.</p>`}</section>`;
  h += `<div class="btnrow">${c.ref || c.mode === 'edgelen' ? '' : '<button class="btn sm" data-act="cswap" title="Das andere Objekt bewegen">⇄ Anderes Objekt bewegen</button>'}<button class="btn sm" data-act="cobj">Objekt wählen</button><button class="btn sm danger" data-act="del" title="Entf">Löschen</button></div>`;
  return h;
}

function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const s = store.selected();
  const p = store.project;
  const commit = () => { store.changed(); render(); };
  switch (act) {
    case 'dup': duplicateSelected(); return;
    case 'del': deleteSelected(); return;
    case 'calib': setTool('calib'); toast('Klicke zwei Punkte einer Strecke mit bekannter Länge'); return;
    case 'bgload': actions.importPlan?.(); return;
    case 'bgdel': store.checkpoint(); p.background = null; commit(); return;
    case 'dist': setTool('dist'); return;
    case 'cobj': { const c = store.con(); if (c) store.select(c.a.id); return; }
    case 'cswap': {
      const c = store.con(); if (!c) return;
      store.checkpoint();
      const err = K.swapCon(c);
      if (err) { store.undoStack.pop(); toast(`Nicht möglich: ${err}`, 'warn'); return; }
      commit(); toast(`Jetzt wird „${store.byId(c.a.id)?.name || 'Objekt'}“ bewegt`, 'ok'); return;
    }
    case 'group': groupSelected(); return;
    case 'ungroup': ungroupSelected(); return;
    case 'gsel': store.setSel(store.selectedId); store.emit('selection'); return;
    case 'member': store.selectOnly(b.dataset.id); return;
    case 'grot': case 'grot90': {
      const list = [...new Set(store.selIds.flatMap(id => store.groupIds(id)))].map(id => store.byId(id));
      const deg = act === 'grot90' ? 90 : G.parseNum(el.querySelector('#grotVal')?.value);
      if (!isFinite(deg) || !deg || !list.length) return;
      const bb = list.map(G.shapeBBox).reduce((a, c) => ({ minX: Math.min(a.minX, c.minX), minY: Math.min(a.minY, c.minY), maxX: Math.max(a.maxX, c.maxX), maxY: Math.max(a.maxY, c.maxY) }));
      const ctr = { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 };
      store.checkpoint(); list.forEach(x => G.rotateShape(x, deg, ctr)); commit(); return;
    }
    case 'pave': { const x = store.selected(); if (x) openPaveEditor(x); return; }
    case 'ucsTool': setTool('ucs'); return;
    case 'ucsReset': store.checkpoint(); p.ucs = { on: false, x: 0, y: 0, a: 0, grid: true }; commit(); store.emit('settings'); toast('Bezugssystem zurückgesetzt (Weltsystem)'); return;
    case 'cdel': store.checkpoint(); p.constraints = (p.constraints || []).filter(c => c.id !== b.dataset.id); commit(); toast('Bindung gelöst'); return;
  }
  if (!s) return;
  store.checkpoint();
  switch (act) {
    case 'front': p.shapes = [...p.shapes.filter(x => x !== s), s]; break;
    case 'back': p.shapes = [s, ...p.shapes.filter(x => x !== s)]; break;
    case 'colreset': s.color = null; break;
    case 'pavereset': delete s.lay; break;
    case 'stflip': if (s.stair) s.stair.up = ((s.stair.up | 0) + 2) % 4; break;
    case 'strot': if (s.stair) s.stair.up = ((s.stair.up | 0) + 1) % 4; break;
    case 'ladd': {
      const have = new Set(s.layers.map(l => l.materialId));
      const id = s.layers.length
        ? ['splitt', 'schotter', 'frostschutz'].find(x => store.mat(x) && !have.has(x)) || 'schotter'
        : store.activeMaterial;
      const m = store.mat(id) || p.materials[0];
      s.layers.push({ materialId: m.id, thickness: m.thickness || 5 });
      break;
    }
    case 'ldel': s.layers.splice(+b.dataset.i, 1); break;
    case 'lup': { const i = +b.dataset.i; [s.layers[i - 1], s.layers[i]] = [s.layers[i], s.layers[i - 1]]; break; }
    case 'rotate': {
      const v = G.parseNum(el.querySelector('#rotVal')?.value);
      if (!isFinite(v) || !v) { store.undoStack.pop(); return; }
      G.rotateShape(s, v); break;
    }
    case 'rot90': G.rotateShape(s, 90); break;
    case 'close': s.closed = true; break;
    case 'open': K.dropEdge(s, s.points.length - 1); s.closed = false; if (s.width == null) s.width = 0.1; break;
    case 'lk': K.toggleLock(s, b.dataset.kind, +b.dataset.i); break;
    case 'lkall': {
      const all = s.points.every((_, i) => K.isLocked(s, 'pts', i));
      s.points.forEach((_, i) => { if (K.isLocked(s, 'pts', i) === all) K.toggleLock(s, 'pts', i); });
      break;
    }
    default: store.undoStack.pop(); return;
  }
  commit();
}

export { zoomFit };
