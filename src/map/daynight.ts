import type { Feature, FeatureCollection, Polygon } from "geojson";

const R = Math.PI / 180;

/** Sub-solar point for a given time (accurate to a fraction of a degree, enough for a map shadow). */
export function sunPosition(d = new Date()) {
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const day = (d.getTime() - start) / 864e5;
  const g = (2 * Math.PI / 365.25) * (day - 1 + (d.getUTCHours() - 12) / 24);
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const lon = -((minutes + eqt) / 4 - 180);
  return { lat: dec / R, lon: ((lon + 540) % 360) - 180 };
}

/**
 * The region where the sun sits more than `depth` degrees below the horizon:
 * a spherical cap around the anti-solar point, traced meridian by meridian so it never breaks at the poles.
 */
function nightCap(sun: { lat: number; lon: number }, depth: number): Feature<Polygon> {
  const lat0 = -sun.lat * R, lon0 = (sun.lon + 180) * R;
  const r = (90 - depth) * R;
  const pole = lat0 >= 0 ? 90 : -90;
  const ring: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    const dl = lon * R - lon0;
    const A = Math.sin(lat0), B = Math.cos(lat0) * Math.cos(dl), C = Math.cos(r);
    const M = Math.hypot(A, B), phi = Math.atan2(B, A);
    let lat: number;
    if (Math.abs(C / M) > 1) lat = C / M > 1 ? pole : -pole; // the whole meridian is in or out
    else {
      const a1 = Math.asin(C / M) - phi, a2 = Math.PI - Math.asin(C / M) - phi;
      const norm = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
      const cand = [norm(a1), norm(a2)].filter((x) => Math.abs(x) <= Math.PI / 2 + 1e-9);
      lat = cand.length ? (cand.sort((x, y) => (pole > 0 ? x - y : y - x))[0] / R) : -pole;
    }
    ring.push([lon, Math.max(-85, Math.min(85, lat))]);
  }
  const cap = pole > 0 ? 85 : -85;
  ring.push([180, cap], [-180, cap], ring[0]);
  return { type: "Feature", properties: { depth }, geometry: { type: "Polygon", coordinates: [ring] } };
}

/** Night plus three twilight bands, drawn as stacked translucent caps. */
export function nightShade(d = new Date()): FeatureCollection<Polygon> {
  const sun = sunPosition(d);
  return { type: "FeatureCollection", features: [0, 6, 12, 18].map((k) => nightCap(sun, k)) };
}
