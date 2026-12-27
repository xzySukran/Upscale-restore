import source from './mix.frag?raw';

const VERTEX = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

export function link(gl, vertex, fragment) {
  const program = gl.createProgram(), at = {};
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name, type } = gl.getActiveUniform(program, i); at[name] = [gl.getUniformLocation(program, name), type]; }
  return { program, at };
}
export function feed(gl, at, values) {
  for (const [name, v] of Object.entries(values)) {
    const u = at[name];
    if (!u) continue;
    if (u[1] === gl.INT || u[1] === gl.SAMPLER_2D) gl.uniform1i(u[0], v);
    else if (u[1] === gl.FLOAT) gl.uniform1f(u[0], v);
    else gl[`uniform${v.length}fv`](u[0], v);
  }
}

/** Keadaan diam satu klip. Animasi dan transisi menambah nilai di atasnya. */
export const still = () => ({ x: 0, y: 0, s: 1, r: 0, alpha: 1, split: 0, light: 1, blur: 0, bx: 0, by: 0, bz: 0, br: 0, sx: 1, sy: 1 });

export class Mixer {
  #gl; #main; #tex; #filled = [false, false];
  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.#gl = this.canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Browser ini tidak mendukung WebGL2. Perbarui Chrome lalu coba lagi.');
    gl.bindVertexArray(gl.createVertexArray());
    this.#main = link(gl, VERTEX, source);
    this.#tex = [0, 1].map(() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      return t;
    });
  }
  /** a, b: kanvas klip (b boleh null). state: hasil dari frameState(). */
  render(a, b, st, width, height) {
    const gl = this.#gl;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    gl.viewport(0, 0, width, height);
    [a, b].forEach((c, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.#tex[i]);
      if (c) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); }
    });
    gl.useProgram(this.#main.program);
    const set = (n, l) => ({ [`uMove${n}`]: [l.x, l.y, l.s, l.r], [`uFx${n}`]: [l.alpha, l.split, l.light, l.blur], [`uBlur${n}`]: [l.bx, l.by, l.bz, l.br], [`uStretch${n}`]: [l.sx, l.sy] });
    feed(gl, this.#main.at, {
      uA: 0, uB: 1, uSize: [width, height], ...set('A', st.a), ...set('B', st.b ?? still()), uP: b ? st.p ?? 0 : 0, uSoft: st.soft ?? 0, uInvert: +!!st.invert, uTop: st.top ?? 0, uMirror: +!!st.mirror,
      uSeed: st.seed ?? 0, uWarp: st.warp ?? 0, uWarpAmt: st.warpAmt ?? 0, uShape: b ? st.shape ?? 0 : 0, uShapeP: st.shapeP ?? [0, 1, 0, 0], uTint: st.tint ?? [0, 0, 0, 0],
      uSweep: st.sweep ?? [0, 0, 1, 0], uSweepColor: st.sweepColor ?? [1, 1, 1], uBack: st.back ?? [0, 0, 0],
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  }
  get canvases() { return [this.canvas]; }
  get lost() { return this.#gl.isContextLost(); }
  dispose() { this.#gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
