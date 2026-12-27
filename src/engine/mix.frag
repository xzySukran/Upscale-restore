#version 300 es
// Gabungkan dua klip: posisi, putaran, blur gerak, topeng transisi, distorsi, dan cahaya.
precision highp float;
in vec2 vUv; out vec4 frag;
uniform sampler2D uA, uB;
uniform vec2 uSize;
uniform vec4 uMoveA, uMoveB;     // x, y, skala, putar (radian)
uniform vec4 uFxA, uFxB;         // opasitas, pecah warna, terang, kabur
uniform vec4 uBlurA, uBlurB;     // blur gerak x, y, zoom, putar
uniform vec2 uStretchA, uStretchB;
uniform float uP, uSoft, uInvert, uTop, uMirror, uSeed, uWarpAmt;
uniform int uShape, uWarp;
uniform vec4 uShapeP;
uniform vec4 uTint;              // warna, kekuatan
uniform vec4 uSweep;             // cahaya yang menyapu: sudut, posisi, lebar, kekuatan
uniform vec3 uSweepColor, uBack;

const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .22; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

vec2 warp(vec2 uv, float aspect) {
  float k = uWarpAmt; vec2 q = (uv - .5) * vec2(aspect, 1);
  if (uWarp == 1) uv += vec2(sin(uv.y * 18. + uSeed) , cos(uv.x * 14. + uSeed)) * .05 * k;                                // ombak
  else if (uWarp == 2) { float row = floor(uv.y * 14.), r = hash(vec2(row, floor(uSeed))); if (r > .45) uv.x += (hash(vec2(row, floor(uSeed) + 9.)) - .5) * .5 * k; }   // blok glitch
  else if (uWarp == 3) { float n = mix(320., 9., sqrt(k)); vec2 g = vec2(n * aspect, n); uv = (floor(uv * g) + .5) / g; }  // piksel
  else if (uWarp == 4) { float d = length(q); uv += normalize(q + 1e-5) / vec2(aspect, 1) * sin(d * 34. - uSeed * 1.4) * .04 * k; }  // riak
  else if (uWarp == 5) { float d = length(q); q = rot(k * 5. * exp(-d * 2.6)) * q; uv = q / vec2(aspect, 1) + .5; }          // pusaran
  else if (uWarp == 6) uv.y += (hash(vec2(floor(uv.x * 12.), 3.)) - .5) * 1.1 * k;                                        // irisan tegak
  else if (uWarp == 7) { float d = length(q); q *= 1. + (d * d - .25) * 1.8 * k; uv = q / vec2(aspect, 1) + .5; }           // cembung
  else if (uWarp == 8) uv += (vec2(fbm(uv * 5. + uSeed * .1), fbm(uv * 5. + 40.)) - .5) * .5 * k;                          // cair
  else if (uWarp == 9) { float y = floor(uv.y * 240.); uv.x += (hash(vec2(y, uSeed)) - .5) * .12 * k + sin(uv.y * 5. + uSeed) * .04 * k; }  // pita VHS
  return uv;
}

vec4 look(sampler2D tex, vec2 uv, vec4 move, vec4 fx, vec4 blur, vec2 stretch) {
  float aspect = uSize.x / uSize.y; vec2 A = vec2(aspect, 1);
  if (uWarp > 0 && uWarpAmt > .001) uv = warp(uv, aspect);
  vec2 q = rot(move.w) * ((uv - .5 - move.xy) * A) / (max(move.z, .001) * stretch);
  bool busy = dot(abs(blur), vec4(1)) > .002;
  int n = busy ? 18 : 1;
  vec3 sum = vec3(0); float cover = 0., jitter = busy ? hash(gl_FragCoord.xy) : .5;
  float lod = fx.w * 6.;
  for (int i = 0; i < n; i++) {
    float t = busy ? (float(i) + jitter) / float(n) - .5 : 0.;
    vec2 s = rot(blur.w * t) * q * (1. + blur.z * t) + blur.xy * A * t;
    s = s / A + .5;
    vec2 px = 1. / uSize / max(move.z, .001), edge = smoothstep(-px * .5, px * .5, s) * smoothstep(-px * .5, px * .5, 1. - s);
    float in1 = uMirror > .5 ? 1. : edge.x * edge.y;
    if (uMirror > .5) s = abs(mod(s + 1., 2.) - 1.);
    vec3 c;
    if (fx.y > .0005) { vec2 o = vec2(fx.y, 0); c = vec3(textureLod(tex, s + o, lod).r, textureLod(tex, s, lod).g, textureLod(tex, s - o, lod).b); }
    else if (lod > .01) { c = vec3(0); for (int k = 0; k < 9; k++) c += textureLod(tex, s + vec2(k % 3 - 1, k / 3 - 1) * exp2(lod) * .7 / uSize, lod).rgb / 9.; }
    else c = texture(tex, s).rgb;
    sum += c * in1; cover += in1;
  }
  return vec4(sum / max(cover, .0001) * fx.z, cover / float(n) * fx.x);
}

/** 0 = berubah paling awal, 1 = paling akhir. */
float order(vec2 uv) {
  float aspect = uSize.x / uSize.y, a = uShapeP.x, n = max(uShapeP.y, 1.); vec2 q = (uv - .5) * vec2(aspect, 1), c = q - vec2(uShapeP.z * aspect, uShapeP.w);
  vec2 dir = vec2(cos(a), sin(a)), far = vec2(aspect, 1) * .5; float reach = abs(dir.x) * far.x + abs(dir.y) * far.y, line = dot(q, dir) / reach * .5 + .5;
  float R = length(far + abs(vec2(uShapeP.z * aspect, uShapeP.w)));
  if (uShape == 1) return line;
  if (uShape == 2) return length(c) / R;
  if (uShape == 3) return fract((atan(c.y, c.x) - a) / (2. * PI) * n + 1.);
  if (uShape == 4) return fract(line * n * .9999);
  if (uShape == 5) { vec2 g = floor(uv * vec2(n * aspect, n)); return hash(g + 5.); }
  if (uShape == 6) { c = rot(a) * c; return (abs(c.x) + abs(c.y)) / (R * 1.42); }
  if (uShape == 7) return clamp((fbm(q * n + a) - .22) * 1.8, 0., 1.);
  if (uShape == 8) return dot(texture(uA, uv).rgb, vec3(.3, .59, .11));
  if (uShape == 9) return abs(line - .5) * 2.;
  if (uShape == 10) { float t = atan(c.x, c.y) + a, s = cos(floor(.5 + t / (2. * PI / n)) * (2. * PI / n) - t) * length(c); return s / R; }                    // segi banyak
  if (uShape == 11) { float t = atan(c.x, c.y) + a, k = abs(fract(t * n / (2. * PI)) - .5) * 2.; return length(c) / (R * 2.2) / mix(.42, 1., pow(k, .9)); }   // bintang
  if (uShape == 12) { vec2 h = c * vec2(1.05, 1.) + vec2(0, .06); h.y = -h.y; float x = abs(h.x); return length(vec2(x * 1.08, h.y - sqrt(x) * .5 + .1)) / (R * 1.25); }   // hati
  if (uShape == 13) return clamp(line + (sin((q.x * dir.y - q.y * dir.x) * n * 6.283) * .06), 0., 1.);                                                        // tepi ombak
  if (uShape == 14) return fract(atan(c.y, c.x) / (2. * PI) + length(c) * n + 1.) * .5 + length(c) / R * .5;                                                 // spiral
  if (uShape == 15) return max(abs(c.x) / (far.x + abs(uShapeP.z * aspect)), abs(c.y) / (.5 + abs(uShapeP.w)));                                              // kotak
  if (uShape == 16) { vec2 g = floor(uv * vec2(n * aspect, n)), m = vec2(n * aspect, n); return clamp(dot((g + .5) / m - .5, dir) / (abs(dir.x) + abs(dir.y)) + .5, 0., 1.) * .8 + hash(g) * .2; }   // ubin berurutan
  if (uShape == 17) return clamp(line * .7 + fbm(q * n) * .3, 0., 1.);                                                                                       // tepi sobek
  if (uShape == 18) { vec2 g = fract(uv * vec2(n * aspect, n)) - .5; return clamp(length(g) * 1.1 + line * .2, 0., 1.); }                                      // titik cetak
  return 0.;
}

void main() {
  vec4 a = look(uA, vUv, uMoveA, uFxA, uBlurA, uStretchA), b = look(uB, vUv, uMoveB, uFxB, uBlurB, uStretchB);
  float m = uP;
  if (uShape > 0) { float f = order(vUv); if (uInvert > .5) f = 1. - f; float s = max(uSoft, .002); m = uP <= 0. ? 0. : uP >= 1. ? 1. : 1. - smoothstep(uP * (1. + s) - s, uP * (1. + s), f); }
  vec3 color = uTop > .5
    ? mix(mix(uBack, b.rgb, b.a), a.rgb, a.a * (1. - m))
    : mix(mix(uBack, a.rgb, a.a), mix(uBack, b.rgb, b.a), m);
  if (uTop > 1.5) color = mix(mix(uBack, a.rgb, a.a), b.rgb, b.a * m);
  color = mix(color, uTint.rgb, uTint.a);
  if (uSweep.w > .001) {
    vec2 q = (vUv - .5) * vec2(uSize.x / uSize.y, 1); float d = dot(q, vec2(cos(uSweep.x), sin(uSweep.x))) - uSweep.y;
    float g = exp(-d * d / (uSweep.z * uSweep.z)) * (.7 + .5 * fbm(q * 2.5 + uSweep.y));
    color = 1. - (1. - color) * (1. - clamp(uSweepColor * g * uSweep.w, 0., 1.));
  }
  frag = vec4(color, 1);
}
