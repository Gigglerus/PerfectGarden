// Planungsassistent: Grundriss oder Freifläche → Grundstück & Untergrund → bestehende Gebäude
import { store, newProject, newShape } from './state.js';
import * as G from './geometry.js';
import { dialog, esc } from './ui.js';
import { ROOFS } from './materials.js';

const BASES = [
  ['rasen', 'Rasen'], ['wiese', 'Wiese'], ['mutterboden', 'Erde / Mutterboden'], ['schotter', 'Kies / Schotter'],
  ['pflaster', 'Pflaster'], ['bestand', 'Bestandsfläche (neutral)'], ['', 'nichts eintragen'],
];

const BUILDINGS = [
  { id: 'haus', name: 'Wohnhaus', w: 10, d: 9, roof: 'gable', on: true },
  { id: 'garage', name: 'Garage', w: 3, d: 6, roof: 'flat' },
  { id: 'carport', name: 'Carport', w: 3, d: 5.5 },
  { id: 'gartenhaus_b', name: 'Gartenhaus / Schuppen', w: 2.5, d: 2.5, roof: 'gable' },
  { id: 'wintergarten', name: 'Wintergarten', w: 4, d: 3 },
  { id: 'nebengebaeude', name: 'Nebengebäude / Anbau', w: 4, d: 4, roof: 'flat' },
];

const ICON_PLAN = '<svg viewBox="0 0 48 48"><path d="M12 6h17l9 9v27H12z" fill="#e8f3ea" stroke="#1e7b4f" stroke-width="2.2" stroke-linejoin="round"/><path d="M29 6v9h9" fill="none" stroke="#1e7b4f" stroke-width="2.2"/><rect x="17" y="22" width="11" height="9" fill="#c8beb2" stroke="#5d4f42" stroke-width="1.5"/><path d="M17 35h16" stroke="#8d3b2f" stroke-width="1.6" stroke-dasharray="4 2 1 2"/></svg>';
const ICON_DRAW = '<svg viewBox="0 0 48 48"><path d="M7 36 10 12l26-4 6 26z" fill="#eaf4dc" stroke="#8d3b2f" stroke-width="2.2" stroke-dasharray="7 3 2 3" stroke-linejoin="round"/><path d="M15 31c4-9 9-12 14-9" fill="none" stroke="#1e7b4f" stroke-width="2.4" stroke-linecap="round"/><circle cx="29" cy="22" r="2.6" fill="#1e7b4f"/></svg>';

function pickFile(accept) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    inp.addEventListener('change', () => res(inp.files[0] || null), { once: true });
    inp.addEventListener('cancel', () => res(null), { once: true });
    inp.click();
  });
}

/**
 * Startet den Assistenten für ein neues Projekt.
 * hooks: { importPlanFile(file, {wizard:true}) → {ok, calib}, loadDemo(), autoGrid(force), zoomFit(), setTool(t), showGuide(html), render() }
 */
export async function runWizard(hooks) {
  // ---------- Schritt 1: Ausgangslage ----------
  const r1 = await dialog({
    title: 'Neue Gartenplanung',
    wide: true,
    body: `<p class="wz-step">Schritt 1 von 3 · Ausgangslage</p>
      <p>Wie möchtest du dein Grundstück anlegen?</p>
      <div class="choice-cards">
        <label class="choice"><input type="radio" name="src" value="plan" checked>${ICON_PLAN}
          <b>Grundriss laden</b><small>PDF oder Bild (Lageplan, Bauzeichnung) hinterlegen, auf dem Haus und Grundstück zu sehen sind – darauf wird nachgezeichnet.</small></label>
        <label class="choice"><input type="radio" name="src" value="draw">${ICON_DRAW}
          <b>Fläche frei zeichnen</b><small>Kein Plan vorhanden: Grundstück mit Maßen anlegen oder als Freiform zeichnen.</small></label>
      </div>
      <label class="field"><span>Projektname</span><input name="name" value="${esc(store.project.name && store.project.shapes.length === 0 ? store.project.name : 'Mein Garten')}"></label>`,
    buttons: [{ label: 'Weiter', value: 'next', primary: true }, { label: 'Beispielgarten ansehen', value: 'demo' }, { label: 'Leer starten', value: 'skip' }],
  });
  if (r1.value === 'demo') { hooks.loadDemo(); return; }
  store.load(newProject());
  store.project.name = (r1.data.name || '').trim() || 'Mein Garten';
  store.emit('loaded');
  if (r1.value !== 'next') { hooks.zoomFit(); return; }

  let src = r1.data.src || 'draw', calib = false;
  if (src === 'plan') {
    const file = await pickFile('application/pdf,image/*');
    const res = file ? await hooks.importPlanFile(file, { wizard: true }) : null;
    if (res?.ok) calib = res.calib;
    else src = 'draw';
  }
  const bg = store.project.background;

  // ---------- Schritt 2: Grundstück & vorhandener Untergrund ----------
  const defW = bg ? Math.round(bg.width) : 20, defD = bg ? Math.round(bg.height) : 30;
  const r2 = await dialog({
    title: 'Grundstück & vorhandener Untergrund',
    wide: true,
    body: `<p class="wz-step">Schritt 2 von 3 · Ebene 1 „Grundstück“ und Ebene 3 „Vorhandener Untergrund“</p>
      <div class="radio-list">
        <label class="check"><input type="radio" name="plot" value="rect" ${src === 'draw' ? 'checked' : ''}> Rechteckiges Grundstück:
          <input name="w" value="${G.fmt(defW, 1)}" class="tiny-in" inputmode="decimal"> m breit ×
          <input name="d" value="${G.fmt(defD, 1)}" class="tiny-in" inputmode="decimal"> m tief</label>
        <label class="check"><input type="radio" name="plot" value="trace" ${src === 'plan' ? 'checked' : ''}> Grenze selbst zeichnen ${src === 'plan' ? '(im Plan nachzeichnen)' : ''} – mit Fläche (P), Rechteck (R) oder Freihand (F)</label>
        <label class="check"><input type="radio" name="plot" value="none"> Kein Grundstück anlegen</label>
      </div>
      <label class="field"><span>Was liegt heute überwiegend auf dem Grundstück?</span>
        <select name="base">${BASES.map(([id, n]) => `<option value="${id}">${n}</option>`).join('')}</select></label>
      <p class="muted tiny">Der Bestand wird als eigene Fläche auf der Ebene „Vorhandener Untergrund“ angelegt und nicht in die Einkaufsliste gerechnet. Die Rasterweite richtet sich anschließend nach der Grundstücksgröße.</p>`,
    buttons: [{ label: 'Weiter', value: 'next', primary: true }, { label: 'Abbrechen', value: 'cancel' }],
  });
  if (r2.value !== 'next') { finish(hooks, { calib }); return; }

  const p = store.project;
  let plot = null;
  if (r2.data.plot === 'rect') {
    const W = G.parseNum(r2.data.w), D = G.parseNum(r2.data.d);
    if (W > 0 && D > 0) {
      plot = newShape({ type: 'poly', closed: true, rect: true, level: 'grundstueck', name: 'Grundstück',
        points: [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: -D }, { x: 0, y: -D }].map(G.rp), layers: [{ materialId: 'grundstueck', thickness: 0 }] });
      p.shapes.push(plot);
    }
  }
  const base = r2.data.base;
  if (base && store.mat(base)) {
    if (plot) p.shapes.push(newShape({ type: 'poly', closed: true, rect: true, level: 'untergrund', name: 'Bestand: ' + store.mat(base).name,
      points: plot.points.map(q => ({ ...q })), layers: [{ materialId: base, thickness: 0 }] }));
    else if (r2.data.plot === 'trace') p.settings.pendingBase = base;
  }

  // ---------- Schritt 3: Bestehende Gebäude ----------
  const rows = BUILDINGS.map(b => `<tr>
      <td><label class="check"><input type="checkbox" name="b_${b.id}" ${b.on ? 'checked' : ''}> ${esc(b.name)}</label></td>
      <td><input name="w_${b.id}" value="${G.fmt(b.w, 1)}" class="tiny-in" inputmode="decimal"> × <input name="d_${b.id}" value="${G.fmt(b.d, 1)}" class="tiny-in" inputmode="decimal"> m</td>
      <td>${b.roof ? `<select name="r_${b.id}">${Object.entries(ROOFS).map(([k, v]) => `<option value="${k}"${k === b.roof ? ' selected' : ''}>${v}</option>`).join('')}</select>` : `<small class="muted">${b.id === 'carport' ? 'offen, mit Pfosten' : 'verglast'}</small>`}</td></tr>`).join('');
  const r3 = await dialog({
    title: 'Bestehende Gebäude',
    wide: true,
    body: `<p class="wz-step">Schritt 3 von 3 · Ebene 2 „Bestehende Gebäude“</p>
      <p>Welche Gebäude stehen bereits auf dem Grundstück? Damit sie richtig dargestellt werden (Dachform, offener Carport, verglaster Wintergarten), wähle die Art und die ungefähre Größe.</p>
      <table class="wz-table"><thead><tr><th>Gebäude</th><th>Breite × Tiefe</th><th>Dach</th></tr></thead><tbody>${rows}</tbody></table>
      ${bg ? `<div class="radio-list">
        <label class="check"><input type="radio" name="place" value="place" checked> Mit diesen Maßen einsetzen und danach auf den Plan schieben</label>
        <label class="check"><input type="radio" name="place" value="trace"> Gebäude selbst im Plan nachzeichnen (die Art lässt sich rechts als Material wählen)</label></div>` : ''}`,
    buttons: [{ label: 'Fertig', value: 'next', primary: true }, { label: 'Keine Gebäude', value: 'none' }],
  });

  let traceBuildings = false;
  if (r3.value === 'next') {
    const chosen = BUILDINGS.filter(b => r3.data['b_' + b.id]);
    if (r3.data.place === 'trace') { traceBuildings = chosen.length > 0; if (chosen[0]) store.activeMaterial = chosen[0].id; }
    else placeBuildings(chosen, r3.data, plot);
  }

  store.undoStack = []; store.redoStack = [];
  finish(hooks, { calib, tracePlot: r2.data.plot === 'trace', traceBuildings });
}

function placeBuildings(list, data, plot) {
  const p = store.project, bg = p.background;
  const bb = plot ? G.shapeBBox(plot) : bg ? { minX: bg.x, minY: bg.y, maxX: bg.x + bg.width, maxY: bg.y + bg.height } : { minX: 0, minY: -30, maxX: 20, maxY: 0 };
  // Anzeige-Koordinaten: oben links im Grundstück beginnen, zeilenweise nach unten
  const gap = 1, left = bb.minX + gap, right = bb.maxX - gap;
  let x = left, top = bb.minY + gap, rowH = 0;
  for (const b of list) {
    const w = G.parseNum(data['w_' + b.id]) || b.w, d = G.parseNum(data['d_' + b.id]) || b.d;
    if (x > left && x + w > right) { x = left; top += rowH + gap; rowH = 0; }
    p.shapes.push(newShape({
      type: 'poly', closed: true, rect: true, level: 'gebaeude', name: b.name, roof: data['r_' + b.id] || undefined,
      points: [{ x, y: top }, { x: x + w, y: top }, { x: x + w, y: top + d }, { x, y: top + d }].map(G.rp),
      layers: [{ materialId: b.id, thickness: 0 }],
    }));
    x += w + gap; rowH = Math.max(rowH, d);
  }
}

function finish(hooks, { calib = false, tracePlot = false, traceBuildings = false } = {}) {
  const st = store.project.settings;
  st.mode = 'plan';
  st.activeLevel = tracePlot ? 'grundstueck' : traceBuildings ? 'gebaeude' : 'belaege';
  if (tracePlot) store.activeMaterial = 'grundstueck';
  else if (!traceBuildings) store.activeMaterial = 'pflaster';
  hooks.autoGrid(true);
  store.emit('settings');
  store.changed();
  store.emit('materials');
  hooks.zoomFit();

  const steps = [];
  if (calib) steps.push('<b>Maßstab kalibrieren:</b> zwei Punkte einer bekannten Strecke im Plan anklicken (z. B. eine Hauswand) und die echte Länge eingeben.');
  if (tracePlot) steps.push('<b>Grundstücksgrenze nachzeichnen:</b> Ebene „Grundstück“ ist aktiv – mit Fläche (P) Punkt für Punkt klicken oder Maße tippen, Startpunkt anklicken schließt die Fläche.');
  if (traceBuildings) steps.push('<b>Gebäude nachzeichnen:</b> Ebene „Bestehende Gebäude“ wählen, Rechteck (R) aufziehen und rechts die Gebäudeart und Dachform einstellen.');
  else if (store.project.shapes.some(s => s.level === 'gebaeude')) steps.push('<b>Gebäude platzieren:</b> die Gebäude an die richtige Stelle ziehen (Ebene „Bestehende Gebäude“).');
  steps.push('<b>Planen:</b> Ebene „Neue Untergründe“, „Pflanzen & Bäume“ oder „Bauten“ links wählen und zeichnen. Jede Ebene lässt sich mit dem Auge ein- und ausblenden.');
  hooks.showGuide(`<b>Nächste Schritte</b><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>`);

  if (calib) hooks.setTool('calib');
  else if (tracePlot) hooks.setTool('poly');
  else hooks.setTool('select');
}
