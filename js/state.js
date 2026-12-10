import { defaultMaterials } from './materials.js';
import { guessLevel, LEVEL_IDS } from './levels.js';

export const uid = () => Math.random().toString(36).slice(2, 10);

export const DEFAULT_SETTINGS = {
  grid: 0.5, gridAuto: true, showGrid: true, snapGrid: true, snapObj: true, ortho: false, showDims: false,
  mode: 'plan', excavLoosen: 1.25, excavDensity: 1.8,
  dimDrive: true, dimsVisible: true, labelsVisible: true, activeLevel: 'belaege', levelHidden: {}, levelLocked: {}, palAll: false, pendingBase: null,
};

export function newProject() {
  return {
    version: 1,
    name: 'Mein Garten',
    materials: defaultMaterials(),
    shapes: [],
    constraints: [],
    groups: {},
    ucs: { on: false, x: 0, y: 0, a: 0, grid: true },
    background: null,
    settings: { ...DEFAULT_SETTINGS },
    view: { ox: 80, oy: 500, s: 30 },
  };
}

export const newShape = o => ({ id: uid(), name: '', hidden: false, locked: false, opacity: 1, color: null, excavate: false, layers: [], level: 'belaege', ...o });

export function migrate(p) {
  const base = newProject();
  const out = { ...base, ...p };
  out.settings = { ...DEFAULT_SETTINGS, ...(p.settings || {}) };
  out.view = { ...base.view, ...(p.view || {}) };
  if (Array.isArray(p.materials) && p.materials.length) {
    // neue Standardmaterialien ergänzen, alte Kategorien angleichen
    const have = new Set(p.materials.map(m => m.id));
    out.materials = [...p.materials, ...base.materials.filter(m => !have.has(m.id))];
    const haus = out.materials.find(m => m.id === 'haus');
    if (haus && haus.category === 'Bestand') { haus.category = 'Gebäude'; if (haus.name === 'Haus / Gebäude') haus.name = 'Wohnhaus'; }
  } else out.materials = base.materials;
  out.shapes = (p.shapes || []).map(s => {
    const o = { hidden: false, locked: false, opacity: 1, color: null, layers: [], ...s };
    if (!LEVEL_IDS.includes(o.level)) o.level = guessLevel(o, out.materials);
    return o;
  });
  out.constraints = Array.isArray(p.constraints) ? p.constraints : [];
  out.groups = p.groups && typeof p.groups === 'object' ? p.groups : {};
  out.ucs = { ...base.ucs, ...(p.ucs || {}) };
  out.settings.levelHidden = { ...(out.settings.levelHidden || {}) };
  out.settings.levelLocked = { ...(out.settings.levelLocked || {}) };
  if (!LEVEL_IDS.includes(out.settings.activeLevel)) out.settings.activeLevel = 'belaege';
  return out;
}

export const store = {
  project: newProject(),
  selectedId: null,   // Hauptauswahl
  selIds: [],         // alle ausgewählten Formen (Gruppe oder Mehrfachauswahl)
  selCon: null,       // ausgewählte Bemaßung / Bindung
  activeMaterial: 'rasen',
  undoStack: [],
  redoStack: [],
  lastBgSrc: null,
  listeners: {},

  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
  emit(ev, arg) { (this.listeners[ev] || []).forEach(f => f(arg)); },

  snap() {
    const p = this.project;
    return JSON.stringify({ ...p, view: undefined, settings: undefined, background: p.background ? { ...p.background, src: null } : null });
  },
  restore(json) {
    const o = JSON.parse(json);
    o.view = this.project.view;
    o.settings = this.project.settings;
    if (o.background) o.background.src = this.lastBgSrc;
    this.project = o;
    this.selIds = this.selIds.filter(id => this.byId(id));
    if (this.selCon && !(o.constraints || []).some(c => c.id === this.selCon)) this.selCon = null;
    if (!this.byId(this.selectedId)) this.selectedId = this.selIds[0] || null;
    this.hooks.solve?.();
    this.emit('materials');
    this.emit('change');
    this.emit('selection');
  },
  checkpoint() {
    this.undoStack.push(this.snap());
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack.length = 0;
  },
  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snap());
    this.restore(this.undoStack.pop());
    return true;
  },
  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snap());
    this.restore(this.redoStack.pop());
    return true;
  },
  // hooks.solve: Bindungen erfüllen · hooks.validate: liefert Fehlertext bei verletzter Sperre
  hooks: {},
  changed() {
    this.hooks.solve?.();
    const err = this.hooks.validate?.();
    if (err && this.undoStack.length) {
      // Änderung verletzt eine Sperre → zurücknehmen
      this.restore(this.undoStack.pop());
      this.emit('locked', err);
      return;
    }
    this.emit('change');
  },
  /** Auswahl setzen ohne Ereignis; eine gruppierte Form wählt ihre ganze Gruppe */
  setSel(id, only = false) {
    this.selCon = null;
    this.selectedId = id || null;
    this.selIds = !id ? [] : only ? [id] : this.groupIds(id);
  },
  selectCon(id) { this.setSel(null); this.selCon = id; this.emit('selection'); },
  con() { return (this.project.constraints || []).find(c => c.id === this.selCon) || null; },
  select(id) {
    const ids = id ? this.groupIds(id) : [];
    if (!this.selCon && this.selectedId === id && ids.length === this.selIds.length && ids.every(x => this.selIds.includes(x))) return;
    this.setSel(id);
    this.emit('selection');
  },
  /** Nur diese Form wählen, auch wenn sie zu einer Gruppe gehört (Einzelbearbeitung) */
  selectOnly(id) { this.setSel(id, true); this.emit('selection'); },
  /** Strg+Klick: Form (bzw. ihre Gruppe) zur Auswahl hinzufügen oder entfernen */
  toggleSelect(id) {
    this.selCon = null;
    const ids = this.groupIds(id);
    if (ids.every(x => this.selIds.includes(x))) this.selIds = this.selIds.filter(x => !ids.includes(x));
    else this.selIds = [...this.selIds, ...ids.filter(x => !this.selIds.includes(x))];
    this.selectedId = this.selIds.includes(id) ? id : this.selIds[this.selIds.length - 1] || null;
    this.emit('selection');
  },
  groupIds(id) {
    const s = this.byId(id);
    if (!s) return [];
    return s.group ? this.project.shapes.filter(x => x.group === s.group).map(x => x.id) : [id];
  },
  isSel(id) { return this.selIds.includes(id); },
  /** alle ausgewählten Formen */
  selection() { return this.selIds.map(id => this.byId(id)).filter(Boolean); },
  /** genau eine ausgewählte Form (sonst null) – für Einzelbearbeitung */
  selected() { return this.selIds.length === 1 ? this.byId(this.selIds[0]) : null; },
  byId(id) { return id ? this.project.shapes.find(s => s.id === id) || null : null; },
  mat(id) { return this.project.materials.find(m => m.id === id) || null; },

  load(p) {
    this.project = migrate(p);
    this.lastBgSrc = this.project.background?.src || null;
    this.undoStack = []; this.redoStack = [];
    this.setSel(null);
    if (!this.mat(this.activeMaterial)) this.activeMaterial = this.project.materials[0]?.id;
    this.emit('materials');
    this.emit('change');
    this.emit('selection');
    this.emit('loaded');
  },
};
