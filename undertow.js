// Undertow for the web: the same Schwarzschild hole as the Windows app, over a picture of its own section.
import { program, texture, paintName } from './gl.js';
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

const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export default async function ({ s, all, live, calm, clamp }) {
  const cv = s.querySelector('canvas'), button = s.querySelector('#feed'), text = [...s.querySelectorAll('.info > p:first-child, .do span, footer p, footer a')], gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw Error('WebGL2 with float targets is missing');
  const mip = gl.LINEAR_MIPMAP_LINEAR, { path, bend } = tables();
  texture(gl, 0, mip); texture(gl, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NB, NPHI, 0, gl.RED, gl.FLOAT, path);
  texture(gl, 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NB, 1, 0, gl.RED, gl.FLOAT, bend);
  const colr = texture(gl, 3), emis = texture(gl, 4, mip), fb = gl.createFramebuffer();
  const names = ['res', 'hole', 'M', 't', 'K', 'eaten', 'flash', 'waveR', 'waveA', 'disk', 'tilt', 'roll'];
  const progs = (await Promise.all([SCENE, FINAL].map(src => program(gl, src)))).map(p => { gl.useProgram(p); ['desk', 'path', 'bend', 'colr', 'emis'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i)); return { p, u: names.map(n => gl.getUniformLocation(p, n)) }; });
  let W, H, S, k, nameY;

  /* What the hole eats: every word but the button, painted where the browser has them. */
  const size = () => {
    const box = s.getBoundingClientRect(), c = document.createElement('canvas'), g = c.getContext('2d'); k = Math.min(devicePixelRatio, 1.5);
    W = c.width = cv.width = Math.round(s.clientWidth * k); H = c.height = cv.height = Math.round(s.clientHeight * k); S = Math.min(H, W * 1.3) / 1200;
    g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, W, H); g.scale(k, k); g.fillStyle = '#f1efe9'; paintName(g, all, box); const q = s.querySelector('.name'); nameY = (q.offsetTop + q.offsetHeight * .55) * k;
    const r = document.createRange(); g.font = `400 ${getComputedStyle(text[0]).fontSize} Archivo`; g.textBaseline = 'middle';
    for (const node of text.map(el => el.firstChild)) for (const m of node.data.matchAll(/\S+/g)) { r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); const q = r.getBoundingClientRect(); g.fillText(m[0], q.left - box.left, q.top - box.top + q.height / 2 + 1); if (node.parentNode.href) g.fillRect(q.left - box.left - 3, q.bottom - box.top, q.width + 3, 2); }
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.activeTexture(gl.TEXTURE4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colr, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, emis, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, W, H);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('framebuffer');
  };
  const draw = v => progs.forEach(({ p, u }, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, i ? null : fb); gl.useProgram(p);
    names.forEach((n, j) => Array.isArray(v[n]) ? gl.uniform2f(u[j], ...v[n]) : gl.uniform1f(u[j], v[n] ?? 0));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!i) { gl.activeTexture(gl.TEXTURE4); gl.generateMipmap(gl.TEXTURE_2D); }
  });

  // It waits near the name. Holding feeds it; full, it collapses and gives everything back.
  let aim = null, idle = 9, feed = false, auto = false, phase = 'alive', since = 0, eaten = 0, rate = 0, m0 = 0, k0 = 0, pos = null, vel = [0, 0];
  const grown = e => S * (17 + 26 * smooth(e)), kill = () => (W * W + H * H) * 1.65 * eaten ** 3, go = p => { phase = p; since = 0; };
  size();
  const again = live(s, (dt, t) => {
    since += dt; idle += dt;
    const goal = aim && idle < 4 ? [aim[0] * W, aim[1] * H] : [W * (.6 + .2 * Math.sin(t * .33)), nameY + H * .06 * Math.sin(t * .51)]; pos ??= [...goal];
    for (const a of [0, 1]) { vel[a] += ((goal[a] - pos[a]) * 7 - vel[a] * 5) * dt; pos[a] += vel[a] * dt; }
    const p = { res: [W, H], hole: pos, t: t + 3, waveR: -1e5, tilt: .2 + clamp(vel[1] / H * .12, -.12, .3), roll: -.22 + clamp(vel[0] / W * .25, -.4, .4) };
    if (phase === 'alive') {
      rate += ((feed || auto ? .24 : -.1) - rate) * Math.min(1, dt * 4); eaten = clamp(eaten + rate * dt, 0, 1);
      p.M = grown(eaten); p.disk = .6 + .4 * smooth(eaten * 4); if (eaten >= 1) go('void');
    } else if (phase === 'void') { p.M = grown(1); p.disk = 1; if (since > 1.6) go('collapse'); }
    else if (phase === 'collapse') { const x = Math.min(1, since / .75); p.M = m0 * (1 - x ** 3); p.disk = 1 - x * x; if (since > 1.1) { k0 = kill(); go('bang'); } }
    else {
      const x = Math.min(1, since / 1.5); eaten = 0; rate = 0; auto = false; p.M = 0; p.K = k0 * (1 - x) ** 9; p.eaten = .12 * (1 - x);
      p.flash = .55 * Math.exp(-since * 4.5) * (1 - x); p.waveR = since * 1.25 * H; p.waveA = 90 * S * (1 - x) ** 2;
      if (since > 1.5) { const y = smooth((since - 1.5) / 1.6); p.M = grown(0) * y; p.disk = .6 * y; if (y >= 1) go('alive'); }
      return draw(p);
    }
    if (phase !== 'collapse') m0 = p.M;
    p.eaten = eaten; p.K = kill(); draw(p);
  });
  s.classList.add('live'); addEventListener('resize', () => { size(); again(); });
  if (calm) { button.hidden = true; return; }
  const move = e => { const b = s.getBoundingClientRect(); aim = [clamp((e.clientX - b.left) / b.width, .08, .92), clamp((e.clientY - b.top) / b.height, .1, .85)]; idle = 0; };
  s.addEventListener('pointermove', e => { if (!e.target.closest('button, a')) move(e); });
  s.addEventListener('pointerdown', e => { if (!e.target.closest('button, a') && !e.button) { move(e); feed = true; } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { feed = false; });
  s.addEventListener('contextmenu', e => { if (feed) e.preventDefault(); });
  button.addEventListener('click', () => { auto = true; });
}
