// Materialverwaltung und Umrechner
import { store, uid } from './state.js';
import * as G from './geometry.js';
import { CALC, PATTERNS, defaultMaterials, patternSVG, patternId } from './materials.js';
import { esc, confirmDlg, toast } from './ui.js';

let root;
const conv = { mat: null, value: '1', from: 'vf', thick: '' };

export function initMaterials(el) {
  root = el;
  root.addEventListener('change', onChange);
  root.addEventListener('input', e => { if (e.target.closest('#converter')) onConv(e); });
  root.addEventListener('click', onClick);
  store.on('materials', arg => {
    if (!root.offsetParent) return;
    if (arg?.soft) updateConvOut(); else renderMaterials();
  });
}

const opt = (obj, cur) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');

function swatchSVG(m) {
  const id = patternId(m.pattern, m.color, m.bloom) + '-sw';
  return `<svg width="34" height="22" viewBox="0 0 0.68 0.44"><defs>${patternSVG(id, m.pattern, m.color, m.bloom)}</defs><rect width="0.68" height="0.44" rx="0.06" fill="url(#${id})"/></svg>`;
}

export function renderMaterials() {
  const mats = store.project.materials;
  const used = new Map();
  for (const s of store.project.shapes) for (const l of s.layers || []) used.set(l.materialId, (used.get(l.materialId) || 0) + 1);
  const num = (m, k, d = 2) => `<input class="num" data-m="${m.id}" data-f="${k}" value="${G.fmt(+m[k] || 0, d)}" inputmode="decimal">`;
  const rows = mats.map(m => {
    const v = m.calc === 'volume', a = m.calc === 'area', l = m.calc === 'length';
    return `<tr>
      <td class="swcell"><label class="swatch-pick" title="Farbe ändern">${swatchSVG(m)}<input type="color" data-m="${m.id}" data-f="color" value="${esc(m.color)}"></label></td>
      <td><input data-m="${m.id}" data-f="name" value="${esc(m.name)}"><small class="muted">${used.get(m.id) ? used.get(m.id) + '× verwendet' : ''}</small></td>
      <td><input data-m="${m.id}" data-f="category" value="${esc(m.category || '')}" list="catList"></td>
      <td><select data-m="${m.id}" data-f="calc">${opt(CALC, m.calc)}</select></td>
      <td><input class="unit" data-m="${m.id}" data-f="unit" value="${esc(m.unit || '')}" list="unitList"></td>
      <td class="${v || a ? '' : 'off'}">${num(m, 'density', 2)}</td>
      <td class="${v ? '' : 'off'}">${num(m, 'compaction', 2)}</td>
      <td class="${v && !['t', 'm³', 'm3', 'kg'].includes(m.unit) ? '' : 'off'}">${num(m, 'packLiters', 0)}</td>
      <td class="${a || l || m.calc === 'count' ? '' : 'off'}">${num(m, 'factor', 3)}</td>
      <td class="${m.calc === 'none' ? 'off' : ''}">${num(m, 'waste', 0)}</td>
      <td>${num(m, 'thickness', 1)}</td>
      <td><select data-m="${m.id}" data-f="pattern">${opt(PATTERNS, m.pattern)}</select></td>
      <td>${num(m, 'price', 2)}</td>
      <td><button class="icon-btn danger" data-act="del" data-m="${m.id}" title="Material löschen">✕</button></td>
    </tr>`;
  }).join('');
  root.querySelector('#matTable').innerHTML = `
    <thead><tr>
      <th></th><th>Name</th><th>Kategorie</th><th>Berechnung</th><th>Bestell&shy;einheit</th>
      <th title="Schüttdichte des losen Materials bzw. Rohdichte bei Belägen">Dichte t/m³</th>
      <th title="Verdichtungsfaktor: m³ lose je m³ eingebaut">Verdich&shy;tung</th>
      <th title="Gebindegröße in Litern (z. B. Sack 40 L, Big Bag 1000 L)">Gebinde L</th>
      <th title="Stück je m² bzw. je m (Umrechnung auf Bestelleinheit)">Faktor</th>
      <th>Verschnitt %</th><th>Std.-Dicke cm</th><th>Textur</th><th>Preis €/Einh.</th><th></th>
    </tr></thead><tbody>${rows}</tbody>`;
  root.querySelector('#catList').innerHTML = [...new Set(mats.map(m => m.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('');
  renderConverter();
}

function onChange(e) {
  const t = e.target;
  if (t.closest('#converter')) return onConv(e);
  const id = t.dataset.m, f = t.dataset.f;
  if (!id || !f) return;
  const m = store.mat(id);
  if (!m) return;
  store.checkpoint();
  if (['name', 'category', 'unit', 'color', 'pattern', 'calc'].includes(f)) m[f] = t.value;
  else {
    const v = G.parseNum(t.value);
    if (!isFinite(v)) { toast('Bitte eine Zahl eingeben', 'warn'); renderMaterials(); return; }
    m[f] = v;
  }
  if (f === 'calc' && t.value === 'volume' && !m.unit) m.unit = 'm³';
  store.emit('materials', { soft: !['calc', 'pattern', 'color', 'unit'].includes(f) });
  store.changed();
}

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'del') {
    const m = store.mat(b.dataset.m);
    const n = store.project.shapes.filter(s => (s.layers || []).some(l => l.materialId === m.id)).length;
    if (!(await confirmDlg('Material löschen', n ? `„${m.name}“ wird in ${n} Objekt(en) verwendet. Trotzdem löschen? Die Schichten werden entfernt.` : `„${m.name}“ löschen?`, 'Löschen'))) return;
    store.checkpoint();
    store.project.materials = store.project.materials.filter(x => x !== m);
    for (const s of store.project.shapes) s.layers = (s.layers || []).filter(l => l.materialId !== m.id);
    store.emit('materials'); store.changed();
  } else if (act === 'add') {
    store.checkpoint();
    store.project.materials.push({ id: uid(), name: 'Neues Material', category: 'Eigene', calc: 'volume', unit: 't', color: '#90a4ae', pattern: 'gravel', thickness: 5, density: 1.5, compaction: 1.2, waste: 0, factor: 1, packLiters: 0, price: 0 });
    store.emit('materials'); store.changed();
    root.querySelector('#matTable tbody tr:last-child input[data-f="name"]')?.select();
  } else if (act === 'reset') {
    if (!(await confirmDlg('Standardmaterialien', 'Fehlende Standardmaterialien ergänzen und Werte der vorhandenen Standardmaterialien zurücksetzen? Eigene Materialien bleiben erhalten.', 'Zurücksetzen'))) return;
    store.checkpoint();
    const defs = defaultMaterials();
    const ids = new Set(defs.map(d => d.id));
    store.project.materials = [...defs, ...store.project.materials.filter(m => !ids.has(m.id))];
    store.emit('materials'); store.changed();
    toast('Standardmaterialien wiederhergestellt', 'ok');
  }
}

// ---------- Umrechner ----------
function renderConverter() {
  const mats = store.project.materials.filter(m => m.calc === 'volume' || m.density > 0);
  if (!conv.mat || !mats.find(m => m.id === conv.mat)) conv.mat = mats[0]?.id;
  const m = store.mat(conv.mat);
  if (!m) { root.querySelector('#converter').innerHTML = ''; return; }
  root.querySelector('#converter').innerHTML = `
    <h3>Umrechner Volumen ⇄ Gewicht</h3>
    <div class="conv-form">
      <label class="field"><span>Material</span><select data-c="mat">${mats.map(x => `<option value="${x.id}"${x.id === m.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Menge</span><input data-c="value" value="${esc(conv.value)}" inputmode="decimal"></label>
      <label class="field"><span>Einheit</span><select data-c="from">
        ${opt({ vf: 'm³ eingebaut (verdichtet)', vl: 'm³ lose (Lieferung)', t: 't (Gewicht)', area: 'm² Fläche bei Dicke' }, conv.from)}
      </select></label>
      <label class="field ${conv.from === 'area' ? '' : 'hidden'}"><span>Dicke cm</span><input data-c="thick" value="${esc(conv.thick || G.fmt(m.thickness, 1))}" inputmode="decimal"></label>
    </div>
    <div id="convOut" class="conv-out"></div>`;
  updateConvOut();
}

function onConv(e) {
  const k = e.target.dataset.c;
  if (!k) return;
  conv[k] = e.target.value;
  if (k === 'mat' || k === 'from') { if (k === 'mat') conv.thick = ''; renderConverter(); }
  else updateConvOut();
}

function updateConvOut() {
  const m = store.mat(conv.mat);
  const out = root.querySelector('#convOut');
  if (!m || !out) return;
  const val = G.parseNum(conv.value);
  const comp = +m.compaction || 1, rho = +m.density || 0;
  let vf = NaN;
  if (conv.from === 'vf') vf = val;
  else if (conv.from === 'vl') vf = val / comp;
  else if (conv.from === 't') vf = rho ? val / rho / comp : NaN;
  else if (conv.from === 'area') vf = val * (G.parseNum(conv.thick || m.thickness) / 100);
  const vl = vf * comp, t = vl * rho;
  const packs = m.packLiters > 0 ? Math.ceil((vl * 1000) / m.packLiters - 1e-9) : null;
  const areaAtStd = m.thickness > 0 ? vf / (m.thickness / 100) : null;
  const box = (label, v, hint = '') => `<div class="kpi small"><span>${label}</span><b>${v}</b>${hint ? `<small>${hint}</small>` : ''}</div>`;
  out.innerHTML = isFinite(vf) ? [
    box('Eingebaut (verdichtet)', `${G.fmt(vf, 3)} m³`),
    box('Lose Liefermenge', `${G.fmt(vl, 3)} m³`, `× Verdichtungsfaktor ${G.fmt(comp)}`),
    box('Gewicht', rho ? `${G.fmt(t, 3)} t` : '–', rho ? `lose ${G.fmt(rho)} t/m³` : 'Dichte fehlt'),
    packs != null ? box(`Gebinde à ${G.fmt(m.packLiters, 0)} L`, `${packs} Stk`) : '',
    areaAtStd != null ? box(`Fläche bei ${G.fmt(m.thickness, 1)} cm`, `${G.fmt(areaAtStd, 2)} m²`) : '',
  ].join('') : '<p class="muted">Bitte gültige Werte eingeben.</p>';
}
