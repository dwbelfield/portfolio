/* Page controls for the walkthrough: loading bar, thumb stick, mini plan, room jumps, day and evening. The 3D itself is in walk.js. */
import { start } from './walk.js';
const $ = i => document.getElementById(i), H = window.H, touch = matchMedia('(hover: none)').matches;
/* rooms worth a chip, in walking order: [id, label] */
const CHIPS = [['gate', 'Front gate'], ['entry', 'Entry'], ['living', 'Gathering room'], ['kitchen', 'Kitchen'], ['dining', 'Dining'], ['oroom', 'Outdoor room'], ['pool', 'Pool'], ['fire', 'Fire lounge'], ['gym', 'Gym'], ['lounge', 'Game lounge'], ['sit', 'Parents’ sitting room'], ['mbed', 'In-law room 1'], ['sbed', 'In-law room 2'], ['gallery', 'Gallery'], ['pbed', 'Main bedroom'], ['pbath', 'Soaking bath'], ['his', 'His closet'], ['hers', 'Her closet'], ['study', 'Study'], ['movie', 'Movie room'], ['play', 'Playroom'], ['k1', 'Kid’s room 1'], ['k2', 'Kid’s room 2'], ['k3', 'Kid’s room 3'], ['garage', 'Garage']];
const SHORT = { mbed: 'In-law room 1', sbed: 'In-law room 2', sit: 'Parents’ sitting room', lounge: 'Game lounge', garage: 'Garage', storm: 'Storm room', living: 'Gathering room', pbed: 'Main bedroom', k1: 'Kid’s room 1', k2: 'Kid’s room 2', k3: 'Kid’s room 3', movie: 'Movie room', arm: 'Armory' };
/* the best spot to arrive at in the main rooms: x, y (feet), then the point to look at */
const VIEWS = { entry: [44.6, 0, 43, 24], living: [44.6, 31.2, 29, 40.5], kitchen: [57.4, 42.4, 74, 52], dining: [58.4, 53.6, 71, 64], pbed: [21.4, 57, 4, 64.5], lounge: [21.6, 58.6, 8, 63.5], sit: [21.6, 29.6, 8, 21], mbed: [11.8, 14, 2, 6.5], sbed: [11.4, 33.6, 2.5, 41], study: [12, 17.6, 4, 3], play: [66.2, 16, 77, 25], movie: [66.5, 2.4, 74.7, 7.9], arm: [13.4, 35, 19, 33.4], pantry: [65.6, 40, 72, 35.4], mud: [48.1, 30.3, 55, 33.6], garage: [57.9, 32.4, 72, 8], batha: [61, 5, 57, 2.6], bathb: [61.4, 65.4, 57, 67.6], gallery: [50, 31, 28, 38], k1: [66, 30.4, 78, 40], k2: [66, 44.4, 78, 54], k3: [66, 66.5, 78, 58], pbath: [9.6, 52.4, 2, 44] };
let W = null, mapLev = 'ground', here = '';
const seg = (box, list, cur, fn) => { box.innerHTML = list.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join(''); box.onclick = e => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }; };

/* ---------- plans: a small one that follows you, a large one to tap */
const Y = y => 70 - y, rooms = l => H.levels[l].rooms;
const spots = { ground: [['oroom', 'Outdoor room', [25, 47, 55, 71]], ['terrace', 'Terrace', [18, 72, 55, 79]], ['pool', 'Pool', [36, 80, 72, 96]], ['fire', 'Fire lounge', [19, 80, 34.5, 94]], ['gym', 'Gym', [-1, 91, 17, 112]], ['entry', 'Entry court', [25, 4, 55, 23]]], upper: [] };
const outline = l => rooms(l).flatMap(r => r.r.map(q => `<rect x="${q[0]}" y="${Y(q[3])}" width="${q[2] - q[0]}" height="${q[3] - q[1]}" fill="${r.void ? 'none' : '#e9eef0'}" stroke="#8b98a6" stroke-width=".7"/>`)).join('');
const mini = { ground: '', upper: '' }; let miniLev = '';
function drawMini(p) {
  const l = p.level === 'upper' ? 'upper' : 'ground';
  if (miniLev !== l) { miniLev = l; mini[l] ||= outline(l); $('mini').innerHTML = `<svg viewBox="-14 -46 98 120" aria-hidden="true"><g>${l === 'ground' ? '<rect x="36" y="-26" width="36" height="15" fill="#9fd3d8"/><rect x="-1" y="-42" width="18" height="32" fill="#e9eef0" stroke="#8b98a6" stroke-width=".7"/><rect x="25" y="-1" width="30" height="24" fill="#f1e6d3"/>' : ''}${mini[l]}</g><path id="me" d="M0-7L4.6 5L0 2.4L-4.6 5Z" fill="#c9431a" stroke="#fff" stroke-width="1"/></svg>`; }
  $('me').setAttribute('transform', `translate(${Math.max(-10, Math.min(80, p.x)).toFixed(1)} ${Math.max(-40, Math.min(70, Y(p.y))).toFixed(1)}) rotate(${(-p.yaw * 180 / Math.PI).toFixed(0)})`);
}
function drawMap() {
  seg($('maplev'), [['ground', 'Ground + yard'], ['upper', 'Upper']], mapLev, v => { mapLev = v; drawMap(); });
  const S = 10, box = (id, q, label, on) => {
    const w = (q[2] - q[0]) * S, h = (q[3] - q[1]) * S, words = (label || '').split(' ').filter(Boolean), long = Math.max(1, ...words.map(t => t.length)); let fs = Math.min(27, (w - 8) / (long * .6)), ln = [];
    for (; fs >= 15; fs -= 1) { ln = ['']; for (const t of words) { if ((ln.at(-1) + ' ' + t).trim().length * fs * .58 > w - 6 && ln.at(-1)) ln.push(t); else ln[ln.length - 1] = (ln.at(-1) + ' ' + t).trim(); } if (ln.length * fs * 1.1 < h - 4) break; }
    return `<rect class="rm" data-r="${id}" x="${q[0] * S}" y="${Y(q[3]) * S}" width="${w}" height="${h}" fill="${on ? '#e3a008' : '#ffffff1c'}" stroke="#ffffffb0" stroke-width="2"/>` + (fs >= 15 && words.length ? ln.map((t, i) => `<text x="${(q[0] + q[2]) / 2 * S}" y="${Y(q[3]) * S + h / 2 + (i - (ln.length - 1) / 2) * fs * 1.1 + fs * .35}" font-size="${fs.toFixed(1)}" font-weight="700">${t}</text>`).join('') : '');
  };
  const o = spots[mapLev].map(s => box(s[0], s[2], s[1], here === s[0])); for (const r of rooms(mapLev)) if (!r.void) { const big = r.r.slice().sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0]; for (const q of r.r) o.push(box(r.id, q, q === big ? SHORT[r.id] || r.s || r.n : '', here === r.id)); }
  $('mapsvg').innerHTML = `<svg viewBox="-20 ${mapLev === 'ground' ? -440 : -10} 840 ${mapLev === 'ground' ? 1160 : 720}" role="img" aria-label="Plan. Tap a room to go there">${o.join('')}</svg>`;
}
$('mapsvg').onclick = e => { const r = e.target.closest('.rm'); if (r) { $('map').close(); go(r.dataset.r); } };
$('mini').onclick = () => { mapLev = miniLev || 'ground'; drawMap(); $('map').showModal(); };
$('mapx').onclick = () => $('map').close(); $('map').onclick = e => { if (e.target === $('map')) $('map').close(); };

/* ---------- going places */
function chips() { $('chips').innerHTML = CHIPS.filter(c => !W || W.rooms.some(r => r.id === c[0])).map(([id, t]) => `<button data-r="${id}" aria-pressed="${id === here}">${t}</button>`).join(''); }
const go = id => { if (W && id) { const has = W.rooms.some(r => r.id === id); const v = VIEWS[id]; W.goTo(v ? { x: v[0], y: v[1], z: H.levels.upper.rooms.some(r => r.id === id) ? 11 : id === 'entry' ? -.4 : 0, yaw: Math.atan2(v[0] - v[2], v[3] - v[1]) } : has ? id : ({ ustair: 'gallery', stair: 'living' })[id] || 'living'); } };
window.walkTo = go; $('chips').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.r); };
function entered(name, id) {
  here = id; $('where').textContent = name || ''; for (const b of $('chips').children) { const on = b.dataset.r === id; if ((b.getAttribute('aria-pressed') === 'true') !== on) b.setAttribute('aria-pressed', on); if (on) $('chips').scrollTo({ left: b.offsetLeft - $('chips').clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); }
}
$('tod').onclick = e => { const b = e.target.closest('button'); if (!b) return; for (const x of $('tod').children) x.setAttribute('aria-pressed', x === b); W?.setMode(b.dataset.v); };
$('exp').onclick = () => { const f = $('stage').classList.toggle('full'); $('exp').textContent = f ? 'Close' : 'Full view'; $('exp').setAttribute('aria-pressed', f); document.body.style.overflow = f ? 'hidden' : ''; if (parent !== window) parent.postMessage({ house: 'full', on: f }, location.origin); };
addEventListener('keydown', e => { if (e.key === 'Escape' && $('stage').classList.contains('full')) $('exp').click(); });

/* ---------- thumb stick */
{ const s = $('stick'), k = s.firstElementChild; let id = null;
  const put = e => { const b = s.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } k.style.transform = `translate(${x * R * .62}px,${y * R * .62}px)`; W?.setStick(x, -y); calm(); };
  const end = e => { if (e.pointerId !== id) return; id = null; k.style.transform = ''; W?.setStick(0, 0); };
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); put(e); e.preventDefault(); }); s.addEventListener('pointermove', e => e.pointerId === id && put(e)); s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end); }

const hint = $('hint'); hint.textContent = touch ? 'Drag to look. Tap the floor to walk there, or use the stick.' : 'Drag to look. Click the floor to walk there, or use the WASD keys.';
let calmT = 0; const calm = () => { if (!calmT) calmT = setTimeout(() => hint.classList.add('off'), 2500); }; $('cv').addEventListener('pointerdown', () => { calm(); $('cv').focus({ preventScroll: true }); });

/* ---------- start */
chips();
try {
  W = await start({ canvas: $('cv'), start: 'gate', onRoom: entered, onProgress: (f, what) => { $('pbar').style.setProperty('--p', Math.round(f * 100) + '%'); $('ptext').textContent = `${Math.round(f * 100)}% loaded`; } });
  $('load').classList.add('off'); setTimeout(() => $('load').remove(), 800); chips(); window.walker = W;
  const tick = () => { const p = W.position(); if (p) drawMini(p); }; setInterval(tick, 120); tick();
  new IntersectionObserver(e => W.setActive(e[0].isIntersecting), { threshold: .05 }).observe($('stage')); document.addEventListener('visibilitychange', () => W.setActive(!document.hidden));
} catch (e) { console.error(e); $('ptext').textContent = 'The 3D walkthrough could not start in this browser. The plans below still work.'; $('load').querySelector('b').textContent = 'No 3D here'; $('pbar').remove(); }
