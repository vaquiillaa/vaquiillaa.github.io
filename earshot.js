// Sound leaves the letters and keeps their shape: a distance field of the word, coloured by how loud it was d / speed seconds ago.
import { program, texture, paintName } from './gl.js';
const HIST = 512, SECS = 4, STEP = .25, SCORE = [1, 0, .4, .6, 0, .75, .35, 0, .9, 0, .5, .4, .65, 0, .3, .55], TUNE = [0, 7, 12, 10, 3, 12, 7, 15, -2, 5, 10, 12, 3, 7, 10, 5];

/* Squared distance to the nearest set cell, one line at a time (Felzenszwalb and Huttenlocher). */
function line(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) { let x; do { const r = v[k]; x = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (x <= z[k] && --k > -1); v[++k] = q; z[k] = x; z[k + 1] = 1e20; }
  for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; const r = v[j]; d[q] = (q - r) ** 2 + f[r]; }
}
export function distances(on, w, h) {
  const out = Float32Array.from(on, v => v ? 0 : 1e12), m = Math.max(w, h), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = out[y * w + x]; line(f, h, d, v, z); for (let y = 0; y < h; y++) out[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = out[y * w + x]; line(f, w, d, v, z); for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]); }
  return out;
}

const SHADER = `#version 300 es
precision highp float; uniform sampler2D field, hist; uniform vec2 res; uniform float shift, reach; out vec4 o;
void main(){ vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res; p.x-=shift; float d=texture(field,vec2((p.x+.5)/2.,p.y)).r/reach;
  float l=texture(hist,vec2(d,.5)).r*(1.-.45*d), w=max(fwidth(l),.004); vec3 c=vec3(1.,.639,.82);
  c=mix(c,vec3(1.,.47,.72),smoothstep(-w,w,l-.13)); c=mix(c,vec3(.98,.23,.55),smoothstep(-w,w,l-.32)); c=mix(c,vec3(.76,.04,.36),smoothstep(-w,w,l-.58));
  o=vec4(c,1); }`;

export default async function ({ s, all, live, calm, clamp }) {
  const cv = s.querySelector('canvas'), name = s.querySelector('.name'), button = s.querySelector('#sound'), gl = cv.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) throw Error('no WebGL2');
  const p = await program(gl, SHADER); gl.useProgram(p); const u = n => gl.getUniformLocation(p, n), at = { res: u('res'), shift: u('shift'), reach: u('reach') };
  gl.uniform1i(u('field'), 0); gl.uniform1i(u('hist'), 1); texture(gl, 0); texture(gl, 1);
  const hist = new Float32Array(HIST); let beat = 0, level = 0, x = 0, goal = 0, grab = null, W = 1, H = 1, carry = 0, last = -1;
  const play = i => { beat = SCORE[i]; if (audio?.state === 'running' && beat) pluck(220 * 2 ** (TUNE[i] / 12), beat); };
  const step = dt => { level += (beat - level) * Math.min(1, dt * 38); beat *= Math.exp(-dt * 7.5); };
  for (let t = 0, i = -1; t < SECS; t += SECS / HIST) { if ((t / STEP | 0) !== i) beat = SCORE[(i = t / STEP | 0) % 16]; step(SECS / HIST); hist.copyWithin(1, 0); hist[0] = level; } // waves already on their way

  const size = () => {
    const k = Math.min(devicePixelRatio, 1.5), box = s.getBoundingClientRect(); W = s.clientWidth; H = s.clientHeight; cv.width = W * k; cv.height = H * k; gl.viewport(0, 0, cv.width, cv.height);
    const q = Math.min(.5, 420 / W), fw = Math.round(W * 2 * q), fh = Math.round(H * q), c = Object.assign(document.createElement('canvas'), { width: fw, height: fh }), g = c.getContext('2d', { willReadFrequently: true });
    name.style.transform = 'none'; g.scale(q, q); paintName(g, all, box, W / 2); move();
    const px = g.getImageData(0, 0, fw, fh).data, on = new Uint8Array(fw * fh); for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 127;
    const d = distances(on, fw, fh); for (let i = 0; i < d.length; i++) d[i] /= q;
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, fw, fh, 0, gl.RED, gl.FLOAT, d); gl.uniform2f(at.res, cv.width, cv.height); gl.uniform1f(at.reach, Math.max(W, H) * .62);
  };
  const move = () => { name.style.transform = `translateX(${x * W}px)`; if (pan) pan.pan.value = clamp(x * 2.4, -1, 1); };

  let audio, pan, bus;
  const pluck = (f, v) => {
    const t = audio.currentTime, g = audio.createGain(), lp = audio.createBiquadFilter(), a = audio.createOscillator(), b = audio.createOscillator();
    a.type = 'triangle'; b.type = 'sine'; a.frequency.value = f; b.frequency.value = f / 2; lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(300, t + .5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22 * v, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + .7);
    a.connect(lp); b.connect(lp); lp.connect(g).connect(bus); a.start(t); b.start(t); a.stop(t + .75); b.stop(t + .75);
  };
  const sound = async on => {
    if (on && !audio) { audio = new AudioContext(); bus = audio.createGain(); pan = audio.createStereoPanner(); bus.connect(pan).connect(audio.destination); move(); }
    await (on ? audio.resume() : audio?.suspend()); button.setAttribute('aria-pressed', on); button.textContent = on ? 'Turn sound off' : 'Turn sound on';
  };
  button.addEventListener('click', () => sound(audio?.state !== 'running'));
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && audio?.state === 'running') sound(false); }, { rootMargin: '-1px' }).observe(s); // sections touch, and touching counts as visible

  const draw = live(s, (dt, t) => {
    const i = t / STEP | 0; if (i !== last && !calm) { last = i; play(i % 16); }
    for (carry += dt; carry >= SECS / HIST; carry -= SECS / HIST) { step(SECS / HIST); hist.copyWithin(1, 0); hist[0] = level; }
    if (!grab && !calm) goal *= Math.exp(-dt * .5); x = calm ? goal : x + (goal - x) * Math.min(1, dt * 12); move();
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, HIST, 1, 0, gl.RED, gl.FLOAT, hist); gl.uniform1f(at.shift, x); gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  size(); draw(); addEventListener('resize', () => { size(); draw(); });
  name.addEventListener('pointerdown', e => { grab = { id: e.pointerId, x: e.clientX - goal * W }; name.setPointerCapture(e.pointerId); });
  name.addEventListener('pointermove', e => { if (grab?.id === e.pointerId) { goal = clamp((e.clientX - grab.x) / W, -.42, .42); draw(); } });
  for (const n of ['pointerup', 'pointercancel']) name.addEventListener(n, () => { grab = null; });
}
