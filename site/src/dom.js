// A few lines that stand in for a framework.

/** Makes an element: h('button', { class: 'btn', onclick: fn }, 'Text', child). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  // Text always goes in as text, never as HTML, so an answer can't run code.
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';

/** An SVG drawing from this file's own markup, hidden from screen readers. */
function drawing(viewBox, className, markup) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of markup) {
    const part = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) part.setAttribute(k, v);
    svg.append(part);
  }
  return svg;
}

/** The bot. `mood` is 'calm', 'sly' (it fooled everybody) or 'caught'. */
export function botFace(mood = 'calm') {
  const mouth = {
    calm: ['path', { d: 'M24 45h16', class: 'line' }],
    sly: ['path', { d: 'M22 43c5 6 15 6 20 0', class: 'line' }],
    caught: ['path', { d: 'M22 47c3-5 6 1 10-2s7 3 10-1', class: 'line' }],
  }[mood];
  return drawing('0 0 64 64', `bot bot-${mood}`, [
    ['path', { d: 'M32 14V8', class: 'line' }],
    ['circle', { cx: 32, cy: 6, r: 4, class: 'lamp' }],
    ['rect', { x: 2, y: 28, width: 8, height: 14, rx: 3, class: 'ear' }],
    ['rect', { x: 54, y: 28, width: 8, height: 14, rx: 3, class: 'ear' }],
    ['rect', { x: 8, y: 14, width: 48, height: 42, rx: 12, class: 'head' }],
    ['circle', { cx: 23, cy: 30, r: 6, class: 'eye' }],
    ['circle', { cx: 41, cy: 30, r: 6, class: 'eye' }],
    ['circle', { cx: mood === 'sly' ? 25 : 23, cy: 30, r: 2.5, class: 'pupil' }],
    ['circle', { cx: mood === 'sly' ? 43 : 41, cy: 30, r: 2.5, class: 'pupil' }],
    mouth,
  ]);
}

const ICONS = {
  close: 'M6 6l12 12M18 6L6 18',
  help: 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.5',
  back: 'M15 5l-7 7 7 7',
};
export const icon = (name) => drawing('0 0 24 24', 'icon', [['path', { d: ICONS[name] }]]);

/** "Ann", "Ann and Ben", "Ann, Ben and Cy". */
export function joinNames(names) {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
