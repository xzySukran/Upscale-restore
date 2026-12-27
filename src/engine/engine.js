import { effectById, NEUTRAL } from '../data/effects.js';
import { adapt } from '../lib/adapt.js';
import { gradeColor, toRgb } from '../lib/color.js';
import { tweaked } from '../lib/tweak.js';
import { shadowObjects } from '../lib/objects.js';
import mainSource from './shader.frag?raw';

const VERTEX = `#version 300 es
uniform float uFlip; out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, mix(p.y, 1. - p.y, uFlip));
  gl_Position = vec4(p * 2. - 1., 0, 1);
}`;
const BLUR = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 frag;
uniform sampler2D uTex; uniform vec2 uStep; uniform float uLod;
void main() {
  vec3 sum = vec3(0); float n = 0.;
  for (int i = -6; i <= 6; i++) {
    float w = exp(-float(i * i) / 14.);
    sum += textureLod(uTex, vUv + uStep * float(i), uLod).rgb * w; n += w;
  }
  frag = vec4(sum / n, 1);
}`;

const rad = d => d * Math.PI / 180;

/** Terjemahkan hasil edit menjadi nilai uniform. Tidak mengubah `edit`. */
export function uniformsFor(edit, scene) {
  const fx = effectById.get(edit.effect) ?? effectById.get('normal');
  const own = tweaked(fx.look, edit.tweak), look = edit.adapt && scene && fx.cat !== 'classic' ? adapt(own, scene) : own;
  const { sun, shadow, color, adjust, digicam } = edit;
  const u = { ...NEUTRAL, ...look, uAmount: edit.amount / 100 };
  delete u.sun;
  u.leaf = [rad(look.leaf[0]), look.leaf[1], look.leaf[2]];
  if (fx.digicam) Object.assign(u, {
    flash: digicam.flash / 100, lens: digicam.lens / 100, flare: +digicam.flare,
    grain: digicam.noise ? .1 : 0, vignette: digicam.vignette ? .3 : 0,
  });
  for (const [key, value] of Object.entries(adjust)) u['a' + key[0].toUpperCase() + key.slice(1)] = value / 100;
  u.aBrightness *= 1.4; u.aVignette *= .8; u.aGrain *= .5;

  const auto = look.sun * u.uAmount, light = scene?.light ?? { x: .5, y: .1 };
  u.uSun = sun.on ? [sun.x, sun.y, sun.power / 100, sun.warm / 100] : [light.x, light.y, auto, .9];
  u.uRays = sun.on ? sun.rays / 100 : .25;

  const casting = shadowObjects(edit, scene), a = rad(shadow.angle), length = shadow.length / 100;
  // Sudut 90 = lurus ke arah kamera, 270 = menjauh. Mendekati mendatar tetap diberi sedikit kedalaman.
  const down = Math.sin(a), depth = Math.sign(down || 1) * Math.max(.14, Math.abs(down)) * .55;
  const four = pick => [0, 1, 2, 3].map(i => casting[i] ? pick(casting[i]) : 0);
  u.uDirection = [Math.cos(a) * length * 1.3, depth * length, Math.cos(a) * length, down * length];
  u.uShadow = [shadow.soft / 100, shadow.on ? shadow.power / 100 : 0];
  u.uGround = four(o => o.ground);
  u.uWall = four(o => +!o.standing);
  u.uCount = casting.length;
  const list = color.list.slice(0, 8);
  u.uPickCount = list.length;
  u.uPick = list.flatMap(c => toRgb(c.hex));
  u.uPickRange = list.map(c => c.range / 360);
  u.uPickEdit = list.flatMap(c => [(c.x - c.y) / 2, c.strength / 100, c.tint / 100, c.found ? 1 : 2]);
  u.uOthers = list.some(c => c.found) ? color.others / 100 : 0;

  for (const [name, key] of [['uGradeLo', 'shadows'], ['uGradeMid', 'mids'], ['uGradeHi', 'highlights']]) u[name] = gradeColor(edit.grade[key]);
  const masks = [0, 1, 2].map(i => edit.masks[i]).map(m => m?.on ? m : null), pick = (m, k) => (m?.[k] ?? 0) / 100;
  u.uBrushTone = masks.flatMap(m => [pick(m, 'brightness') * 1.4, pick(m, 'contrast'), pick(m, 'saturation'), pick(m, 'temperature')]);
  u.uBrushDetail = masks.flatMap(m => [pick(m, 'clarity'), pick(m, 'blur')]);
  u.uBackBlur = scene?.objects[edit.object] ? edit.blur / 100 : 0;
  return u;
}

export class Engine {
  #gl; #main; #blur; #tex = {}; #buffers = []; #fbo; #size = [1, 1]; #held = ''; #blurSize = []; #hasMask = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.#gl = this.canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Browser ini tidak mendukung WebGL2. Perbarui Chrome lalu coba lagi.');
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindVertexArray(gl.createVertexArray());
    this.#main = this.#program(mainSource);
    this.#blur = this.#program(BLUR);
    this.#fbo = gl.createFramebuffer();
    for (const name of ['source', 'mask', 'objects', 'curve', 'brush']) this.#tex[name] = this.#texture(name === 'source');
    this.setMask(null);
    this.setCurve(null);
    this.setBrush(null);
  }

  get maxSize() { return this.#gl.getParameter(this.#gl.MAX_TEXTURE_SIZE); }

  #program(fragment) {
    const gl = this.#gl, program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const uniforms = {};
    for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const { name, type, size } = gl.getActiveUniform(program, i);
      uniforms[name.replace('[0]', '')] = { at: gl.getUniformLocation(program, name), type, size };
    }
    return { program, uniforms };
  }

  #texture(mips) {
    const gl = this.#gl, texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return texture;
  }

  #set({ uniforms }, values) {
    const gl = this.#gl;
    for (const [name, value] of Object.entries(values)) {
      const u = uniforms[name];
      if (!u) continue;
      const list = u.size > 1;
      if (list && !value.length) continue;
      if (u.type === gl.INT) gl.uniform1i(u.at, value);
      else if (u.type === gl.FLOAT) list ? gl.uniform1fv(u.at, value) : gl.uniform1f(u.at, value);
      else if (u.type === gl.SAMPLER_2D) gl.uniform1i(u.at, value);
      else if (u.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(u.at, true, value);
      else gl[`uniform${{ [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4 }[u.type]}fv`](u.at, value);
    }
  }

  #bind(unit, texture) {
    this.#gl.activeTexture(this.#gl.TEXTURE0 + unit);
    this.#gl.bindTexture(this.#gl.TEXTURE_2D, texture);
  }

  /** Terima gambar, kanvas, elemen video, atau VideoFrame. */
  setSource(source, width, height) {
    const gl = this.#gl;
    this.#size = [width, height];
    this.#bind(0, this.#tex.source);
    // Ukuran yang sama memakai tekstur yang sama. Membuat tekstur baru tiap frame video membuat HP tersendat.
    const held = source instanceof HTMLCanvasElement ? `${source.width}x${source.height}` : '';
    if (held && held === this.#held) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.#held = held;
    gl.generateMipmap(gl.TEXTURE_2D);

    // Dua versi kabur: halus (halasi, clarity) dan lebar (kabut, bloom).
    // Frame yang sudah dikecilkan untuk pratinjau tidak butuh versi kabur yang lebih besar dari dirinya.
    const short = Math.min(width, height), most = held ? Math.min(source.width, source.height) : Infinity;
    [[512, .0022], [128, .012]].forEach(([size, spread], i) => {
      const k = Math.min(size, most) / short, w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
      const pair = this.#buffers[i] ??= [this.#texture(), this.#texture()];
      if (this.#blurSize[i] !== `${w}x${h}`) for (const t of pair) {
        this.#bind(1, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      this.#blurSize[i] = `${w}x${h}`;
      gl.useProgram(this.#blur.program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.#fbo);
      gl.viewport(0, 0, w, h);
      [[this.#tex.source, pair[0], [spread * short / width, 0]], [pair[0], pair[1], [0, spread * short / height]]].forEach(([from, to, step], pass) => {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
        this.#bind(0, from);
        this.#set(this.#blur, { uTex: 0, uStep: step, uLod: pass ? 0 : Math.max(0, Math.log2(spread * short)), uFlip: 0 });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    });
  }

  /** masks: {regions, objects, size} dari maskFor(), atau null. */
  setMask(masks) {
    const gl = this.#gl, size = masks?.size ?? 1, none = new Uint8Array(4);
    this.#hasMask = !!masks;
    for (const [texture, data] of [[this.#tex.mask, masks?.regions], [this.#tex.objects, masks?.objects]]) {
      this.#bind(3, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data ?? none);
    }
  }

  /** lut: Uint8Array 256 x RGBA, atau null untuk kurva lurus. */
  setCurve(lut) {
    const gl = this.#gl;
    this.#bind(3, this.#tex.curve);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut ?? Uint8Array.from({ length: 1024 }, (_, i) => i >> 2));
  }

  /** canvas: hasil lukisan kuas (R, G, B = kuas 1 sampai 3), atau null. */
  setBrush(canvas) {
    const gl = this.#gl;
    this.#bind(3, this.#tex.brush);
    if (canvas) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  render(uniforms, { width = this.#size[0], height = this.#size[1], seed = 0, split = 0 } = {}) {
    const gl = this.#gl;
    if (this.canvas.width !== width || this.canvas.height !== height) Object.assign(this.canvas, { width, height });
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.#main.program);
    [this.#tex.source, this.#buffers[0][1], this.#buffers[1][1], this.#tex.mask, this.#tex.objects, this.#tex.curve, this.#tex.brush].forEach((t, i) => this.#bind(i, t));
    this.#set(this.#main, {
      ...uniforms, uTex: 0, uBlur: 1, uGlow: 2, uMask: 3, uObjects: 4, uCurve: 5, uBrush: 6, uFlip: 1,
      uSize: [width, height], uSeed: seed, uSplit: split, uMaskOn: +this.#hasMask,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  }

  get canvases() { return [this.canvas]; }
  get lost() { return this.#gl.isContextLost(); }
  /** Lepaskan gambar besar dari memori, mesinnya tetap siap dipakai. */
  rest() { this.setSource(new ImageData(1, 1), 1, 1); this.setBrush(null); this.setMask(null); Object.assign(this.canvas, { width: 1, height: 1 }); }
  dispose() { this.#gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
