import { store, newProject, migrate } from './state.js';
import * as G from './geometry.js';
import { initEditor, setTool, render, zoomFit, zoomBy, toggleSetting, exportSVGString, exportPNG, ed } from './editor.js';
import { initProps, render as renderProps } from './props.js';
import { initMaterials, renderMaterials } from './materialsView.js';
import { renderShopping, shoppingCSV } from './shopping.js';
import { idbGet, idbSet, download, readFile } from './storage.js';
import { openPdf, renderPdfPage, imageSize } from './pdfimport.js';
import { dialog, confirmDlg, toast, esc } from './ui.js';
import { patternSVG, patternId } from './materials.js';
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
function renderPalette() {
  const groups = {};
  for (const m of store.project.materials) (groups[m.category || 'Sonstiges'] ||= []).push(m);
  $('#palette').innerHTML = Object.entries(groups).map(([g, ms]) => `<div class="pal-group"><small>${esc(g)}</small><div class="pal-items">${ms.map(m => {
    const id = patternId(m.pattern, m.color) + '-pal';
    return `<button class="pal${m.id === store.activeMaterial ? ' active' : ''}" data-mat="${m.id}" title="${esc(m.name)}">
      <svg viewBox="0 0 0.5 0.5"><defs>${patternSVG(id, m.pattern, m.color)}</defs><rect width="0.5" height="0.5" rx="0.08" fill="url(#${id})"/></svg>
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
function renderObjects() {
  const shapes = store.project.shapes;
  $('#objCount').textContent = shapes.length ? `(${shapes.length})` : '';
  if (!shapes.length) { $('#objList').innerHTML = '<li class="empty">Noch nichts gezeichnet</li>'; return; }
  $('#objList').innerHTML = shapes.slice().reverse().map(s => {
    const m = store.mat(s.layers?.[0]?.materialId);
    const meas = s.type === 'dim' ? `${G.fmt(G.shapeLength(s))} m` : G.isClosed(s) ? `${G.fmt(G.shapeArea(s), 1)} m²` : `${G.fmt(G.shapeLength(s), 1)} m`;
    const name = s.name || (s.type === 'dim' ? 'Bemaßung' : m?.name || 'Objekt');
    return `<li class="${s.id === store.selectedId ? 'sel' : ''}${s.hidden ? ' hid' : ''}" data-id="${s.id}">
      <span class="sw" style="background:${esc(s.type === 'dim' ? '#37474f' : s.color || m?.color || '#999')}"></span>
      <span class="nm">${esc(name)}</span><span class="ms">${meas}</span>
      <button class="icon-btn${s.hidden ? ' on' : ''}" data-o="vis" title="${s.hidden ? 'Einblenden' : 'Ausblenden'}">${s.hidden ? ICON.eyeOff : ICON.eye}</button>
      <button class="icon-btn${s.locked ? ' on' : ''}" data-o="lock" title="${s.locked ? 'Entsperren' : 'Sperren'}">${s.locked ? ICON.lock : ICON.unlock}</button></li>`;
  }).join('');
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
  store.load(newProject());
  zoomFit();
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
async function importPlanFile(file) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  let src, mmW = null, pxW, pxH;
  try {
    if (isPdf) {
      toast('PDF wird geladen …');
      const doc = await openPdf(await readFile(file, 'buffer'));
      let page = 1;
      if (doc.numPages > 1) {
        const r = await dialog({ title: 'Seite wählen', body: `<p>Das PDF hat ${doc.numPages} Seiten.</p><label class="field"><span>Seite</span><input name="page" type="number" min="1" max="${doc.numPages}" value="1"></label>`, buttons: [{ label: 'Weiter', value: true, primary: true }, { label: 'Abbrechen', value: false }] });
        if (r.value !== true) return;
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
    return;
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
      <label class="check"><input type="checkbox" name="calib" ${mmW ? '' : 'checked'}> Direkt im Anschluss kalibrieren</label>`,
    buttons: [{ label: 'Einsetzen', value: true, primary: true }, { label: 'Abbrechen', value: false }],
  });
  if (r.value !== true) return;
  const mode = r.data.mode || 'width';
  let widthM;
  if (mode === 'scale' && mmW) widthM = (mmW / 1000) * (G.parseNum(r.data.scale) || 100);
  else widthM = G.parseNum(r.data.width) || 20;
  const heightM = widthM * (pxH / pxW);
  store.checkpoint();
  store.project.background = { src, name: file.name, x: 0, y: -heightM, width: widthM, height: heightM, opacity: 0.6, visible: true, locked: true, calibrated: mode === 'scale' };
  store.lastBgSrc = src;
  store.changed();
  renderProps();
  zoomFit();
  toast('Grundriss eingesetzt', 'ok');
  if (r.data.calib) { setTool('calib'); toast('Kalibrieren: zwei Punkte einer bekannten Strecke anklicken'); }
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
        <tr><td><kbd>B</kbd></td><td>Baum / Strauch setzen</td></tr><tr><td><kbd>D</kbd></td><td>Bemaßung</td></tr></table>
      <h4>Ansicht</h4><table>
        <tr><td>Mausrad</td><td>Zoomen</td></tr><tr><td>Mittlere Maus / Leertaste + Ziehen</td><td>Verschieben</td></tr>
        <tr><td><kbd>Strg</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></td><td>Rückgängig / Wiederholen</td></tr>
        <tr><td><kbd>Strg</kbd>+<kbd>D</kbd></td><td>Duplizieren</td></tr><tr><td><kbd>Entf</kbd></td><td>Löschen</td></tr>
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
  $$('[data-toggle]').forEach(b => b.classList.toggle('on', !!st[b.dataset.toggle]));
  $$('#modeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === st.mode));
}

function init() {
  initEditor({
    svgEl: $('#canvas'), cmdEl: $('#cmd'), hint: $('#hint'), coords: $('#coords'),
    toolChanged: t => $$('#tools button').forEach(b => b.classList.toggle('active', b.dataset.tool === t)),
  });
  initProps($('#props'), { importPlan });
  initMaterials($('#view-materials'));

  $$('.tabs button').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
  $('#tools').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
  $('#palette').addEventListener('click', e => {
    const b = e.target.closest('[data-mat]');
    if (!b) return;
    store.activeMaterial = b.dataset.mat;
    renderPalette();
    const s = store.selected();
    if (s && s.type !== 'dim' && e.detail === 2) {
      // Doppelklick: Material auf Auswahl übertragen
      store.checkpoint();
      const m = store.mat(b.dataset.mat);
      if (s.layers.length) s.layers[0] = { materialId: m.id, thickness: m.thickness || s.layers[0].thickness };
      else s.layers.push({ materialId: m.id, thickness: m.thickness });
      store.changed(); renderProps();
      toast(`„${m.name}“ zugewiesen`);
    }
  });
  $('#objList').addEventListener('click', e => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const s = store.byId(li.dataset.id);
    const o = e.target.closest('[data-o]')?.dataset.o;
    if (o === 'vis') { store.checkpoint(); s.hidden = !s.hidden; store.changed(); return; }
    if (o === 'lock') { store.checkpoint(); s.locked = !s.locked; store.changed(); renderProps(); return; }
    if (ed.tool !== 'select') setTool('select');
    store.select(s.id);
  });
  $$('[data-toggle]').forEach(b => b.addEventListener('click', () => toggleSetting(b.dataset.toggle)));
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
    ({ new: newFile, open: () => $('#fileProject').click(), save: saveFile, demo: loadDemo, png: () => exportImg('png'), svg: () => exportImg('svg'), plan: importPlan })[a]?.();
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
  store.on('settings', () => { syncToggles(); scheduleSave(); });
  store.on('view', scheduleSave);
  store.on('loaded', () => { $('#projectName').value = store.project.name; syncToggles(); renderPalette(); });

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
    } else zoomFit();
  }).catch(() => zoomFit());

  window.__pg = { store, ed };
}

init();
