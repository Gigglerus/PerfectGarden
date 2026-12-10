// Ebenen in Planungsreihenfolge. z = Zeichenreihenfolge (Gebäude liegen über dem Untergrund, Baumkronen ganz oben)
import { store } from './state.js';
import { PLANT_CATS, isTreePat } from './materials.js';

export const LEVELS = [
  { id: 'grundstueck', z: 0, name: 'Grundstück', desc: 'Grundstücksgrenze', color: '#8d3b2f', shop: false, mat: 'grundstueck',
    cats: ['Grundstück', 'Einfassung'] },
  { id: 'gebaeude', z: 3, name: 'Bestehende Gebäude', desc: 'Wohnhaus, Garage, Carport …', color: '#7b6f63', shop: false, mat: 'haus',
    cats: ['Gebäude'] },
  { id: 'untergrund', z: 1, name: 'Vorhandener Untergrund', desc: 'Bestand: Rasen, Erde, Pflaster …', color: '#9e8a5c', shop: false, mat: 'rasen',
    cats: ['Bestand', 'Rasen', 'Erde & Substrat', 'Schüttgut', 'Beläge', 'Auffahrt', 'Beton', 'Wasser'] },
  { id: 'belaege', z: 2, name: 'Neue Untergründe', desc: 'Terrassensteine, Wege, Rinnen …', color: '#6d7f8c', shop: true, mat: 'pflaster',
    cats: ['Beläge', 'Auffahrt', 'Treppen', 'Schüttgut', 'Beton', 'Rasen', 'Erde & Substrat', 'Einfassung', 'Entwässerung', 'Zubehör', 'Wasser'] },
  { id: 'pflanzen', z: 5, name: 'Pflanzen & Bäume', desc: 'Bäume, Hecken, Beete', color: '#2e7d32', shop: true, mat: 'baum',
    cats: [...PLANT_CATS, 'Erde & Substrat', 'Rasen'] },
  { id: 'bauten', z: 4, name: 'Bauten & Ausstattung', desc: 'Hütten, Pools, Bänke …', color: '#a0522d', shop: true, mat: 'gartenhaus',
    cats: ['Bauten', 'Treppen', 'Wasser', 'Erde & Substrat'] },
];

export const LEVEL_IDS = LEVELS.map(l => l.id);
export const levelById = id => LEVELS.find(l => l.id === id) || LEVELS[3];
export const levelIndex = id => Math.max(0, LEVEL_IDS.indexOf(id));
const zOf = id => levelById(id).z;
export const levelOf = s => (LEVEL_IDS.includes(s.level) ? s.level : 'belaege');

const st = () => store.project.settings;
export const levelVisible = id => !(st().levelHidden || {})[id];
export const levelLocked = id => !!(st().levelLocked || {})[id];

/** Form sichtbar (eigene Sichtbarkeit und Ebene) */
export const isShown = s => !s.hidden && levelVisible(levelOf(s)) && !(s.type === 'dim' && st().dimsVisible === false);
/** Form bearbeitbar */
export const isEditable = s => isShown(s) && !s.locked && !levelLocked(levelOf(s));

/** Formen in Zeichenreihenfolge: nach Ebene (z), innerhalb der Ebene nach Listenreihenfolge */
export function orderedShapes(shapes = store.project.shapes) {
  return shapes.map((s, i) => [s, i]).sort((a, b) => zOf(levelOf(a[0])) - zOf(levelOf(b[0])) || a[1] - b[1]).map(x => x[0]);
}

/** Ebene für Formen aus älteren Projekten erraten */
export function guessLevel(s, mats) {
  const m = mats.find(x => x.id === s.layers?.[0]?.materialId);
  if (!m) return 'belaege';
  if (m.id === 'grundstueck' || m.pattern === 'plot') return 'grundstueck';
  if (m.category === 'Gebäude' || m.id === 'haus') return 'gebaeude';
  if (m.category === 'Bauten') return 'bauten';
  if (PLANT_CATS.includes(m.category) || isTreePat(m.pattern) || ['plants', 'hedge'].includes(m.pattern)) return 'pflanzen';
  return 'belaege';
}

/** Rasterweite passend zur Größe (größte Ausdehnung in m) */
export function gridFor(size) {
  if (!(size > 0)) return 0.5;
  if (size <= 10) return 0.1;
  if (size <= 25) return 0.25;
  if (size <= 60) return 0.5;
  if (size <= 150) return 1;
  if (size <= 400) return 2;
  return 5;
}
