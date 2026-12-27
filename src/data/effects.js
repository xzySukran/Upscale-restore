import { compose } from '../engine/matrix.js';
import { MORE } from './more.js';

/** Nilai netral. Tiap preset hanya menulis yang berbeda, dan tidak pernah berbagi objek dengan preset lain. */
export const NEUTRAL = {
  exposure: 0, contrast: 0, saturation: 1, temp: 0, tint: 0, highlights: 0, shadows: 0, fade: 0, roll: 0,
  shadowTint: [0, 0, 0], midTint: [0, 0, 0], highTint: [0, 0, 0],
  leaf: [0, 1, 1],          // putar rona (derajat, + = ke hijau tua), saturasi, terang
  skyTint: [0, 0, 0], skyLum: 1,
  haze: 0, hazeColor: [.8, .83, .85], bloom: 0, halation: 0, grain: 0, scratch: 0, vignette: 0,
  aberration: 0, scan: 0, leak: 0, leakColor: [1, .45, .12], flash: 0, flare: 0, lens: 0, soft: 0,
  dusk: 0, skyTop: [.3, .28, .25], skyLow: [1, .6, .3], protect: 0,
  sun: 0,                   // cahaya senja lembut dari arah matahari yang terbaca AI
};

export const CATEGORIES = [
  ['suggest', 'Disarankan'], ['ref', 'Referensi'], ['dark', 'Cinematic gelap'], ['portrait', 'Potret'], ['warm', 'Hangat'], ['cool', 'Dingin'], ['film', 'Cinematic film'], ['aesthetic', 'Aesthetic'],
  ['retro', 'Retro'], ['modern', 'Modern'], ['kuji', 'Kuji cam'], ['classic', 'Klasik'], ['mine', 'Efek saya'],
];

const effects = [];
const group = (cat, rows) => rows.forEach(([id, name, look, extra]) => effects.push({ id, name, cat, look, ...extra }));

// Dibuat dari gambar contoh: jalan hijau senja, film retro, kabut biru, potret siang, dan foto wisuda.
group('ref', [
  ['greensunset', 'Cinematic Green Sunset', { exposure: -1.15, protect: .9, contrast: .5, saturation: .86, temp: .12, highlights: .1, shadowTint: [-.03, .012, -.004], midTint: [-.012, .012, -.03], highTint: [.13, .035, -.12], leaf: [16, .72, .62], dusk: .8, skyTop: [.25, .23, .19], skyLow: [1.02, .56, .2], bloom: .22, halation: .22, grain: .09, vignette: .5, roll: .4, sun: .34 }],
  ['retrofilm', 'Cinematic Retro Film', { exposure: -.92, protect: .85, contrast: .36, saturation: .74, temp: .06, shadowTint: [-.045, .036, .018], midTint: [-.03, .016, -.006], highTint: [.12, .05, -.08], leaf: [30, .55, .66], dusk: .75, skyTop: [.17, .25, .22], skyLow: [.92, .56, .3], fade: .34, halation: .3, bloom: .16, grain: .28, scratch: .75, vignette: .36, soft: .1, roll: .6 }, { frame: 'film' }],
  ['bluemistdark', 'Cinematic Blue Mist', { exposure: -.95, protect: .8, contrast: .34, saturation: .34, temp: -.5, shadowTint: [-.05, .006, .038], midTint: [-.045, .006, .04], highTint: [-.03, .012, .03], leaf: [60, .4, .66], dusk: .85, skyTop: [.13, .2, .28], skyLow: [.4, .52, .6], haze: .5, hazeColor: [.42, .53, .6], bloom: .34, soft: .1, grain: .08, vignette: .46 }],
  ['crispday', 'Siang Tajam', { exposure: .14, contrast: .3, saturation: 1.1, shadows: .1, highlights: -.12, temp: .06, shadowTint: [-.012, 0, .022], highTint: [.018, .01, -.008], leaf: [6, 1.08, 1], roll: .3 }],
  ['olivegrad', 'Olive Wisuda', { exposure: -.06, contrast: .14, saturation: .78, temp: .1, tint: -.16, shadowTint: [.006, .008, -.012], midTint: [.012, .016, -.028], highTint: [.01, .008, -.03], leaf: [4, .86, .96], highlights: -.24, roll: .9, soft: .06 }],
]);
group('dark', [
  ['amberstreet', 'Amber Street', { exposure: -.85, protect: .9, contrast: .46, saturation: .8, temp: .3, shadowTint: [.006, .004, -.004], highTint: [.14, .05, -.12], leaf: [-10, .5, .6], dusk: .7, skyTop: [.2, .16, .14], skyLow: [.95, .5, .2], halation: .4, bloom: .28, grain: .1, vignette: .48 }],
  ['midnightteal', 'Midnight Teal', { exposure: -.95, protect: .8, contrast: .44, saturation: .62, temp: -.3, shadowTint: [-.05, .024, .036], highTint: [.02, .03, .01], leaf: [40, .5, .62], dusk: .8, skyTop: [.06, .15, .18], skyLow: [.24, .42, .44], bloom: .2, grain: .09, vignette: .5 }],
  ['rainneon', 'Rain Neon', { exposure: -.7, protect: .95, contrast: .5, saturation: 1.3, tint: .2, shadowTint: [.008, -.018, .06], highTint: [.08, -.02, .06], dusk: .75, skyTop: [.12, .08, .22], skyLow: [.6, .24, .52], halation: .45, bloom: .42, aberration: .3, grain: .08, vignette: .42 }],
  ['deepforest', 'Deep Forest', { exposure: -.75, protect: .5, contrast: .34, saturation: .66, shadowTint: [-.03, .016, .002], midTint: [-.02, .014, -.014], leaf: [28, .6, .6], dusk: .55, skyTop: [.4, .46, .42], skyLow: [.72, .74, .62], haze: .3, hazeColor: [.55, .62, .54], bloom: .16, grain: .06, vignette: .46 }],
  ['stormgray', 'Storm Gray', { exposure: -.5, contrast: .42, saturation: .36, temp: -.12, shadows: .06, skyTint: [-.05, -.02, .02], skyLum: .62, shadowTint: [-.01, .002, .014], haze: .16, hazeColor: [.6, .64, .68], grain: .09, vignette: .42 }],
  ['bluehour', 'Blue Hour', { exposure: -.55, protect: .95, contrast: .28, saturation: .84, temp: -.36, shadowTint: [-.02, 0, .06], highTint: [.09, .03, -.04], dusk: .7, skyTop: [.12, .19, .4], skyLow: [.72, .52, .5], bloom: .26, halation: .2, vignette: .3 }],
  ['lastlight', 'Last Light', { exposure: -.45, protect: .8, contrast: .4, saturation: .92, temp: .22, shadowTint: [-.02, .002, .03], highTint: [.13, .04, -.1], dusk: .7, skyTop: [.3, .24, .32], skyLow: [1.05, .6, .3], bloom: .3, sun: .5, vignette: .34, grain: .05 }],
  ['blackgold', 'Black & Gold', { exposure: -.35, contrast: .62, saturation: .4, temp: .16, highTint: [.13, .07, -.1], shadowTint: [.004, .001, -.004], vignette: .5, grain: .06 }],
  ['crimson', 'Crimson Noir', { exposure: -.45, contrast: .6, saturation: .5, shadowTint: [.05, -.018, -.012], midTint: [.05, -.018, -.014], highTint: [.03, .006, -.012], vignette: .52, grain: .11 }],
  ['wetasphalt', 'Wet Asphalt', { exposure: -.55, protect: .6, contrast: .56, saturation: .5, temp: -.16, highlights: .22, shadowTint: [-.014, .004, .018], bloom: .2, vignette: .4, grain: .07 }],
]);
group('portrait', [
  ['softstudio', 'Soft Studio', { exposure: .1, contrast: -.04, saturation: .94, shadows: .22, highlights: -.2, soft: .08, highTint: [.014, .004, 0], roll: .6 }],
  ['porcelain', 'Porcelain', { exposure: .22, contrast: .04, saturation: .82, tint: .06, shadows: .2, bloom: .18, soft: .12, shadowTint: [.008, .002, .012], roll: .8 }],
  ['tanwarm', 'Tan Warm', { exposure: .02, contrast: .2, saturation: 1.06, temp: .2, highTint: [.045, .016, -.03], shadowTint: [.01, .002, -.004], leaf: [-10, .72, .92], roll: .5 }],
  ['mattefashion', 'Matte Fashion', { contrast: .1, saturation: .74, shadows: .12, fade: .72, shadowTint: [.006, .004, .014], highTint: [.02, .01, -.012], grain: .05 }],
  ['editorial', 'Editorial Bersih', { exposure: .06, contrast: .32, saturation: .84, temp: -.04, highlights: -.08, shadows: .08, roll: .5 }],
  ['blackgloss', 'Black Gloss', { exposure: -.12, contrast: .54, saturation: .7, highlights: .12, shadowTint: [-.006, 0, .01], vignette: .26 }],
  ['honeyfilm', 'Honey Film', { temp: .24, contrast: .16, saturation: .92, highTint: [.05, .03, -.04], shadowTint: [-.012, .012, .008], fade: .3, grain: .12, halation: .12, roll: .8 }],
  ['coolbeauty', 'Cool Beauty', { exposure: .1, contrast: .14, saturation: .86, temp: -.16, tint: .08, shadowTint: [-.006, 0, .02], bloom: .1, soft: .06 }],
  ['graduation', 'Hari Wisuda', { exposure: .08, contrast: .2, saturation: .96, temp: .08, highTint: [.03, .016, -.02], shadowTint: [-.008, .004, .008], leaf: [10, .85, .96], bloom: .12, vignette: .16, roll: .6 }],
  ['campus', 'Campus Film', { exposure: .04, contrast: .12, saturation: .8, temp: .1, tint: -.08, shadowTint: [-.014, .014, .012], highTint: [.036, .026, -.03], fade: .42, grain: .14, roll: .8 }],
]);
group('film', [
  ['emerald', 'Dark Emerald Sunset', { exposure: -.22, contrast: .34, saturation: .8, shadows: .16, highlights: -.1, temp: .1, shadowTint: [-.045, .012, -.012], midTint: [-.01, .012, -.02], highTint: [.09, .035, -.07], leaf: [22, .58, .72], skyTint: [.12, .02, -.16], skyLum: .92, haze: .16, hazeColor: [.62, .56, .42], bloom: .12, grain: .05, vignette: .32, roll: .5, sun: .34 }],
  ['analog', 'Retro Analog Film', { contrast: .2, saturation: .82, temp: .08, shadows: .08, highlights: -.2, shadowTint: [-.05, .03, .022], highTint: [.085, .04, -.055], leaf: [10, .75, .92], fade: .55, roll: 1, grain: .24, scratch: .8, halation: .18, bloom: .1, soft: .12, vignette: .24 }],
  ['bluemist', 'Cold Blue Mist', { exposure: -.18, contrast: .16, saturation: .48, temp: -.34, shadows: .14, highlights: -.18, shadowTint: [-.045, .004, .05], midTint: [-.03, .004, .035], leaf: [48, .45, .74], skyTint: [-.06, 0, .06], haze: .6, hazeColor: [.68, .75, .81], bloom: .2, soft: .14, grain: .05, vignette: .3 }],
  ['tealorange', 'Teal & Orange', { contrast: .3, saturation: 1.05, shadows: .06, shadowTint: [-.08, .015, .055], highTint: [.09, .025, -.07], leaf: [30, .7, .86], vignette: .2, roll: .4 }],
  ['bleach', 'Bleach Bypass', { contrast: .62, saturation: .42, highlights: .08, shadows: .12, highTint: [.01, .01, .015], grain: .13, vignette: .2 }],
  ['noir', 'Film Noir', { contrast: .72, saturation: 0, exposure: -.08, shadows: .1, grain: .17, vignette: .42, bloom: .1 }],
  ['tungsten', 'Tungsten Night', { temp: -.26, contrast: .24, saturation: .92, shadowTint: [-.03, .02, .06], highTint: [.07, .02, -.03], halation: .6, bloom: .16, grain: .13, vignette: .24 }],
  ['printfilm', 'Print Film Warm', { contrast: .36, saturation: 1.08, temp: .13, shadows: .05, shadowTint: [-.012, .012, .02], highTint: [.055, .03, -.04], roll: .8, grain: .06 }],
  ['softcinema', 'Soft Cinema', { contrast: -.12, saturation: .72, shadows: .2, highlights: -.24, shadowTint: [-.012, .014, .02], fade: .4, roll: .7, grain: .05 }],
  ['desertepic', 'Desert Epic', { exposure: .04, contrast: .32, saturation: .82, temp: .36, highTint: [.07, .03, -.05], skyTint: [.02, .04, .02], leaf: [-14, .6, .95], haze: .14, hazeColor: [.86, .72, .52], grain: .05 }],
  ['thriller', 'Green Thriller', { exposure: -.12, contrast: .36, saturation: .62, tint: -.34, shadowTint: [-.03, .032, -.006], highTint: [.02, .03, -.04], vignette: .34, grain: .08 }],
  ['technicolor', 'Three-Strip Color', { contrast: .34, saturation: 1.45, temp: .06, shadows: .06, highTint: [.03, .012, -.012], leaf: [8, 1.05, .9], roll: .6, bloom: .08, grain: .05 }],
]);
group('aesthetic', [
  ['goldenhour', 'Golden Hour', { exposure: .05, temp: .34, saturation: 1.05, contrast: .08, highTint: [.07, .03, -.04], bloom: .24, roll: .7, haze: .1, hazeColor: [1, .84, .6], sun: .42 }],
  ['dreamglow', 'Dream Glow', { exposure: .08, contrast: -.12, saturation: .9, bloom: .5, soft: .28, highTint: [.03, .008, .02], fade: .3 }],
  ['pastel', 'Pastel Sky', { exposure: .14, contrast: -.22, saturation: .8, shadows: .22, shadowTint: [.03, .008, .045], highTint: [.02, .004, .014], skyTint: [.05, -.01, .06], fade: .4 }],
  ['peach', 'Peach Skin', { exposure: .08, temp: .16, tint: .14, contrast: .04, saturation: .94, highTint: [.045, .012, 0], shadowTint: [.02, 0, .008], bloom: .14, roll: .6 }],
  ['matcha', 'Matcha', { contrast: .04, saturation: .72, tint: -.12, leaf: [6, .7, 1.12], shadowTint: [0, .024, .006], highTint: [.02, .026, -.02], fade: .55 }],
  ['lavender', 'Lavender Dusk', { temp: -.08, tint: .3, saturation: .82, contrast: .08, shadowTint: [.02, -.006, .06], highTint: [.045, .01, .03], skyTint: [.06, -.03, .08], bloom: .15, fade: .25 }],
  ['coffee', 'Coffee Tone', { temp: .26, saturation: .56, contrast: .16, shadowTint: [.024, .008, -.01], highTint: [.04, .02, -.03], fade: .35, grain: .06 }],
  ['cleanwhite', 'Clean White', { exposure: .2, contrast: .06, saturation: .88, temp: -.04, shadows: .26, highlights: .06 }],
  ['forestfairy', 'Forest Fairy', { exposure: -.04, contrast: .1, saturation: .86, leaf: [16, .82, .92], shadowTint: [-.02, .02, .012], highTint: [.055, .045, -.02], bloom: .34, soft: .16, haze: .16, hazeColor: [.82, .88, .72], sun: .28 }],
  ['rosevintage', 'Dusty Rose', { temp: .08, tint: .26, saturation: .68, contrast: .04, shadowTint: [.03, .002, .014], highTint: [.04, .012, .01], fade: .6, grain: .09 }],
]);
group('retro', [
  ['seventies', 'Seventies', { temp: .3, saturation: .84, contrast: .06, shadowTint: [.045, .014, -.03], highTint: [.05, .035, -.075], fade: .7, grain: .16, vignette: .2, roll: .8 }],
  ['eighties', 'Eighties Print', { contrast: .24, saturation: 1.22, tint: .12, shadowTint: [.012, -.01, .035], highTint: [.05, .012, -.01], halation: .16, grain: .12, fade: .25 }],
  ['vhs', 'VHS Tape', { contrast: .1, saturation: 1.12, temp: -.05, aberration: 1.6, scan: 1, soft: .4, shadowTint: [.012, -.004, .04], fade: .5, grain: .15 }],
  ['super8', 'Super 8', { temp: .24, contrast: .24, saturation: .86, soft: .3, grain: .32, scratch: 1, leak: .28, vignette: .5, highTint: [.06, .03, -.05], roll: .8 }],
  ['slide', 'Slide Projector', { contrast: .42, saturation: 1.26, temp: .1, shadowTint: [.006, -.004, .02], halation: .14, vignette: .3, grain: .06 }],
  ['expired', 'Expired Film', { tint: .22, temp: .06, saturation: .72, contrast: -.04, shadowTint: [.045, -.004, .045], highTint: [.02, .04, -.03], fade: .85, grain: .26, leak: .2, leakColor: [.9, .3, .3] }],
  ['cross', 'Cross Process', { contrast: .42, saturation: 1.18, shadowTint: [-.05, .01, .085], highTint: [.055, .065, -.09], tint: -.08, grain: .08 }],
  ['daguerre', 'Old Portrait', { saturation: 0, contrast: .26, shadowTint: [.03, .012, -.012], highTint: [.045, .02, -.035], soft: .18, scratch: 1, grain: .2, vignette: .55, fade: .4 }],
  ['summer95', 'Summer 95', { exposure: .08, temp: .18, saturation: 1.14, contrast: .16, shadowTint: [-.02, .014, .03], highTint: [.045, .024, -.035], skyTint: [-.08, .03, .05], halation: .1, grain: .12, fade: .25 }],
  ['redscale', 'Redscale', { temp: .7, saturation: .72, contrast: .2, shadowTint: [.06, -.012, -.05], midTint: [.12, .012, -.09], highTint: [.06, .03, -.1], grain: .15, vignette: .28 }],
]);
group('modern', [
  ['blockbuster', 'Blockbuster', { contrast: .46, saturation: .96, shadowTint: [-.06, .008, .042], highTint: [.06, .016, -.045], leaf: [24, .62, .8], vignette: .26 }],
  ['neonight', 'Neon Night', { exposure: -.08, contrast: .38, saturation: 1.28, tint: .16, shadowTint: [.01, -.02, .075], highTint: [.05, -.012, .04], halation: .26, bloom: .26, vignette: .26 }],
  ['nordic', 'Nordic Clean', { exposure: .06, temp: -.16, saturation: .66, contrast: .16, shadowTint: [-.012, .004, .024], leaf: [22, .55, .92], roll: .4 }],
  ['moody', 'Moody Brown', { exposure: -.16, contrast: .24, saturation: .64, temp: .12, shadows: .08, shadowTint: [.016, .006, -.004], highTint: [.032, .014, -.026], leaf: [-34, .5, .78], vignette: .3, fade: .3 }],
  ['urban', 'Urban Steel', { contrast: .34, saturation: .56, temp: -.12, shadows: .06, shadowTint: [-.016, .008, .024], grain: .05, vignette: .2 }],
  ['tropical', 'Tropical Teal', { exposure: .06, contrast: .2, saturation: 1.12, leaf: [16, .92, 1], skyTint: [-.16, .04, .06], shadowTint: [-.03, .018, .03], highTint: [.035, .016, -.02] }],
  ['scifi', 'Sci-Fi Cyan', { exposure: -.06, contrast: .36, saturation: .7, temp: -.26, shadowTint: [-.05, .024, .055], highTint: [-.03, .014, .03], bloom: .18, aberration: .4, vignette: .28 }],
  ['silver', 'Silver Mono', { saturation: 0, contrast: .3, shadows: .14, highlights: -.06, highTint: [-.004, 0, .012], roll: .5 }],
  ['streamdrama', 'Series Drama', { exposure: -.12, contrast: .2, saturation: .74, shadows: .1, highlights: -.2, shadowTint: [-.02, .014, .028], highTint: [.03, .016, -.024], roll: .8, vignette: .18 }],
]);
const kuji = { stamp: true };
group('kuji', [
  ['kuji98', 'Kuji 1998', { exposure: .08, contrast: .26, saturation: 1.06, shadowTint: [-.03, .028, .008], highTint: [.055, .026, -.04], leak: .5, halation: .12, grain: .13, vignette: .32, fade: .3 }, kuji],
  ['kujileak', 'Kuji Light Leak', { exposure: .06, contrast: .22, saturation: 1.05, temp: .1, leak: .95, leakColor: [1, .32, .08], grain: .14, vignette: .24, fade: .35 }, kuji],
  ['kujiflash', 'Kuji Flash', { exposure: -.12, contrast: .42, saturation: 1.08, flash: .85, shadowTint: [-.02, .018, .024], grain: .16, vignette: .55 }, kuji],
  ['kujibeach', 'Kuji Beach', { exposure: .12, temp: .12, saturation: 1.12, contrast: .14, skyTint: [-.1, .035, .05], highTint: [.04, .024, -.03], leak: .28, leakColor: [1, .6, .25], grain: .1, fade: .35 }, kuji],
  ['kujinight', 'Kuji Night', { contrast: .32, saturation: .94, temp: -.1, shadowTint: [-.02, .03, .03], highTint: [.06, .012, -.02], halation: .4, flash: .35, grain: .22, vignette: .45 }, kuji],
  ['kujiindoor', 'Kuji Indoor', { temp: .28, tint: -.1, contrast: .18, saturation: .92, shadowTint: [-.006, .024, -.012], highTint: [.05, .036, -.05], grain: .18, vignette: .34, fade: .3 }, kuji],
  ['kujirose', 'Kuji Rose', { exposure: .06, tint: .24, temp: .06, contrast: .14, saturation: .92, leak: .55, leakColor: [1, .28, .42], bloom: .14, grain: .12, fade: .4 }, kuji],
  ['kujigreen', 'Kuji Green Negative', { tint: -.3, contrast: .22, saturation: .86, shadowTint: [-.024, .036, .004], highTint: [.032, .04, -.03], grain: .17, vignette: .26, fade: .45 }, kuji],
  ['kujidust', 'Kuji Dusty Roll', { temp: .16, contrast: .16, saturation: .82, scratch: .9, leak: .35, grain: .24, soft: .14, vignette: .36, fade: .55 }, kuji],
]);

// 28 efek dari versi pertama, rumusnya sama.
const old = (id, name, ops, look = {}, extra) => [id, name, { ...look, ops }, extra];
const digicam = { digicam: true };
group('classic', [
  old('normal', 'Tanpa efek', []),
  old('vivid', 'Vivid', [['saturate', 2.4], ['brightness', 1.06], ['contrast', 1.18]]),
  old('matte', 'Matte', [['brightness', 1.12], ['saturate', .65], ['contrast', .82]]),
  old('dramatic', 'Dramatic', [['contrast', 1.9], ['brightness', .88], ['saturate', 1.35]]),
  old('fade', 'Fade', [['brightness', 1.18], ['saturate', .45], ['contrast', .78]]),
  old('retro', 'Retro', [['sepia', .9], ['contrast', 1.35], ['brightness', .94]]),
  old('vintage', 'Vintage', [['sepia', .55], ['saturate', .65], ['brightness', 1.04], ['contrast', 1.12]]),
  old('kodak', 'Kodak', [['saturate', 1.6], ['contrast', 1.2], ['brightness', 1.08], ['sepia', .12], ['hue', 6]]),
  old('portra', 'Portra', [['saturate', .9], ['contrast', 1.08], ['brightness', 1.1], ['sepia', .22], ['hue', -8]]),
  old('fuji', 'Fuji', [['hue', 15], ['saturate', 1.55], ['contrast', 1.12], ['brightness', 1.06]]),
  old('cinestill', 'CineStill', [['hue', 20], ['saturate', 1.45], ['contrast', 1.35], ['brightness', .95]], { vignette: .35, halation: .3 }),
  old('lomo', 'Lomo', [['saturate', 2.1], ['contrast', 1.5], ['brightness', 1.04]], { vignette: .65 }),
  old('bw', 'B&W', [['grayscale', 1], ['contrast', 1.25]]),
  old('bw_harsh', 'B&W Hard', [['grayscale', 1], ['contrast', 1.9], ['brightness', .9]]),
  old('kujicam', 'Kujicam', [['saturate', .75], ['contrast', 1.18], ['brightness', 1.12], ['sepia', .3]], { grain: .12, vignette: .28 }, kuji),
  old('kujicam2', 'Kuji Vivid', [['saturate', 1.35], ['contrast', 1.22], ['brightness', 1.1], ['hue', 10]], { grain: .12, vignette: .28 }, kuji),
  old('kujibw', 'Kuji B&W', [['grayscale', .92], ['contrast', 1.28], ['brightness', 1.08]], { grain: .12, vignette: .28 }, kuji),
  old('digicam', 'Digicam', [['saturate', 1.7], ['contrast', 1.28], ['brightness', 1.14], ['hue', 5]], {}, digicam),
  old('digicam2', 'Digi Cool', [['hue', 25], ['saturate', 1.55], ['contrast', 1.2], ['brightness', 1.1]], {}, digicam),
  old('disposable', 'Disposable', [['saturate', 1.4], ['contrast', 1.15], ['brightness', 1.18], ['sepia', .15]], { grain: .2, vignette: .45 }),
  old('polaroid', 'Polaroid', [['saturate', .8], ['contrast', 1.12], ['brightness', 1.2], ['sepia', .25]], { vignette: .3 }, { frame: 'polaroid' }),
  old('aestheticold', 'Aesthetic', [['saturate', 1.9], ['brightness', 1.1], ['hue', 18], ['contrast', 1.08]]),
  old('warm', 'Warm', [['sepia', .45], ['saturate', 1.55], ['brightness', 1.07], ['hue', -12]]),
  old('cool', 'Cool', [['hue', 45], ['saturate', .8], ['brightness', 1.05]]),
  old('neon', 'Neon', [['hue', 200], ['saturate', 3.2], ['contrast', 1.55], ['brightness', 1.12]]),
  old('golden', 'Golden Hr', [['sepia', .6], ['hue', -20], ['saturate', 1.8], ['brightness', 1.15]]),
  old('cyanotype', 'Cyan', [['hue', 180], ['saturate', .7], ['brightness', .9], ['contrast', 1.2]]),
  old('dusk', 'Dusk', [['hue', 270], ['saturate', 1.6], ['contrast', 1.15], ['brightness', .92]]),
]);

for (const [cat, rows] of Object.entries(MORE)) group(cat, rows);

// Dibekukan agar tidak ada preset yang bisa mengubah preset lain.
for (const fx of effects) {
  const { ops, ...look } = fx.look;
  const { matrix, offset } = compose(ops);
  fx.look = Object.freeze({ ...NEUTRAL, ...look, uMat: matrix, uOffset: offset });
  fx.amount = fx.cat === 'classic' && !fx.id.startsWith('bw') ? 80 : 100;
  Object.freeze(fx);
}

export const EFFECTS = Object.freeze(effects);
export const effectById = new Map(effects.map(fx => [fx.id, fx]));
