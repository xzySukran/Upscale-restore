import { feed, link } from './mix.js';

// Frame antara untuk slow motion: baca arah gerak tiap titik (optical flow), lalu geser kedua frame ke posisi tengahnya.
const VERTEX = `#version 300 es
uniform float uFlip; out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = vec2(p.x, mix(p.y, 1. - p.y, uFlip)); gl_Position = vec4(p * 2. - 1., 0, 1); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int;
in vec2 vUv; out vec4 frag; uniform sampler2D uA, uB, uF, uG; uniform vec2 uPx; uniform float uLod, uT, uNew;`;
/** Lucas-Kanade: satu perbaikan arah gerak di satu tingkat ketelitian. */
const SOLVE = `${HEAD}
vec3 a(vec2 p) { return textureLod(uA, p, uLod).rgb; } vec3 b(vec2 p) { return textureLod(uB, p, uLod).rgb; }
void main() {
  vec2 flow = uNew > .5 ? vec2(0) : texture(uF, vUv).xy; mat2 H = mat2(0); vec2 g = vec2(0);
  for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
    vec2 o = vec2(x, y) * uPx, p = vUv + o, q = p + flow; float w = exp(-float(x * x + y * y) / 9.);
    vec3 gx = (a(p + vec2(uPx.x, 0)) - a(p - vec2(uPx.x, 0)) + b(q + vec2(uPx.x, 0)) - b(q - vec2(uPx.x, 0))) * .25;
    vec3 gy = (a(p + vec2(0, uPx.y)) - a(p - vec2(0, uPx.y)) + b(q + vec2(0, uPx.y)) - b(q - vec2(0, uPx.y))) * .25;
    vec3 d = a(p) - b(q); float r = w / (1. + dot(d, d) * 14.);
    H += r * mat2(dot(gx, gx), dot(gx, gy), dot(gx, gy), dot(gy, gy)); g += r * vec2(dot(gx, d), dot(gy, d));
  }
  H[0][0] += .0016; H[1][1] += .0016;
  vec2 step = inverse(H) * g; float n = length(step); step *= min(1., 1.6 / max(n, 1e-6));
  frag = vec4(flow + step * uPx, 0, 1);
}`;
/** Haluskan arah gerak, tetapi jangan menyeberang tepi benda. */
const SMOOTH = `${HEAD}
void main() {
  vec3 c = textureLod(uA, vUv, uLod).rgb; vec2 sum = vec2(0); float n = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 p = vUv + vec2(x, y) * uPx; vec3 d = textureLod(uA, p, uLod).rgb - c; float w = exp(-dot(d, d) * 60. - float(x * x + y * y) / 5.);
    sum += texture(uF, p).xy * w; n += w;
  }
  frag = vec4(sum / n, 0, 1);
}`;
const BLEND = `${HEAD}
void main() {
  vec2 pa = vUv, pb = vUv;
  for (int i = 0; i < 4; i++) { pa = vUv - uT * texture(uF, pa).xy; pb = vUv - (1. - uT) * texture(uG, pb).xy; }
  vec2 fa = texture(uF, pa).xy, gb = texture(uG, pb).xy;
  // Titik yang tertutup benda lain di salah satu frame diambil dari frame yang masih melihatnya.
  float ea = length((fa + texture(uG, pa + fa).xy) / uPx), eb = length((gb + texture(uF, pb + gb).xy) / uPx);
  float wa = (1. - uT) * (exp(-ea * ea * .35) + .002), wb = uT * (exp(-eb * eb * .35) + .002);
  frag = vec4((textureLod(uA, pa, 0.).rgb * wa + textureLod(uB, pb, 0.).rgb * wb) / (wa + wb), 1);
}`;

export class Flow {
  #gl; #p = {}; #tex = {}; #fbo; #levels = []; #size = [0, 0]; #cut = false; #probe = new OffscreenCanvas(64, 18).getContext('2d', { willReadFrequently: true });
  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.#gl = this.canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('Kartu grafis ini tidak mendukung slow motion halus.');
    gl.bindVertexArray(gl.createVertexArray());
    for (const [name, text] of [['solve', SOLVE], ['smooth', SMOOTH], ['blend', BLEND]]) this.#p[name] = link(gl, VERTEX, text);
    this.#fbo = gl.createFramebuffer();
    for (const n of ['a', 'b']) this.#tex[n] = this.#texture(gl.LINEAR_MIPMAP_LINEAR);
    for (const n of ['f0', 'f1', 'g0', 'g1']) this.#tex[n] = this.#texture(gl.LINEAR);
  }
  #texture(filter) {
    const gl = this.#gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, filter]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  #draw({ program, at }, textures, values, to, w, h) {
    const gl = this.#gl;
    textures.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? this.#fbo : null);
    if (to) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);
    feed(gl, at, { uA: 0, uB: 1, uF: 2, uG: 3, uFlip: 0, ...values });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Baca gerak dari frame a ke b, dan sebaliknya. */
  read(a, b) {
    const gl = this.#gl, { width: W, height: H } = a, tex = this.#tex;
    for (const [n, src] of [['a', a], ['b', b]]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[n]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); }
    // Pergantian adegan tidak punya arah gerak. Di situ pakai frame terdekat saja.
    this.#probe.drawImage(a, 0, 0, 32, 18); this.#probe.drawImage(b, 32, 0, 32, 18);
    const { data } = this.#probe.getImageData(0, 0, 64, 18);
    let gap = 0;
    for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) gap += Math.abs(data[(y * 64 + x) * 4 + 1] - data[(y * 64 + x + 32) * 4 + 1]);
    this.#cut = gap / 576 > 46;
    if (this.#cut) return;
    const finest = Math.max(0, Math.round(Math.log2(Math.min(W, H) / 300))), coarsest = Math.max(finest, Math.floor(Math.log2(Math.min(W, H) / 9)));
    for (const [n, from, to] of [['f', tex.a, tex.b], ['g', tex.b, tex.a]]) {
      let now = 0;
      for (let level = coarsest; level >= finest; level--) {
        const w = Math.max(1, W >> level), h = Math.max(1, H >> level), values = { uPx: [1 / w, 1 / h], uLod: level };
        for (let i = 0; i < 3; i++) for (const step of ['solve', 'smooth']) {
          const target = tex[n + (1 - now)];
          gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, target);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
          gl.bindTexture(gl.TEXTURE_2D, null);
          this.#draw(this.#p[step], [from, to, tex[n + now]], { ...values, uNew: +(level === coarsest && !i && step === 'solve') }, target, w, h);
          now = 1 - now;
        }
      }
      this[n] = tex[n + now];
      this.#size = [Math.max(1, W >> finest), Math.max(1, H >> finest)];
    }
  }
  /** Gambar di antara kedua frame. t: 0 = frame pertama, 1 = frame kedua. */
  at(t) {
    const w = this.width, h = this.height;
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    this.#draw(this.#p.blend, [this.#tex.a, this.#tex.b, this.f, this.g], { uPx: [1 / this.#size[0], 1 / this.#size[1]], uT: t, uFlip: 1 }, null, w, h);
    return this.canvas;
  }
  /** Frame antara a dan b. Gerak hanya dibaca sekali untuk satu pasangan frame. */
  between(a, b, key, t) {
    if (this.key !== key) { this.key = key; Object.assign(this, { width: a.width, height: a.height }); this.read(a, b); }
    return this.#cut ? t < .5 ? a : b : this.at(t);
  }
  dispose() { this.#gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
