import {
  LAYOUTS, PLANE_PATH, flightStatus, boardTitle, dubaiClock, dubaiDate, DEPARTURE,
} from './content.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------ Dubai dates */

// After the last day in Dubai, what says "I'm in Dubai" comes off the page.
if (dubaiDate() > DEPARTURE) {
  document.querySelectorAll('[data-dubai]').forEach((el) => el.remove());
}

/* ------------------------------------------------------------ departure board */

// Two boards say the same thing. The WebGL one (board.js, flaps.js, three.min.js)
// is for wide screens with a mouse. Everyone else gets the flat HTML one, and
// none of those three files is requested. The inline script in <head> makes the
// same choice before first paint and marks it with `flat` on <html>, so the CSS
// can reserve the right space. Keep its query in step with FLAT_QUERY.
const FLAT_QUERY = '(max-width: 719.98px), (pointer: coarse), (prefers-reduced-motion: reduce)';
const wantsFlat = () => matchMedia(FLAT_QUERY).matches || navigator.connection?.saveData === true;

const root = document.documentElement;
const host = document.querySelector('[data-board]');
const caption = document.querySelector('[data-board-caption]');
const SVG_NS = 'http://www.w3.org/2000/svg';
let flatTimer = 0;

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function icon(viewBox, d, turn = 0) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  if (turn) path.setAttribute('transform', `rotate(${turn} 50 50)`);
  svg.append(path);
  return svg;
}

// The stylesheet decides which layout fits (--layout on .board), because it
// has to reserve the board's height before this script runs.
const flatLayout = () => getComputedStyle(host).getPropertyValue('--layout').trim() || 'wide';

// The flat board: the same housing, cards, remarks flap and Dubai clock as the
// WebGL board, in plain HTML. It is decoration, like the canvas: the <h1> above
// it carries the name for screen readers.
function flatBoard() {
  const key = flatLayout();
  const L = LAYOUTS[key];
  const status = flightStatus();
  const statusFrom = L.cols - L.status.span;

  const board = el('div', 'flat-board');
  board.setAttribute('aria-hidden', 'true');
  board.dataset.layout = key;
  board.style.setProperty('--cols', L.cols);
  board.style.setProperty('--rows', L.lines.length);

  const title = el('span', 'flat-board__title');
  title.append(icon('0 0 100 100', PLANE_PATH, status === 'LANDED' ? 135 : 45), boardTitle(status));
  const clock = el('span', 'flat-board__clock');
  clock.append(el('span', 'flat-board__city', 'Dubai'));
  for (const digit of dubaiClock()) clock.append(el('span', 'flat-board__digit', digit));
  const head = el('div', 'flat-board__head');
  head.append(title, clock);

  const cards = el('div', 'flat-board__cards');
  L.lines.forEach((line, r) => {
    for (let c = 0; c < L.cols; c++) {
      if (r === L.status.row && c === statusFrom) {
        const remark = el('span', 'flat-board__status', status);
        remark.style.gridColumn = `span ${L.status.span}`;
        cards.append(remark);
      }
      if (r === L.status.row && c >= statusFrom) continue;
      const ch = line[c] ?? ' ';
      const card = el('span', 'flat-board__card', ch === '>' ? '' : ch.trim());
      if (ch === '>') card.append(icon('0 0 24 24', 'M1 12h17.5M11.5 3l9 9-9 9'));
      cards.append(card);
    }
  });

  board.append(head, cards);
  host.replaceChildren(board);
  host.style.aspectRatio = ''; // the WebGL board sets its own; the stylesheet has this one
  host.classList.remove('is-ready');
  root.classList.add('flat');
  if (caption) caption.hidden = true;

  // redraw on the minute, for the clock and for the day the status changes
  clearTimeout(flatTimer);
  flatTimer = setTimeout(flatBoard, 60000 - (Date.now() % 60000) + 50);
}

function wireSound(board) {
  if (!caption || reducedMotion) return;
  caption.hidden = false;
  const button = caption.querySelector('[data-sound]');
  const label = button.querySelector('[data-sound-label]');
  button.addEventListener('click', () => {
    const wanted = button.getAttribute('aria-pressed') !== 'true';
    const on = board.setSound(wanted) === true;
    button.setAttribute('aria-pressed', String(on));
    label.textContent = on ? 'Sound on' : 'Sound off';
  });
}

let webglFailed = false;

function webglBoard() {
  const fallBack = () => {
    webglFailed = true;
    flatBoard();
  };
  clearTimeout(flatTimer);
  host.replaceChildren();
  root.classList.remove('flat');
  // three.min.js is the big file: ask for it alongside board.js, not after it
  import('../vendor/three.min.js').catch(() => {});
  import('./board.js')
    .then(({ mountBoard }) => mountBoard(host, { reducedMotion, onLost: fallBack }))
    .then((board) => (board ? wireSound(board) : fallBack()))
    .catch((error) => {
      console.warn('Departure board: using the plain HTML version.', error);
      fallBack();
    });
}

if (host) {
  if (root.classList.contains('flat') || wantsFlat()) {
    flatBoard();
  } else {
    // after first paint, so the board never holds up the text
    requestAnimationFrame(() => setTimeout(webglBoard));
  }

  // The WebGL board looks after its own resizing. The flat one changes layout
  // when a phone is turned, and gives way when a desktop window is made wide.
  addEventListener('resize', () => {
    if (!root.classList.contains('flat')) return;
    if (!wantsFlat() && !webglFailed) webglBoard();
    else if (host.firstElementChild?.dataset.layout !== flatLayout()) flatBoard();
  });
}

/* ------------------------------------------------------------ search race */

// Runs both lanes in real time: 14 s straight to Sabre against 1.5 s from Redis.
const race = document.querySelector('[data-race]');
if (race) {
  const run = race.querySelector('[data-race-run]');
  const lanes = [...race.querySelectorAll('[data-lane]')].map((el) => ({
    el,
    secs: Number(el.dataset.lane),
    fill: el.querySelector('.lane__fill'),
    time: el.querySelector('.lane__time'),
  }));
  const total = Math.max(...lanes.map((l) => l.secs));
  let raf = 0;

  run.addEventListener('click', () => {
    cancelAnimationFrame(raf);
    const start = performance.now();
    race.classList.add('is-running');
    run.textContent = 'Restart';
    lanes.forEach((l) => l.el.classList.remove('is-done'));

    const step = (now) => {
      const t = Math.min((now - start) / 1000, total);
      for (const l of lanes) {
        const lt = Math.min(t, l.secs);
        l.fill.style.width = `${(lt / total) * 100}%`;
        l.time.textContent = `${lt.toFixed(1)} s`;
        if (t >= l.secs) l.el.classList.add('is-done');
      }
      if (t < total) {
        raf = requestAnimationFrame(step);
      } else {
        race.classList.remove('is-running');
        run.textContent = 'Run it again';
      }
    };
    raf = requestAnimationFrame(step);
  });
}

/* ------------------------------------------------------------ copy email */

const copyStatus = document.querySelector('[data-copy-status]');
document.querySelectorAll('[data-copy]').forEach((button) => {
  const label = button.textContent;
  let timer = 0;
  button.addEventListener('click', async () => {
    let message = 'Copied';
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
    } catch {
      message = 'Copy failed';
    }
    button.textContent = message;
    if (copyStatus) copyStatus.textContent = message === 'Copied' ? 'Email address copied' : message;
    clearTimeout(timer);
    timer = setTimeout(() => {
      button.textContent = label;
    }, 1800);
  });
});
