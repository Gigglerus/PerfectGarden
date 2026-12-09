// Materialbibliothek, Umrechnung und SVG-Texturen

export const CALC = {
  volume: 'Volumen (Fläche × Dicke)',
  area: 'Fläche',
  length: 'Länge / Umfang',
  count: 'Stück je Objekt',
  none: 'nicht berechnen',
};

export const PATTERNS = {
  none: 'einfarbig', grass: 'Rasen', gravel: 'Kies', sand: 'Sand/Splitt', soil: 'Erde', mulch: 'Mulch',
  paving: 'Pflaster', slabs: 'Platten', wood: 'Holzdielen', water: 'Wasser', concrete: 'Beton',
  plants: 'Bepflanzung', hedge: 'Hecke', tree: 'Baum/Strauch', roof: 'Gebäude/Dach', glass: 'Glas', carport: 'Carport (offen)',
  pool: 'Pool', hatch: 'Schraffur', plot: 'Grundstück',
};

export const ROOFS = { gable: 'Satteldach', hip: 'Walmdach', pent: 'Pultdach', flat: 'Flachdach' };

const M = (o) => ({
  category: '', calc: 'volume', unit: 'm³', color: '#9e9e9e', pattern: 'none', thickness: 0,
  density: 0, compaction: 1, waste: 0, factor: 1, packLiters: 0, price: 0, ...o,
});

export function defaultMaterials() {
  return [
    M({ id: 'grundstueck', name: 'Grundstück', category: 'Grundstück', calc: 'none', unit: '', color: '#f3f0e4', pattern: 'plot' }),
    M({ id: 'haus', name: 'Wohnhaus', category: 'Gebäude', calc: 'none', unit: '', color: '#c8beb2', pattern: 'roof' }),
    M({ id: 'garage', name: 'Garage', category: 'Gebäude', calc: 'none', unit: '', color: '#b3b6b9', pattern: 'roof' }),
    M({ id: 'carport', name: 'Carport', category: 'Gebäude', calc: 'none', unit: '', color: '#cfd6da', pattern: 'carport' }),
    M({ id: 'gartenhaus_b', name: 'Gartenhaus / Schuppen', category: 'Gebäude', calc: 'none', unit: '', color: '#a1887f', pattern: 'roof' }),
    M({ id: 'wintergarten', name: 'Wintergarten', category: 'Gebäude', calc: 'none', unit: '', color: '#b9dfee', pattern: 'glass' }),
    M({ id: 'nebengebaeude', name: 'Nebengebäude / Anbau', category: 'Gebäude', calc: 'none', unit: '', color: '#bcaaa4', pattern: 'roof' }),
    M({ id: 'bestand', name: 'Bestandsfläche', category: 'Bestand', calc: 'none', unit: '', color: '#d7d3c8', pattern: 'hatch' }),
    M({ id: 'wiese', name: 'Wiese / Blumenwiese', category: 'Rasen', calc: 'area', unit: 'kg', factor: 0.005, color: '#a5c96a', pattern: 'grass', waste: 10, price: 40 }),
    M({ id: 'rasen', name: 'Rollrasen', category: 'Rasen', calc: 'area', unit: 'm²', color: '#7cb342', pattern: 'grass', thickness: 2, waste: 5, price: 6 }),
    M({ id: 'rasensaat', name: 'Rasensaat (25 g/m²)', category: 'Rasen', calc: 'area', unit: 'kg', factor: 0.025, color: '#8bc34a', pattern: 'grass', waste: 10, price: 9 }),
    M({ id: 'mutterboden', name: 'Mutterboden', category: 'Erde & Substrat', unit: 'm³', color: '#6d4c33', pattern: 'soil', thickness: 15, density: 1.4, compaction: 1.2, price: 35 }),
    M({ id: 'pflanzerde', name: 'Pflanzerde (Sack 40 L)', category: 'Erde & Substrat', unit: 'Sack', packLiters: 40, color: '#5d4037', pattern: 'soil', thickness: 20, density: 0.55, compaction: 1.2, price: 4.5 }),
    M({ id: 'rindenmulch', name: 'Rindenmulch', category: 'Erde & Substrat', unit: 'm³', color: '#8d6e63', pattern: 'mulch', thickness: 7, density: 0.3, compaction: 1.25, price: 45 }),
    M({ id: 'zierkies', name: 'Zierkies 16/32', category: 'Schüttgut', unit: 't', color: '#c2b8a6', pattern: 'gravel', thickness: 5, density: 1.55, compaction: 1.1, price: 65 }),
    M({ id: 'splitt', name: 'Edelsplitt 2/5 (Bettung)', category: 'Schüttgut', unit: 't', color: '#a9a49b', pattern: 'sand', thickness: 4, density: 1.45, compaction: 1.15, price: 55 }),
    M({ id: 'schotter', name: 'Schotter 0/32 (Tragschicht)', category: 'Schüttgut', unit: 't', color: '#8f8f8f', pattern: 'gravel', thickness: 25, density: 1.75, compaction: 1.3, price: 28 }),
    M({ id: 'frostschutz', name: 'Frostschutzkies 0/32', category: 'Schüttgut', unit: 't', color: '#a69c8c', pattern: 'gravel', thickness: 30, density: 1.65, compaction: 1.3, price: 25 }),
    M({ id: 'sand', name: 'Sand 0/2', category: 'Schüttgut', unit: 't', color: '#e3cf9f', pattern: 'sand', thickness: 5, density: 1.5, compaction: 1.15, price: 35 }),
    M({ id: 'beton', name: 'Beton C20/25 (Fertigbeton)', category: 'Beton', unit: 'm³', color: '#b4b1ab', pattern: 'concrete', thickness: 15, density: 2.4, compaction: 1, waste: 5, price: 165 }),
    M({ id: 'pflaster', name: 'Betonpflaster 8 cm', category: 'Beläge', calc: 'area', unit: 'm²', color: '#a1887f', pattern: 'paving', thickness: 8, density: 2.3, waste: 5, price: 25 }),
    M({ id: 'platten', name: 'Terrassenplatten 60×60', category: 'Beläge', calc: 'area', unit: 'Stk', factor: 2.78, color: '#d3cbbf', pattern: 'slabs', thickness: 3, density: 2.3, waste: 5, price: 18 }),
    M({ id: 'dielen', name: 'Terrassendielen Holz/WPC', category: 'Beläge', calc: 'area', unit: 'm²', color: '#a47148', pattern: 'wood', thickness: 2.5, density: 0.8, waste: 10, price: 55 }),
    M({ id: 'vlies', name: 'Unkrautvlies', category: 'Zubehör', calc: 'area', unit: 'm²', color: '#455a64', pattern: 'hatch', waste: 15, price: 1.2 }),
    M({ id: 'wasser', name: 'Teich / Wasser', category: 'Wasser', unit: 'm³', color: '#4fa3d1', pattern: 'water', thickness: 80, density: 1, compaction: 1, price: 0 }),
    M({ id: 'staudenbeet', name: 'Staudenbeet (7 Stk/m²)', category: 'Pflanzen', calc: 'area', unit: 'Stk', factor: 7, color: '#9ccc65', pattern: 'plants', price: 4.5 }),
    M({ id: 'hecke', name: 'Heckenpflanzen (3 Stk/m)', category: 'Pflanzen', calc: 'length', unit: 'Stk', factor: 3, color: '#2e7d32', pattern: 'hedge', price: 8 }),
    M({ id: 'baum', name: 'Baum / Strauch', category: 'Pflanzen', calc: 'count', unit: 'Stk', color: '#43a047', pattern: 'tree', price: 80 }),
    M({ id: 'rasenkante', name: 'Rasenkante Metall', category: 'Einfassung', calc: 'length', unit: 'm', color: '#546e7a', waste: 5, price: 12 }),
    M({ id: 'bordstein', name: 'Rasenbordstein 100 cm', category: 'Einfassung', calc: 'length', unit: 'Stk', color: '#9e9e9e', waste: 3, price: 6 }),
    M({ id: 'zaun', name: 'Zaun', category: 'Einfassung', calc: 'length', unit: 'm', color: '#5d4037', price: 40 }),
    M({ id: 'rinne', name: 'Entwässerungsrinne (1 m)', category: 'Entwässerung', calc: 'length', unit: 'Stk', color: '#78909c', waste: 0, price: 28 }),
    M({ id: 'gartenhaus', name: 'Gartenhaus / Hütte', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#8d6e63', pattern: 'roof', price: 1800 }),
    M({ id: 'pool', name: 'Pool', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#4dc3e0', pattern: 'pool', price: 3500 }),
    M({ id: 'bank', name: 'Gartenbank', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#9c7048', pattern: 'wood', price: 250 }),
    M({ id: 'pergola', name: 'Pergola', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#b08a62', pattern: 'carport', price: 900 }),
    M({ id: 'spiel', name: 'Spielgerät / Sandkasten', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#e0b25a', pattern: 'sand', price: 400 }),
  ];
}

// ---------- Umrechnung ----------

export const isPieceUnit = u => /^(stk|stück|sack|pal|paket|rolle|bund|gebinde|big)/i.test(u || '');

// Menge einer Schicht einer Form; geo = { area, length } effektive Werte
export function layerQuantity(m, thicknessCm, geo) {
  const t = (+thicknessCm || 0) / 100;
  const q = { area: 0, length: 0, vf: 0, vl: 0, w: 0, count: 0 };
  switch (m.calc) {
    case 'volume':
      q.area = geo.area; q.vf = geo.area * t; q.vl = q.vf * (m.compaction || 1); q.w = q.vl * (m.density || 0); break;
    case 'area':
      q.area = geo.area;
      if (m.density > 0) { q.vf = geo.area * t; q.w = q.vf * m.density; }
      break;
    case 'length':
      q.length = geo.length; break;
    case 'count':
      q.count = 1; break;
  }
  return q;
}

// Bestellmenge aus aufsummierten Mengen
export function orderQty(m, r) {
  const w = 1 + (+m.waste || 0) / 100;
  const unit = (m.unit || '').trim();
  switch (m.calc) {
    case 'volume': {
      const u = unit.toLowerCase();
      if (u === 't') return { qty: r.w * w, unit: 't', dec: 2 };
      if (u === 'kg') return { qty: r.w * w * 1000, unit: 'kg', dec: 0 };
      if (u === 'm³' || u === 'm3' || !(+m.packLiters > 0)) return { qty: r.vl * w, unit: 'm³', dec: 2 };
      return { qty: Math.ceil((r.vl * w * 1000) / m.packLiters - 1e-9), unit, dec: 0 };
    }
    case 'area': {
      const q = r.area * w * (+m.factor || 1);
      return isPieceUnit(unit) ? { qty: Math.ceil(q - 1e-9), unit, dec: 0 } : { qty: q, unit: unit || 'm²', dec: 2 };
    }
    case 'length': {
      const q = r.length * w * (+m.factor || 1);
      return isPieceUnit(unit) ? { qty: Math.ceil(q - 1e-9), unit, dec: 0 } : { qty: q, unit: unit || 'm', dec: 2 };
    }
    case 'count':
      return { qty: Math.ceil(r.count * (+m.factor || 1) - 1e-9), unit: unit || 'Stk', dec: 0 };
  }
  return { qty: 0, unit: '', dec: 0 };
}

// ---------- Farben ----------

export function shade(hex, amt) {
  const h = (hex || '#999999').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------- Texturen (SVG-Pattern in Metern) ----------

export const patternId = (kind, color) => `pt-${kind}-${(color || '#999').replace('#', '')}`;

const f3 = v => Math.round(v * 1000) / 1000;

export function patternSVG(id, kind, c) {
  const R = rng(hashStr(id));
  const dk = shade(c, -0.22), dk2 = shade(c, -0.4), lt = shade(c, 0.18), lt2 = shade(c, 0.38);
  const pick = arr => arr[Math.floor(R() * arr.length)];
  const P = (w, h, inner, extra = '') =>
    `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${extra}><rect width="${w}" height="${h}" fill="${c}"/>${inner}</pattern>`;
  let s = '';
  switch (kind) {
    case 'grass': {
      const w = 0.5;
      for (let i = 0; i < 90; i++) {
        const x = R() * w, y = R() * w, l = 0.025 + R() * 0.04, a = -Math.PI / 2 + (R() - 0.5) * 1.0;
        s += `<line x1="${f3(x)}" y1="${f3(y)}" x2="${f3(x + Math.cos(a) * l)}" y2="${f3(y + Math.sin(a) * l)}" stroke="${pick([dk, lt, dk, lt2])}" stroke-width="0.007" stroke-linecap="round"/>`;
      }
      return P(w, w, s);
    }
    case 'gravel': {
      const w = 0.3;
      for (let i = 0; i < 45; i++) {
        const rx = 0.01 + R() * 0.02, ry = rx * (0.6 + R() * 0.4);
        s += `<ellipse cx="${f3(R() * w)}" cy="${f3(R() * w)}" rx="${f3(rx)}" ry="${f3(ry)}" fill="${pick([lt, lt2, dk, c, lt])}" stroke="${dk2}" stroke-width="0.002"/>`;
      }
      return P(w, w, s);
    }
    case 'sand': {
      const w = 0.2;
      for (let i = 0; i < 70; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.002 + R() * 0.004)}" fill="${pick([dk, lt, dk2, lt2])}"/>`;
      return P(w, w, s);
    }
    case 'soil': {
      const w = 0.3;
      for (let i = 0; i < 60; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.003 + R() * 0.01)}" fill="${pick([dk, dk2, lt])}" opacity="0.8"/>`;
      return P(w, w, s);
    }
    case 'mulch': {
      const w = 0.35;
      for (let i = 0; i < 45; i++) {
        const x = R() * w, y = R() * w, l = 0.03 + R() * 0.05, a = R() * Math.PI;
        s += `<line x1="${f3(x)}" y1="${f3(y)}" x2="${f3(x + Math.cos(a) * l)}" y2="${f3(y + Math.sin(a) * l)}" stroke="${pick([dk, lt, dk2, lt2])}" stroke-width="${f3(0.01 + R() * 0.012)}" stroke-linecap="round"/>`;
      }
      return P(w, w, s);
    }
    case 'paving': {
      const bw = 0.2, bh = 0.1;
      for (let row = 0; row < 2; row++)
        for (let k = -1; k < 2; k++) {
          const x = k * bw + (row ? bw / 2 : 0);
          s += `<rect x="${f3(x)}" y="${f3(row * bh)}" width="${bw}" height="${bh}" fill="${shade(c, (R() - 0.5) * 0.14)}" stroke="${dk2}" stroke-width="0.006"/>`;
        }
      return P(0.4, 0.2, s);
    }
    case 'slabs': {
      const w = 0.6;
      s = `<rect x="0.003" y="0.003" width="${w - 0.006}" height="${w - 0.006}" fill="${shade(c, (R() - 0.5) * 0.08)}" stroke="${dk}" stroke-width="0.006"/>`;
      for (let i = 0; i < 25; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.003 + R() * 0.004)}" fill="${pick([dk, lt])}" opacity="0.5"/>`;
      return P(w, w, s);
    }
    case 'wood': {
      const bw = 0.145, L = 1.2;
      for (let row = 0; row < 2; row++) {
        const y = row * bw, off = row ? L / 2 : 0;
        s += `<rect x="0" y="${f3(y)}" width="${L}" height="${bw}" fill="${shade(c, (R() - 0.5) * 0.12)}"/>`;
        for (let g = 0; g < 4; g++) {
          const gy = y + 0.02 + R() * (bw - 0.04);
          s += `<path d="M0 ${f3(gy)} Q ${f3(L / 2)} ${f3(gy + (R() - 0.5) * 0.02)} ${L} ${f3(gy)}" stroke="${pick([dk, lt])}" stroke-width="0.004" fill="none" opacity="0.6"/>`;
        }
        s += `<line x1="0" y1="${f3(y + bw)}" x2="${L}" y2="${f3(y + bw)}" stroke="${dk2}" stroke-width="0.008"/>`;
        s += `<line x1="${f3(off)}" y1="${f3(y)}" x2="${f3(off)}" y2="${f3(y + bw)}" stroke="${dk2}" stroke-width="0.008"/>`;
      }
      return P(L, 2 * bw, s);
    }
    case 'water': {
      const w = 0.8, h = 0.4;
      s = `<path d="M0 0.1 q 0.1 -0.035 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0" stroke="${lt2}" stroke-width="0.012" fill="none" opacity="0.7"/>`
        + `<path d="M-0.4 0.3 q 0.1 -0.035 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0" transform="translate(0.1 0)" stroke="${lt}" stroke-width="0.01" fill="none" opacity="0.6"/>`;
      return P(w, h, s);
    }
    case 'concrete': {
      const w = 0.5;
      for (let i = 0; i < 50; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.002 + R() * 0.006)}" fill="${pick([dk, lt, dk2])}" opacity="0.6"/>`;
      return P(w, w, s);
    }
    case 'plants':
    case 'tree': {
      const w = 0.7;
      for (let i = 0; i < 14; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.05 + R() * 0.08)}" fill="${pick([dk, lt, c, dk2])}" opacity="0.9"/>`;
      const flowers = ['#f48fb1', '#fff59d', '#ffffff', '#ce93d8'];
      for (let i = 0; i < 10; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.012 + R() * 0.012)}" fill="${pick(flowers)}"/>`;
      return P(w, w, s);
    }
    case 'hedge': {
      const w = 0.4;
      for (let i = 0; i < 22; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.04 + R() * 0.05)}" fill="${pick([dk, lt, c, dk2])}"/>`;
      return P(w, w, s);
    }
    case 'roof':
      return P(0.25, 0.25, `<line x1="0" y1="0" x2="0" y2="0.25" stroke="${dk}" stroke-width="0.025"/>`, ' patternTransform="rotate(45)"');
    case 'hatch':
      return P(0.15, 0.15, `<line x1="0" y1="0" x2="0" y2="0.15" stroke="${dk}" stroke-width="0.012"/>`, ' patternTransform="rotate(45)"');
    case 'glass':
      return P(1, 1, `<rect x="0.02" y="0.02" width="0.96" height="0.96" fill="${lt}" stroke="${dk2}" stroke-width="0.04"/><line x1="0.15" y1="0.75" x2="0.45" y2="0.3" stroke="#ffffff" stroke-width="0.03" opacity="0.8"/>`);
    case 'carport':
      return P(0.6, 0.6, `<line x1="0" y1="0" x2="0" y2="0.6" stroke="${dk}" stroke-width="0.04"/>`);
    case 'pool':
      return P(0.8, 0.4, `<rect width="0.8" height="0.4" fill="${lt}" opacity="0.35"/><path d="M0 0.12 q 0.1 -0.04 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0M0 0.32 q 0.1 -0.04 0.2 0 t 0.2 0 t 0.2 0 t 0.2 0" stroke="#ffffff" stroke-width="0.012" fill="none" opacity="0.7"/>`);
    case 'plot': {
      const w = 1;
      for (let i = 0; i < 14; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.006 + R() * 0.01)}" fill="${dk}" opacity="0.35"/>`;
      return P(w, w, s);
    }
    default:
      return P(1, 1, '');
  }
}

export function treeGradient(id, c) {
  return `<radialGradient id="${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="${shade(c, 0.35)}"/><stop offset="0.6" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.35)}"/></radialGradient>`;
}
