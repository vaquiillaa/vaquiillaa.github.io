// Videos play only while you can see them, and not at all if you asked your system for less motion.
const videos = [...document.querySelectorAll('video')], still = document.getElementById('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !location.search.includes('motion=on');
let paused = calm;
const seen = new Set(), run = v => !paused && seen.has(v) ? v.play().catch(() => {}) : v.pause();
const watch = new IntersectionObserver(all => all.forEach(e => { seen[e.isIntersecting ? 'add' : 'delete'](e.target); run(e.target); }), { threshold: .25 });
videos.forEach(v => watch.observe(v));
const label = () => { still.textContent = paused ? 'Play videos' : 'Pause videos'; };
still.addEventListener('click', () => { paused = !paused; label(); videos.forEach(run); });
still.hidden = false; label();

// The headline of each app behaves like that app. Without this file it is just text.
const texts = [...document.querySelectorAll('#loft h2, #loft .lead, #pluck .lead, #earshot h2, #earshot .lead, #undertow h2, #undertow .lead')];
for (const t of texts) {
  let i = 0;
  t.innerHTML = t.textContent.split(' ').map(w => `<span class="w" style="--i:${i++};--r:${(i * .618) % 1}">${w}</span>`).join(' ');
  t.classList.add('far');
}
const place = () => texts.forEach(t => {
  const box = t.getBoundingClientRect();
  for (const w of t.children) { w.style.setProperty('--x', w.offsetLeft - t.offsetLeft + 'px'); w.style.setProperty('--y', w.offsetTop - t.offsetTop + 'px'); w.style.setProperty('--px', box.left + w.offsetLeft - t.offsetLeft + 'px'); }
});
document.fonts.ready.then(place); addEventListener('resize', place);
const near = new IntersectionObserver(all => all.forEach(e => {
  if (!e.isIntersecting) return;
  near.unobserve(e.target); e.target.classList.remove('far');
  if (e.target.closest('#earshot')) ring(0, innerHeight / 2);
}), { rootMargin: '0px 0px -12% 0px' });
texts.forEach(t => near.observe(t));

// Pluck: drag over the words to take them.
const pluck = document.querySelector('#pluck .lead'), words = [...pluck.children];
let from = -1;
const under = e => words.indexOf(document.elementFromPoint(e.clientX, e.clientY)?.closest('.w'));
const mark = (a, b) => words.forEach((w, i) => w.classList.toggle('on', a >= 0 && i >= Math.min(a, b) && i <= Math.max(a, b)));
pluck.addEventListener('pointerdown', e => { from = under(e); mark(from, from); });
addEventListener('pointermove', e => { if (from >= 0) { const to = under(e); if (to >= 0) mark(from, to); } else if (e.pointerType === 'mouse' && pluck.contains(e.target)) { const at = under(e); mark(at, at); } });
pluck.addEventListener('pointerleave', () => { if (from < 0) mark(-1, -1); });
addEventListener('pointerup', () => { if (from >= 0) navigator.clipboard?.writeText(words.filter(w => w.classList.contains('on')).map(w => w.textContent).join(' ')).catch(() => {}); from = -1; });
addEventListener('pointercancel', () => { from = -1; mark(-1, -1); });

// Earshot: a sound goes out from the pointer and moves the words it passes.
const ears = [...document.querySelectorAll('#earshot .w')];
let sounds = [], last = 0;
function ring(x, y) { if (calm) return; sounds.push({ x, y, t: performance.now() }); if (sounds.length === 1) requestAnimationFrame(sway); }
function sway(now) {
  sounds = sounds.filter(s => now - s.t < 1900);
  const at = ears.map(w => { const b = w.parentNode.getBoundingClientRect(); return [b.left + w.offsetLeft - w.parentNode.offsetLeft + w.offsetWidth / 2, b.top + w.offsetTop - w.parentNode.offsetTop + w.offsetHeight / 2]; });
  ears.forEach((w, i) => {
    let up = 0;
    for (const s of sounds) { const age = (now - s.t) / 1000, d = Math.hypot(at[i][0] - s.x, at[i][1] - s.y) - age * 420; up += Math.exp(-d * d / 9000) * Math.sin(d / 22) * 9 * (1 - age / 1.9); }
    w.style.transform = up ? `translateY(${up.toFixed(2)}px) rotate(${(up * .5).toFixed(2)}deg)` : '';
  });
  if (sounds.length) requestAnimationFrame(sway);
}
document.getElementById('earshot').addEventListener('pointermove', e => { if (e.timeStamp - last > 420) { last = e.timeStamp; ring(e.clientX, e.clientY); } });
