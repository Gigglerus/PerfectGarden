import { store, newProject, migrate, newShape } from './state.js';
import { LEVELS, levelById, levelOf, levelVisible, levelLocked, gridFor } from './levels.js';
import { runWizard } from './wizard.js';
import { solveConstraints, lockViolation } from './constraints.js';
import * as K from './constraints.js';
import * as U from './ucs.js';
import * as G from './geometry.js';
import { initEditor, setTool, render, zoomFit, zoomBy, toggleSetting, exportSVGString, exportPNG, ed } from './editor.js';
import { initProps, render as renderProps } from './props.js';
import { initMaterials, renderMaterials } from './materialsView.js';
import { renderShopping, shoppingCSV } from './shopping.js';
import { idbGet, idbSet, download, readFile } from './storage.js';
import { openPdf, renderPdfPage, imageSize } from './pdfimport.js';
import { dialog, confirmDlg, toast, esc } from './ui.js';
import { patternSVG, patternId, isTreePat, PLANT_CATS, layersFor } from './materials.js';
import { demoProject } from './demo.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
let view = 'plan';

// ---------- Tabs ----------
function showView(v) {
  view = v;
  $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  if (v === 'plan') render();
  if (v === 'materials') renderMaterials();
  if (v === 'shopping') renderShopping($('#view-shopping'));
}

// ---------- Palette ----------
let palQuery = '';
function paletteMaterials() {
  const st = store.project.settings, lv = levelById(st.activeLevel);
  const all = store.project.materials;
  if (palQuery) {
    // Suche über alle Materialien (Name, Kategorie, Info)
    const q = palQuery.toLowerCase();
    return all.filter(m => `${m.name} ${m.category} ${m.info || ''}`.toLowerCase().includes(q));
  }
  if (st.palAll) return all;
  const own = all.filter(m => lv.cats.includes(m.category));
  return own.length ? own.sort((a, b) => lv.cats.indexOf(a.category) - lv.cats.indexOf(b.category)) : all;
}

function renderPalette() {
  const groups = {};
  for (const m of paletteMaterials()) (groups[m.category || 'Sonstiges'] ||= []).push(m);
  $('#palLevel').textContent = palQuery ? 'Suche' : store.project.settings.palAll ? 'alle' : levelById(store.project.settings.activeLevel).name;
  $('#palAll').checked = !!store.project.settings.palAll;
  $('#palette').innerHTML = Object.entries(groups).map(([g, ms]) => `<div class="pal-group"><small>${esc(g)}</small><div class="pal-items">${ms.map(m => {
    const id = patternId(m.pattern, m.color, m.bloom) + '-pal';
    return `<button class="pal${m.id === store.activeMaterial ? ' active' : ''}" data-mat="${m.id}" title="${esc(m.name)}${m.info ? ' – ' + esc(m.info) : ''}${m.crown ? ` · Krone Ø ${G.fmt(m.crown, 1)} m` : ''}${m.price ? ` · ca. ${G.fmt(m.price)} €` : ''}">
      <svg viewBox="0 0 0.5 0.5"><defs>${patternSVG(id, m.pattern, m.color, m.bloom)}</defs><rect width="0.5" height="0.5" rx="0.08" fill="url(#${id})"/></svg>
      <span>${esc(m.name)}</span></button>`;
  }).join('')}</div></div>`).join('');
}

// ---------- Objektliste ----------
const ICON = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.1 6.1C3.6 7.8 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.9-1.3"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>',
};
function renderLevels() {
  const st = store.project.settings;
  const counts = {};
  for (const s of store.project.shapes) counts[levelOf(s)] = (counts[levelOf(s)] || 0) + 1;
  const dv = st.dimsVisible !== false;
  $('#levelList').innerHTML = LEVELS.map((l, i) => {
    const vis = levelVisible(l.id), lock = levelLocked(l.id);
    return `<li class="${l.id === st.activeLevel ? 'active' : ''}${vis ? '' : ' hid'}" data-level="${l.id}" title="${esc(l.name)}: ${esc(l.desc)}${l.shop ? '' : ' (Bestand, nicht in der Einkaufsliste)'} – klicken = Ebene zum Zeichnen wählen">
      <span class="lv-num" style="--c:${l.color}">${i + 1}</span>
      <span class="nm">${esc(l.name)}</span>
      <span class="cnt">${counts[l.id] || ''}</span>
      <button class="icon-btn${vis ? '' : ' on'}" data-lo="vis" title="${vis ? 'Ebene ausblenden' : 'Ebene einblenden'}">${vis ? ICON.eye : ICON.eyeOff}</button>
      <button class="icon-btn${lock ? ' on' : ''}" data-lo="lock" title="${lock ? 'Ebene entsperren' : 'Ebene sperren'}">${lock ? ICON.lock : ICON.unlock}</button></li>`;
  }).join('') + `<li class="dims-row${dv ? '' : ' hid'}" data-dims="1" title="Alle Maße, Bemaßungen und Abstandsbindungen ein-/ausblenden">
      <span class="lv-num" style="--c:#546e7a">↔</span><span class="nm">Maße &amp; Bindungen</span><span class="cnt"></span>
      <button class="icon-btn${dv ? '' : ' on'}" data-lo="dims" title="${dv ? 'Alle Maße ausblenden' : 'Alle Maße einblenden'}">${dv ? ICON.eye : ICON.eyeOff}</button><span class="lk-space"></span></li>`;
}

function setActiveLevel(id) {
  const st = store.project.settings;
  st.activeLevel = id;
  st.levelHidden[id] = false;
  const lv = levelById(id);
  const cur = store.mat(store.activeMaterial);
  if (!st.palAll && (!cur || !lv.cats.includes(cur.category)) && store.mat(lv.mat)) store.activeMaterial = lv.mat;
  store.emit('settings');
  renderPalette();
  render();
}

function renderObjects() {
  renderLevels();
  const shapes = store.project.shapes;
  $('#objCount').textContent = shapes.length ? `(${shapes.length})` : '';
  if (!shapes.length) { $('#objList').innerHTML = '<li class="empty">Noch nichts gezeichnet</li>'; return; }
  $('#objList').innerHTML = LEVELS.slice().reverse().map(l => {
    const list = shapes.filter(s => levelOf(s) === l.id);
    return list.length ? `<li class="grp${levelVisible(l.id) ? '' : ' hid'}"><span style="background:${l.color}"></span>${esc(l.name)}</li>` + list.slice().reverse().map(objRow).join('') : '';
  }).join('');
}

function objRow(s) {
  {
    const m = store.mat(s.layers?.[0]?.materialId);
    const meas = s.type === 'dim' ? `${G.fmt(G.shapeLength(s))} m` : G.isClosed(s) ? `${G.fmt(G.shapeArea(s), 1)} m²` : `${G.fmt(G.shapeLength(s), 1)} m`;
    const name = s.name || (s.type === 'dim' ? 'Bemaßung' : m?.name || 'Objekt');
    const g = s.group ? store.project.groups[s.group] : null;
    return `<li class="${store.isSel(s.id) ? 'sel' : ''}${s.hidden ? ' hid' : ''}" data-id="${s.id}">
      <span class="sw" style="background:${esc(s.type === 'dim' ? '#37474f' : s.color || m?.color || '#999')}"></span>
      <span class="nm">${esc(name)}${g ? `<span class="gbadge" title="Gruppe: ${esc(g.name || '')}">▣ ${esc(g.name || '')}</span>` : ''}</span><span class="ms">${meas}</span>
      <button class="icon-btn${s.hidden ? ' on' : ''}" data-o="vis" title="${s.hidden ? 'Einblenden' : 'Ausblenden'}">${s.hidden ? ICON.eyeOff : ICON.eye}</button>
      <button class="icon-btn${s.locked ? ' on' : ''}" data-o="lock" title="${s.locked ? 'Entsperren' : 'Sperren'}">${s.locked ? ICON.lock : ICON.unlock}</button></li>`;
  }
}

// ---------- Raster passend zum Grundstück ----------
function autoGrid(force = false) {
  const p = store.project, st = p.settings;
  if (!st.gridAuto && !force) return;
  const plots = p.shapes.filter(s => levelOf(s) === 'grundstueck' && s.type !== 'dim');
  let size = 0;
  if (plots.length) {
    const b = plots.map(G.shapeBBox).reduce((a, c) => ({ minX: Math.min(a.minX, c.minX), minY: Math.min(a.minY, c.minY), maxX: Math.max(a.maxX, c.maxX), maxY: Math.max(a.maxY, c.maxY) }));
    size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  } else if (p.background) size = Math.max(p.background.width, p.background.height);
  if (!size) return;
  const g = gridFor(size);
  st.gridAuto = true;
  if (g !== st.grid) {
    st.grid = g;
    toast(`Rasterweite an das Grundstück angepasst: ${G.fmt(g, g < 1 ? 2 : 0)} m`, 'ok');
  }
  store.emit('settings');
  render();
  renderProps();
}

// Wenn die Grundstücksgrenze fertig ist: Raster anpassen, vorgemerkten Bestand anlegen
function onPlot(plot) {
  const st = store.project.settings;
  autoGrid();
  if (st.pendingBase && store.mat(st.pendingBase) && plot.type === 'poly') {
    const m = store.mat(st.pendingBase);
    store.project.shapes.push(newShape({ type: 'poly', closed: true, smooth: plot.smooth, rect: plot.rect, level: 'untergrund', name: 'Bestand: ' + m.name,
      points: plot.points.map(q => ({ ...q })), layers: [{ materialId: m.id, thickness: 0 }] }));
    st.pendingBase = null;
    store.changed();
    toast(`Grundstück angelegt – vorhandener Untergrund „${m.name}“ eingetragen`, 'ok');
  }
}

// ---------- Hinweisleiste ----------
function showGuide(html) {
  const g = $('#guide');
  if (!html) { g.hidden = true; return; }
  g.querySelector('.guide-body').innerHTML = html;
  g.hidden = false;
}

// ---------- Projekt-Dateien ----------
let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    idbSet('project', JSON.parse(JSON.stringify(store.project))).then(() => {
      $('#saveState').textContent = 'gespeichert';
    }).catch(() => { $('#saveState').textContent = 'Speichern fehlgeschlagen'; });
  }, 600);
  $('#saveState').textContent = '…';
}

function fileBase() { return (store.project.name || 'garten').replace(/[^\wäöüÄÖÜß-]+/g, '_'); }

async function newFile() {
  if (store.project.shapes.length && !(await confirmDlg('Neues Projekt', 'Das aktuelle Projekt wird verworfen (vorher ggf. speichern). Fortfahren?', 'Neues Projekt'))) return;
  startWizard();
}

function startWizard() {
  showGuide(null);
  return runWizard({ importPlanFile, loadDemo: () => { store.load(demoProject()); zoomFit(); }, autoGrid, zoomFit, setTool, showGuide, render });
}

async function loadDemo() {
  if (store.project.shapes.length && !(await confirmDlg('Beispielgarten', 'Das aktuelle Projekt wird durch den Beispielgarten ersetzt (vorher ggf. speichern). Fortfahren?', 'Laden'))) return;
  store.load(demoProject());
  zoomFit();
}

function saveFile() {
  download(`${fileBase()}.garden.json`, JSON.stringify(store.project), 'application/json');
  toast('Projekt gespeichert', 'ok');
}

async function openFile(file) {
  try {
    const data = JSON.parse(await readFile(file));
    if (!Array.isArray(data.shapes)) throw new Error('Keine Gartenplan-Datei');
    store.load(migrate(data));
    $('#projectName').value = store.project.name;
    zoomFit();
    toast('Projekt geladen', 'ok');
  } catch (e) {
    toast('Datei konnte nicht gelesen werden: ' + e.message, 'warn');
  }
}

// ---------- Grundriss-Import ----------
async function importPlanFile(file, { wizard = false } = {}) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  let src, mmW = null, pxW, pxH;
  try {
    if (isPdf) {
      toast('PDF wird geladen …');
      const doc = await openPdf(await readFile(file, 'buffer'));
      let page = 1;
      if (doc.numPages > 1) {
        const r = await dialog({ title: 'Seite wählen', body: `<p>Das PDF hat ${doc.numPages} Seiten.</p><label class="field"><span>Seite</span><input name="page" type="number" min="1" max="${doc.numPages}" value="1"></label>`, buttons: [{ label: 'Weiter', value: true, primary: true }, { label: 'Abbrechen', value: false }] });
        if (r.value !== true) return { ok: false };
        page = Math.min(doc.numPages, Math.max(1, parseInt(r.data.page, 10) || 1));
      }
      const pg = await renderPdfPage(doc, page);
      ({ src, pxW, pxH } = pg); mmW = pg.mmW;
    } else {
      src = await readFile(file, 'dataurl');
      ({ w: pxW, h: pxH } = await imageSize(src));
    }
  } catch (e) {
    console.error(e);
    toast('Import fehlgeschlagen: ' + (e.message || e), 'warn');
    return { ok: false };
  }
  const paper = mmW ? `<p class="muted">Papierformat: ${G.fmt(mmW, 0)} mm breit. Ist der Maßstab bekannt (z. B. 1:100 bei einem Lageplan), wird der Plan sofort in echter Größe eingesetzt.</p>` : '';
  const r = await dialog({
    title: 'Grundriss einsetzen',
    body: `${paper}
      <div class="radio-list">
        ${mmW ? `<label class="check"><input type="radio" name="mode" value="scale" checked> Maßstab bekannt: 1 : <input name="scale" value="100" class="tiny-in" inputmode="numeric"></label>` : ''}
        <label class="check"><input type="radio" name="mode" value="width" ${mmW ? '' : 'checked'}> Breite des Plans in Metern: <input name="width" value="20" class="tiny-in" inputmode="decimal"></label>
      </div>
      <p class="muted tiny">Danach kannst du jederzeit mit „Maßstab kalibrieren“ zwei Punkte einer bekannten Strecke anklicken (z. B. eine Hauswand) und die echte Länge eingeben – das ist am genauesten.</p>
      <label class="check"><input type="checkbox" name="calib" ${mmW ? '' : 'checked'}> ${wizard ? 'Nach dem Assistenten' : 'Direkt im Anschluss'} kalibrieren</label>`,
    buttons: [{ label: 'Einsetzen', value: true, primary: true }, { label: 'Abbrechen', value: false }],
  });
  if (r.value !== true) return { ok: false };
  const mode = r.data.mode || 'width';
  let widthM;
  if (mode === 'scale' && mmW) widthM = (mmW / 1000) * (G.parseNum(r.data.scale) || 100);
  else widthM = G.parseNum(r.data.width) || 20;
  const heightM = widthM * (pxH / pxW);
  store.checkpoint();
  store.project.background = { src, name: file.name, x: 0, y: -heightM, width: widthM, height: heightM, opacity: 0.6, visible: true, locked: true, calibrated: mode === 'scale' };
  store.lastBgSrc = src;
  store.changed();
  if (wizard) return { ok: true, calib: !!r.data.calib };
  if (!store.project.shapes.some(s => levelOf(s) === 'grundstueck')) autoGrid();
  renderProps();
  zoomFit();
  toast('Grundriss eingesetzt', 'ok');
  if (r.data.calib) { setTool('calib'); toast('Kalibrieren: zwei Punkte einer bekannten Strecke anklicken'); }
  return { ok: true, calib: !!r.data.calib };
}

function importPlan() { $('#filePlan').click(); }

// ---------- Export ----------
async function exportImg(kind) {
  if (view !== 'plan') showView('plan');
  try {
    if (kind === 'svg') download(`${fileBase()}.svg`, exportSVGString(2400).svg, 'image/svg+xml');
    else download(`${fileBase()}.png`, await exportPNG(3000), 'image/png');
  } catch (e) {
    console.error(e);
    toast('Export fehlgeschlagen', 'warn');
  }
}

function help() {
  dialog({
    title: 'Bedienung & Tastenkürzel', wide: true,
    body: `<div class="help-grid">
      <div><h4>Werkzeuge</h4><table>
        <tr><td><kbd>V</kbd></td><td>Auswahl / Bearbeiten</td></tr><tr><td><kbd>L</kbd></td><td>Linie (Kante, Zaun, Weg)</td></tr>
        <tr><td><kbd>P</kbd></td><td>Fläche (Polygon)</td></tr><tr><td><kbd>R</kbd></td><td>Rechteck</td></tr>
        <tr><td><kbd>C</kbd></td><td>Kreis</td></tr><tr><td><kbd>F</kbd></td><td>Freihand / Freiform</td></tr>
        <tr><td><kbd>B</kbd></td><td>Baum / Strauch setzen</td></tr><tr><td><kbd>D</kbd></td><td>Bemaßung an Objekten – verändernd (Standard) oder anzeigend, unten rechts umschaltbar</td></tr>
        <tr><td><kbd>A</kbd></td><td>Abstand festlegen: Punkt/Mitte/Kante des zu verschiebenden Objekts, dann Bezug anklicken</td></tr>
        <tr><td><kbd>T</kbd></td><td>Treppe: zwei Ecken (unten → oben) oder Breite x Lauflänge eintippen. Stufen, Steigung, Auftritt und Richtung rechts</td></tr>
        <tr><td><kbd>K</kbd></td><td>Bezugssystem: Ursprung + Richtung klicken oder eine Kante anklicken. Koordinaten, Raster, Ortho, Rechtecke und Maßeingaben richten sich danach; Achsen und Ursprung sind Bezüge für Maße und Abstände</td></tr></table>
      <h4>Ansicht</h4><table>
        <tr><td>Mausrad</td><td>Zoomen</td></tr><tr><td>Mittlere Maus / Leertaste + Ziehen</td><td>Verschieben</td></tr>
        <tr><td><kbd>Strg</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></td><td>Rückgängig / Wiederholen</td></tr>
        <tr><td><kbd>Strg</kbd>+<kbd>D</kbd></td><td>Duplizieren</td></tr>
        <tr><td><kbd>Strg</kbd>+Klick</td><td>Mehrfachauswahl</td></tr>
        <tr><td><kbd>Strg</kbd>+<kbd>G</kbd> / <kbd>Strg</kbd>+<kbd>⇧</kbd>+<kbd>G</kbd></td><td>Gruppieren / Gruppierung aufheben</td></tr><tr><td><kbd>Entf</kbd></td><td>Löschen</td></tr>
        <tr><td>Pfeiltasten</td><td>Auswahl um Rasterweite schieben (Shift = 1/10)</td></tr></table></div>
      <div><h4>Maßeingabe (wie im CAD)</h4><table>
        <tr><td><code>4.5</code> oder <code>4,5</code></td><td>Länge in Richtung der Maus</td></tr>
        <tr><td><code>5&lt;90</code></td><td>Länge 5 m im Winkel 90° (0° = rechts, gegen Uhrzeigersinn)</td></tr>
        <tr><td><code>@2;1.5</code></td><td>relativ: 2 m nach rechts, 1,5 m nach oben</td></tr>
        <tr><td><code>10;5</code></td><td>absolute Koordinate X;Y</td></tr>
        <tr><td><code>4x3</code></td><td>Rechteck 4 × 3 m</td></tr>
        <tr><td><code>2</code> / <code>d3</code></td><td>Kreis: Radius 2 m / Durchmesser 3 m</td></tr>
        <tr><td><code>450cm</code></td><td>Einheiten cm / mm werden umgerechnet</td></tr>
        <tr><td><kbd>Enter</kbd> / Rechtsklick</td><td>Zeichnen beenden</td></tr>
        <tr><td><code>C</code> / <code>U</code></td><td>schließen / letzten Punkt zurück</td></tr></table>
      <h4>Fang & Hilfen</h4><table>
        <tr><td><kbd>F3</kbd></td><td>Objektfang (Endpunkt □, Mitte △, Kante ×)</td></tr>
        <tr><td><kbd>F8</kbd> / Shift halten</td><td>Ortho (0°/45°/90°)</td></tr>
        <tr><td><kbd>F9</kbd></td><td>Rasterfang</td></tr><tr><td><kbd>Alt</kbd> halten</td><td>Fang kurz aus</td></tr></table></div></div>`,
  });
}

// ---------- Init ----------
function syncToggles() {
  const st = store.project.settings;
  $$('[data-toggle]').forEach(b => b.classList.toggle('on', b.dataset.toggle === 'labelsVisible' ? st.labelsVisible !== false : !!st[b.dataset.toggle]));
  $$('[data-ucs]').forEach(b => b.classList.toggle('on', !!store.project.ucs?.on));
  $$('#modeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === st.mode));
  $$('#dimSeg button').forEach(b => b.classList.toggle('active', (b.dataset.dim === 'drive') === (st.dimDrive !== false)));
}

function init() {
  store.hooks.solve = solveConstraints;
  store.hooks.validate = () => { for (const s of store.project.shapes) { const e = lockViolation(s); if (e) return `${s.name || 'Objekt'}: ${e}`; } return ''; };
  store.on('locked', msg => toast(`Nicht möglich – ${msg}`, 'warn'));
  initEditor({
    svgEl: $('#canvas'), cmdEl: $('#cmd'), hint: $('#hint'), coords: $('#coords'),
    toolChanged: t => { document.body.dataset.tool = t; $$('#tools button').forEach(b => b.classList.toggle('active', b.dataset.tool === t)); },
  });
  initProps($('#props'), { importPlan, autoGrid: () => autoGrid(true) });
  initMaterials($('#view-materials'));

  $$('.tabs button').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
  $('#tools').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
  $('#palette').addEventListener('click', e => {
    const b = e.target.closest('[data-mat]');
    if (!b) return;
    store.activeMaterial = b.dataset.mat;
    renderPalette();
    // Pflanze gewählt und nichts ausgewählt: passendes Werkzeug vorbereiten
    const pm = store.mat(b.dataset.mat);
    // (bei Auswahl im Auswahl-Werkzeug nicht umschalten – Doppelklick weist dann das Material zu)
    if (pm && e.detail === 1 && (ed.tool !== 'select' || !store.selIds.length) && ['select', 'tree', 'poly', 'line', 'free'].includes(ed.tool)) {
      if (pm.calc === 'stair') { setTool('stair'); toast(`${pm.name}: zwei Ecken klicken (Antritt unten → oben) oder Breite x Länge eintippen`); }
      else if (isTreePat(pm.pattern)) { if (pm.crown) ed.treeD = pm.crown; setTool('tree'); toast(`${pm.name}: in den Plan klicken zum Pflanzen (Krone Ø ${G.fmt(ed.treeD, 1)} m)`); }
      else if (PLANT_CATS.includes(pm.category) && pm.calc === 'length') setTool('line');
      else if (PLANT_CATS.includes(pm.category) && pm.calc === 'area' && ed.tool !== 'free') setTool('poly');
    }
    const list = store.selection().filter(x => x.type !== 'dim');
    if (list.length && e.detail === 2) {
      // Doppelklick: Material auf Auswahl übertragen
      store.checkpoint();
      const m = store.mat(b.dataset.mat);
      for (const s of list) {
        // Material mit typischem Aufbau (z. B. Auffahrt): Unterbau übernehmen, wenn die Form noch keinen eigenen hat
        if (m.stack && G.isClosed(s) && s.layers.length <= 1) s.layers = layersFor(m, id => !!store.mat(id));
        else if (s.layers.length) s.layers[0] = { materialId: m.id, thickness: m.thickness || s.layers[0].thickness };
        else s.layers.push({ materialId: m.id, thickness: m.thickness });
      }
      store.changed(); renderProps();
      toast(`„${m.name}“ zugewiesen`);
    }
  });
  $('#levelList').addEventListener('click', e => {
    if (e.target.closest('li[data-dims]')) { toggleSetting('dimsVisible'); return; }
    const li = e.target.closest('li[data-level]');
    if (!li) return;
    const id = li.dataset.level, st = store.project.settings;
    const o = e.target.closest('[data-lo]')?.dataset.lo;
    if (o === 'vis') {
      st.levelHidden[id] = levelVisible(id);
      if (st.levelHidden[id] && store.selection().some(x => levelOf(x) === id)) store.select(null);
      store.emit('settings'); renderObjects(); render(); return;
    }
    if (o === 'lock') {
      st.levelLocked[id] = !levelLocked(id);
      store.emit('settings'); renderObjects(); render(); renderProps(); return;
    }
    setActiveLevel(id);
  });
  const pathW = $('#pathW');
  pathW.addEventListener('change', () => { const n = G.parseNum(pathW.value); if (n > 0) { ed.pathW = n; setTool(ed.tool); } pathW.value = G.fmt(ed.pathW); });
  store.on('pathW', () => { pathW.value = G.fmt(ed.pathW); });
  $('#palSearch').addEventListener('input', e => { palQuery = e.target.value.trim(); renderPalette(); });
  $('#palAll').addEventListener('change', e => { store.project.settings.palAll = e.target.checked; store.emit('settings'); renderPalette(); });
  $('#guide .guide-close').onclick = () => showGuide(null);
  $('#objList').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const s = store.byId(li.dataset.id);
    if (!levelVisible(levelOf(s))) { store.project.settings.levelHidden[levelOf(s)] = false; store.emit('settings'); render(); }
    const o = e.target.closest('[data-o]')?.dataset.o;
    if (o === 'vis') { store.checkpoint(); s.hidden = !s.hidden; store.changed(); return; }
    if (o === 'lock') { store.checkpoint(); s.locked = !s.locked; store.changed(); renderProps(); return; }
    if (ed.tool !== 'select') setTool('select');
    if (e.ctrlKey || e.metaKey) store.toggleSelect(s.id); else store.select(s.id);
  });
  $$('[data-toggle]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.toggle === 'labelsVisible') { store.project.settings.labelsVisible = store.project.settings.labelsVisible === false; store.emit('settings'); render(); return; }
    toggleSetting(b.dataset.toggle);
  }));
  $$('[data-ucs]').forEach(b => b.addEventListener('click', () => {
    const u = store.project.ucs;
    if (!u.on && !u.a && !u.x && !u.y) { setTool('ucs'); toast('Bezugssystem: Ursprung klicken oder eine Kante anklicken'); return; }
    u.on = !u.on;
    store.emit('settings'); render(); renderProps();
  }));
  $$('#dimSeg button').forEach(b => b.addEventListener('click', () => {
    store.project.settings.dimDrive = b.dataset.dim === 'drive';
    store.emit('settings');
    if (ed.tool === 'dim') setTool('dim');
  }));
  $$('#modeSeg button').forEach(b => b.addEventListener('click', () => { store.project.settings.mode = b.dataset.mode; store.emit('settings'); render(); }));
  $('#zoomIn').onclick = () => zoomBy(1.25);
  $('#zoomOut').onclick = () => zoomBy(0.8);
  $('#zoomFit').onclick = zoomFit;
  $('#btnUndo').onclick = () => store.undo();
  $('#btnRedo').onclick = () => store.redo();
  $('#btnImport').onclick = importPlan;
  $('#btnHelp').onclick = help;
  $('#projectName').addEventListener('change', e => { store.project.name = e.target.value.trim() || 'Mein Garten'; store.changed(); });

  const menu = $('#fileMenu');
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
  menu.addEventListener('click', e => {
    const a = e.target.closest('[data-file]')?.dataset.file;
    if (!a) return;
    menu.open = false;
    ({ new: newFile, wizard: newFile, open: () => $('#fileProject').click(), save: saveFile, demo: loadDemo, png: () => exportImg('png'), svg: () => exportImg('svg'), plan: importPlan })[a]?.();
  });
  $('#fileProject').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
  $('#filePlan').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importPlanFile(f); });

  // Drag & Drop von PDF/Bild/Projekt
  const stage = $('#stage');
  stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
  stage.addEventListener('drop', e => {
    e.preventDefault(); stage.classList.remove('drop');
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (/\.json$/i.test(f.name)) openFile(f); else importPlanFile(f);
  });

  $('#shopCsv').onclick = shoppingCSV;
  $('#shopPrint').onclick = () => { document.body.classList.add('print-shop'); window.print(); document.body.classList.remove('print-shop'); };
  $('#view-shopping').addEventListener('change', e => {
    const k = e.target.dataset.set;
    if (!k) return;
    const v = G.parseNum(e.target.value);
    if (isFinite(v) && v > 0) { store.project.settings[k] = v; scheduleSave(); }
    renderShopping($('#view-shopping'));
  });

  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#fileProject').click(); }
  });

  store.on('change', () => { renderObjects(); scheduleSave(); if (view === 'shopping') renderShopping($('#view-shopping')); });
  store.on('selection', renderObjects);
  store.on('materials', arg => { if (!arg?.soft) renderPalette(); });
  store.on('settings', () => { syncToggles(); renderLevels(); scheduleSave(); });
  store.on('plot', onPlot);
  store.on('view', scheduleSave);
  store.on('loaded', () => { $('#projectName').value = store.project.name; syncToggles(); renderPalette(); renderObjects(); });

  syncToggles();
  renderPalette();
  renderObjects();
  renderProps();
  setTool('select');

  idbGet('project').then(p => {
    if (p && Array.isArray(p.shapes)) {
      store.load(p);
      render();
      toast('Letzter Stand wiederhergestellt');
    } else {
      zoomFit();
      if (!/[?&]nowizard/.test(location.search)) startWizard();
    }
  }).catch(() => zoomFit());

  window.__pg = { store, ed, K, U };
}

init();
