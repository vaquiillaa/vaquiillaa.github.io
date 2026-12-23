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
