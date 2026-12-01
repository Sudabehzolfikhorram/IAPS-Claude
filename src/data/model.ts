import { COMMODITIES, FAMILIES, GATEWAYS, GPATHS, HUBS, IPATHS, MONTHS, PLACES, ROUTES } from "./raw";
import { DMODES, GW_ORDER, HUB_COMMODITY, HUB_ORDER, LINKS, MONTHLY_NEED } from "./rawDomestic";

export type Mode = "sea" | "rail" | "road" | "reefer";
/** How a leg is drawn: the engine's mode, plus transit (land legs through a third country) and air (sample flows only). */
export type DMode = Mode | "transit" | "air";
export const DMODES_ALL: DMode[] = ["sea", "rail", "road", "reefer", "transit", "air"];
export type LngLat = [number, number];

export interface Leg {
  from: string;
  to: string;
  mode: Mode;
  /** smoothed geometry for drawing */
  coords: LngLat[];
  km: number;
  /** a land leg that crosses a third country between origin and Iran */
  transit?: boolean;
}

export interface Route {
  id: string;
  commodity: string;
  loading: string;
  loadingFa: string;
  country: string;
  gateway: string;
  family: string;
  purchase: number;
  freight: number;
  landed: number;
  eta: number;
  risk: number;
  score: number;
  status: string;
  monthly: number[]; // kt
  legs: Leg[];
  coords: LngLat[];
  km: number;
  countries: string[]; // ISO-ish codes crossed (origin, transit, Iran)
}

export interface DomLink {
  id: string;
  gateway: string;
  hub: string;
  mode: (typeof DMODES)[number];
  cost: number;
  eta: number;
  annual: number;
  capacityYear: number;
  legs: Leg[];
  coords: LngLat[];
  km: number;
}

export const commodityList = COMMODITIES.map(([code, fa, t]) => ({ code, fa, annualKt: t / 1000 }));
export const commodityFa = Object.fromEntries(COMMODITIES.map(([c, fa]) => [c, fa])) as Record<string, string>;
export const months = MONTHS;
export const families = FAMILIES;
export const gateways = GATEWAYS;
export const hubs = HUBS;
export const monthlyNeed = MONTHLY_NEED;
export const hubCommodity = HUB_COMMODITY;

export const placeFa: Record<string, string> = {
  Astrakhan: "آستاراخان",
  Aktau: "آکتائو",
  "Baku/Alat": "باکو/آلات",
  Novorossiysk: "نووروسیسک",
  "Astrakhan / Aktau liquid-bulk network": "شبکه فله مایع آستاراخان/آکتائو",
  "Black Sea/Caspian cold-chain node": "گره زنجیره سرد دریای سیاه/خزر",
  Mersin: "مرسین",
  Mundra: "موندرا",
  Karachi: "کراچی",
  "Mundra / South-East Asia consolidation": "تجمیع موندرا/جنوب‌شرق آسیا",
};
export const countryFa: Record<string, string> = {
  Russia: "روسیه", Kazakhstan: "قزاقستان", Azerbaijan: "آذربایجان", "Türkiye": "ترکیه", India: "هند", Pakistan: "پاکستان",
  "Russia/Kazakhstan": "روسیه/قزاقستان", "India/Thailand/Vietnam": "هند/تایلند/ویتنام",
};
export const statusFa: Record<string, { fa: string; tone: "ok" | "warn" | "bad" | "model" }> = {
  ACTIVE_NON_SOUTH: { fa: "فعال", tone: "ok" },
  ACTIVE_OR_MODELED: { fa: "فعال یا مدل‌شده", tone: "ok" },
  REEFER_ROAD_ACTIVE: { fa: "جاده یخچالی فعال", tone: "ok" },
  DISRUPTED_BLACK_SEA: { fa: "اختلال دریای سیاه", tone: "bad" },
  MODELED_LIQUID_BULK_NETWORK_RFQ_REQUIRED: { fa: "مدل‌شده، نیاز به استعلام", tone: "model" },
  MODELED_COLD_CHAIN_NODE_RFQ_REQUIRED: { fa: "مدل‌شده، نیاز به استعلام", tone: "model" },
  MODELED_TRANSIT_VIA_IRAQ_RFQ_REQUIRED: { fa: "ترانزیت عراق، نیاز به استعلام", tone: "model" },
  MODELED_CONSOLIDATION_VIA_TURKEY_RFQ_REQUIRED: { fa: "تجمیع در ترکیه، نیاز به استعلام", tone: "model" },
};
export const modeFa: Record<DMode, string> = { sea: "دریایی", rail: "ریلی", road: "جاده‌ای", reefer: "جاده‌ای یخچالی", transit: "ترانزیت زمینی", air: "هوایی" };
export const legMode = (l: Leg): DMode => (l.transit ? "transit" : l.mode);

const P = PLACES;
const place = (i: number): LngLat => [P[i][1], P[i][2]];
const pname = (i: number) => placeFa[P[i][0]] ?? P[i][0];

// Sea waypoints so ship legs stay on water
const SEA_VIA: Record<string, LngLat[]> = {
  "Astrakhan>دریای خزر": [[47.95, 45.75], [48.9, 44.9], [50.2, 43.4]],
  "Astrakhan / Aktau liquid-bulk network>دریای خزر": [[47.95, 45.75], [48.9, 44.9], [50.2, 43.4]],
  "Novorossiysk>پوتی": [[38.6, 43.9], [40.2, 42.9]],
  "Mundra>تنگه هرمز": [[67.6, 22.6], [63.5, 24.2], [59.2, 25.1], [57.2, 25.9]],
  "تنگه هرمز>ام‌القصر": [[54.6, 26.3], [52.4, 27.0], [50.6, 28.4], [49.2, 29.4], [48.4, 29.8]],
  "Mundra / South-East Asia consolidation>خلیج عدن": [[67.2, 21.3], [61.5, 17.6], [55.5, 14.2], [49.5, 12.6]],
  "خلیج عدن>سوئز": [[43.4, 12.6], [41.6, 15.0], [39.2, 19.4], [36.6, 24.2], [34.2, 27.6], [33.0, 29.1]],
  "سوئز>مرسین": [[32.35, 31.3], [33.8, 32.9], [35.0, 34.6], [34.9, 36.2]],
};

// Per global path: mode of each consecutive leg
const GPATH_MODES: Mode[][] = [
  ["sea", "sea"], ["sea", "sea"], ["rail", "rail", "rail", "rail", "rail"], ["sea", "sea"], ["rail"],
  ["sea", "rail", "rail"], ["sea", "sea"], ["rail", "rail", "rail", "rail", "rail"], ["reefer"], ["reefer", "reefer", "reefer"],
  ["sea", "sea", "road", "road", "road"], ["rail", "rail", "rail"], ["sea", "sea", "road"], ["sea", "sea", "sea", "road", "road", "road"],
  ["sea", "sea"], ["sea", "sea"], ["sea", "sea"], ["road"],
];

const R_EARTH = 6371;
export function haversine(a: LngLat, b: LngLat) {
  const toR = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toR, dLon = (b[0] - a[0]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}
function polyKm(c: LngLat[]) { let s = 0; for (let i = 1; i < c.length; i++) s += haversine(c[i - 1], c[i]); return s; }

/** Catmull-Rom through points (sea legs follow waypoints smoothly). */
function catmull(pts: LngLat[], seg = 10): LngLat[] {
  if (pts.length < 3) return pts;
  const out: LngLat[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let t = 0; t < seg; t++) {
      const s = t / seg, s2 = s * s, s3 = s2 * s;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * s + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * s2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * s3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * s + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * s2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * s3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Land legs: a gentle, deterministic meander so corridors never read as ruler lines. */
function landCurve(a: LngLat, b: LngLat, seed: number, mode: Mode): LngLat[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [a, b];
  const nx = -dy / len, ny = dx / len;
  const amp = len * (mode === "rail" ? 0.05 : 0.08);
  const n = Math.max(8, Math.round(len * 6));
  const out: LngLat[] = [];
  const ph = (seed % 7) * 0.9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const bend = Math.sin(Math.PI * t) * amp * (seed % 2 ? 1 : -1);
    const wiggle = mode === "rail" ? 0 : Math.sin(t * Math.PI * 5 + ph) * amp * 0.12 * Math.sin(Math.PI * t);
    out.push([a[0] + dx * t + nx * (bend + wiggle), a[1] + dy * t + ny * (bend + wiggle)]);
  }
  return out;
}

function buildLegs(points: { name: string; ll: LngLat }[], modes: Mode[], seed: number): Leg[] {
  const legs: Leg[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], mode = modes[i] ?? "road";
    if (a.ll[0] === b.ll[0] && a.ll[1] === b.ll[1]) continue;
    let coords: LngLat[];
    if (mode === "sea") {
      const via = SEA_VIA[`${a.name}>${b.name}`] ?? [];
      coords = catmull([a.ll, ...via, b.ll], 12);
    } else coords = landCurve(a.ll, b.ll, seed + i, mode);
    legs.push({ from: placeFa[a.name] ?? a.name, to: placeFa[b.name] ?? b.name, mode, coords, km: polyKm(coords) });
  }
  return legs;
}

const COUNTRY_BY_PATH: string[][] = [
  ["RUS", "IRN"], ["RUS", "IRN"], ["KAZ", "UZB", "TKM", "IRN"], ["RUS", "IRN"], ["AZE", "IRN"], ["RUS", "GEO", "AZE", "IRN"],
  ["RUS", "KAZ", "IRN"], ["KAZ", "TKM", "IRN"], ["RUS", "AZE", "IRN"], ["TUR", "IRN"], ["IND", "IRQ", "IRN"], ["PAK", "IRN"],
  ["IND", "IRQ", "IRN"], ["IND", "EGY", "TUR", "IRN"], ["RUS", "IRN"], ["RUS", "IRN"], ["RUS", "IRN"], ["AZE", "IRN"],
];

export const routes: Route[] = ROUTES.map((r, idx) => {
  const [commodity, loading, country, gateway, family, gp, purchase, freight, landed, eta, risk, score, status, monthly] = r;
  const pts = GPATHS[gp].map((i) => ({ name: P[i][0], ll: place(i) }));
  const modes = [...GPATH_MODES[gp]];
  const gw = GATEWAYS[gateway];
  const last = pts[pts.length - 1].ll;
  if (Math.abs(last[0] - gw.ll[0]) > 0.05 || Math.abs(last[1] - gw.ll[1]) > 0.05) {
    pts.push({ name: gw.fa, ll: gw.ll });
    modes.push(gw.t === "RAIL" ? "rail" : "road");
  }
  const legs = buildLegs(pts, modes, idx * 3 + gp);
  // Land legs strictly between the loading country and Iran's border cross a third country.
  if (COUNTRY_BY_PATH[gp].length >= 3) legs.forEach((l, i) => { if (l.mode !== "sea" && i > 0 && i < legs.length - 1) l.transit = true; });
  const coords = legs.flatMap((l, i) => (i ? l.coords.slice(1) : l.coords));
  return {
    id: `R${idx}`, commodity, loading, loadingFa: placeFa[loading] ?? loading, country, gateway, family,
    purchase, freight, landed, eta, risk, score, status, monthly, legs, coords, km: polyKm(coords), countries: COUNTRY_BY_PATH[gp],
  };
});

export const domLinks: DomLink[] = LINKS.map(([g, h, m, ip, cost, eta, annual, cap], idx) => {
  const mode = DMODES[m];
  const path = IPATHS[ip];
  const pts = path.map((i) => ({ name: P[i][0], ll: place(i) }));
  const hubLL = HUBS[HUB_ORDER[h]].ll;
  if (pts.length === 1 || Math.hypot(pts[pts.length - 1].ll[0] - hubLL[0], pts[pts.length - 1].ll[1] - hubLL[1]) > 0.05)
    pts.push({ name: HUBS[HUB_ORDER[h]].fa, ll: hubLL });
  const modes: Mode[] = pts.slice(1).map((_, i, arr) =>
    mode === "reefer road" ? "reefer" : mode === "road" ? "road" : i === arr.length - 1 && arr.length > 1 ? "road" : "rail");
  const legs = buildLegs(pts, modes, idx);
  const coords = legs.flatMap((l, i) => (i ? l.coords.slice(1) : l.coords));
  return { id: `D${idx}`, gateway: GW_ORDER[g], hub: HUB_ORDER[h], mode, cost, eta, annual, capacityYear: cap, legs, coords, km: polyKm(coords) };
});
void pname;

/** ISO3 → Persian name and world-atlas numeric id for countries on the network */
export const networkCountries: Record<string, { fa: string; num: string; center: LngLat; zoom: number }> = {
  IRN: { fa: "ایران", num: "364", center: [53.5, 32.5], zoom: 4.3 },
  RUS: { fa: "روسیه", num: "643", center: [45, 48], zoom: 3.6 },
  KAZ: { fa: "قزاقستان", num: "398", center: [64, 47], zoom: 3.3 },
  AZE: { fa: "آذربایجان", num: "031", center: [47.6, 40.3], zoom: 6 },
  GEO: { fa: "گرجستان", num: "268", center: [43.4, 42.2], zoom: 6 },
  TKM: { fa: "ترکمنستان", num: "795", center: [59, 39], zoom: 5 },
  UZB: { fa: "ازبکستان", num: "860", center: [63, 41.5], zoom: 5 },
  TUR: { fa: "ترکیه", num: "792", center: [35, 39], zoom: 4.6 },
  IRQ: { fa: "عراق", num: "368", center: [44, 33], zoom: 5 },
  PAK: { fa: "پاکستان", num: "586", center: [69, 30], zoom: 4.6 },
  IND: { fa: "هند", num: "356", center: [77, 22], zoom: 3.8 },
  EGY: { fa: "مصر", num: "818", center: [30, 27], zoom: 4.6 },
  ARM: { fa: "ارمنستان", num: "051", center: [45, 40.2], zoom: 6.5 },
};
export const countryByNum = Object.fromEntries(Object.entries(networkCountries).map(([k, v]) => [v.num, k]));
export const loadingCountryIso: Record<string, string> = { Russia: "RUS", Kazakhstan: "KAZ", Azerbaijan: "AZE", "Türkiye": "TUR", India: "IND", Pakistan: "PAK", "Russia/Kazakhstan": "RUS", "India/Thailand/Vietnam": "IND" };
