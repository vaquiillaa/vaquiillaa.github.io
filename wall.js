// The wallpaper: dusk over hills in the mist, painted by the graphics card.
const FS = `#version 300 es
precision highp float; uniform vec2 res; uniform float t; uniform vec2 look; out vec4 o;
float h(float n){ return fract(sin(n)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=p*2.03+17.; a*=.5; } return s; }
float ridge(float x,float k){ return .52*n1(x*1.3+k)+.27*n1(x*3.1+k*2.)+.13*n1(x*7.3+k*3.)+.05*n1(x*17.+k)+.03*n1(x*41.+k); }
void main(){
  vec2 uv=gl_FragCoord.xy/res; float asp=res.x/res.y; vec2 p=vec2((uv.x-.5)*asp,uv.y);
  vec3 top=vec3(.47,.64,.92), mid=vec3(.79,.76,.93), low=vec3(1.,.80,.66), sunC=vec3(1.,.985,.93);
  vec3 c=mix(low,mid,smoothstep(.34,.66,uv.y)); c=mix(c,top,smoothstep(.56,1.05,uv.y));
  vec2 sun=vec2(.16*asp,.47)+look*.012; float d=length(p-sun);
  c+=vec3(1.,.62,.36)*.30*exp(-d*3.6); c=mix(c,sunC,smoothstep(.052,.049,d)*.97);
  float cl=fbm(vec2(p.x*1.5+t*.006,p.y*7.)+fbm(p*2.+t*.004)*1.3), m=smoothstep(.5,.82,cl)*smoothstep(.42,.62,uv.y)*smoothstep(1.08,.72,uv.y);
  c=mix(c,mix(vec3(1.,.86,.80),vec3(1.,.97,.97),smoothstep(.5,.9,uv.y)),m*.72);
  for(int i=0;i<6;i++){
    float k=float(i),z=k/5.; float x=p.x*(1.-.35*z)+k*7.3+look.x*(.01+.03*z);
    float y=.47-.066*k+(.10+.05*z)*(ridge(x*(1.1+.5*z),k*13.)-.45)*1.5;
    float e=smoothstep(-1.5/res.y,1.5/res.y,y-uv.y);
    vec3 far=vec3(.80,.70,.84), near=vec3(.27,.33,.60);
    vec3 hc=mix(far,near,pow(z,.8)); hc+=vec3(.30,.13,.02)*exp(-abs(p.x-sun.x)*1.8)*(1.-z*.7);
    float depth=(y-uv.y)/(.11+.03*z); float fog=smoothstep(.0,1.,depth+.25*(fbm(vec2(p.x*2.2-t*.012*(1.+z),uv.y*6.+k))-.5));
    hc=mix(hc,vec3(.99,.87,.84),fog*(.82-.12*z));
    hc+=.05*smoothstep(.012,.0,y-uv.y)*vec3(1.,.8,.6);
    c=mix(c,hc,e);
  }
  c+=(h2(gl_FragCoord.xy)-.5)/200.; o=vec4(c,1);
}`;
export function program(gl, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  return p;
}
export function startWall(canvas, calm) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  // Without WebGL the gradient behind the canvas is the wallpaper.
  if (!gl) { canvas.remove(); return { canvas: null, picture: () => '', rest() {} }; }
  const p = program(gl, FS), U = n => gl.getUniformLocation(p, n), res = U('res'), time = U('t'), look = U('look');
  gl.useProgram(p);
  const goal = [0, 0], at = [0, 0]; let seen = true, still = false, last = 0;
  const draw = () => {
    const k = Math.min(1, 1500 / canvas.clientWidth), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
    if (!w) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    for (const a of [0, 1]) at[a] += (goal[a] - at[a]) * .06;
    gl.uniform2f(res, w, h); gl.uniform1f(time, performance.now() / 1000); gl.uniform2f(look, ...at); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  draw(); new ResizeObserver(draw).observe(canvas);
  if (!calm) {
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
    addEventListener('pointermove', e => { goal[0] = e.clientX / innerWidth - .5; goal[1] = .5 - e.clientY / innerHeight; });
    const loop = now => { requestAnimationFrame(loop); if (seen && !still && !document.hidden && now - last > 30) { last = now; draw(); } }; // the mist is slow: 30 a second is plenty
    requestAnimationFrame(loop);
  }
  return { canvas, rest(on) { still = on; }, picture() { draw(); return canvas.toDataURL('image/jpeg', .85); } };
}
