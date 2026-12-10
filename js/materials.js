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
  conifer: 'Nadelbaum', fruit: 'Obstbaum', shrub: 'Strauch', veg: 'Gemüsebeet',
};

/** Muster, die als Einzelpflanze (Kreis mit Krone) gesetzt werden */
export const TREE_PATTERNS = ['tree', 'conifer', 'fruit', 'shrub'];
export const isTreePat = p => TREE_PATTERNS.includes(p);

/** Kategorien des Pflanzen-Katalogs */
export const PLANT_CATS = ['Laubbäume', 'Nadelbäume', 'Obstbäume', 'Sträucher', 'Hecken', 'Stauden & Blumen', 'Bodendecker', 'Gemüse & Kräuter', 'Pflanzen'];

// Pflanzen-Katalog: [id, Name, Farbe, Kronen-Ø m, Preis €, Blüte/Frucht, Info]
const TREES = {
  Laubbäume: ['tree', [
    ['feldahorn', 'Feldahorn', '#5f9e3a', 6, 120, null, 'bis 12 m, heimisch, schnittverträglich'],
    ['kugelahorn', 'Kugel-Ahorn', '#6aa84f', 4, 180, null, 'kompakte Kugelkrone, 4–6 m'],
    ['faecherahorn', 'Fächerahorn', '#b23a3a', 3, 90, null, 'rotes Laub, 2–4 m'],
    ['winterlinde', 'Winterlinde', '#4f8f3a', 8, 150, '#fff59d', 'großer Hausbaum, bis 25 m'],
    ['birke', 'Sand-Birke', '#8bc34a', 5, 90, null, 'lichte Krone, bis 20 m'],
    ['rotbuche', 'Rotbuche', '#4caf50', 8, 130, null, 'bis 30 m'],
    ['blutbuche', 'Blutbuche', '#7b3b3b', 8, 160, null, 'dunkelrotes Laub'],
    ['eiche', 'Stieleiche', '#3f7d2c', 10, 150, null, 'sehr groß, langlebig'],
    ['kastanie', 'Rosskastanie', '#2e7d32', 9, 160, '#ffffff', 'weiße Blütenkerzen'],
    ['magnolie', 'Magnolie', '#9ccc65', 4, 120, '#f8bbd0', 'Blüte im April'],
    ['zierkirsche', 'Japanische Zierkirsche', '#7cb342', 5, 110, '#f48fb1', 'rosa Frühjahrsblüte'],
    ['zierapfel', 'Zierapfel', '#7cb342', 4, 90, '#f8bbd0', 'Blüte und kleine Früchte'],
    ['felsenbirne', 'Felsenbirne', '#81c784', 3, 70, '#ffffff', 'Blüte, Beeren, Herbstfärbung'],
    ['trompetenbaum', 'Kugel-Trompetenbaum', '#9ccc65', 4, 160, null, 'große Blätter, Kugelkrone'],
    ['korkenzieherweide', 'Korkenzieherweide', '#a5d6a7', 5, 60, null, 'gedrehte Zweige'],
    ['robinie', 'Kugel-Robinie', '#8bc34a', 4, 140, null, 'feines Laub, Kugelkrone'],
  ]],
  Nadelbäume: ['conifer', [
    ['nordmanntanne', 'Nordmanntanne', '#1b5e20', 4, 90, null, 'immergrün, bis 20 m'],
    ['fichte', 'Fichte', '#2e5e2e', 4, 60, null, 'bis 30 m'],
    ['blaufichte', 'Blaufichte', '#5b8a8a', 4, 80, null, 'blausilbrige Nadeln'],
    ['waldkiefer', 'Waldkiefer', '#4a6b3a', 5, 80, null, 'lichte Krone'],
    ['schwarzkiefer', 'Schwarzkiefer', '#2f4f2f', 5, 90, null, 'robust, dunkel'],
    ['bergkiefer', 'Berg-Kiefer (Latsche)', '#4a6b3a', 2.5, 50, null, 'niedrig, breit'],
    ['laerche', 'Lärche', '#7fa650', 4, 70, null, 'wirft Nadeln im Herbst ab'],
    ['eibe', 'Eibe', '#1e4d2b', 3, 70, '#d32f2f', 'schattenverträglich, giftig'],
    ['thuja', 'Lebensbaum (Thuja)', '#3a6b35', 1.5, 40, null, 'schmal, immergrün'],
    ['saeulenwacholder', 'Säulen-Wacholder', '#4b6b5b', 1, 35, null, 'sehr schmal'],
    ['scheinzypresse', 'Scheinzypresse', '#3f6f4f', 2, 45, null, 'kegelförmig'],
    ['zwergkiefer', 'Zwergkiefer (Kugel)', '#3f6b3a', 1.2, 40, null, 'für Kübel und Steingarten'],
  ]],
  Obstbäume: ['fruit', [
    ['apfel', 'Apfelbaum (Halbstamm)', '#5d9b3a', 5, 60, '#d32f2f', 'z. B. Elstar, Boskoop'],
    ['apfel_saeule', 'Säulenapfel', '#5d9b3a', 0.8, 35, '#d32f2f', 'für kleine Gärten und Kübel'],
    ['birne', 'Birnbaum', '#5d8f3a', 5, 60, '#cddc39', 'z. B. Williams Christ'],
    ['suesskirsche', 'Süßkirsche', '#4f8f3a', 6, 70, '#b71c1c', 'braucht Befruchter'],
    ['sauerkirsche', 'Sauerkirsche', '#5d9b3a', 4, 55, '#c62828', 'z. B. Schattenmorelle'],
    ['zwetschge', 'Zwetschge', '#5a8a3a', 4.5, 55, '#4a148c', 'selbstfruchtbar'],
    ['mirabelle', 'Mirabelle', '#6a9a3a', 4, 55, '#fbc02d', 'gelbe Früchte'],
    ['quitte', 'Quitte', '#6a9a3a', 4, 60, '#fdd835', 'duftende Früchte'],
    ['aprikose', 'Aprikose', '#6a9a3a', 4, 65, '#ff9800', 'geschützter, warmer Platz'],
    ['pfirsich', 'Pfirsich', '#6a9a3a', 3.5, 55, '#ff8a65', 'warmer Platz'],
    ['walnuss', 'Walnuss', '#4f7f3a', 10, 120, '#8d6e63', 'sehr groß'],
    ['feige', 'Feige', '#5d8f3a', 3, 45, '#6a1b9a', 'frostempfindlich'],
  ]],
  Sträucher: ['shrub', [
    ['hortensie', 'Hortensie', '#6aa84f', 1.2, 25, '#90caf9', 'Halbschatten, Blüte Juni–Sept.'],
    ['forsythie', 'Forsythie', '#7cb342', 2, 15, '#fdd835', 'gelbe Frühjahrsblüte'],
    ['flieder', 'Flieder', '#6a9a3a', 2.5, 30, '#b39ddb', 'duftende Blüte im Mai'],
    ['rhododendron', 'Rhododendron', '#2e6b3a', 1.5, 40, '#e91e63', 'saurer Boden, Halbschatten'],
    ['buchskugel', 'Buchskugel', '#2e7d32', 0.6, 30, null, 'immergrün, formbar'],
    ['kirschlorbeer', 'Kirschlorbeer (Solitär)', '#1b5e20', 1.5, 25, null, 'immergrün'],
    ['holunder', 'Holunder', '#558b2f', 3, 20, '#fff9c4', 'Blüten und Beeren'],
    ['haselnuss', 'Haselnuss', '#6a9a3a', 3, 20, '#a1887f', 'Nüsse, Vogelschutz'],
    ['johannisbeere', 'Johannisbeere', '#6a9a3a', 1.2, 12, '#d32f2f', 'rot oder schwarz'],
    ['stachelbeere', 'Stachelbeere', '#6a9a3a', 1, 12, '#9ccc65', 'Beerenobst'],
    ['heidelbeere', 'Kulturheidelbeere', '#4a7a4a', 1, 15, '#3949ab', 'saurer Boden'],
    ['himbeere', 'Himbeere', '#7cb342', 0.6, 6, '#e91e63', 'je Pflanze, Abstand 50 cm'],
    ['strauchrose', 'Strauchrose', '#4f7f3a', 1.2, 20, '#e53935', 'öfterblühend'],
    ['sommerflieder', 'Schmetterlingsflieder', '#7cb342', 2, 18, '#9575cd', 'Insektenmagnet'],
    ['weigelie', 'Weigelie', '#6a9a3a', 1.8, 18, '#f48fb1', 'Blüte Mai–Juni'],
    ['spierstrauch', 'Spierstrauch', '#7cb342', 1.5, 15, '#ffffff', 'weiße Blütenrispen'],
    ['schneeball', 'Schneeball', '#6a9a3a', 2, 22, '#ffffff', 'weiße Blütenbälle'],
    ['bambus', 'Bambus (horstig, Fargesia)', '#8bc34a', 1.5, 45, null, 'ohne Rhizomsperre'],
    ['chinaschilf', 'Chinaschilf (Großgras)', '#a5b86a', 1.2, 15, '#e6d8a8', 'Sichtschutz im Sommer'],
  ]],
};
const HEDGES = [
  ['liguster_h', 'Liguster-Hecke', '#3f7d3a', 4, 3.5, 'wintergrün, schnell'],
  ['hainbuche_h', 'Hainbuchen-Hecke', '#5d9b3a', 4, 4, 'heimisch, Laub bleibt lange'],
  ['rotbuche_h', 'Rotbuchen-Hecke', '#4caf50', 4, 4.5, 'heimisch'],
  ['thuja_h', 'Thuja-Hecke', '#2f5f2f', 3, 12, 'immergrün, dicht'],
  ['kirschlorbeer_h', 'Kirschlorbeer-Hecke', '#1b5e20', 2, 20, 'immergrün, großblättrig'],
  ['eibe_h', 'Eiben-Hecke', '#1e4d2b', 3, 25, 'immergrün, schattenverträglich'],
  ['feldahorn_h', 'Feldahorn-Hecke', '#6aa84f', 4, 3, 'heimisch, robust'],
  ['wildhecke', 'Wildstrauch-Hecke', '#6a9a3a', 2, 6, 'gemischt, vogelfreundlich'],
  ['buchs_h', 'Buchs-Einfassung', '#2e7d32', 8, 4, 'niedrige Beeteinfassung'],
];
// [id, Name, Blattfarbe, Stk/m², Preis/Stk, Blütenfarbe, Info]
const BEDS = {
  'Stauden & Blumen': [
    ['lavendel', 'Lavendel', '#9fae9a', 9, 4, '#9575cd', 'sonnig, duftend'],
    ['beetrosen', 'Beetrosen', '#4f7f3a', 6, 9, '#e53935', 'öfterblühend'],
    ['pfingstrose', 'Pfingstrosen', '#5d8f3a', 3, 12, '#f06292', 'langlebig'],
    ['sonnenhut', 'Sonnenhut', '#6a9a3a', 7, 4, '#ffb300', 'Spätsommer'],
    ['storchschnabel', 'Storchschnabel', '#6aa84f', 8, 4, '#7e57c2', 'pflegeleicht'],
    ['funkien', 'Funkien (Schatten)', '#7cb342', 5, 6, '#c5e1a5', 'Blattschmuck'],
    ['katzenminze', 'Katzenminze', '#8fa88a', 6, 4, '#7986cb', 'lange Blüte'],
    ['ziersalbei', 'Zier-Salbei', '#7a9a6a', 8, 4, '#5e35b1', 'Bienenweide'],
    ['rittersporn', 'Rittersporn', '#6a9a3a', 5, 6, '#3f51b5', 'hoch, blau'],
    ['taglilien', 'Taglilien', '#6a9a3a', 5, 6, '#ff9800', 'robust'],
    ['astern', 'Herbstastern', '#6a9a3a', 6, 4, '#ab47bc', 'Herbstblüher'],
    ['ziergraeser', 'Ziergräser', '#b5b88a', 5, 5, '#e6d8a8', 'Struktur im Winter'],
    ['farne', 'Farne (Schatten)', '#4caf50', 5, 6, null, 'für schattige Ecken'],
    ['blumenzwiebeln', 'Blumenzwiebeln (Tulpen, Narzissen)', '#8bc34a', 50, 0.3, '#fdd835', 'Pflanzung im Herbst'],
    ['sommerblumen', 'Sommerblumen (einjährig)', '#8bc34a', 16, 1.5, '#e91e63', 'Beet- und Balkonblumen'],
  ],
  Bodendecker: [
    ['efeu', 'Efeu', '#2e5e2e', 8, 2.5, null, 'immergrün, Schatten'],
    ['immergruen', 'Immergrün', '#3f7d3a', 10, 2, '#7986cb', 'Halbschatten'],
    ['golderdbeere', 'Golderdbeere', '#6aa84f', 10, 2.5, '#fdd835', 'sonnig bis Halbschatten'],
    ['thymian', 'Polster-Thymian', '#8a9a6a', 12, 2.5, '#ce93d8', 'sonnig, trittfest'],
    ['ysander', 'Ysander (Dickmännchen)', '#3f7d3a', 12, 2, '#ffffff', 'Schatten'],
    ['bodendeckerrosen', 'Bodendecker-Rosen', '#4f7f3a', 3, 8, '#f48fb1', 'sonnig'],
  ],
  'Gemüse & Kräuter': [
    ['kraeuterbeet', 'Kräuterbeet', '#7a9a6a', 9, 3, '#b39ddb', 'Salbei, Thymian, Schnittlauch …'],
    ['erdbeeren', 'Erdbeeren', '#5d9b3a', 8, 1.5, '#e53935', 'Abstand 30 cm'],
  ],
};

function plantCatalog() {
  const out = [];
  for (const [cat, [pattern, list]] of Object.entries(TREES))
    for (const [id, name, color, crown, price, bloom, info] of list)
      out.push(M({ id, name, category: cat, calc: 'count', unit: 'Stk', color, pattern, crown, price, bloom, info }));
  for (const [id, name, color, perM, price, info] of HEDGES)
    out.push(M({ id, name: `${name} (${perM} Stk/m)`, category: 'Hecken', calc: 'length', unit: 'Stk', factor: perM, color, pattern: 'hedge', price, info }));
  for (const [cat, list] of Object.entries(BEDS))
    for (const [id, name, color, perM2, price, bloom, info] of list)
      out.push(M({ id, name: `${name} (${perM2} Stk/m²)`, category: cat, calc: 'area', unit: 'Stk', factor: perM2, color, pattern: 'plants', price, bloom, info }));
  out.push(M({ id: 'gemuesebeet', name: 'Gemüsebeet', category: 'Gemüse & Kräuter', calc: 'area', unit: 'm²', color: '#7a5a3a', pattern: 'veg', thickness: 0, price: 3, info: 'Fläche für Gemüse, Preis je m² für Saat/Jungpflanzen' }));
  return out;
}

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
    M({ id: 'baum', name: 'Baum / Strauch (allgemein)', category: 'Pflanzen', calc: 'count', unit: 'Stk', color: '#43a047', pattern: 'tree', crown: 3, price: 80 }),
    M({ id: 'rasenkante', name: 'Rasenkante Metall', category: 'Einfassung', calc: 'length', unit: 'm', color: '#546e7a', waste: 5, price: 12 }),
    M({ id: 'bordstein', name: 'Rasenbordstein 100 cm', category: 'Einfassung', calc: 'length', unit: 'Stk', color: '#9e9e9e', waste: 3, price: 6 }),
    M({ id: 'zaun', name: 'Zaun', category: 'Einfassung', calc: 'length', unit: 'm', color: '#5d4037', price: 40 }),
    M({ id: 'rinne', name: 'Entwässerungsrinne (1 m)', category: 'Entwässerung', calc: 'length', unit: 'Stk', color: '#78909c', waste: 0, price: 28 }),
    M({ id: 'gartenhaus', name: 'Gartenhaus / Hütte', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#8d6e63', pattern: 'roof', price: 1800 }),
    M({ id: 'pool', name: 'Pool', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#4dc3e0', pattern: 'pool', price: 3500 }),
    M({ id: 'bank', name: 'Gartenbank', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#9c7048', pattern: 'wood', price: 250 }),
    M({ id: 'pergola', name: 'Pergola', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#b08a62', pattern: 'carport', price: 900 }),
    M({ id: 'spiel', name: 'Spielgerät / Sandkasten', category: 'Bauten', calc: 'count', unit: 'Stk', color: '#e0b25a', pattern: 'sand', price: 400 }),
    ...plantCatalog(),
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

export const patternId = (kind, color, bloom) => `pt-${kind}-${(color || '#999').replace('#', '')}${bloom ? '-' + bloom.replace('#', '') : ''}`;

const f3 = v => Math.round(v * 1000) / 1000;

export function patternSVG(id, kind, c, bloom = null) {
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
    case 'tree': case 'conifer': case 'fruit': case 'shrub': {
      const w = 0.7;
      for (let i = 0; i < 14; i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.05 + R() * 0.08)}" fill="${pick([dk, lt, c, dk2])}" opacity="0.9"/>`;
      const flowers = bloom ? [bloom, bloom, shade(bloom, 0.3), shade(bloom, -0.15)] : kind === 'plants' ? ['#f48fb1', '#fff59d', '#ffffff', '#ce93d8'] : [];
      if (flowers.length) for (let i = 0; i < (bloom ? 16 : 10); i++) s += `<circle cx="${f3(R() * w)}" cy="${f3(R() * w)}" r="${f3(0.014 + R() * 0.014)}" fill="${pick(flowers)}"/>`;
      return P(w, w, s);
    }
    case 'veg': {
      // Gemüsereihen auf Erde
      const w = 0.6;
      for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) {
        const x = 0.05 + i * 0.1, y = 0.15 + row * 0.3;
        s += `<circle cx="${f3(x)}" cy="${f3(y)}" r="${f3(0.035 + R() * 0.015)}" fill="${pick(['#7cb342', '#558b2f', '#9ccc65'])}"/>`;
      }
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
