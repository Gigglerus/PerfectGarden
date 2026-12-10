// Bezugskoordinatensystem (BKS): eigener Ursprung und gedrehte Achsen, z. B. entlang der Hauswand.
// Gespeichert in project.ucs = { on, x, y, a, grid } – x/y = Ursprung in Weltkoordinaten (y nach unten),
// a = Winkel der X-Achse in Grad (gegen den Uhrzeigersinn, wie im Plan angezeigt).
import { store } from './state.js';

export const UCS_DEFAULT = { on: false, x: 0, y: 0, a: 0, grid: true };

export const ucs = () => store.project.ucs || UCS_DEFAULT;
/** BKS aktiv (eingeschaltet) */
export const ucsOn = () => !!ucs().on;
/** Ursprung und Winkel, die gerade gelten (Weltsystem, wenn das BKS aus ist) */
const cur = () => (ucsOn() ? ucs() : UCS_DEFAULT);

export const ucsAngle = () => +cur().a || 0;
const rad = () => (ucsAngle() * Math.PI) / 180;

/** Richtung der X- bzw. Y-Achse in Weltkoordinaten */
export function axes() {
  const r = rad(), c = Math.cos(r), s = Math.sin(r);
  return { ux: { x: c, y: -s }, uy: { x: -s, y: -c } };
}

/** Weltpunkt → BKS-Koordinaten (Y nach oben) */
export function toUcs(p) {
  const u = cur(), r = rad(), c = Math.cos(r), s = Math.sin(r);
  const dx = p.x - u.x, dy = -(p.y - u.y);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** BKS-Koordinaten → Weltpunkt */
export function fromUcs(q) {
  const u = cur(), r = rad(), c = Math.cos(r), s = Math.sin(r);
  return { x: u.x + q.x * c - q.y * s, y: u.y - (q.x * s + q.y * c) };
}

/** Vektor im BKS (dx nach rechts, dy nach oben) → Weltvektor */
export function vecFromUcs(dx, dy) {
  const r = rad(), c = Math.cos(r), s = Math.sin(r);
  return { x: dx * c - dy * s, y: -(dx * s + dy * c) };
}

export const origin = () => ({ x: cur().x, y: cur().y });

/** Winkel einer Strecke relativ zur BKS-X-Achse (0…360°) */
export function relAngle(deg) {
  const d = ((deg - ucsAngle()) % 360 + 360) % 360;
  return d > 359.95 ? 0 : d;
}

/** Gespeicherte Lage (auch wenn das BKS ausgeblendet ist) – für Bindungen an den Achsen */
export function rawFrame() {
  const u = ucs(), r = ((+u.a || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return { o: { x: +u.x || 0, y: +u.y || 0 }, ux: { x: c, y: -s }, uy: { x: -s, y: -c } };
}
