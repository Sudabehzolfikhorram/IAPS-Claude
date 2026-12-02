/**
 * Illustrative world trade flows that sit outside the IAPS plan. They give the corridors context
 * (who else moves the same grain, and how) and exercise every transport mode on the map.
 * Volumes are rough orders of magnitude for display only; they never enter the scenario engine.
 */
import type { DMode, LngLat } from "./model";

export interface SampleLeg { mode: DMode; pts: LngLat[]; from: string; to: string }
export interface SampleFlow { id: string; commodity: string; title: string; kt: number; legs: SampleLeg[] }

export const SAMPLE_FLOWS: SampleFlow[] = [
  { id: "S1", commodity: "BARLEY", title: "جو بلاروس به فرانسه", kt: 35, legs: [
    { mode: "rail", from: "مینسک", to: "برست", pts: [[27.56, 53.9], [25.3, 53.1], [23.7, 52.1]] },
    { mode: "transit", from: "برست", to: "کلن", pts: [[23.7, 52.1], [21.0, 52.23], [16.9, 52.4], [13.4, 52.52], [9.7, 52.37], [6.96, 50.94]] },
    { mode: "rail", from: "کلن", to: "روآن", pts: [[6.96, 50.94], [4.4, 50.0], [2.35, 48.86], [1.09, 49.44]] },
  ] },
  { id: "S2", commodity: "WHEAT", title: "گندم اوکراین به مصر", kt: 180, legs: [
    { mode: "sea", from: "اودسا", to: "اسکندریه", pts: [[30.73, 46.48], [31.0, 44.6], [29.1, 41.3], [26.4, 40.2], [25.2, 38.4], [25.6, 35.4], [28.2, 32.9], [29.9, 31.2]] },
  ] },
  { id: "S3", commodity: "SOYBEAN", title: "سویای برزیل به چین", kt: 520, legs: [
    { mode: "sea", from: "سانتوس", to: "چینگدائو", pts: [[-46.3, -23.96], [-30, -30], [0, -36], [18.4, -35.6], [36, -33], [60, -20], [80, -3], [95.5, 5.6], [103.8, 1.25], [109, 6], [115, 15], [122, 25], [123, 32], [120.3, 36.07]] },
  ] },
  { id: "S4", commodity: "CORN", title: "ذرت آمریکا به روتردام", kt: 140, legs: [
    { mode: "rail", from: "آیووا", to: "نیواورلئان", pts: [[-93.6, 41.6], [-91.5, 37.5], [-90.2, 32.3], [-90.07, 29.95]] },
    { mode: "sea", from: "نیواورلئان", to: "روتردام", pts: [[-90.07, 29.95], [-86, 25.2], [-80.6, 24.2], [-79.6, 27.5], [-60, 36], [-30, 42.5], [-10, 46.3], [-5, 48.7], [1.4, 50.6], [4.1, 51.95]] },
  ] },
  { id: "S5", commodity: "SOYMEAL", title: "کنجاله‌ی سویای آرژانتین به اسپانیا", kt: 95, legs: [
    { mode: "sea", from: "روساریو", to: "تاراگونا", pts: [[-60.6, -32.9], [-57.6, -34.8], [-52, -36], [-35, -20], [-27, 0], [-20, 20], [-11, 34.5], [-5.6, 35.95], [-2, 36.6], [1.24, 41.1]] },
  ] },
  { id: "S6", commodity: "WHEAT", title: "گندم قزاقستان به چین", kt: 60, legs: [
    { mode: "rail", from: "کوستانای", to: "دوستیک", pts: [[63.6, 53.2], [71.4, 51.2], [76.9, 49.8], [82.5, 45.25]] },
    { mode: "rail", from: "دوستیک", to: "شی‌آن", pts: [[82.5, 45.25], [87.6, 43.8], [95, 40.5], [103.8, 36.06], [108.9, 34.3]] },
  ] },
  { id: "S7", commodity: "POULTRY", title: "محموله‌ی فاسدشدنی آمستردام به دبی", kt: 2, legs: [
    { mode: "air", from: "آمستردام", to: "دبی", pts: [[4.76, 52.31], [55.36, 25.25]] },
  ] },
  { id: "S8", commodity: "RED_MEAT", title: "گوشت استرالیا به جاکارتا", kt: 8, legs: [
    { mode: "air", from: "پرت", to: "جاکارتا", pts: [[115.97, -31.94], [106.65, -6.13]] },
  ] },
  { id: "S9", commodity: "BARLEY", title: "جو استرالیا به عربستان", kt: 110, legs: [
    { mode: "sea", from: "کویینانا", to: "دمام", pts: [[115.77, -32.2], [100, -20], [80, -5], [62, 15], [58.2, 23], [56.6, 26.3], [53, 26.7], [50.1, 26.43]] },
  ] },
  { id: "S10", commodity: "SUGAR", title: "شکر هند به امارات", kt: 40, legs: [
    { mode: "road", from: "پونه", to: "کاندلا", pts: [[73.86, 18.52], [72.9, 21.2], [70.2, 23.03]] },
    { mode: "sea", from: "کاندلا", to: "جبل علی", pts: [[70.2, 23.03], [66, 23.8], [59.5, 24.9], [56.4, 26.4], [55.03, 25.0]] },
  ] },
  { id: "S11", commodity: "EDIBLE_OIL", title: "روغن بندرعباس به ام‌القصر و بغداد", kt: 70, legs: [
    { mode: "sea", from: "بندرعباس", to: "ام‌القصر", pts: [[56.28, 27.14], [55.6, 26.5], [53.5, 27.0], [51.2, 28.4], [49.8, 29.3], [48.6, 29.85], [47.95, 30.05]] },
    { mode: "road", from: "ام‌القصر", to: "بغداد", pts: [[47.95, 30.05], [47.78, 30.5], [46.3, 31.05], [45.0, 32.5], [44.36, 33.31]] },
  ] },
  { id: "S12", commodity: "SUGAR", title: "شکر کرمانشاه به بغداد از مرز مهران", kt: 22, legs: [
    { mode: "road", from: "کرمانشاه", to: "مهران", pts: [[47.06, 34.31], [46.8, 33.6], [46.4, 33.3], [46.17, 33.12]] },
    { mode: "road", from: "مهران", to: "بغداد", pts: [[46.17, 33.12], [45.6, 33.2], [44.36, 33.31]] },
  ] },
  { id: "S13", commodity: "WHEAT", title: "گندم اهواز به بصره از شلمچه", kt: 30, legs: [
    { mode: "rail", from: "اهواز", to: "خرمشهر", pts: [[48.67, 31.32], [48.5, 30.9], [48.18, 30.44]] },
    { mode: "rail", from: "خرمشهر", to: "بصره", pts: [[48.18, 30.44], [47.98, 30.5], [47.8, 30.51]] },
  ] },
  { id: "S14", commodity: "WHEAT", title: "گندم چابهار به هرات", kt: 18, legs: [
    { mode: "road", from: "چابهار", to: "زاهدان", pts: [[60.64, 25.29], [60.9, 26.6], [61.2, 28.2], [60.86, 29.5]] },
    { mode: "road", from: "زاهدان", to: "هرات", pts: [[60.86, 29.5], [61.4, 31.0], [61.5, 33.3], [62.2, 34.35]] },
  ] },
  { id: "S15", commodity: "BARLEY", title: "جو تبریز به آنکارا از رازی", kt: 26, legs: [
    { mode: "rail", from: "تبریز", to: "رازی", pts: [[46.29, 38.08], [45.3, 38.4], [44.77, 38.67]] },
    { mode: "rail", from: "رازی", to: "آنکارا", pts: [[44.77, 38.67], [43.0, 38.5], [39.2, 38.7], [35.5, 38.7], [32.85, 39.93]] },
  ] },
  { id: "S16", commodity: "RICE", title: "برنج مومبای به بندرعباس", kt: 85, legs: [
    { mode: "sea", from: "مومبای", to: "بندرعباس", pts: [[72.8, 18.95], [68.5, 20.2], [63.5, 22.6], [59.5, 24.6], [57.2, 26.2], [56.28, 27.14]] },
  ] },
];

/** Smooth polyline for sea and land legs; air legs become a great-circle arc. */
export function sampleCoords(l: SampleLeg): LngLat[] {
  if (l.mode === "air") return greatCircle(l.pts[0], l.pts[l.pts.length - 1], 64);
  if (l.pts.length < 3) return l.pts;
  const out: LngLat[] = [];
  const p = l.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    for (let t = 0; t < 10; t++) {
      const s = t / 10, s2 = s * s, s3 = s2 * s;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * s + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * s2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * s3)) as LngLat);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

export function greatCircle(a: LngLat, b: LngLat, n: number): LngLat[] {
  const r = Math.PI / 180;
  const [l1, f1, l2, f2] = [a[0] * r, a[1] * r, b[0] * r, b[1] * r];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-6) return [a, b];
  const out: LngLat[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
    const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
    const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
    const z = A * Math.sin(f1) + B * Math.sin(f2);
    out.push([Math.atan2(y, x) / r, Math.atan2(z, Math.hypot(x, y)) / r]);
  }
  return out;
}
