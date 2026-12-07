// Candy artwork: a glossy solid-color disc with the 道 stamp. Drawn as inline SVG that reuses
// one shared <defs> block (gradients + the stamp outline) so ten candies cost almost nothing.

import { DAO_PATH } from './dao-path.js';
import { COLORS, COLOR_LABELS } from '../core/config.js';

const NS = 'http://www.w3.org/2000/svg';

// highlight / body / rim, plus the ink used for the stamp
const PALETTE = {
  blue: { hi: '#79abff', base: '#2d6be0', rim: '#16398a', ink: '#eef4ff' },
  orange: { hi: '#ffc77a', base: '#f28c1c', rim: '#a8510a', ink: '#fff6e8' },
  green: { hi: '#8be69a', base: '#2fa84f', rim: '#14642b', ink: '#effff2' },
  yellow: { hi: '#fff3a0', base: '#f5d02a', rim: '#a98300', ink: '#5a4200' },
  red: { hi: '#ff918c', base: '#d8302f', rim: '#85110f', ink: '#fff0ef' },
  brown: { hi: '#c39671', base: '#7b4b2a', rim: '#44250f', ink: '#ffeede' },
};

export const COLOR_HEX = Object.fromEntries(COLORS.map((c) => [c, PALETTE[c].base]));

// Small shapes that identify a color without relying on hue (optional "Shape marks" setting).
const MARKS = {
  blue: '<polygon points="10,2 18,17 2,17"/>', // triangle
  orange: '<rect x="3" y="3" width="14" height="14" rx="1"/>', // square
  green: '<path d="M8 2h4v6h6v4h-6v6H8v-6H2V8h6z"/>', // plus
  yellow: '<polygon points="10,1 12.6,7.4 19.5,7.8 14.2,12.2 15.9,19 10,15.3 4.1,19 5.8,12.2 0.5,7.8 7.4,7.4"/>', // star
  red: '<polygon points="10,1 19,10 10,19 1,10"/>', // diamond
  brown: '<polygon points="6,2 14,2 19,10 14,18 6,18 1,10"/>', // hexagon
};

let installed = false;

/** Insert the shared SVG definitions once per page. */
export function installCandyDefs() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const grads = COLORS.map((c) => {
    const p = PALETTE[c];
    return `<radialGradient id="ru-g-${c}" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="${p.hi}"/><stop offset="0.45" stop-color="${p.base}"/><stop offset="1" stop-color="${p.rim}"/>
    </radialGradient>`;
  }).join('');
  const marks = COLORS.map((c) => `<symbol id="ru-mark-${c}" viewBox="0 0 20 20">${MARKS[c]}</symbol>`).join('');
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML = `<defs>${grads}<symbol id="ru-dao" viewBox="0 0 100 100"><path d="${DAO_PATH}"/></symbol>${marks}</defs>`;
  document.body.prepend(svg);
}

/** Markup for one candy disc (an <svg> string). */
export function candySvg(color, { marks = false } = {}) {
  const p = PALETTE[color];
  const mark = marks
    ? `<g transform="translate(40.5 66.5) scale(.9)"><use href="#ru-mark-${color}" width="20" height="20" fill="${p.ink}" stroke="${p.rim}" stroke-width="1.6" paint-order="stroke" style="paint-order:stroke"/></g>`
    : '';
  const stampY = marks ? 10 : 24;
  const stampScale = marks ? 0.5 : 0.52;
  const stampX = marks ? 25 : 24;
  return `<svg viewBox="0 0 100 100" class="candy-svg" aria-hidden="true" focusable="false">
    <circle cx="50" cy="50" r="47" fill="url(#ru-g-${color})" stroke="${p.rim}" stroke-width="2.5"/>
    <circle cx="50" cy="50" r="39" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1.4"/>
    <use href="#ru-dao" transform="translate(${stampX + 1.4} ${stampY + 1.4}) scale(${stampScale})" width="100" height="100" fill="rgba(0,0,0,.28)"/>
    <use href="#ru-dao" transform="translate(${stampX} ${stampY}) scale(${stampScale})" width="100" height="100" fill="${p.ink}" fill-opacity=".92"/>
    ${mark}
    <ellipse cx="34" cy="25" rx="17" ry="8" fill="#fff" opacity=".34" transform="rotate(-28 34 25)"/>
  </svg>`;
}

/** A candy element. Size comes from the --candy CSS variable unless `size` (px) is given. `label` adds the color name beside it. */
export function candyEl(color, { marks = false, size, label = false } = {}) {
  const el = document.createElement('div');
  el.className = 'candy';
  el.dataset.color = color;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${COLOR_LABELS[color]} candy`);
  if (size) {
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
  }
  el.innerHTML = candySvg(color, { marks });
  if (label) {
    const tag = document.createElement('span');
    tag.className = 'candy-label';
    tag.setAttribute('aria-hidden', 'true'); // the candy itself already has an aria-label
    tag.textContent = COLOR_LABELS[color];
    el.append(tag);
  }
  return el;
}

/** Thick red X shown on a wrong tap. */
export function wrongXEl() {
  const el = document.createElement('div');
  el.className = 'wrong-x';
  el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M18 18 L82 82 M82 18 L18 82" stroke="#fff" stroke-width="22" stroke-linecap="round" fill="none"/>
    <path d="M18 18 L82 82 M82 18 L18 82" stroke="#e11d1d" stroke-width="14" stroke-linecap="round" fill="none"/>
  </svg>`;
  return el;
}
