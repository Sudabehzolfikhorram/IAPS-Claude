import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import raw from "./iran.json";
import type { LngLat } from "./model";

export interface ProvinceProps { id: string; en: string; fa: string; hub: string; direct: boolean; c: LngLat }
export const provinces = raw.provinces as unknown as FeatureCollection<Polygon | MultiPolygon, ProvinceProps>;
export const provinceById = Object.fromEntries(provinces.features.map((f) => [f.properties.id, f.properties]));

export interface City { fa: string; prov: string; ll: LngLat; cap: boolean }
/** Cities: OpenStreetMap coordinates via the code-plate/iran-cities dataset (ODbL), matched to provinces by location. */
export const cities: City[] = (raw.cities as [string, string, number, number, number][]).map(([fa, prov, lon, lat, cap]) => ({ fa, prov, ll: [lon, lat], cap: !!cap }));

export type FacilityType = "w" | "p" | "m";
export const facilityFa: Record<FacilityType, string> = { w: "انبار و سیلو", p: "تولیدکننده", m: "بازار و پایانه‌ی بار" };
export interface Facility { id: string; type: FacilityType; name: string; city: string; prov: string; ll: LngLat; capKt: number }

// Deterministic pseudo-random, so sample sites never jump between reloads.
const hash = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
const NAMES: Record<FacilityType, string[]> = { w: ["سیلوی", "انبار غله‌ی", "انبار سرد"], p: ["کارخانه‌ی خوراک دام", "دامداری صنعتی", "مرغداری"], m: ["بازار غله‌ی", "پایانه‌ی بار", "میدان بار"] };

/** Sample facilities around each city: clearly a placeholder until the real registry is connected. */
export const facilities: Facility[] = cities.flatMap((c, i) => {
  const n = c.cap ? 4 : hash(c.fa) > 0.55 ? 1 : 0;
  return Array.from({ length: n }, (_, k) => {
    const h = hash(`${c.fa}-${k}`), a = h * Math.PI * 2, d = (c.cap ? 0.05 : 0.025) + hash(`${k}${c.fa}`) * 0.05;
    const type: FacilityType = (["w", "p", "m"] as const)[(k + i) % 3];
    const names = NAMES[type];
    return { id: `F${i}-${k}`, type, name: `${names[Math.floor(h * names.length) % names.length]} ${c.fa}`, city: c.fa, prov: c.prov, ll: [c.ll[0] + Math.cos(a) * d, c.ll[1] + Math.sin(a) * d] as LngLat, capKt: Math.round(5 + h * 60) };
  });
});
