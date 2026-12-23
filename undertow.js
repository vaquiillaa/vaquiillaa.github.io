// Undertow for the web: the same Schwarzschild hole as the Windows app (physics.rs, story.rs, scene.hlsl), over a picture of this page.
import { program } from './wall.js';
const NB = 512, NPHI = 256, SUB = 8, BC = 5.1961524, BMAX = 40;

/* Photon paths, G = c = M = 1: u'' = 3u^2 - u, u = 1/r. */
function tables() {
  const path = new Float32Array(NB * NPHI), bend = new Float32Array(NB), h = 3 * Math.PI / (NPHI * SUB), f = u => 3 * u * u - u;
  for (let i = 0; i < NB; i++) {
    const s = 2 * (i + .5) / NB - 1, b = s < 0 ? BC * (1 - s * s) : BC + s * s * (BMAX - BC);
    let u = 0, v = 1 / Math.max(b, .01), done = false;
    for (let j = 0; j < NPHI * SUB; j++) {
      if (j % SUB === SUB / 2) path[(j / SUB | 0) * NB + i] = u;
      if (done) continue;
      const k1 = v, l1 = f(u), k2 = v + h / 2 * l1, l2 = f(u + h / 2 * k1), k3 = v + h / 2 * l2, l3 = f(u + h / 2 * k2), k4 = v + h * l3, l4 = f(u + h * k3);
      const n = u + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); v += h / 6 * (l1 + 2 * l2 + 2 * l3 + l4);
      if (n >= .5) { u = .5; done = true; } else if (n <= 0) { bend[i] = (j + u / (u - n)) * h - Math.PI; u = 0; done = true; } else u = n;
    }
  }
  return { path, bend };
}

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 res, hole; uniform float M,t,K,eaten,flash,waveR,waveA,disk,tilt,roll;
float hash(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }`;
const SCENE = HEAD + `
uniform sampler2D desk, path, bend; layout(location=0) out vec4 col; layout(location=1) out vec4 emo;
const float PI=3.14159265,BC=5.19615242,BMAX=40.,L=15.,RIN=5.4,ROUT=14.;
#define sat(x) clamp(x,0.,1.)
float noise(vec2 p,float wrap){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
  float y0=i.y-wrap*floor(i.y/wrap),y1=i.y+1.-wrap*floor((i.y+1.)/wrap);
  return mix(mix(hash(vec2(i.x,y0)),hash(vec2(i.x+1.,y0)),f.x),mix(hash(vec2(i.x,y1)),hash(vec2(i.x+1.,y1)),f.x),f.y); }
vec2 turn(vec2 p,float a){ float s=sin(a),c=cos(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
float bcoord(float b){ return .5+.5*(b<BC?-sqrt((BC-b)/BC):sqrt((b-BC)/(BMAX-BC))); }
vec3 stars(vec2 q){ vec3 c=vec3(0);
  for(int k=0;k<3;k++){ float s=34.*float(k+1)*res.y/1200.; vec2 g=q/s,i=floor(g),f=fract(g); float h=hash(i+71.*float(k));
    if(h>.8){ vec2 o=.25+.5*vec2(hash(i+7.1),hash(i+3.7)); float d=length(f-o)*s,m=pow(hash(i+9.3),5.);
      c+=mix(vec3(1,.8,.62),vec3(.7,.84,1),hash(i+1.9))*(.12+1.5*m)*exp(-d*d/(.9+2.2*m)); } }
  vec2 n=q/res.y; float w=noise(n*3.+9.,4096.)*noise(n*7.+40.,4096.); return c+w*w*vec3(.05,.035,.13); }
vec3 sheet(vec2 q,vec2 dx,vec2 dy,out vec3 ember){
  float r=length(q)+1e-3; vec2 d=q/r; float wind=1.15*log(sqrt(r*r+K)/r); vec2 s=turn(d,wind);
  float tear=.6*noise(s*5.+50.,4096.)+.4*noise(s*19.+90.,4096.); float r0=sqrt(r*r+K*(.62+.76*tear));
  vec2 src=hole+s*r0,uv=src/res,e=min(src,res-src); float edge=min(e.x,e.y),on=sat(eaten*25.),w=5.+20.*tear;
  ember=vec3(1,.36,.08)*on*exp(-abs(edge)/w)*.9; float a=sat(edge+.5);
  if(a<=0.) return stars(q);
  vec3 c=textureGrad(desk,uv,dx,dy).rgb; float heat=on*smoothstep(17.*M,5.*M,r)*sat(wind*.7);
  ember+=c*heat*.55; return mix(stars(q),c,a); }
vec3 blackbody(float x){ vec3 a=vec3(.75,.07,.012),b=vec3(1,.42,.1),c=vec3(1,.86,.66),d=vec3(.62,.8,1.25);
  return x<.45?mix(a,b,sat(x/.45)):x<.9?mix(b,c,(x-.45)/.45):mix(c,d,sat((x-.9)/.7)); }
float gas(float r,float az,float ph){ float a=(az-ph*5.2*pow(r,-1.5)*5.)/(2.*PI);
  return .5*noise(vec2(r*2.1,a*14.),14.)+.32*noise(vec2(r*5.7,a*31.),31.)+.18*noise(vec2(r*13.,a*60.),60.); }
void main(){
  vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y),p=px-hole; float R=length(p)+1e-4; vec2 dir=p/R;
  p-=dir*waveA*exp(-pow((R-waveR)/(.09*res.y),2.)); R=length(p)+1e-4; dir=p/R;
  float b=R/max(M,1e-3),alpha,tr=1.; vec3 em=vec3(0); bool shadow=b<BC;
  em+=vec3(.75,.86,1)*sat(waveA/60.)*exp(-pow((R-waveR)/(.022*res.y),2.));
  alpha=b<BMAX-.5?textureLod(bend,vec2(bcoord(b),.5),0.).r:4./b+11.781/(b*b);
  if(disk>.001&&b<BMAX-.5){
    vec2 e=turn(dir,roll); vec3 n=vec3(0,cos(tilt),sin(tilt)),Y=vec3(0,n.z,-n.y); float f0=atan(n.z,-dot(n.xy,e));
    for(int k=0;k<3;k++){ float f=f0+float(k)*PI,u=textureLod(path,vec2(bcoord(b),f/(3.*PI)),0.).r;
      if(u<1./ROUT||u>1./RIN) continue;
      float r=1./u; vec3 w=vec3(sin(f)*e,cos(f)); float az=atan(dot(w,Y),w.x),T=9.,q0=fract(t/T),q1=fract(t/T+.5);
      float g=mix(gas(r,az,q0*T),gas(r+31.,az,q1*T),abs(2.*q0-1.));
      float rim=smoothstep(RIN,RIN+1.1,r)*(1.-smoothstep(ROUT-6.,ROUT,r)),dens=rim*sat(.12+2.3*(g-.28))*disk;
      float dop=sqrt(1.-3./r)/(1.+pow(r,-1.5)*b*e.x*n.y),heat=pow(RIN/r,.75)*dop*1.25;
      vec3 tint=textureLod(desk,.5+.42*w.xy,6.).rgb; tint/=max(max(tint.r,tint.g),max(tint.b,.15));
      vec3 c=blackbody(heat)*mix(vec3(1),.35+tint,.5*sat(eaten*4.)*(1.-eaten));
      em+=tr*dens*c*2.1*pow(dop,2.3)*(.35+heat); tr*=1.-.88*dens; } }
  vec3 ember; vec2 q=p-dir*min(tan(min(alpha,1.5)),40.)*L*M,uvq=q/res; vec3 s=sheet(q,dFdx(uvq),dFdy(uvq),ember),back=vec3(0);
  if(!shadow){ float k=(1.-smoothstep(1.1,1.5,alpha))*smoothstep(BC,BC+.25,b); back=s*k; em+=tr*ember*k; }
  col=vec4(back*tr,1); emo=vec4(em,1); }`.replace('smoothstep(17.*M,5.*M,r)', '(1.-smoothstep(5.*M,17.*M,r))'); // reversed edges are undefined in GLSL
const FINAL = HEAD + `
uniform sampler2D colr, emis; out vec4 o;
vec3 glow(vec2 uv,float lod){ vec2 d=exp2(lod)*.5/res; return .25*(textureLod(emis,uv+d,lod)+textureLod(emis,uv-d,lod)+textureLod(emis,uv+vec2(d.x,-d.y),lod)+textureLod(emis,uv+vec2(-d.x,d.y),lod)).rgb; }
void main(){ vec2 uv=gl_FragCoord.xy/res; vec3 c=textureLod(colr,uv,0.).rgb,e=textureLod(emis,uv,0.).rgb;
  e+=.22*glow(uv,2.)+.2*glow(uv,4.)+.22*glow(uv,5.)+.25*glow(uv,6.5);
  c=1.-(1.-c)*exp(-e*1.15); c=mix(c,vec3(1,.97,.92),clamp(flash,0.,1.));
  o=vec4(c+(hash(gl_FragCoord.xy+fract(t)*60.)-.5)/255.,1); }`;

/* A picture of what is on screen: the page itself, drawn by the browser through an SVG. */
const kept = new Map();
const asData = url => kept.get(url) ?? kept.set(url, fetch(url).then(r => { if (!r.ok) throw Error(url); return r.blob(); }).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }))).get(url);
async function sheets() {
  let css = '';
  for (const l of document.querySelectorAll('link[rel=stylesheet]')) {
    try {
      let text = await (await fetch(l.href)).text();
      for (const [all, u] of [...text.matchAll(/url\(['"]?([^'")]+\.woff2[^'")]*)['"]?\)/g)]) text = text.replace(all, `url(${await asData(new URL(u, l.href).href)})`);
      css += text;
    } catch { /* a missing font only changes the letters of the picture */ }
  }
  return css;
}
let styles;
export async function pageShot(wall) {
  const w = document.documentElement.clientWidth, h = innerHeight, css = await (styles ??= sheets());
  const body = document.body.cloneNode(true), real = [...document.body.querySelectorAll('*')], fake = [...body.querySelectorAll('*')], jobs = [], drop = [];
  real.forEach((el, i) => {
    const f = fake[i];
    if (el.matches('script, #layer, #pill, .skip')) drop.push(f);
    else if (el.matches('main > section, footer')) { const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > h) { f.style.height = r.height + 'px'; f.style.boxSizing = 'border-box'; f.replaceChildren(); } }
  });
  body.classList.remove('busy');
  const pic = body.querySelector('#wall');
  if (pic && wall.canvas) { const img = document.createElement('img'); img.id = 'wall'; img.src = wall.picture(); pic.replaceWith(img); }
  for (const f of body.querySelectorAll('img')) { f.removeAttribute('loading'); if (!f.src.startsWith('data:')) jobs.push(asData(f.src).then(d => { f.src = d; })); }
  drop.forEach(f => f.remove()); await Promise.all(jobs);
  body.style.cssText += `;margin:0;width:${w}px;position:absolute;left:0;top:${-scrollY}px`;
  for (const f of body.querySelectorAll('#nav')) { f.style.position = 'absolute'; f.style.top = 16 + scrollY + 'px'; }
  const pinned = body.querySelector('.pin');
  if (pinned?.style.position === 'fixed') { const at = document.querySelector('.pin').getBoundingClientRect(), home = document.querySelector('.pin-spacer').getBoundingClientRect(); // GSAP fixes it; the copy has no scroll
    Object.assign(pinned.style, { position: 'absolute', top: at.top - home.top + 'px', left: at.left - home.left + 'px', transform: 'none', translate: 'none' }); }
  const html = new XMLSerializer().serializeToString(body);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><html xmlns="http://www.w3.org/1999/xhtml"><head><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style></head>${html}</html></foreignObject></svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const k = Math.min(devicePixelRatio, 2), c = document.createElement('canvas'); c.width = w * k; c.height = h * k;
  const g = c.getContext('2d');
  g.fillStyle = '#f8e9e2'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  g.getImageData(0, 0, 1, 1); // throws here, not halfway through, if the browser forbids reading it
  return c;
}

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

export async function undertow({ layer, wall, calm, at, onEnd }) {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw Error('WebGL2 with float targets is missing');
  const shot = await pageShot(wall);
  const W = cv.width = innerWidth, H = cv.height = innerHeight, S = H / 1200;
  const tex = (unit, min = gl.LINEAR) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  const mip = gl.LINEAR_MIPMAP_LINEAR, { path, bend } = tables();
  tex(0, mip); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, shot); gl.generateMipmap(gl.TEXTURE_2D);
  tex(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NB, NPHI, 0, gl.RED, gl.FLOAT, path);
  tex(2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NB, 1, 0, gl.RED, gl.FLOAT, bend);
  const colr = tex(3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const emis = tex(4, mip); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.generateMipmap(gl.TEXTURE_2D);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colr, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, emis, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('framebuffer');
  const names = ['res', 'hole', 'M', 't', 'K', 'eaten', 'flash', 'waveR', 'waveA', 'disk', 'tilt', 'roll'];
  const progs = [SCENE, FINAL].map(src => { const p = program(gl, src); gl.useProgram(p); ['desk', 'path', 'bend', 'colr', 'emis'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i)); return { p, u: names.map(n => gl.getUniformLocation(p, n)) }; });
  gl.viewport(0, 0, W, H);
  const draw = v => progs.forEach(({ p, u }, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, i ? null : fb); gl.useProgram(p);
    names.forEach((n, j) => Array.isArray(v[n]) ? gl.uniform2f(u[j], ...v[n]) : gl.uniform1f(u[j], v[n] ?? 0));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!i) { gl.activeTexture(gl.TEXTURE4); gl.generateMipmap(gl.TEXTURE_2D); }
  });

  // The story of the app, a little quicker: it opens, eats, stays alone, collapses and gives the page back.
  const mouse = at ? [clamp(at[0], W * .2, W * .8), clamp(at[1], H * .25, H * .7)] : [W / 2, H / 2], pos = [...mouse], vel = [0, 0], diag2 = W * W + H * H;
  let feed = false, quit = false, phase = 'alive', since = 0, t = 0, eaten = 0, rate = 0, m0 = 0, k0 = 0, last = performance.now(), dead = false, ended = false;
  const grown = e => S * (15 + 27 * smooth(e)) * (W < 700 ? .62 : 1), kill = () => diag2 * 1.65 * eaten ** 3, go = p => { phase = p; since = 0; };
  const step = dt => {
    t += dt; since += dt;
    for (const a of [0, 1]) { vel[a] += ((mouse[a] - pos[a]) * 9 - vel[a] * 5) * dt; pos[a] += vel[a] * dt; }
    const p = { res: [W, H], hole: [...pos], t, waveR: -1e5, tilt: .2 + clamp(vel[1] / H * .12, -.12, .3), roll: -.22 + clamp(vel[0] / W * .25, -.4, .4) };
    if (phase === 'alive') {
      if (t > 2) { rate += ((feed ? 1 / 7 : 1 / 30) - rate) * Math.min(1, dt * 3); eaten += rate * dt; }
      const x = Math.min(1, t / 2.2); p.M = grown(eaten) * Math.max(0, 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2);
      p.disk = smooth((t - .8) / 2.2) * (.5 + .5 * smooth(eaten * 5));
      if (eaten >= 1) { eaten = 1; go('void'); }
      if (quit) go('collapse');
    } else if (phase === 'void') { p.M = grown(1); p.disk = 1; if (since > 2.6 || quit) go('collapse'); }
    else if (phase === 'collapse') { const x = Math.min(1, since / .75); p.M = m0 * (1 - x ** 3); p.disk = 1 - x * x; if (since > 1.2) { k0 = kill(); go('bang'); } }
    else {
      const x = Math.min(1, since / 1.5); eaten = 0; p.M = 0; p.K = k0 * (1 - x) ** 9; p.eaten = k0 > 1 ? .12 * (1 - x) : 0;
      if (!calm) { p.flash = .8 * Math.exp(-since * 4.5) * (1 - x); p.waveR = since * 1.25 * H; p.waveA = 90 * S * (1 - x) ** 2; }
      if (since > 1.6) ended = true;
      return p;
    }
    if (phase !== 'collapse') m0 = p.M;
    p.eaten = eaten; p.K = kill(); return p;
  };
  const move = e => { mouse[0] = e.clientX; mouse[1] = e.clientY; }, down = e => { move(e); feed = true; }, up = () => { feed = false; };
  layer.addEventListener('pointermove', move); layer.addEventListener('pointerdown', down);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up);
  layer.hidden = false; layer.append(cv);
  let over; const finished = new Promise(r => { over = r; });
  const frame = now => {
    if (dead) return;
    draw(step(Math.min(.05, (now - last) / 1000))); last = now;
    if (ended) { dead = true; for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, up); gl.getExtension('WEBGL_lose_context')?.loseContext(); cv.remove(); over(); onEnd(); return; }
    requestAnimationFrame(frame);
  };
  draw(step(0)); requestAnimationFrame(frame);
  return { close() { quit = true; return finished; } };
}
