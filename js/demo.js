// Beispielgarten zum Ausprobieren
import { newProject, uid } from './state.js';

// Koordinaten in Anzeige-Metern (Y nach oben) → Welt (Y nach unten)
const P = pts => pts.map(([x, y]) => ({ x, y: -y }));
const L = (materialId, thickness) => ({ materialId, thickness });

export function demoProject() {
  const p = newProject();
  p.name = 'Beispielgarten';
  const S = o => ({ id: uid(), name: '', hidden: false, locked: false, opacity: 1, color: null, excavate: false, layers: [], level: 'belaege', ...o });
  p.shapes = [
    S({ type: 'poly', closed: true, rect: true, level: 'grundstueck', name: 'Grundstück', points: P([[0, 0], [24, 0], [24, 30.2], [0, 30.2]]), layers: [L('grundstueck', 0)] }),
    S({ type: 'poly', closed: true, rect: true, level: 'gebaeude', name: 'Gartenhaus', roof: 'pent', points: P([[0.4, 17.5], [2.6, 17.5], [2.6, 20], [0.4, 20]]), layers: [L('gartenhaus_b', 0)] }),
    S({ type: 'poly', closed: true, rect: true, level: 'bauten', name: 'Gartenbank', points: P([[20, 19], [20.6, 19], [20.6, 21], [20, 21]]), layers: [L('bank', 0)] }),
    S({ type: 'poly', closed: true, rect: true, name: 'Rasen Vorgarten', points: P([[0, 0], [24, 0], [24, 16], [0, 16]]), layers: [L('rasen', 2), L('mutterboden', 10)] }),
    S({ type: 'poly', closed: true, name: 'Rasen Garten', points: P([[0, 16], [3, 16], [3, 25], [13, 25], [13, 23], [19, 23], [19, 17], [13, 17], [13, 16], [24, 16], [24, 29], [0, 29]]), layers: [L('rasen', 2)] }),
    S({ type: 'poly', closed: true, smooth: true, level: 'pflanzen', name: 'Staudenbeet', points: P([[0.5, 2], [2.5, 1.5], [3.5, 5], [2.8, 10], [3.2, 13.5], [1.2, 14.5], [0.5, 10]]), layers: [L('staudenbeet', 0), L('rindenmulch', 7), L('vlies', 0)] }),
    S({ type: 'poly', closed: true, smooth: true, level: 'bauten', name: 'Teich', points: P([[15, 6], [18, 4.5], [21.5, 5.5], [22, 9], [19.5, 11], [16, 10]]), layers: [L('wasser', 80)], excavate: true }),
    S({ type: 'poly', closed: false, path: true, name: 'Gartenweg', width: 1.2, points: P([[8, 16], [8, 9], [11, 4], [11, 0]]), layers: [L('zierkies', 5), L('vlies', 0)] }),
    S({ type: 'poly', closed: true, rect: true, level: 'gebaeude', roof: 'hip', name: 'Wohnhaus', points: P([[3, 16], [13, 16], [13, 25], [3, 25]]), layers: [L('haus', 0)] }),
    S({ type: 'poly', closed: true, rect: true, name: 'Terrasse', points: P([[13, 17], [19, 17], [19, 23], [13, 23]]), layers: [L('dielen', 2.5), L('splitt', 4), L('schotter', 20)], excavate: true }),
    S({ type: 'poly', closed: true, rect: true, level: 'bauten', name: 'Hochbeet', points: P([[19.5, 26], [23.5, 26], [23.5, 27.5], [19.5, 27.5]]), layers: [L('pflanzerde', 40)] }),
    S({ type: 'poly', closed: false, level: 'pflanzen', name: 'Hecke', width: 0.9, points: P([[0, 29.6], [24, 29.6]]), layers: [L('hecke', 0)] }),
    S({ type: 'poly', closed: false, name: 'Rasenkante', width: 0.04, points: P([[13, 16.8], [19.2, 16.8], [19.2, 23.2], [13, 23.2]]), layers: [L('rasenkante', 0)] }),
    S({ type: 'circle', level: 'pflanzen', name: 'Apfelbaum', cx: 6, cy: -11, r: 2.2, layers: [L('apfel', 0)] }),
    S({ type: 'circle', level: 'pflanzen', name: 'Felsenbirne', cx: 22, cy: -13.5, r: 1.3, layers: [L('felsenbirne', 0)] }),
    S({ type: 'circle', level: 'pflanzen', name: 'Fächerahorn', cx: 1.8, cy: -27, r: 1.4, layers: [L('faecherahorn', 0)] }),
    S({ type: 'dim', a: { x: 3, y: -26.2 }, b: { x: 13, y: -26.2 }, layers: [] }),
    S({ type: 'dim', a: { x: 24.8, y: 0 }, b: { x: 24.8, y: -29 }, layers: [] }),
  ];
  p.settings.mode = 'present';
  p.settings.grid = 0.5;
  return p;
}
