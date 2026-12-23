// Each name does what its app does. No libraries, no trackers.
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const calm = location.search.includes('motion=off') || matchMedia('(prefers-reduced-motion: reduce)').matches && !location.search.includes('motion=on');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), make = (tag, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

/* Runs frame(dt, t) only while the section is on screen. With reduced motion it draws once, and again when asked. */
function live(section, frame) {
  let id = 0, last = 0, t = 0;
  const tick = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; frame(dt, t += dt); id = requestAnimationFrame(tick); };
  if (calm) frame(0, 0);
  else new IntersectionObserver(([e]) => { cancelAnimationFrame(id); id = 0; if (e.isIntersecting) { last = performance.now(); id = requestAnimationFrame(tick); } }, { rootMargin: '-1px' }).observe(section);
  return () => { if (calm) frame(0, 0); };
}
/* One element per letter; screen readers still get the whole word. */
function letters(h2) {
  h2.setAttribute('aria-label', h2.textContent);
  return (h2.children.length ? [...h2.children] : [h2]).flatMap(line => {
    const all = [...line.textContent].map(c => make('i', '', c)); line.replaceChildren(...all); all.forEach(i => i.ariaHidden = 'true'); return all;
  });
}

/* Loft: letters float over the floor. The pointer turns the floor; pressing a letter brings it to you. */
{
  const s = $('#loft'), name = $('.name', s), rest = [.2, .44, .13, .34];
  const all = letters(name).map((i, n) => {
    const c = i.textContent, parts = [make('span', 'shade', c), ...Array.from({ length: 7 }, () => make('span', 'side', c)), make('span', 'top', c)];
    i.replaceChildren(...parts); return { c, parts, z: calm ? rest[n] : 0, v: 0, up: 0, rest: rest[n], wait: .25 + n * .12 };
  });
  let px = 0, py = 0, x = 0, y = 0, lift = calm ? 1 : 0;
  const pick = l => { all.forEach(o => { o.up = o === l && !o.up ? .3 : 0; }); draw(); };
  const draw = live(s, (dt, t) => {
    x += (px - x) * Math.min(1, dt * 5); y += (py - y) * Math.min(1, dt * 5); lift += (1 - lift) * Math.min(1, dt * 2.4);
    name.style.transform = `rotateX(${(lift * 34 - y * 9).toFixed(2)}deg) rotateZ(${(lift * -7 + x * 5).toFixed(2)}deg) scale(${(1 - .14 * lift).toFixed(3)})`;
    const em = parseFloat(getComputedStyle(name).fontSize);
    all.forEach((l, n) => {
      const goal = t < l.wait && !calm ? 0 : l.rest + l.up + (calm ? 0 : .018 * Math.sin(t * 1.1 + n * 1.7));
      if (calm) l.z = goal; else { l.v += ((goal - l.z) * 60 - l.v * 9) * dt; l.z += l.v * dt; }
      const z = l.z * em; l.parts.forEach((p, k) => { p.style.transform = k ? `translateZ(${(z + (k - 8) * em * .008).toFixed(1)}px)` : `translate(${(z * .22).toFixed(1)}px, ${(z * .3).toFixed(1)}px)`; });
      l.parts[0].style.opacity = clamp(1.1 - l.z * .9, .35, 1);
    });
  });
  s.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; } });
  all.forEach(l => l.parts.at(-1).addEventListener('click', () => pick(l)));
  addEventListener('keydown', e => {
    const l = all.find(o => o.c === e.key.toUpperCase());
    if (l && !e.ctrlKey && !e.altKey && !e.metaKey && !$('dialog').open && s.getBoundingClientRect().bottom > innerHeight / 3) pick(l);
  });
}

/* Pluck: a letter resists, comes off as a copy, and stays where you leave it. */
{
  const s = $('#pluck'), name = $('.name', s), all = letters(name), copies = [];
  let held = null;
  const put = c => { c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${c.r}deg) scale(${c.sx}, ${c.sy})`; };
  const copy = i => {
    const a = i.getBoundingClientRect(), b = s.getBoundingClientRect(), el = make('i', 'name copy', i.textContent);
    el.style.fontSize = getComputedStyle(name).fontSize; el.style.gridArea = 'auto'; el.ariaHidden = 'true'; s.append(el);
    const c = { el, home: [a.left - b.left, a.top - b.top], x: a.left - b.left, y: a.top - b.top, r: 0, sx: 1, sy: 1, vx: 0, vy: 0, tx: 0, ty: 0, loose: false };
    c.tx = c.x; c.ty = c.y; copies.push(c); if (copies.length > 24) copies.shift().el.remove();
    el.addEventListener('pointerdown', e => grab(e, c)); put(c); return c;
  };
  const grab = (e, c) => { if (e.button) return; e.preventDefault(); held = { c, dx: e.pageX - c.x, dy: e.pageY - c.y, id: e.pointerId }; s.append(c.el); };
  addEventListener('pointermove', e => {
    if (held?.id !== e.pointerId) return;
    const { c } = held, x = e.pageX - held.dx, y = e.pageY - held.dy, d = Math.hypot(x - c.home[0], y - c.home[1]), far = c.el.offsetWidth * .3;
    if (!c.loose && d > far) c.loose = true;
    const k = c.loose ? 1 : .3; const w = c.el.offsetWidth, h = c.el.offsetHeight; // it can hang over an edge, not get lost behind it
    c.tx = clamp(c.home[0] + (x - c.home[0]) * k, -.2 * w, s.clientWidth - .8 * w); c.ty = clamp(c.home[1] + (y - c.home[1]) * k, -.1 * h, s.clientHeight - .95 * h);
    if (calm) { c.x = c.tx; c.y = c.ty; put(c); }
  });
  const drop = e => { if (held?.id !== e.pointerId) return; const { c } = held; held = null; if (!c.loose) { copies.splice(copies.indexOf(c), 1); c.el.remove(); } };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  const pull = (i, dx, dy) => { const c = copy(i), w = i.offsetWidth; c.loose = true; c.tx = c.x + w * dx; c.ty = c.y + w * dy; if (calm) { c.x = c.tx; c.y = c.ty; c.r = 11; put(c); } };
  all.forEach(i => {
    i.tabIndex = 0; i.role = 'button'; i.ariaHidden = null; i.ariaLabel = `Pull out a copy of ${i.textContent}`;
    i.addEventListener('pointerdown', e => grab(e, copy(i)));
    i.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pull(i, Math.random() - .5, .6 + Math.random() * .5); } });
  });
  const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); setTimeout(pull, calm ? 0 : 450, all[2], .34, .62); } }, { threshold: .5 }); // show, once, that they come off
  seen.observe(s);
  live(s, dt => {
    for (const c of copies) {
      c.vx += ((c.tx - c.x) * 170 - c.vx * 17) * dt; c.vy += ((c.ty - c.y) * 170 - c.vy * 17) * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      const pullX = c.loose ? 0 : Math.abs(c.x - c.home[0]) / c.el.offsetWidth, pullY = c.loose ? 0 : Math.abs(c.y - c.home[1]) / c.el.offsetHeight;
      c.sx = 1 + pullX * 1.4; c.sy = 1 + pullY * 1.4;
      if (c.loose) c.r += ((clamp(c.vx * .02, -24, 24) + 11 * Math.sign(c.tx - c.home[0] || 1)) - c.r) * Math.min(1, dt * 7);
      put(c);
    }
  });
  addEventListener('resize', () => { copies.splice(0).forEach(c => c.el.remove()); });
}

/* Afterglow: every place the name has been is still there, and the slider goes back to it. */
{
  const s = $('#afterglow'), name = $('.name', s), slider = $('input', s), out = $('output', s), info = $('.info', s), time = $('.time', s), N = 30, GAP = .075, HZ = 60, KEEP = 10 * HZ;
  name.setAttribute('aria-label', name.textContent);
  const lines = [...name.children], old = [[251, 190, 40], [255, 140, 20], [240, 74, 16], [150, 22, 6]];
  const ghost = n => { const d = make('div', n ? '' : 'now'); d.ariaHidden = 'true'; d.append(...lines.map(l => l.cloneNode(true)));
    if (n) { const k = (1 - n / N) * 3, i = Math.min(2, k | 0), f = k - i; d.style.color = `rgb(${old[i].map((v, j) => Math.round(v + (old[i + 1][j] - v) * f))})`; } return d; };
  const all = Array.from({ length: N + 1 }, (_, n) => ghost(N - n)); name.replaceChildren(...all); all.reverse();
  const path = t => [Math.sin(t * .8), Math.sin(t * 1.25 + .6)], past = Array.from({ length: KEEP }, (_, i) => path((i - KEEP) / HZ)); // it starts with a past
  let clock = 0, spare = 0, x = past.at(-1)[0], y = past.at(-1)[1], aim = null, idle = 9;
  const draw = live(s, dt => {
    const back = -slider.value; idle += dt;
    if (!back) for (spare += dt; spare >= 1 / HZ; spare -= 1 / HZ) {
      clock += 1 / HZ; const [gx, gy] = aim && idle < 2.5 ? aim : path(clock), k = aim && idle < 2.5 ? .11 : .035; x += (gx - x) * k; y += (gy - y) * k; past.push([x, y]); past.shift();
    }
    const w = s.clientWidth * .055, top = name.offsetTop - info.offsetTop - info.offsetHeight, low = time.offsetTop - name.offsetTop - name.offsetHeight, h = Math.max(20, Math.min(top, low)); // the trail never covers the text
    all.forEach((el, n) => { const f = clamp(KEEP - 1 - (back + n * GAP) * HZ, 0, KEEP - 1), a = past[f | 0], b = past[Math.min(KEEP - 1, (f | 0) + 1)], k = f % 1;
      el.style.transform = `translate(${((a[0] + (b[0] - a[0]) * k) * w).toFixed(1)}px, ${((a[1] + (b[1] - a[1]) * k) * h).toFixed(1)}px)`; });
  });
  const say = () => { const b = -slider.value; out.value = b ? `${b.toFixed(1)} s ago` : 'Now'; slider.setAttribute('aria-valuetext', out.value); draw(); };
  slider.addEventListener('input', say); slider.value = 0; say();
  s.addEventListener('pointermove', e => { if (e.target === slider || +slider.value) return; const r = s.getBoundingClientRect(); aim = [clamp(((e.clientX - r.left) / r.width - .5) * 4, -2, 2), clamp(((e.clientY - r.top) / r.height - .5) * 3, -1, 1)]; idle = 0; });
}

/* The last two are drawn with WebGL. Without it, their names are still words on a colour. */
for (const n of ['earshot', 'undertow']) {
  const s = $('#' + n), all = letters($('.name', s));
  new IntersectionObserver(async ([e], o) => {
    if (!e.isIntersecting) return; o.disconnect(); await document.fonts.ready;
    try { await (await import(`./${n}.js`)).default({ s, all, live, calm, clamp }); } catch (err) { console.warn(n, err); }
  }, { rootMargin: '60%' }).observe(s);
}

/* The real apps */
{
  const d = $('#shot'), img = $('img', d);
  $$('[data-shot]').forEach(b => b.addEventListener('click', () => { img.src = `assets/${b.dataset.shot}.webp`; img.alt = b.dataset.alt; d.showModal(); }));
  d.addEventListener('click', () => d.close());
}
