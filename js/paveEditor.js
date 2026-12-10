// Mini-Editor für Verlegemuster: Format, Verband, Fuge, Drehung, Farben – mit Live-Vorschau und Stückzahl
import { store } from './state.js';
import * as G from './geometry.js';
import { isPieceUnit } from './materials.js';
import { BONDS, FORMATS, layOf, layDefault, layedSVG, piecesPerM2, formatMix, laySummary } from './paving.js';
import { dialog, esc, toast } from './ui.js';

const OFFSETS = [['0.5', '½ (Halbverband)'], ['0.333', '⅓ (Drittelverband)'], ['0.25', '¼'], ['0.2', '⅕'], ['0', 'ohne Versatz']];

function formatOptions(lay) {
  let found = false;
  const groups = Object.entries(FORMATS).map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(([n, L, S, T]) => {
    const sel = !found && Math.abs(L - lay.w) < 0.01 && Math.abs(S - lay.h) < 0.01;
    if (sel) found = true;
    return `<option value="${L}|${S}|${T}"${sel ? ' selected' : ''}>${esc(n)} · ${G.fmt(T, 1)} cm</option>`;
  }).join('')}</optgroup>`).join('');
  return `<option value="">– eigenes Format –</option>${groups}`;
}

const num = (v, d) => { const n = G.parseNum(v); return isFinite(n) ? n : d; };

/** Werte aus dem Formular lesen */
function readLay(f, base) {
  const q = n => f.querySelector(`[name="${n}"]`);
  return {
    ...base,
    bond: q('bond').value,
    w: Math.max(1, num(q('w').value, base.w)), h: Math.max(1, num(q('h').value, base.h)),
    joint: Math.max(0, num(q('joint').value, base.joint)),
    angle: num(q('angle').value, 0), offset: +q('offset').value,
    origin: +q('origin').value || 0,
    formats: q('formats').value.trim(),
    color: q('color').value, vary: num(q('vary').value, 0) / 100,
    color2: q('useColor2').checked ? q('color2').value : '', mix: num(q('mix').value, 0),
    jointColor: q('autoJoint').checked ? '' : q('jointColor').value,
  };
}

export async function openPaveEditor(s) {
  const top = s.layers?.[0];
  const m = store.mat(top?.materialId);
  const lay0 = layOf(s, m);
  if (!lay0) { toast('Das Material dieser Fläche hat kein Verlegemuster (Pflaster, Platten, Dielen …)', 'warn'); return; }
  const color0 = lay0.color || s.color || m.color;
  const n = s.type === 'poly' ? s.points.length : 0;
  const edges = s.type === 'poly' ? n - 1 + (s.closed ? 1 : 0) : 0;
  const area = s.type === 'poly' && !s.closed ? G.shapeLength(s) * (s.width || 0) : G.shapeArea(s);
  const body = `<div class="pave">
    <div class="pave-form">
      <label class="field"><span>Standardformat</span><select name="fmt">${formatOptions(lay0)}</select></label>
      <div class="pave-row3">
        <label class="field"><span>Länge (cm)</span><input name="w" value="${G.fmt(lay0.w, 1)}" inputmode="decimal"></label>
        <label class="field"><span>Breite (cm)</span><input name="h" value="${G.fmt(lay0.h, 1)}" inputmode="decimal"></label>
        <label class="field"><span>Dicke (cm)</span><input name="t" value="${G.fmt(top.thickness, 1)}" inputmode="decimal"></label>
      </div>
      <div class="pave-row2">
        <label class="field"><span>Verband / Muster</span><select name="bond">${Object.entries(BONDS).map(([k, v]) => `<option value="${k}"${k === lay0.bond ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="field" data-show="running"><span>Versatz</span><select name="offset">${OFFSETS.map(([v, l]) => `<option value="${v}"${Math.abs(+v - (+lay0.offset || 0)) < 0.01 ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      <label class="field" data-show="roman wild"><span data-lbl="formats">Formate (cm), mit Komma getrennt</span><input name="formats" value="${esc(lay0.formats || (lay0.bond === 'roman' ? '60x40, 40x40, 40x20, 20x20' : ''))}" placeholder="z. B. 60x40, 40x40, 40x20, 20x20"></label>
      <div class="pave-row3">
        <label class="field"><span>Fuge (mm)</span><input name="joint" value="${G.fmt(lay0.joint, 0)}" inputmode="decimal"></label>
        <label class="field"><span>Drehung (°)</span><input name="angle" value="${G.fmt(+lay0.angle || 0, 1)}" inputmode="decimal"></label>
        <label class="field"><span>Start an Punkt</span><select name="origin">${n ? s.points.map((_, i) => `<option value="${i}"${i === (lay0.origin | 0) ? ' selected' : ''}>Punkt ${i + 1}</option>`).join('') : '<option value="0">Rand</option>'}</select></label>
      </div>
      ${edges ? `<div class="pave-btns"><span class="muted tiny">Ausrichten:</span>
        <select name="alignEdge"><option value="">an Kante …</option>${Array.from({ length: edges }, (_, i) => `<option value="${i}">Kante ${i + 1} (${G.fmt(G.dist(s.points[i], s.points[(i + 1) % n]))} m)</option>`).join('')}</select>
        <button type="button" class="btn sm ghost" data-ang="0">0°</button><button type="button" class="btn sm ghost" data-ang="45">45°</button><button type="button" class="btn sm ghost" data-ang="90">90°</button></div>` : ''}
      <div class="pave-row3">
        <label class="field"><span>Steinfarbe</span><input type="color" name="color" value="${esc(color0)}"></label>
        <label class="field"><span>Farbspiel (%)</span><input name="vary" type="range" min="0" max="100" step="5" value="${Math.round((+lay0.vary || 0) * 100)}"></label>
        <label class="field"><span>Fugenfarbe</span><span class="pave-inline"><input type="color" name="jointColor" value="${esc(lay0.jointColor || '#6b6157')}"><label class="check tiny"><input type="checkbox" name="autoJoint" ${lay0.jointColor ? '' : 'checked'}> auto</label></span></label>
      </div>
      <div class="pave-row3">
        <label class="field"><span>Zweite Farbe</span><span class="pave-inline"><input type="color" name="color2" value="${esc(lay0.color2 || '#6d655c')}"><label class="check tiny"><input type="checkbox" name="useColor2" ${lay0.color2 ? 'checked' : ''}> mischen</label></span></label>
        <label class="field"><span>Anteil 2. Farbe (%)</span><input name="mix" type="range" min="0" max="100" step="5" value="${+lay0.mix || 30}"></label>
        <span></span>
      </div>
      <div class="radio-list"><b>Speichern für:</b>
        <label class="check"><input type="radio" name="target" value="shape" checked> nur diese Fläche</label>
        <label class="check"><input type="radio" name="target" value="mat"> Standard für „${esc(m.name)}“ (alle Flächen ohne eigenes Muster)</label>
        ${s.lay ? '<label class="check"><input type="radio" name="target" value="reset"> eigenes Muster entfernen (Material-Standard verwenden)</label>' : ''}
      </div>
    </div>
    <div class="pave-preview">
      <div class="pave-cap">Ausschnitt 2 × 2 m am Startpunkt</div><svg id="pvDetail" viewBox="0 0 2 2"></svg>
      <div class="pave-cap">Ganze Fläche</div><svg id="pvAll"></svg>
      <div id="pvInfo" class="pave-info"></div>
    </div></div>`;

  let cur = lay0;
  const r = await dialog({
    title: `Verlegemuster – ${s.name || m.name}`, wide: true, body,
    buttons: [{ label: 'Übernehmen', value: true, primary: true }, { label: 'Abbrechen', value: false }],
    onOpen: dlg => {
      const f = dlg.querySelector('form');
      const upd = () => {
        cur = readLay(f, lay0);
        f.querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(cur.bond); });
        const lbl = f.querySelector('[data-lbl="formats"]');
        if (lbl) lbl.textContent = cur.bond === 'wild' ? 'Längen (cm), mit Komma getrennt – Breite oben' : 'Formate L×B (cm), mit Komma getrennt';
        preview(dlg, s, cur, cur.color, area, m);
      };
      f.addEventListener('input', upd);
      f.addEventListener('change', e => {
        const t = e.target;
        if (t.name === 'fmt' && t.value) {
          const [L, S, T] = t.value.split('|').map(Number);
          f.querySelector('[name=w]').value = G.fmt(L, 1); f.querySelector('[name=h]').value = G.fmt(S, 1); f.querySelector('[name=t]').value = G.fmt(T, 1);
          if (/dielen/i.test(t.selectedOptions[0].parentElement.label) && f.querySelector('[name=bond]').value !== 'wild') f.querySelector('[name=bond]').value = 'running';
        }
        if ((t.name === 'w' || t.name === 'h') && f.querySelector('[name=fmt]').value) f.querySelector('[name=fmt]').value = '';
        if (t.name === 'alignEdge' && t.value !== '') {
          const i = +t.value, a = s.points[i], b = s.points[(i + 1) % n];
          f.querySelector('[name=angle]').value = G.fmt(G.angleDeg(a, b), 1);
          f.querySelector('[name=origin]').value = String(i);
          t.value = '';
        }
        upd();
      });
      f.addEventListener('click', e => {
        const b = e.target.closest('[data-ang]');
        if (!b) return;
        e.preventDefault();
        f.querySelector('[name=angle]').value = b.dataset.ang;
        upd();
      });
      upd();
    },
  });
  if (r.value !== true) return;
  const t = G.parseNum(r.data.t);
  store.checkpoint();
  const clean = { ...cur };
  if (clean.color === (s.color || m.color)) delete clean.color;
  if (r.data.target === 'reset') delete s.lay;
  else if (r.data.target === 'mat') {
    delete clean.color;
    m.lay = clean;
    if (cur.color && cur.color !== m.color) m.color = cur.color;
    delete s.lay;
    store.emit('materials');
  } else s.lay = clean;
  if (isFinite(t) && t > 0) top.thickness = t;
  store.changed();
  store.emit('selection');
  toast(r.data.target === 'mat' ? `Muster als Standard für „${m.name}“ gespeichert` : 'Verlegemuster übernommen', 'ok');
}

function preview(dlg, s, lay, color, area, m) {
  const poly = s.type === 'poly' && !s.closed ? null : G.outline(s);
  const all = dlg.querySelector('#pvAll'), det = dlg.querySelector('#pvDetail'), info = dlg.querySelector('#pvInfo');
  let svgAll = '', d = '';
  if (poly) {
    const b = G.bbox(poly), pad = 0.3;
    const w = b.maxX - b.minX + 2 * pad, h = b.maxY - b.minY + 2 * pad;
    all.setAttribute('viewBox', `${b.minX - pad} ${b.minY - pad} ${w} ${h}`);
    const px = 360 / Math.max(w, h);
    const r1 = layedSVG({ s, lay, poly, color, clipId: 'pv-c1', pxPerM: px, present: true });
    const r2 = layedSVG({ s, lay, poly, color, clipId: 'pv-c2', pxPerM: 400, present: true });
    d = G.lineD(poly, true);
    svgAll = `<defs>${r1.clip}</defs><g clip-path="url(#pv-c1)">${r1.body}</g><path d="${d}" fill="none" stroke="#24311f" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
    all.innerHTML = svgAll;
    const o = s.type === 'poly' ? s.points[Math.min(lay.origin | 0, s.points.length - 1)] : { x: s.cx - s.r, y: s.cy - s.r };
    const c = G.shapeCenter(s);
    // Ausschnitt am Startpunkt, leicht zur Flächenmitte versetzt
    const dx = Math.sign(c.x - o.x) || 1, dy = Math.sign(c.y - o.y) || 1;
    const vx = dx > 0 ? o.x - 0.25 : o.x - 1.75, vy = dy > 0 ? o.y - 0.25 : o.y - 1.75;
    det.setAttribute('viewBox', `${vx} ${vy} 2 2`);
    det.innerHTML = r2.body ? `<defs>${r2.clip}</defs><rect x="${vx}" y="${vy}" width="2" height="2" fill="#f4f1e6"/><g clip-path="url(#pv-c2)">${r2.body}</g><path d="${d}" fill="none" stroke="#24311f" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` : '';
  } else {
    all.innerHTML = ''; det.innerHTML = '';
  }
  const ppm = piecesPerM2(lay);
  const waste = 1 + (+m.waste || 0) / 100;
  const mix = formatMix(lay);
  info.innerHTML = `<div><b>${G.fmt(ppm, 2)}</b> Stück je m²</div>
    <div>Fläche <b>${G.fmt(area)} m²</b> → <b>${G.fmt(Math.ceil(area * ppm * waste), 0)} Stück</b> <small>(inkl. ${G.fmt(+m.waste || 0, 0)} % Verschnitt)</small></div>
    ${mix ? `<div class="muted tiny">${mix.map(x => `${x.fmt}: ${G.fmt(x.perM2 * area * waste, 0)} Stk`).join(' · ')}</div>` : ''}
    <div class="muted tiny">${esc(laySummary(lay))}${isPieceUnit(m.unit) ? '' : ` · Bestellung in ${esc(m.unit || 'm²')}`}</div>`;
}

export { layDefault };
