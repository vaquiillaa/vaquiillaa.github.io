import shapes from './glyphs.js';
/* Compiles without stopping the page where the browser can do it in the background. */
export async function program(gl, fs, vs = '#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }') {
  const p = gl.createProgram(), later = gl.getExtension('KHR_parallel_shader_compile'), made = [];
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); made.push(s);
  }
  gl.linkProgram(p);
  while (later && !gl.isContextLost() && !gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 30));
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) + made.map(s => gl.getShaderInfoLog(s)).join('')); return p;
}
export function texture(gl, unit, min = gl.LINEAR) {
  gl.activeTexture(gl.TEXTURE0 + unit); const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return x;
}
/* Paints the letters exactly where the browser put them (offset by dx, dy), with the font's own outlines. */
export function paintName(g, all, box, dx = 0, dy = 0) {
  const fs = parseFloat(getComputedStyle(all[0]).fontSize);
  for (const i of all) {
    const r = i.getBoundingClientRect(), base = r.top - box.top + r.height / 2 + (.878 - .21) / 2 * fs; // ascent and descent of Archivo
    g.save(); g.translate(r.left - box.left + dx, base + dy); g.scale(fs / 1000, fs / 1000); g.fill(new Path2D(shapes[i.textContent])); g.restore();
  }
}
