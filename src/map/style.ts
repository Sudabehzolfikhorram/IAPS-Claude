import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Basemap, Projection, Theme } from "../state";
import { MAP_FONT } from "./fonts";
import reliefUrl from "./assets/relief.jpg?url";
import oxLightUrl from "./assets/oceanix-light.jpg?url";
import oxDarkUrl from "./assets/oceanix-dark.jpg?url";
import commandUrl from "./assets/command.jpg?url";
import demUrl from "./assets/dem.png?url";
import maplibregl from "maplibre-gl";

const CARTO: Record<Theme, string> = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};
// NASA GIBS (public domain, no key, CORS open), as in World Monitor revision 20.
const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
const yesterday = () => new Date(Date.now() - 36 * 3600e3).toISOString().slice(0, 10);
export const RASTERS = {
  bluemarble: { tiles: [`${GIBS}/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`], maxzoom: 8, attribution: "NASA Blue Marble · GIBS" },
  night: { tiles: [`${GIBS}/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png`], maxzoom: 8, attribution: "NASA Black Marble · GIBS" },
  modis: { tiles: [`${GIBS}/MODIS_Terra_CorrectedReflectance_TrueColor/default/${yesterday()}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`], maxzoom: 9, attribution: "NASA MODIS Terra · GIBS" },
  esri: { tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], maxzoom: 18, attribution: "Esri World Imagery" },
} as const;
export const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
/** Bundled 1024 px terrarium DEM, cut into z0-2 tiles on demand so 3D relief works with no network. */
export const LOCAL_DEM = "gzdem://{z}/{x}/{y}";
let demImg: Promise<HTMLImageElement> | null = null;
let demProto = false;
export function ensureLocalDem() {
  if (demProto) return;
  demProto = true;
  maplibregl.addProtocol("gzdem", async (params) => {
    demImg ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = demUrl; });
    const img = await demImg;
    const [z, x, y] = params.url.replace("gzdem://", "").split("/").map(Number);
    const n = 2 ** z, s = img.width / n;
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x * s, y * s, s, s, 0, 0, 256, 256);
    const blob: Blob = await new Promise((ok) => c.toBlob((b) => ok(b!), "image/png"));
    return { data: await blob.arrayBuffer() };
  });
}
let onlineDem: Promise<boolean> | null = null;
/** True when the public elevation tiles answer; otherwise 3D uses the bundled DEM. */
export function demOnline() {
  onlineDem ??= (async () => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3000);
    try { const r = await fetch(TERRAIN_TILES.replace("{z}/{x}/{y}", "0/0/0"), { signal: ctl.signal }); return r.ok; } catch { return false; } finally { clearTimeout(t); }
  })();
  return onlineDem;
}
const MERC = 85.0511;

const colorCtx = (() => { const c = document.createElement("canvas"); c.width = c.height = 1; return c.getContext("2d", { willReadFrequently: true })!; })();
/** Resolves a CSS custom property (oklch included) to rgba() that MapLibre can parse. */
export function cssColor(name: string) {
  const el = document.createElement("i");
  el.style.color = `var(${name})`;
  document.body.appendChild(el);
  const c = getComputedStyle(el).color;
  el.remove();
  colorCtx.clearRect(0, 0, 1, 1);
  colorCtx.fillStyle = c;
  colorCtx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = colorCtx.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${g},${b},${+(a / 255).toFixed(3)})`;
}

let countriesP: Promise<FeatureCollection<Geometry, { id: string }>> | null = null;
export function loadCountries() {
  countriesP ??= Promise.all([import("world-atlas/countries-50m.json"), import("topojson-client")]).then(([topo, tj]) => {
    const data = topo.default as unknown as Topology<{ countries: GeometryCollection }>;
    const fc = tj.feature(data, data.objects.countries) as FeatureCollection<Geometry, { name: string }>;
    return {
      type: "FeatureCollection" as const,
      features: fc.features
        .map((f) => { const id = String(f.id ?? "").padStart(3, "0"); return { ...f, id: Number(id), geometry: fixAntimeridian(f.geometry), properties: { id, name: String((f.properties as { name?: string } | null)?.name ?? "") } } as Feature<Geometry, { id: string; name: string }>; })
        .filter((f) => f.properties.id !== "010"),
    };
  });
  return countriesP;
}
function fixAntimeridian(g: Geometry): Geometry {
  const crosses = (ring: number[][]) => ring.some((p, i) => i > 0 && Math.abs(p[0] - ring[i - 1][0]) > 180);
  const split = (poly: number[][][]): number[][][][] => {
    if (!poly.some(crosses)) return [poly];
    const side = (east: boolean) => poly.map((ring) => ring.map(([x, y]) => [east ? (x < 0 ? 180 : x) : x > 0 ? -180 : x, y]));
    return [side(true), side(false)];
  };
  if (g.type === "Polygon") { const p = split(g.coordinates); return p.length === 1 ? g : { type: "MultiPolygon", coordinates: p }; }
  if (g.type === "MultiPolygon") return { type: "MultiPolygon", coordinates: g.coordinates.flatMap(split) };
  return g;
}

const cache = new Map<Theme, Promise<StyleSpecification | null>>();
function fetchCarto(theme: Theme) {
  let p = cache.get(theme);
  if (!p) {
    p = (async () => {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 6000);
      try { const r = await fetch(CARTO[theme], { signal: ctl.signal }); if (!r.ok) throw 0; return (await r.json()) as StyleSpecification; }
      catch { cache.delete(theme); return null; }
      finally { clearTimeout(t); }
    })();
    cache.set(theme, p);
  }
  return p;
}

const HIDE_LABELS = /^(poi_|housenumber|roadname|place_hamlet|place_suburb|place_village|place_town|watername_lake|waterway_label|aeroway)/;

/** Base style: CARTO vector map (localized to Persian) or NASA imagery, plus a bundled country layer that always works offline. */
/** Map palette: a warm paper land and a clear blue sea in light; ink-blue water and deep slate land in dark. */
export const MAP_COLORS = {
  light: { land: "#f3efe6", water: "#b9d6ee", waterLine: "#9cc3e4", park: "#dfe9d3", border: "#a99fc0", urban: "#ebe5d8", road: "#ffffff" },
  dark: { land: "#1d1c2b", water: "#0d1a2d", waterLine: "#16304f", park: "#1c2a24", border: "#4a4466", urban: "#24223a", road: "#2c2a45" },
};

export async function buildStyle(theme: Theme, basemap: Basemap, projection: Projection): Promise<StyleSpecification> {
  const carto = await fetchCarto(theme);
  const countries = await loadCountries();
  const relief = basemap === "relief" || basemap === "oceanix" || basemap === "command";
  const imagery = basemap !== "map" && !relief;
  const C = MAP_COLORS[theme];
  const sources: StyleSpecification["sources"] = { ...(carto?.sources ?? {}), "gz-countries": { type: "geojson", data: countries } };
  const layers: LayerSpecification[] = [];
  layers.push({ id: "gz-bg", type: "background", paint: { "background-color": imagery ? "#0b0a14" : relief ? (dark0(theme, basemap) ? "#101a2a" : "#e6edf2") : carto ? C.land : C.water } });
  if (relief) {
    // A coloured shaded-relief world: browns for mountains, greens for lowland, deeper blues offshore. Bundled, so it works offline.
    const base = basemap === "relief" ? reliefUrl : basemap === "command" ? commandUrl : theme === "dark" ? oxDarkUrl : oxLightUrl;
    const coords: [[number, number], [number, number], [number, number], [number, number]] = [[-180, MERC], [180, MERC], [180, -MERC], [-180, -MERC]];
    sources["gz-relief"] = { type: "image", url: base, coordinates: coords };
    layers.push({ id: "gz-relief", type: "raster", source: "gz-relief", paint: { "raster-fade-duration": 0, "raster-resampling": "linear", "raster-brightness-max": theme === "dark" && basemap === "relief" ? 0.86 : 1 } });
    // Focus look: a dark command globe with a coordinate grid fades in over the base when one flow is picked.
    sources["gz-cmd"] = { type: "image", url: commandUrl, coordinates: coords };
    layers.push({ id: "gz-cmd", type: "raster", source: "gz-cmd", paint: { "raster-fade-duration": 0, "raster-opacity": basemap === "command" ? 1 : 0, "raster-opacity-transition": { duration: 900, delay: 0 } } });
    sources["gz-grat"] = { type: "geojson", data: graticule() };
    layers.push({ id: "gz-grat", type: "line", source: "gz-grat", paint: { "line-color": dark0(theme, basemap) ? "rgba(150,200,255,0.9)" : "rgba(60,70,90,0.9)", "line-width": ["case", ["==", ["get", "major"], 1], 0.8, 0.5], "line-dasharray": [1, 3], "line-opacity": basemap === "command" ? 0.28 : 0.1, "line-opacity-transition": { duration: 900, delay: 0 } } });
    // Online, sharper NASA relief takes over as you zoom in.
    sources["gz-img"] = { type: "raster", tiles: [...RASTERS.bluemarble.tiles], tileSize: 256, maxzoom: 8, attribution: RASTERS.bluemarble.attribution };
    if (basemap === "relief") layers.push({ id: "gz-img", type: "raster", source: "gz-img", minzoom: 3.6, paint: { "raster-fade-duration": 300, "raster-opacity": ["interpolate", ["linear"], ["zoom"], 3.6, 0, 5, 0.85, 7, 0.85, 8.5, 0.3], "raster-brightness-max": theme === "dark" ? 0.86 : 1 } });
    sources["gz-esri"] = { type: "raster", tiles: [...RASTERS.esri.tiles], tileSize: 256, maxzoom: 18, attribution: RASTERS.esri.attribution };
    if (basemap === "relief") layers.push({ id: "gz-esri", type: "raster", source: "gz-esri", minzoom: 7, paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0, 8.5, 1] } });
    else { delete sources["gz-img"]; delete sources["gz-esri"]; }
  }
  if (!carto && !imagery && !relief) layers.push({ id: "gz-land", type: "fill", source: "gz-countries", paint: { "fill-color": C.land } });
  if (imagery) {
    const r = RASTERS[basemap];
    sources["gz-img"] = { type: "raster", tiles: [...r.tiles], tileSize: 256, maxzoom: r.maxzoom, attribution: r.attribution };
    layers.push({ id: "gz-img", type: "raster", source: "gz-img", paint: { "raster-fade-duration": 250, "raster-opacity": basemap === "bluemarble" ? ["interpolate", ["linear"], ["zoom"], 6, 1, 8, 0.2] : 1, "raster-saturation": theme === "dark" && basemap === "bluemarble" ? -0.15 : 0 } });
    if (basemap === "bluemarble") {
      sources["gz-esri"] = { type: "raster", tiles: [...RASTERS.esri.tiles], tileSize: 256, maxzoom: 18, attribution: RASTERS.esri.attribution };
      layers.push({ id: "gz-esri", type: "raster", source: "gz-esri", minzoom: 6, paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0, 8, 1] } });
    }
  }
  if (carto) {
    for (const src of carto.layers) {
      const l = structuredClone(src) as LayerSpecification & { layout?: Record<string, unknown>; paint?: Record<string, unknown> };
      if (l.type === "background") continue;
      if (/^building/.test(l.id)) continue;
      if ((imagery || relief) && (l.type === "fill" || /^(road|bridge|tunnel|rail|waterway)/.test(l.id))) continue;
      if (!imagery && l.type === "fill") {
        if (/^water/.test(l.id)) l.paint = { ...l.paint, "fill-color": C.water };
        else if (/park|landcover|wood|grass/.test(l.id)) l.paint = { ...l.paint, "fill-color": C.park, "fill-opacity": 0.7 };
        else if (/landuse|residential/.test(l.id)) l.paint = { ...l.paint, "fill-color": C.urban };
      }
      if (!imagery && l.type === "line" && /^waterway/.test(l.id)) l.paint = { ...l.paint, "line-color": C.waterLine };
      if (!imagery && l.type === "line" && /^boundary_(country|state)/.test(l.id) === false && /^boundary/.test(l.id)) l.paint = { ...l.paint, "line-color": C.border };
      if (!imagery && l.type === "line" && /^boundary_country/.test(l.id)) l.paint = { ...l.paint, "line-color": C.border };
      if (l.type === "symbol") {
        if (HIDE_LABELS.test(l.id)) continue;
        l.layout ??= {};
        l.layout["text-field"] = ["coalesce", ["get", "name:fa"], ["get", "name_fa"], ["get", "name_en"], ["get", "name"]];
        l.layout["text-font"] = /country|continent/.test(l.id) ? MAP_FONT.strong : MAP_FONT.regular;
        l.layout["text-transform"] = "none";
        l.layout["text-letter-spacing"] = 0;
        if (imagery) l.paint = { ...l.paint, "text-color": "rgba(255,255,255,0.94)", "text-halo-color": "rgba(6,4,20,0.75)", "text-halo-width": 1.3 };
        if (relief) l.paint = dark0(theme, basemap) ? { ...l.paint, "text-color": "rgba(226,236,250,0.9)", "text-halo-color": "rgba(4,10,24,0.8)", "text-halo-width": 1.3 } : { ...l.paint, "text-color": "rgba(40,44,54,0.85)", "text-halo-color": "rgba(250,251,253,0.85)", "text-halo-width": 1.4 };
      }
      if (relief && l.type === "line" && l.id.startsWith("boundary")) l.paint = { ...l.paint, "line-color": dark0(theme, basemap) ? "rgba(170,200,240,0.35)" : basemap === "relief" ? "rgba(70,50,30,0.5)" : "rgba(80,90,110,0.4)" };
      if (imagery && l.type === "line" && l.id.startsWith("boundary")) l.paint = { ...l.paint, "line-color": "rgba(255,255,255,0.45)" };
      layers.push(l);
    }
  } else {
    layers.push({ id: "gz-border", type: "line", source: "gz-countries", paint: { "line-color": imagery ? "rgba(255,255,255,.4)" : relief ? (dark0(theme, basemap) ? "rgba(170,200,240,.32)" : basemap === "relief" ? "rgba(70,50,30,.42)" : "rgba(80,90,110,.38)") : C.border, "line-width": 0.7 } });
  }
  const dark = theme === "dark" || imagery;
  if (relief) return {
    version: 8, sources, layers, sprite: carto?.sprite, transition: { duration: 200, delay: 0 },
    projection: { type: projection === "globe" ? "globe" : "mercator" },
    sky: dark0(theme, basemap)
      ? { "sky-color": "#04050d", "horizon-color": "#3d7bd9", "fog-color": "#04050d", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.4, "fog-ground-blend": 0.92, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] }
      : { "sky-color": "#dfe8f5", "horizon-color": "#9fc4ef", "fog-color": "#eef3fa", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.45, "fog-ground-blend": 0.92, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] },
  } as StyleSpecification;
  return {
    version: 8,
    sources,
    layers,
    sprite: carto?.sprite,
    transition: { duration: 200, delay: 0 },
    projection: { type: projection === "globe" ? "globe" : "mercator" },
    sky: {
      "sky-color": dark ? "#07060f" : "#e9eef8",
      "horizon-color": imagery ? "#5a8cff" : dark ? "#26305c" : "#c9daf2",
      "fog-color": dark ? "#07060f" : "#e9eef8",
      "sky-horizon-blend": 0.5, "horizon-fog-blend": 0.35, "fog-ground-blend": 0.9,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0],
    },
  } as StyleSpecification;
}

/** Dark base: the dark theme, or the command globe in either theme. */
export const dark0 = (theme: Theme, basemap: Basemap) => theme === "dark" || basemap === "command";
/** Sky for the focus look: deep space with a cyan rim, as in a command display. */
export const SPACE_SKY = { "sky-color": "#02040a", "horizon-color": "#2f8bff", "fog-color": "#02040a", "sky-horizon-blend": 0.7, "horizon-fog-blend": 0.5, "fog-ground-blend": 0.92, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 1, 7, 0] };
function graticule(): GeoJSON.FeatureCollection {
  const f: GeoJSON.Feature[] = [];
  for (let lon = -180; lon <= 180; lon += 10) f.push({ type: "Feature", properties: { major: lon % 30 === 0 ? 1 : 0 }, geometry: { type: "LineString", coordinates: Array.from({ length: 35 }, (_, i) => [lon, -85 + i * 5]) } });
  for (let lat = -80; lat <= 80; lat += 10) f.push({ type: "Feature", properties: { major: lat % 30 === 0 ? 1 : 0 }, geometry: { type: "LineString", coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]) } });
  return { type: "FeatureCollection", features: f };
}
