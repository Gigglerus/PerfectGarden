// Einkaufsliste: Mengen je Material aus allen Formen
import { store } from './state.js';
import * as G from './geometry.js';
import { layerQuantity, orderQty, CALC, isPieceUnit } from './materials.js';
import { layOf, piecesPerM2 } from './paving.js';
import { stairInfo } from './stairs.js';
import { esc } from './ui.js';
import { download } from './storage.js';
import { levelById, levelOf } from './levels.js';

export function shapeGeo(s) {
  const A = G.shapeArea(s), L = G.shapeLength(s);
  const closed = G.isClosed(s);
  return { area: closed ? A : L * (s.width || 0), length: L, closed, stair: stairInfo(s) };
}

/** Stückzahl der obersten Schicht aus dem Verlegemuster (Format + Fuge), wenn in Stück bestellt wird */
export function layPieces(s, li, m, geo) {
  if (li !== 0 || m.calc !== 'area' || !isPieceUnit(m.unit)) return 0;
  const lay = layOf(s, m);
  return lay ? geo.area * piecesPerM2(lay) : 0;
}

export function computeShopping(project = store.project) {
  const mats = new Map(project.materials.map(m => [m.id, m]));
  const agg = new Map();
  const details = [];
  let excav = 0;
  for (const s of project.shapes) {
    if (s.type === 'dim' || !levelById(levelOf(s)).shop) continue; // Bestand wird nicht eingekauft
    const geo = shapeGeo(s);
    let depth = 0;
    (s.layers || []).forEach((ly, li) => {
      const m = mats.get(ly.materialId);
      if (!m) return;
      depth += (+ly.thickness || 0) / 100;
      if (m.calc === 'none') return;
      const q = layerQuantity(m, ly.thickness, geo);
      q.pcs = layPieces(s, li, m, geo);
      details.push({ shape: s, li, m, q, thickness: +ly.thickness || 0 });
      const r = agg.get(m.id) || { m, n: 0, area: 0, length: 0, vf: 0, vl: 0, w: 0, count: 0, pcs: 0, pcsArea: 0 };
      if (q.pcs) { r.pcs += q.pcs; r.pcsArea += q.area; }
      r.n++; r.area += q.area; r.length += q.length; r.vf += q.vf; r.vl += q.vl; r.w += q.w; r.count += q.count;
      agg.set(m.id, r);
    });
    if (s.excavate) excav += geo.area * depth;
  }
  const rows = [...agg.values()].map(r => {
    const o = orderQty(r.m, r);
    return { ...r, order: o, total: o.qty * (+r.m.price || 0) };
  });
  rows.sort((a, b) => (a.m.category || '').localeCompare(b.m.category || '') || a.m.name.localeCompare(b.m.name));
  const st = project.settings;
  const ex = { vf: excav, vl: excav * (st.excavLoosen || 1.25), w: excav * (st.excavDensity || 1.8) };
  return { rows, details, excav: ex };
}

const td = (v, d = 2, unit = '') => (v ? `${G.fmt(v, d)}${unit ? ' ' + unit : ''}` : '<span class="muted">–</span>');

export function renderShopping(root) {
  const { rows, details, excav } = computeShopping();
  const total = rows.reduce((a, r) => a + r.total, 0);
  const weight = rows.reduce((a, r) => a + (r.m.calc === 'volume' && r.m.pattern !== 'water' ? r.w : 0), 0);
  const area = store.project.shapes.filter(s => G.isClosed(s) && levelById(levelOf(s)).shop).reduce((a, s) => {
    const m = store.mat(s.layers?.[0]?.materialId);
    return a + (m && m.calc !== 'none' ? G.shapeArea(s) : 0);
  }, 0);

  root.querySelector('#shopKpis').innerHTML = `
    <div class="kpi"><span>Geschätzte Kosten</span><b>${G.fmt(total)} €</b></div>
    <div class="kpi"><span>Schüttgut-Gewicht</span><b>${G.fmt(weight)} t</b></div>
    <div class="kpi"><span>Geplante Fläche</span><b>${G.fmt(area, 1)} m²</b></div>
    <div class="kpi"><span>Positionen</span><b>${rows.length}</b></div>`;

  const body = rows.map(r => `
    <tr>
      <td><span class="sw" style="background:${esc(r.m.color)}"></span>${esc(r.m.name)}<small>${esc(r.m.category || '')} · ${CALC[r.m.calc]}</small></td>
      <td class="num">${td(r.area)}</td>
      <td class="num">${td(r.length)}</td>
      <td class="num">${td(r.vf, 3)}</td>
      <td class="num">${td(r.vl, 3)}</td>
      <td class="num">${td(r.w, 3)}</td>
      <td class="num strong">${G.fmt(r.order.qty, r.order.dec)} ${esc(r.order.unit)}</td>
      <td class="num">${r.m.price ? G.fmt(r.m.price) + ' €' : '–'}</td>
      <td class="num strong">${r.total ? G.fmt(r.total) + ' €' : '–'}</td>
    </tr>`).join('');
  root.querySelector('#shopTable').innerHTML = rows.length ? `
    <thead><tr><th>Material</th><th class="num">Fläche m²</th><th class="num">Länge m</th><th class="num">Vol. eingebaut m³</th><th class="num">Vol. lose m³</th><th class="num">Gewicht t</th><th class="num">Bestellmenge</th><th class="num">Preis/Einh.</th><th class="num">Summe</th></tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><td colspan="8">Gesamt (Schätzung, inkl. Verschnitt)</td><td class="num strong">${G.fmt(total)} €</td></tr></tfoot>`
    : '<tbody><tr><td class="empty">Noch keine Flächen mit Material gezeichnet. Zeichne im Plan Flächen und ordne ihnen Materialien zu.</td></tr></tbody>';

  const st = store.project.settings;
  root.querySelector('#shopExcav').innerHTML = `
    <h3>Aushub</h3>
    <p class="muted">Für Flächen mit aktivierter Option „Aushub berechnen“: Fläche × Summe aller Schichtdicken.</p>
    <div class="excav">
      <div class="kpi small"><span>Aushub fest</span><b>${G.fmt(excav.vf)} m³</b></div>
      <div class="kpi small"><span>Aushub lose (Container)</span><b>${G.fmt(excav.vl)} m³</b></div>
      <div class="kpi small"><span>Gewicht ca.</span><b>${G.fmt(excav.w)} t</b></div>
      <label class="field inline"><span>Auflockerungsfaktor</span><input data-set="excavLoosen" value="${G.fmt(st.excavLoosen)}" inputmode="decimal"></label>
      <label class="field inline"><span>Bodendichte fest (t/m³)</span><input data-set="excavDensity" value="${G.fmt(st.excavDensity)}" inputmode="decimal"></label>
    </div>`;

  root.querySelector('#shopDetail').innerHTML = details.length ? `
    <thead><tr><th>Objekt</th><th>Schicht / Material</th><th class="num">Dicke cm</th><th class="num">Fläche m²</th><th class="num">Länge m</th><th class="num">Vol. eingebaut m³</th><th class="num">Vol. lose m³</th><th class="num">Gewicht t</th></tr></thead>
    <tbody>${details.map(d => `<tr>
      <td>${esc(d.shape.name || store.mat(d.shape.layers?.[0]?.materialId)?.name || 'Objekt')}</td>
      <td>${d.li + 1}. ${esc(d.m.name)}</td>
      <td class="num">${td(d.thickness, 1)}</td>
      <td class="num">${td(d.q.area)}</td>
      <td class="num">${td(d.q.length)}</td>
      <td class="num">${td(d.q.vf, 3)}</td>
      <td class="num">${td(d.q.vl, 3)}</td>
      <td class="num">${td(d.q.w, 3)}</td></tr>`).join('')}</tbody>` : '';
}

export function shoppingCSV() {
  const { rows, excav } = computeShopping();
  const n = (v, d = 3) => (v ? v.toFixed(d).replace('.', ',') : '');
  const lines = [['Material', 'Kategorie', 'Fläche m²', 'Länge m', 'Volumen eingebaut m³', 'Volumen lose m³', 'Gewicht t', 'Bestellmenge', 'Einheit', 'Preis/Einheit €', 'Summe €']];
  for (const r of rows) lines.push([r.m.name, r.m.category || '', n(r.area, 2), n(r.length, 2), n(r.vf), n(r.vl), n(r.w), n(r.order.qty, r.order.dec), r.order.unit, n(+r.m.price, 2), n(r.total, 2)]);
  if (excav.vf) lines.push(['Aushub (lose)', '', '', '', n(excav.vf), n(excav.vl), n(excav.w), n(excav.vl, 2), 'm³', '', '']);
  const csv = '﻿' + lines.map(l => l.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  download(`${(store.project.name || 'garten').replace(/[^\wäöüÄÖÜß-]+/g, '_')}_einkaufsliste.csv`, csv, 'text/csv;charset=utf-8');
}
