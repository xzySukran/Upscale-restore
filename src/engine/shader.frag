#version 300 es
// Satu shader untuk preview, thumbnail, foto ekspor, dan video, jadi hasilnya sama.
// Semua ukuran relatif terhadap sisi pendek foto, bukan piksel.
precision highp float;
in vec2 vUv;
out vec4 frag;

uniform sampler2D uTex, uBlur, uGlow, uMask, uObjects; // uMask: R langit, G daun, B objek terpilih, A orang
uniform vec2 uSize;
uniform float uSeed, uMaskOn, uAmount, uSplit;

// Preset
uniform mat3 uMat;
uniform vec3 uOffset;
uniform float exposure, contrast, saturation, temp, tint, highlights, shadows, fade, roll;
uniform vec3 shadowTint, midTint, highTint, leaf, skyTint;
uniform float skyLum, haze, bloom, halation, grain, scratch, vignette, aberration, scan, leak, flash, flare, lens, soft;
uniform vec3 hazeColor, leakColor, skyTop, skyLow;
uniform float dusk, protect;  // dusk: langit diganti gradasi senja/malam; protect: lampu dan matahari tetap terang

// Pengaturan pengguna
uniform float aBrightness, aContrast, aSaturation, aTemperature, aGrain, aVignette, aHighlights, aShadows, aClarity, aVibrance, aTint, aWhites, aBlacks, aSharpen, aDenoise;
uniform vec4 uSun;       // x, y, kekuatan, hangat
uniform float uRays;
uniform vec2 uShadow;    // kabur, kekuatan
uniform vec4 uDirection; // xy: jatuh di tanah (y positif = ke arah kamera), zw: jatuh di dinding
uniform vec4 uGround, uWall; // per objek: garis tanah, 1 = kaki tidak terlihat
uniform int uCount;
// Beberapa warna bisa diedit sekaligus; tiap warna punya nilainya sendiri.
const int COLORS = 8;
uniform int uPickCount;
uniform vec3 uPick[COLORS];
uniform vec4 uPickEdit[COLORS]; // gelap(-1) terang(+1), kekuatan warna, kekuatan efek, mode (1 ada di gambar, 2 jadi efek)
uniform float uPickRange[COLORS], uOthers;
uniform float uBackBlur;
uniform sampler2D uCurve;            // kurva nada per kanal
uniform vec3 uGradeLo, uGradeMid, uGradeHi;
uniform sampler2D uBrush;            // R, G, B = kuas 1, 2, 3
uniform vec4 uBrushTone[3];          // kecerahan, kontras, saturasi, suhu
uniform vec2 uBrushDetail[3];        // ketegasan, kabur


const vec3 LUMA = vec3(.2126, .7152, .0722);
float lum(vec3 c) { return dot(c, LUMA); }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 19.) * .2; }
vec3 screen(vec3 a, vec3 b) { return 1. - (1. - clamp(a, 0., 1.)) * (1. - clamp(b, 0., 1.)); }
vec4 maskAt(vec2 uv) { return texture(uMask, uv) * uMaskOn; }

vec3 hueRotate(vec3 c, float a) {
  const vec3 k = vec3(.57735);
  float s = sin(a), co = cos(a);
  return c * co + cross(k, c) * s + k * dot(k, c) * (1. - co);
}
float hueOf(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), d = hi - min(c.r, min(c.g, c.b));
  if (d < 1e-4) return 0.;
  float h = hi == c.r ? mod((c.g - c.b) / d, 6.) : hi == c.g ? (c.b - c.r) / d + 2. : (c.r - c.g) / d + 4.;
  return h / 6.;
}
float satOf(vec3 c) {
  float hi = max(c.r, max(c.g, c.b));
  return hi < 1e-4 ? 0. : (hi - min(c.r, min(c.g, c.b))) / hi;
}

// Hitam dan putih tetap di tempatnya, jadi detail gelap tidak hilang.
vec3 tone(vec3 c, float con, float hi, float sh) {
  c = clamp(c, 0., 1.);
  float L = lum(c);
  c = pow(c + 1e-5, vec3(exp2(-sh * (1. - L) * (1. - L) * 1.2 - hi * L * L * 1.2)));
  vec3 s = c * c * (3. - 2. * c);
  return con >= 0. ? mix(c, s, con) : mix(c, c * .5 + .25, -con);
}
vec3 whiteBalance(vec3 c, float t, float g) {
  float L = lum(c);
  c *= vec3(1. + t * .22, 1. - g * .14, 1. - t * .26);
  return c * (L + 1e-4) / (lum(c) + 1e-4);
}

// Rona menurut mata: hijau daun sering bernilai kuning-hijau, jadi jarak antarwarna diregangkan. Sama dengan lib/color.js.
const float RAW[12] = float[](0.,0.0556,0.1333,0.1583,0.3611,0.4444,0.5139,0.5972,0.6944,0.7917,0.9167,1.);
const float EYE[12] = float[](0.,0.0972,0.2361,0.3222,0.4167,0.4583,0.5694,0.6667,0.7639,0.8611,0.9444,1.);
float eyeHue(float h) {
  for (int i = 1; i < 12; i++) if (h <= RAW[i]) return mix(EYE[i - 1], EYE[i], (h - RAW[i - 1]) / (RAW[i] - RAW[i - 1]));
  return h;
}
/** Seberapa cocok sebuah piksel dengan warna pilihan. Rumusnya sama dengan match() di lib/color.js. */
float pickMatch(vec3 c, vec3 target_, float range) {
  vec2 k = vec2(max(c.r, max(c.g, c.b)), min(c.r, min(c.g, c.b)));
  float chroma = k.x - k.y, target = max(target_.r, max(target_.g, target_.b)) - min(target_.r, min(target_.g, target_.b));
  if (target < .1) return (1. - smoothstep(.1, .22, chroma)) * (1. - smoothstep(range * 1.2, range * 2., abs(lum(c) - lum(target_))));
  float dh = abs(fract(eyeHue(hueOf(c)) - eyeHue(hueOf(target_)) + .5) - .5);
  return (1. - smoothstep(range * .7, range, dh)) * smoothstep(.12, .3, satOf(c)) * smoothstep(.04, .12, chroma);
}
/**
 * Dari titik tengah: ke hitam makin gelap, ke putih makin cerah.
 * Yang dinaikkan adalah kecerahan warnanya sendiri, jadi merah menjadi merah cerah (bukan putih) dan tekstur tetap ada.
 */
vec3 blackWhite(vec3 c, float v) {
  if (v <= 0.) return c * exp2(v * 2.8);
  float top = max(c.r, max(c.g, c.b));
  if (top < 1e-4) return c;
  float goal = pow(top, exp2(-v * 1.25)), gain = min(goal / top, 1. + 5. * v);
  vec3 lit = c * gain;
  return max(mix(vec3(lum(lit)), lit, 1. + .3 * v), 0.);
}

/** Bagian yang cocok dengan warna pilihan. Tetangga hanya ikut dihitung kalau warnanya mirip, jadi tidak melebar melewati tepi objek. */
float pickArea(int k, vec2 uv, vec2 asp, vec3 own) {
  vec3 mean = own * 2.; float n = 2., votes = pickMatch(own, uPick[k], uPickRange[k]) * 2.;
  for (int i = 0; i < 24; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * .008;
    vec3 near = texture(uTex, uv + vec2(cos(a), sin(a)) * r / asp).rgb, d = near - own;
    float w = exp(-dot(d, d) * 200.);
    mean += near * w; votes += pickMatch(near, uPick[k], uPickRange[k]) * w; n += w;
  }
  return .5 * (pickMatch(mean / n, uPick[k], uPickRange[k]) + votes / n);
}

vec3 sampleSource(vec2 uv, float ca) {
  vec2 d = (uv - .5) * ca * .012;
  return vec3(texture(uTex, uv + d).r, texture(uTex, uv).g, texture(uTex, uv - d).b);
}

/** Bayangan satu objek (kanal ke-k di uObjects). Makin jauh dari kaki, makin kabur dan pudar. */
float castShadow(int k, vec2 uv, vec2 asp, float spin) {
  float h = 0.;
  vec2 src;
  if (uWall[k] > .5) src = uv - uDirection.zw * .12 / asp;
  else {
    h = (uv.y - uGround[k]) / uDirection.y;
    if (h < -.01 || h > uGround[k]) return 0.;
    src = vec2(uv.x - h * uDirection.x * asp.y / asp.x, uGround[k] - h);
  }
  float r = uShadow.x * (.004 + .07 * max(h, .12 * uWall[k])), sum = 0.;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.39996 + spin, q = sqrt((float(i) + .5) / 16.) * r;
    vec2 p = src + vec2(cos(a), sin(a)) * q / asp;
    if (p.x >= 0. && p.x <= 1. && p.y >= 0. && p.y <= 1.) sum += smoothstep(.3, .7, texture(uObjects, p)[k]);
  }
  return sum / 16. * exp(-h * .9);
}
float shadowAt(vec2 uv, vec2 asp, vec4 m) {
  vec4 own = texture(uObjects, uv);
  float spin = hash(uv * uSize) * 6.283, light = 1.;
  for (int k = 0; k < uCount; k++) light = min(light, 1. - castShadow(k, uv, asp, spin));
  return (1. - light) * (1. - smoothstep(.35, .65, max(max(own.r, own.g), max(own.b, own.a)))) * (1. - m.r);
}

vec3 sunlight(vec3 c, vec2 uv, vec2 asp, vec4 sun, float rays) {
  vec2 d = (sun.xy - uv) * asp;
  float dist = length(d), open = 0.;
  // Benda gelap di antara titik ini dan matahari menahan sebagian cahaya.
  for (int i = 0; i < 16; i++) {
    vec2 p = clamp(mix(uv, sun.xy, (float(i) + hash(uv * uSize)) / 16.), .001, .999);
    open += max(maskAt(p).r, smoothstep(.35, .85, lum(texture(uBlur, p).rgb)));
  }
  open = mix(.35, 1., open / 16.);
  float ang = atan(d.y, d.x);
  float beam = smoothstep(.38, .8, noise(vec2(ang * 9., 3.)) * .6 + noise(vec2(ang * 23., 8.)) * .4);
  vec3 col = mix(vec3(1., .97, .92), vec3(1., .72, .38), sun.w);
  float glow = exp(-dist * 3.2) * .85 + exp(-dist * 14.) * .7;
  float shaft = beam * exp(-dist * 1.1) * rays * .55;
  c *= mix(vec3(1.), col * 1.18, sun.z * .5 * exp(-dist * .8));
  return screen(c, col * (glow + shaft) * open * sun.z);
}

vec3 colorEdits(vec3 c, vec2 uv, vec2 asp) {
  float touched = 0.;
  vec3 outc = c, own = texture(uTex, uv).rgb;
  for (int k = 0; k < uPickCount; k++) {
    vec4 e = uPickEdit[k];
    if (e.w > 1.5) {                                    // warnanya tidak ada: jadi efek seluruh gambar
      float L = lum(outc);
      vec3 dyed = uPick[k] / max(lum(uPick[k]), .06) * L;
      dyed = mix(dyed, vec3(1.), smoothstep(.6, 1., L) * .6);
      outc = blackWhite(mix(outc, clamp(dyed, 0., 1.), e.z), e.x * .6);
      continue;
    }
    float w = pickArea(k, uv, asp, own);
    touched = max(touched, w);
    vec3 mine = blackWhite(clamp(mix(vec3(lum(outc)), outc, 1. + e.y), 0., 1.), e.x);
    // Hitam, abu-abu, dan putih yang dicerahkan tetap netral; bintik warna di bagian gelap tidak ikut naik.
    vec3 target = uPick[k];
    if (max(target.r, max(target.g, target.b)) - min(target.r, min(target.g, target.b)) < .1) mine = mix(mine, vec3(lum(mine)), max(e.x, 0.) * .85);
    outc = mix(outc, mine, w);
  }
  return mix(outc, vec3(lum(outc)), uOthers * (1. - touched));
}

vec3 brushes(vec3 c, vec3 base, vec3 blur, vec3 wide, vec2 uv) {
  vec3 w = texture(uBrush, uv).rgb;
  for (int k = 0; k < 3; k++) {
    if (w[k] < .004) continue;
    vec4 e = uBrushTone[k];
    vec3 d = c + (base - blur) * uBrushDetail[k].x * .9;
    d = mix(d, d + blur - base, uBrushDetail[k].y);
    d = tone(whiteBalance(max(d, 0.) * exp2(e.x), e.w, 0.), e.y, 0., 0.);
    c = mix(c, mix(vec3(lum(d)), d, 1. + e.z), w[k]);
  }
  return c;
}

vec3 preset(vec3 c, vec2 uv, vec2 asp, vec4 m, vec3 blur, vec3 wide) {
  vec3 before = c;
  c = mix(c, blur, soft);
  c = clamp(uMat * c + uOffset, 0., 1.);
  // Pada efek gelap, orang tetap lebih terang daripada latarnya.
  float ev = exposure * (1. - protect * smoothstep(.72, .98, lum(c))) * (1. - .45 * m.a * step(exposure, -.4));
  c *= exp2(ev);
  c = whiteBalance(c, temp, tint);
  c = tone(c, contrast, highlights, shadows);

  // Daun: hanya piksel kehijauan. Kalau AI mengenali daunnya, efeknya penuh.
  float known = smoothstep(.15, .6, m.g), h = hueOf(before);
  // Yang dikenali AI sebagai tumbuhan boleh sampai kuning kecokelatan (rumput kering, daun senja).
  float green = smoothstep(mix(.1, .055, known), mix(.2, .1, known), h) * (1. - smoothstep(.42, .52, h)) * smoothstep(.06, .24, satOf(before));
  float lw = green * mix(.7, known, uMaskOn);
  vec3 lf = hueRotate(c, leaf.x * mix(leaf.x > 0. ? 2.2 : .5, 1., smoothstep(.11, .26, h)));
  lf = mix(vec3(lum(lf)), lf, leaf.y) * leaf.z;
  c = mix(c, max(lf, 0.), lw);

  // Langit
  if (dusk > 0.) {
    vec3 sky = mix(skyTop, skyLow, smoothstep(.0, .62, uv.y)) * (.55 + .75 * lum(before)) ;
    c = mix(c, sky, m.r * dusk);
  }
  c = mix(c, c * (1. + skyTint) * skyLum, m.r);

  c = mix(vec3(lum(c)), c, saturation);
  float L = clamp(lum(c), 0., 1.), lo = (1. - L) * (1. - L) * (.35 + .65 * smoothstep(0., .25, L));
  c += shadowTint * lo + midTint * 4. * L * (1. - L) * .5 + highTint * L * L;

  // Kulit tidak ikut berubah warna sepenuhnya.
  vec3 natural = tone(before * exp2(ev), contrast, highlights, shadows);
  natural = mix(vec3(lum(natural)), natural, min(1., saturation + .1));
  float skin = m.a * (1. - smoothstep(.1, .15, h)) * smoothstep(.1, .25, satOf(before));
  c = mix(c, natural, skin * .4);

  if (haze > 0.) {
    float depth = max(m.r * .85, smoothstep(1.05, .3, uv.y)) * (1. - .6 * m.b);
    float cloud = .55 + .75 * fbm(uv * asp * 2.2 + 3.);
    c = mix(c, hazeColor * (.72 + .28 * lum(wide)), clamp(haze * depth * cloud, 0., .85));
  }
  c = screen(c, wide * smoothstep(.45, .95, lum(wide)) * bloom);
  c = screen(c, vec3(1., .32, .12) * smoothstep(.62, .95, lum(blur)) * (1. - .6 * smoothstep(.7, 1., lum(c))) * halation);
  c = mix(c, c * .84 + vec3(.085, .085, .09), fade);
  c -= .14 * roll * c * c * c;

  if (leak > 0.) {
    float e = smoothstep(.42, 0., uv.x + .22 * (fbm(uv * 1.7 + leakColor.zx * 9.) - .5));
    float e2 = smoothstep(.2, 0., 1. - uv.x + .3 * (noise(uv * 2.3) - .4)) * .6;
    c = screen(c, (leakColor * e + vec3(1., .3, .1) * e2) * leak);
  }
  if (flash > 0.) {
    float d = length((uv - vec2(.5, .45)) * asp);
    c = screen(c, vec3(1., 1., .94) * smoothstep(.62, 0., d) * .5 * flash);
  }
  if (flare > 0.) {
    float d = length((uv - vec2(.75, .25)) * asp);
    c = screen(c, mix(vec3(.7, .78, 1.) * .12, vec3(1., 1., .78) * .4, smoothstep(.1, 0., d)) * smoothstep(.16, 0., d) * flare);
  }
  if (scan > 0. && min(uSize.x, uSize.y) > 400.) c *= 1. - scan * .16 * (.5 + .5 * sin(uv.y * 1500.));
  return c;
}

vec3 texturing(vec3 c, vec2 uv, vec2 asp, float grainAmt, float vig, float scr) {
  vec2 g = uv * asp;
  if (scr > 0.) {
    float col = floor(uv.x * 170.), on = step(.985, hash(vec2(col, uSeed)));
    float line = on * smoothstep(.06, 0., abs(fract(uv.x * 170.) - .5)) * smoothstep(.35, .7, noise(vec2(col, uv.y * 5. + uSeed)));
    vec2 cell = floor(g * 26.), f = fract(g * 26.) - .5;
    vec2 jit = vec2(hash(cell + uSeed), hash(cell + 9. + uSeed)) - .5;
    float dust = step(.955, hash(cell + 31. + uSeed)) * smoothstep(.075, .03, length((f - jit * .7) * vec2(1., .55 + hash(cell))));
    c = mix(c, vec3(.93, .9, .82), (line * .3 + dust * .5) * scr);
  }
  float d = length((uv - .5) * asp / length(asp * .5));
  c *= 1. - vig * smoothstep(.35, 1.05, d);
  grainAmt *= clamp(min(uSize.x, uSize.y) / 760., .2, 1.);   // butiran merata saat gambar mengecil
  if (grainAmt > 0.) {
    vec2 p = g * 760. + uSeed * 37.;
    float n = noise(p) + noise(p * 1.9 + 11.) - 1.;
    float L = clamp(lum(c), 0., 1.);
    c += n * grainAmt * .42 * (.35 + 1.3 * sqrt(L) * (1. - L));
  }
  return c;
}

void main() {
  vec2 asp = uSize / min(uSize.x, uSize.y), uv = vUv;
  if (uv.x < uSplit) { frag = vec4(texture(uTex, uv).rgb, 1.); return; }

  vec2 q = (uv - .5) * asp;
  uv = .5 + (uv - .5) * (1. + lens * uAmount * .1 * (dot(q, q) - .5)) / (1. + lens * uAmount * .06);
  vec4 m = maskAt(uv);
  vec3 c = sampleSource(uv, aberration * uAmount), blur = texture(uBlur, uv).rgb, wide = texture(uGlow, uv).rgb;

  if (aDenoise > 0.) {                                  // ratakan bintik, jaga tepi
    vec3 sum = c; float n = 1.;
    for (int i = 0; i < 20; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 20.) * .0055;
      vec3 q2 = texture(uTex, uv + vec2(cos(a), sin(a)) * r / asp).rgb, df = q2 - c;
      float w = exp(-dot(df, df) * 110.);
      sum += q2 * w; n += w;
    }
    c = mix(c, sum / n, aDenoise);
  }
  if (aSharpen > 0.) {
    vec2 o = .0011 / asp;
    vec3 around = (texture(uTex, uv + o).rgb + texture(uTex, uv - o).rgb + texture(uTex, uv + vec2(o.x, -o.y)).rgb + texture(uTex, uv + vec2(-o.x, o.y)).rgb) * .25;
    c = clamp(c + clamp(c - around, -.12, .12) * aSharpen * 1.6, 0., 1.);
  }

  // 1. Cahaya dan bayangan masuk sebelum pewarnaan, jadi ikut terwarnai preset.
  if (uBackBlur > 0.) {
    vec3 sum = c; float n = 1.;
    for (int i = 0; i < 40; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 40.) * uBackBlur * .035;
      vec2 p = uv + vec2(cos(a), sin(a)) * r / asp;
      float w = 1. - .97 * smoothstep(.3, .6, maskAt(p).b);
      sum += textureLod(uTex, p, log2(max(1., uBackBlur * .006 * float(textureSize(uTex, 0).x)))).rgb * w; n += w;
    }
    c = mix(sum / n, c, smoothstep(.35, .65, m.b));
  }
  if (uShadow.y > 0.) c *= 1. - shadowAt(uv, asp, m) * uShadow.y * vec3(.93, .89, .82);
  if (uSun.z > 0.) c = sunlight(c, uv, asp, uSun, uRays);

  // 2. Preset, dicampur sesuai intensitas.
  vec3 base = c;
  c = mix(c, preset(c, uv, asp, m, blur, wide), uAmount);

  // 3. Pengaturan pengguna, terpisah dari preset.
  c += (base - blur) * aClarity * .8;
  c = whiteBalance(max(c, 0.) * exp2(aBrightness), aTemperature, aTint);
  c = clamp(c * (1. + aWhites * .3) + aBlacks * .16 * (1. - c) * (1. - c), 0., 1.);
  c = tone(c, aContrast, aHighlights, aShadows);
  c = vec3(texture(uCurve, vec2(c.r * .99609 + .00195, .5)).r, texture(uCurve, vec2(c.g * .99609 + .00195, .5)).g, texture(uCurve, vec2(c.b * .99609 + .00195, .5)).b);
  float gl = lum(c);
  c += uGradeLo * (1. - gl) * (1. - gl) * (.3 + .7 * smoothstep(0., .3, gl)) + uGradeMid * 4. * gl * (1. - gl) * .6 + uGradeHi * gl * gl;
  c = max(c, 0.);
  c = mix(vec3(lum(c)), c, 1. + aSaturation);
  c = mix(vec3(lum(c)), c, 1. + aVibrance * (1. - satOf(c)) * 1.3);
  c = colorEdits(c, uv, asp);
  c = brushes(c, base, blur, wide, uv);
  c = texturing(c, uv, asp, grain * uAmount + aGrain, clamp(vignette * uAmount + aVignette, 0., 1.), scratch * uAmount);
  frag = vec4(clamp(c, 0., 1.), 1.);
}
