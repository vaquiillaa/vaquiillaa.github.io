import { undertow } from './undertow.js';
import { startWall } from './wall.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const gsap = window.gsap, force = new URLSearchParams(location.search).get('motion') === 'on';
const calm = !force && matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches, narrow = matchMedia('(max-width: 900px)');
const desk = $('#desk'), dock = $('#dock'), pill = $('#pill'), toast = $('#toast'), wins = $$('.win');
const wall = startWall($('#wall'), calm);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = s => calm ? 0 : s;
let layer = $('#layer');
let running = null; // { close(), key(e), wheel(e) } of the app on screen
let opener = null;

const say = text => { $('span', pill).textContent = text; };

/* ---------- the desktop itself ---------- */
let top = 1;
const raise = w => { w.style.zIndex = ++top; };
for (const w of wins) {
  w.at = { x: 0, y: 0 };
  w.addEventListener('pointerdown', e => {
    if (running || narrow.matches || e.button) return;
    raise(w);
    if (e.target.closest('#note')) return;
    e.preventDefault(); w.setPointerCapture(e.pointerId); w.classList.add('held');
    const x0 = e.clientX - w.at.x, y0 = e.clientY - w.at.y;
    const move = m => {
      w.at.x = Math.max(60 - w.offsetLeft - w.offsetWidth, Math.min(innerWidth - 60 - w.offsetLeft, m.clientX - x0));
      w.at.y = Math.max(-w.offsetTop, Math.min(desk.offsetHeight - 60 - w.offsetTop, m.clientY - y0));
      gsap.set(w, w.at);
    };
    const up = () => { w.classList.remove('held'); w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); };
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
  });
}
narrow.addEventListener('change', () => { for (const w of wins) { w.at = { x: 0, y: 0 }; gsap.set(w, { clearProps: 'transform' }); } });
if (!calm) gsap.from(wins, { y: 46, scale: .96, duration: .9, stagger: .09, ease: 'expo.out', clearProps: 'transform' });

/* ---------- what Afterglow remembers: a copy of the desktop each time it changes ---------- */
const tape = [];
let seen = '';
function remember() {
  if (running || document.hidden) return;
  const html = desk.innerHTML;
  if (html === seen) return;
  seen = html;
  const copy = desk.cloneNode(true);
  copy.inert = true;
  $('#note', copy).removeAttribute('contenteditable');
  tape.push({ t: Date.now(), copy, text: desk.innerText.toLowerCase() });
  if (tape.length > 60) tape.splice(1, 1);
}
setTimeout(() => { remember(); setInterval(remember, 700); }, calm ? 0 : 1300);
(async () => {
  await sleep(3200); toast.hidden = false;
  if (!calm) gsap.from(toast, { x: 60, autoAlpha: 0, duration: .5, ease: 'expo.out', clearProps: 'all' });
  await sleep(7000);
  if (!calm) await gsap.to(toast, { x: 40, autoAlpha: 0, duration: .3, ease: 'power2.in' });
  toast.hidden = true; gsap.set(toast, { clearProps: 'all' });
})();

/* ---------- words on the page, with their real position and type ---------- */
function wordsIn(root, seenOnly) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange(), out = [];
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement;
    if (!n.data.trim() || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (el.closest('#pill, .skip')) continue;
    const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), row = el.closest('tr'), cell = el.closest('td,th');
    for (const m of n.data.matchAll(/\S+/g)) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const r = range.getClientRects()[0];
      if (!r || r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const cover = seenOnly && over?.closest('.win, #toast');
      if (cover && !cover.contains(el)) continue; // under another window
      const h = Math.min(r.height, size * 1.16, parseFloat(cs.lineHeight) * .97 || 1e3);
      out.push({ text: m[0], x: r.left, y: r.top + (r.height - h) / 2, w: r.width, h, row, cell, font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, gap: cs.letterSpacing });
    }
  }
  return out;
}
const hits = (w, b) => w.x < b.x + b.w && w.x + w.w > b.x && w.y < b.y + b.h && w.y + w.h > b.y;
/** Reading order, a tab between table cells. Returns the text and, for a column of numbers, its sum. */
function toText(words) {
  const lines = [];
  for (const w of [...words].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const mid = w.y + w.h / 2, line = lines.find(l => (w.row && l.row === w.row) || (l.row === w.row && Math.abs(l.mid - mid) < Math.max(l.h, w.h) * .4));
    if (line) line.words.push(w); else lines.push({ mid, h: w.h, row: w.row, words: [w] });
  }
  const text = lines.map(l => l.words.sort((a, b) => a.x - b.x).map((w, i, a) => (i ? (w.cell !== a[i - 1].cell ? '\t' : ' ') : '') + w.text).join('')).join('\n');
  const nums = words.filter(w => w.cell?.tagName === 'TD' && /^\d+(\.\d+)?$/.test(w.text)).map(w => +w.text);
  return { text, sum: nums.length > 1 && nums.length === words.length ? Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100 : null };
}
async function copy(words) {
  if (!words.length) return;
  const { text, sum } = toText(words), short = text.replace(/\s+/g, ' ');
  let done = true;
  try { await navigator.clipboard.writeText(text); } catch { done = false; }
  say(`${done ? 'Copied' : 'Picked'} \u201c${short.length > 46 ? short.slice(0, 45) + '\u2026' : short}\u201d${sum === null ? '' : `, sum ${sum}`}`);
}
/** Lets the pointer draw a box over the layer. */
function boxes(on, onBox, onEnd) {
  on.addEventListener('pointerdown', e => {
    if (e.button) return;
    const x0 = e.clientX, y0 = e.clientY, el = Object.assign(document.createElement('div'), { className: 'box' });
    layer.append(el);
    let b = { x: x0, y: y0, w: 1, h: 1 };
    const move = m => {
      b = { x: Math.min(x0, m.clientX), y: Math.min(y0, m.clientY), w: Math.abs(m.clientX - x0) + 1, h: Math.abs(m.clientY - y0) + 1 };
      Object.assign(el.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); onBox(b);
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.remove(); onEnd(b); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    move(e);
  });
}

/* ---------- Loft: the windows lift off ---------- */
async function loft() {
  await toTop();
  const W = innerWidth, H = innerHeight, n = wins.length, cols = W > 900 ? n : 2, rows = n / cols;
  let query = '', left = false;
  document.body.classList.add('lofting');
  say(touch ? 'Tap a window to bring it back.' : 'Type to find a window. Click one to bring it back.');
  const order = [...wins].sort((a, b) => a.offsetLeft + a.at.x - b.offsetLeft - b.at.x);
  const spots = order.map((w, i) => {
    const c = i % cols, r = Math.floor(i / cols), k = c - (cols - 1) / 2;
    const scale = Math.min(W * (cols > 2 ? .92 : .86) / cols / w.offsetWidth, H * .62 / rows / w.offsetHeight, 1.35);
    return { w, scale, turn: -k * (cols > 2 ? 13 : 8), x: W / 2 + k * W * (cols > 2 ? .88 : .9) / cols - w.offsetLeft - w.offsetWidth / 2,
      y: H * (rows > 1 ? .3 + r * .29 : .46 + (c % 2 ? .1 : -.08)) - w.offsetTop - w.offsetHeight / 2, z: Math.abs(k) * 70 };
  });
  for (const [i, s] of spots.entries()) gsap.to(s.w, { x: s.x, y: s.y, z: s.z, scale: s.scale, rotationY: s.turn, duration: T(.75), delay: T(i * .035), ease: 'expo.out', overwrite: true });
  // They hang in the air: a slow bob, and the whole group leans towards the pointer.
  const lean = calm ? null : { x: gsap.quickTo(desk, 'rotationY', { duration: .8, ease: 'power3' }), y: gsap.quickTo(desk, 'rotationX', { duration: .8, ease: 'power3' }) };
  const float = calm ? [] : spots.map((s, i) => gsap.to(s.w, { y: s.y + 10, duration: 2.2 + i * .3, delay: .85, ease: 'sine.inOut', yoyo: true, repeat: -1, overwrite: false }));
  const match = w => !query || (w.dataset.title + ' ' + w.textContent).toLowerCase().includes(query);
  const stop = new AbortController(), opt = { signal: stop.signal };
  if (lean) addEventListener('pointermove', e => { lean.x((e.clientX / W - .5) * 7); lean.y((.5 - e.clientY / H) * 5); }, opt);
  const land = async w => {
    if (left) return; left = true;
    stop.abort(); float.forEach(f => f.kill());
    if (w) raise(w);
    wins.forEach(x => x.classList.remove('dim'));
    document.body.classList.remove('lofting');
    if (lean) gsap.to(desk, { rotationX: 0, rotationY: 0, duration: .5, ease: 'power3.out', overwrite: true });
    await gsap.to(wins, { x: (i, el) => el.at.x, y: (i, el) => el.at.y, z: 0, scale: 1, rotationY: 0, duration: T(.5), ease: 'power3.out', overwrite: true });
    gsap.set(desk, { clearProps: 'transform' });
    wins.forEach(x => x.at.x || x.at.y ? gsap.set(x, { clearProps: 'transform', ...x.at }) : gsap.set(x, { clearProps: 'transform' }));
  };
  $('#stage').addEventListener('click', e => finish(e.target.closest('.win')), opt);
  return {
    close: land,
    key(e) {
      if (e.key === 'Enter') { const hit = spots.find(s => match(s.w)); if (hit) finish(hit.w); return; }
      if (e.key === 'Backspace') query = query.slice(0, -1); else if (e.key.length === 1) query += e.key.toLowerCase(); else return;
      wins.forEach(w => w.classList.toggle('dim', !match(w)));
      const found = spots.filter(s => match(s.w));
      say(!query ? 'Type to find a window. Click one to bring it back.' : found.length ? `\u201c${query}\u201d is in ${found[0].w.dataset.title}. Press Enter to open it.` : `No window has \u201c${query}\u201d.`);
    },
  };
}

/* ---------- Pluck: every word comes loose ---------- */
async function pluck(from) {
  const words = wordsIn(document.body, true);
  const r = from?.getBoundingClientRect(), cx = r ? r.left + r.width / 2 : innerWidth / 2, cy = r ? r.top + r.height / 2 : innerHeight / 2;
  layer.hidden = false; layer.className = 'plucking'; pill.hidden = false;
  say(touch ? 'Drag a finger over some words to copy them.' : 'Drag over some words to copy them.');
  const far = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
  for (const w of words) {
    const el = w.el = document.createElement('span');
    el.className = 'word'; el.textContent = w.text;
    Object.assign(el.style, { left: w.x - 2 + 'px', top: w.y - 1 + 'px', width: w.w + 4 + 'px', height: w.h + 2 + 'px', font: w.font, letterSpacing: w.gap, zIndex: 9999 - Math.round(w.y) });
    layer.append(el);
    const wait = Math.hypot(w.x + w.w / 2 - cx, w.y + w.h / 2 - cy) / far * .75;
    if (!calm) gsap.timeline({ delay: wait })
      .from(el, { opacity: 0, duration: .08 })
      .fromTo(el, { y: 0, rotation: 0, scale: 1 }, { y: -16 - Math.random() * 12, rotation: Math.random() * 14 - 7, scale: 1.12, duration: .22, ease: 'power2.out' }, 0)
      .to(el, { y: 0, rotation: Math.random() * 2.4 - 1.2, scale: 1, duration: .7, ease: 'elastic.out(1, .55)' });
  }
  if (!calm) {
    gsap.from(layer, { opacity: 0, duration: .25 });
    const ring = Object.assign(document.createElement('div'), { className: 'ring' });
    Object.assign(ring.style, { left: cx + 'px', top: cy + 'px' }); layer.append(ring);
    gsap.fromTo(ring, { scale: .1, opacity: 1 }, { scale: far / 100, opacity: 0, duration: .95, ease: 'power1.out', onComplete: () => ring.remove() });
  }
  const inside = b => words.filter(w => hits(w, b));
  boxes(layer, b => { const on = new Set(inside(b)); words.forEach(w => w.el.classList.toggle('on', on.has(w))); }, b => {
    const on = inside(b); copy(on);
    if (!calm) gsap.fromTo(on.map(w => w.el), { y: 0 }, { y: -9, duration: .14, stagger: { amount: .12 }, yoyo: true, repeat: 1, ease: 'power2.out' });
  });
  return { async close() { if (!calm) await gsap.to(layer, { opacity: 0, duration: .22 }); } };
}

/* ---------- Afterglow: walk back through what was on the desktop ---------- */
async function afterglow() {
  remember();
  await toTop();
  layer.hidden = false; layer.className = 'rewinding';
  const back = `url(${wall.picture()})`; wall.rest(true); // it is covered now
  const now = Date.now(), H = innerHeight;
  const cards = [...tape].reverse().map(m => {
    const el = document.createElement('div'), shade = document.createElement('div'), bar = dock.cloneNode(true);
    el.className = 'past'; shade.className = 'shade'; bar.inert = true; el.style.backgroundImage = back;
    el.append(m.copy, bar, shade); return { ...m, el, shade };
  });
  cards.toReversed().forEach(c => layer.append(c.el));
  const age = Object.assign(document.createElement('div'), { className: 'age' }), ticks = Object.assign(document.createElement('div'), { className: 'ticks' });
  const span = Math.max(1, now - cards.at(-1).t);
  for (const c of cards) { c.tick = document.createElement('i'); c.tick.style.left = 100 - (now - c.t) / span * 100 + '%'; ticks.append(c.tick); }
  layer.append(age, ticks);
  say(touch ? 'Swipe to go back in time. Drag over text to copy it.' : 'Scroll to go back. Type a word to find it. Drag over text to copy it.');
  let goal = 0, pos = 0, open = calm ? 1 : 0, query = '', front = -1;
  const ago = t => { const s = Math.round((now - t) / 1000); return s < 2 ? 'Just now' : s < 60 ? `${s} seconds ago` : s < 120 ? 'A minute ago' : `${Math.floor(s / 60)} minutes ago`; };
  const draw = () => {
    pos += (goal - pos) * (calm ? 1 : .14); open += (1 - open) * .1;
    cards.forEach((c, i) => {
      const d = i - pos, show = d > -1 && d < 7;
      c.el.style.display = show ? '' : 'none';
      if (!show) return;
      const base = 1 - .4 * open, s = d >= 0 ? base * .8 ** (d * open) : base * (1 - d * .7);
      const y = -.5 * (1 - .8 ** Math.max(d, 0)) * H * open;
      c.el.style.transform = `translateY(${y}px) scale(${s})`;
      c.el.style.opacity = d < 0 ? Math.max(0, 1 + d * 1.6) : 1;
      c.shade.style.opacity = d > 0 ? 1 - .78 ** d : 0;
    });
    const f = Math.max(0, Math.min(cards.length - 1, Math.round(goal)));
    if (f !== front) { cards[front]?.tick.classList.remove('at'); cards[front]?.el.classList.remove('front'); front = f; cards[f].tick.classList.add('at'); cards[f].el.classList.add('front'); age.textContent = ago(cards[f].t); }
  };
  gsap.ticker.add(draw); draw();
  const go = n => { goal = Math.max(0, Math.min(cards.length - 1, n)); };
  let spun = 0;
  // On the front picture the pointer selects text; anywhere else (or with a finger moving mostly up or down) it travels.
  layer.addEventListener('pointerdown', e => {
    if (cards[front].el.contains(e.target)) return;
    const y0 = e.clientY, x0 = e.clientX, g = goal;
    const move = m => go(Math.round(g + (m.clientY - y0 - m.clientX + x0) / 60));
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  const texts = () => wordsIn(cards[front].el);
  cards.forEach(c => boxes(c.el, () => {}, b => copy(texts().filter(w => hits(w, b)))));
  return {
    wheel(e) { spun += e.deltaY; if (Math.abs(spun) > 50) { go(goal + Math.sign(spun)); spun = 0; } },
    key(e) {
      if (/^Arrow(Up|Left)$/.test(e.key)) return go(goal + 1);
      if (/^Arrow(Down|Right)$/.test(e.key)) return go(goal - 1);
      if (e.key === 'Backspace') query = query.slice(0, -1); else if (e.key.length === 1) query += e.key.toLowerCase(); else return;
      if (!query) return say('Type a word to find the moment it was on the screen.');
      const i = cards.findIndex(c => c.text.includes(query));
      if (i >= 0) go(i);
      say(i >= 0 ? `\u201c${query}\u201d was there ${ago(cards[i].t).toLowerCase()}.` : `\u201c${query}\u201d was never on this desktop.`);
    },
    async close() { goal = 0; if (!calm) await gsap.to(layer, { opacity: 0, duration: .3 }); gsap.ticker.remove(draw); },
  };
}

/* ---------- Undertow ---------- */
async function hole(from) {
  say('Bending the light\u2026');
  const r = from?.getBoundingClientRect();
  const show = await undertow({ layer, wall, calm, at: r ? [r.left + r.width / 2, r.top - 120] : null, onEnd: () => finish() });
  wall.rest(true);
  say(touch ? 'Drag it around. Keep your finger down to feed it.' : 'Move it around. Hold the button down to feed it.');
  const quiet = setTimeout(() => pill.classList.add('quietly'), 5000);
  return { close() { clearTimeout(quiet); return show.close(); } };
}

/* ---------- running one ---------- */
const apps = { loft, pluck, afterglow, undertow: hole };
let busy = false;
async function toTop() {
  if (scrollY < 4) return;
  scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' });
  for (let i = 0; i < 90 && scrollY > 2; i++) await sleep(16);
  if (scrollY > 2) scrollTo({ top: 0, behavior: 'instant' });
}
async function run(name, from) {
  if (busy || running) return;
  busy = true; opener = from; if (name !== 'pluck') pill.hidden = false; document.body.classList.add('busy');
  document.activeElement?.blur();
  running = { close() {} }; // a closed door while it opens
  try { running = await apps[name](from); $('button', pill).focus({ preventScroll: true }); }
  catch (e) { console.error(e); running = null; tidy(); pill.hidden = false; say('This effect needs a newer browser.'); setTimeout(() => { if (!running) pill.hidden = true; }, 3500); }
  busy = false;
}
function tidy() {
  const clean = layer.cloneNode(false); // a new layer drops every listener the app put on it
  pill.classList.remove('quietly'); wall.rest(false);
  clean.hidden = true; clean.className = ''; clean.removeAttribute('style'); layer.replaceWith(clean); layer = clean; pill.hidden = true; document.body.classList.remove('busy');
}
async function finish(arg) {
  if (!running || busy) return;
  busy = true;
  await running.close(arg);
  running = null; tidy(); busy = false;
  opener?.focus({ preventScroll: true });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (b && !running) { e.stopPropagation(); run(b.dataset.run, b); } });
$('button', pill).addEventListener('click', () => finish());
addEventListener('keydown', e => {
  if (!running) return;
  if (e.key === 'Escape') return finish();
  if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (running.key || /^(Arrow|Page|Home|End| )/.test(e.key)) { if (running.key || document.activeElement !== $('button', pill)) e.preventDefault(); }
  running.key?.(e);
});
addEventListener('wheel', e => { if (running) { e.preventDefault(); running.wheel?.(e); } }, { passive: false });
addEventListener('resize', () => { if (running && !touch) finish(); });
new IntersectionObserver(([e]) => document.body.classList.toggle('past-stage', !e.isIntersecting)).observe($('#stage'));

/* ---------- scrolling ---------- */
gsap.registerPlugin(window.ScrollTrigger);
if (!calm) {
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    gsap.from('#loft .grow', { scale: .8, y: 40, rotationX: 14, transformPerspective: 1400, ease: 'none', scrollTrigger: { trigger: '#loft .grow', start: 'top bottom', end: 'top 30%', scrub: .6 } });
    gsap.fromTo('#pluck figure img + img', { y: 110 }, { y: -30, ease: 'none', scrollTrigger: { trigger: '#pluck', start: 'top bottom', end: 'bottom top', scrub: .6 } });
    gsap.from('#undertow img', { scale: .84, rotation: -3, ease: 'none', scrollTrigger: { trigger: '#undertow', start: 'top bottom', end: 'top 20%', scrub: .6 } });
    // The three pictures stand one behind the other; scrolling walks through them as the app does.
    const shots = $$('.shots img'), steps = $$('#afterglow li'), depth = d => d >= 0 ? { scale: 1 - d * .13, yPercent: -d * 13, autoAlpha: d > 2 ? 0 : 1 } : { scale: 1.28, yPercent: 14, autoAlpha: 0 };
    shots.forEach((s, i) => gsap.set(s, { zIndex: 3 - i, ...depth(i) }));
    gsap.set(steps, { opacity: i => i ? .62 : 1 });
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.pin', start: 'top top', end: '+=1700', pin: true, scrub: .5 } });
    for (let k = 1; k < 3; k++) {
      shots.forEach((s, i) => tl.to(s, { ...depth(i - k), duration: 1, ease: 'power1.inOut' }, k * 1.5 - 1));
      steps.forEach((s, i) => tl.to(s, { opacity: i === k ? 1 : .62, duration: .4 }, k * 1.5 - .6));
    }
    tl.to({}, { duration: .5 });
  });
}
