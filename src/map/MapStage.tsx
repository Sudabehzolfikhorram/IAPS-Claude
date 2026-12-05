import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MLMap } from "maplibre-gl";
import rtlUrl from "../vendor/mapbox-gl-rtl-text.js?url";
import { renderToStaticMarkup } from "react-dom/server";
import { TerraDraw, TerraDrawCircleMode, TerraDrawPolygonMode, TerraDrawRectangleMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import booleanIntersects from "@turf/boolean-intersects";
import type { Feature, Polygon } from "geojson";
import { countryByNum, domLinks, networkCountries, routes, type DMode } from "../data/model";
import { SAMPLE_FLOWS, sampleCoords } from "../data/samples";
import { cities, facilities, provinces } from "../data/iran";
import type { PlanResult } from "../engine/plan";
import { useApp, type ColorBy, type Projection } from "../state";
import { buildDomestic, buildGlobal, pointAt, revealLines, routeBounds, routeTrack, track, type Built, type Track } from "./features";
import { loadMapFonts, MAP_FONT } from "./fonts";
import { buildStyle, cssColor, dark0, SPACE_SKY, demOnline, ensureLocalDem, LOCAL_DEM, MAP_COLORS, TERRAIN_TILES } from "./style";
import { addMarkers } from "./markers";
import { nightShade } from "./daynight";
import { ModeIcon } from "../ui/icons";
import { MapTooltip, type Hover } from "../ui/MapTooltip";

let rtlRequested = false;
function ensureRtl() {
  if (rtlRequested) return;
  rtlRequested = true;
  void maplibregl.setRTLTextPlugin(rtlUrl, true).catch(() => { rtlRequested = false; });
}

function palette() {
  return {
    sea: cssColor("--sea"), rail: cssColor("--rail"), road: cssColor("--road"), reefer: cssColor("--reefer"), transit: cssColor("--transit"), air: cssColor("--air"),
    ok: cssColor("--ok"), warn: cssColor("--warn"), bad: cssColor("--bad"), brand: cssColor("--brand"), ink: cssColor("--ink"), ink3: cssColor("--ink-3"), bg: cssColor("--bg"),
  };
}
type Pal = ReturnType<typeof palette>;
import { COMM_COLORS } from "./colors";

function lineColor(by: ColorBy, p: Pal, commodities: string[]): maplibregl.ExpressionSpecification {
  if (by === "risk") return ["interpolate", ["linear"], ["get", "risk"], 0.3, p.ok, 0.45, p.warn, 0.6, p.bad];
  if (by === "scenario") return ["case", [">", ["get", "kt"], 0], p.brand, [">", ["get", "excluded"], 0], p.bad, p.ink3];
  if (by === "commodity" && commodities.length) return ["match", ["get", "c"], ...commodities.flatMap((c, i) => [c, COMM_COLORS[i % COMM_COLORS.length]]), p.ink3] as unknown as maplibregl.ExpressionSpecification;
  return ["match", ["get", "dm"], "sea", p.sea, "rail", p.rail, "road", p.road, "reefer", p.reefer, "transit", p.transit, "air", p.air, p.ink3];
}

let lastDrawAt = 0;
/** While lines draw in, moving traffic waits so nothing runs ahead of its route. */
const reveal = { until: 0 };
let introDone = false;
const SHOW_CALLOUT = (globalThis as { __gzCallout?: boolean }).__gzCallout === true;
export const IRAN_VIEW = { center: [53.6, 32.4] as [number, number], zoom: 4.6 };
export const WORLD_VIEW = { center: [48, 27] as [number, number], zoom: 2.35 };
const styleLoaded = (m: MLMap) => !!(m as unknown as { style?: { _loaded?: boolean } }).style?._loaded;
const alive = (m: MLMap) => !!(m as unknown as { style?: unknown }).style;
const zAdj = () => (window.innerWidth < 768 ? -0.9 : window.innerWidth < 1200 ? -0.35 : 0);
/** Keeps the camera centred in the open map between the rail, the open panel and the assistant. */
/** Fixed: panels open over the map and never push it. */
function viewPad() {
  if (window.innerWidth < 768) return { top: 70, bottom: 140, left: 10, right: 10 };
  return { top: 140, bottom: 96, left: 24, right: 76 };
}
/** Room the open panels take, used only to frame a picked feature, never to move the map when a panel opens. */
function framePad() {
  if (window.innerWidth < 768) return { top: 70, bottom: 260, left: 20, right: 20 };
  const st = useApp.getState();
  const wide = st.panel === "scenario" || st.panel === "issues";
  // The bottom sheet takes up to ~38% of the height when something is picked.
  return { top: 110, bottom: 40, left: 60, right: 60 + (st.panel ? (wide ? 780 : 372) : 0) };
}
const EMPTY = { type: "FeatureCollection", features: [] } as unknown as GeoJSON.GeoJSON;
/** The Three.js views (earth, atlas) sit on top; underneath MapLibre keeps a globe so switching back is instant. */
export const mlProj = (p: Projection): "globe" | "flat" | "tilt" => (p === "earth" || p === "atlas" ? "globe" : p);
const projSpec = (p: Projection) => ({ type: mlProj(p) === "globe" ? "globe" : "mercator" }) as maplibregl.ProjectionSpecification;
const PER_MODE: Record<DMode, { speed: number; heads: number; trail: number; gap: number; r: number }> = {
  sea: { speed: 0.6, heads: 2, trail: 5, gap: 0.006, r: 3.6 },
  rail: { speed: 1.1, heads: 2, trail: 6, gap: 0.0035, r: 2.6 },
  transit: { speed: 1.1, heads: 2, trail: 6, gap: 0.0035, r: 2.6 },
  road: { speed: 1.6, heads: 4, trail: 2, gap: 0.004, r: 2.4 },
  reefer: { speed: 1.6, heads: 3, trail: 2, gap: 0.004, r: 2.4 },
  air: { speed: 3.2, heads: 1, trail: 8, gap: 0.006, r: 3 },
};

export function MapStage({ variant = "main", res: resProp, onMap }: { variant?: "main" | "baseline"; res?: PlanResult; onMap?: (m: MLMap) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const builtRef = useRef<Built | null>(null);
  const [ready, setReady] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const [dataTick, setDataTick] = useState(0);
  const drawRef = useRef<TerraDraw | null>(null);
  const drawReady = useRef(0);
  const flownPage = useRef<string | null>(variant === "main" && !introDone ? "global" : null);
  const applied = useRef("");
  const lastReveal = useRef("");
  const baseSky = useRef<unknown>(null);

  const theme = useApp((s) => s.theme), basemap = useApp((s) => s.basemap), projection = useApp((s) => mlProj(s.projection));
  const page = useApp((s) => s.page), colorBy = useApp((s) => s.colorBy), animate = useApp((s) => s.animate), labels = useApp((s) => s.labels);
  const modeFilter = useApp((s) => s.modeFilter), selection = useApp((s) => s.selection), area = useApp((s) => s.area);
  const resMain = useApp((s) => s.res), drawing = useApp((s) => s.drawing), layers = useApp((s) => s.layers), focusC = useApp((s) => s.focusC);
  const follow = useApp((s) => s.follow), panel = useApp((s) => s.panel), assistant = useApp((s) => s.assistant);
  const res = resProp ?? resMain;

  // ── Create once ──
  useEffect(() => {
    ensureRtl();
    let map: MLMap;
    let dead = false;
    (async () => {
      await loadMapFonts();
      const st = useApp.getState();
      const style = await buildStyle(st.theme, st.basemap, st.projection);
      applied.current = `${st.theme}|${st.basemap}`;
      if (dead) return;
      map = new maplibregl.Map({
        container: el.current!, style, ...(variant === "main" && !introDone ? { center: [-25, 18] as [number, number], zoom: 1.25 } : { center: [52, 38.5] as [number, number], zoom: 3.75 + zAdj() }), minZoom: 1.2, maxZoom: 15, attributionControl: { compact: true },
        canvasContextAttributes: { preserveDrawingBuffer: true }, fadeDuration: 120, renderWorldCopies: false, pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      });
      mapRef.current = map;
      const g = window as unknown as { __gzMap: Record<string, MLMap> };
      g.__gzMap ??= {} as Record<string, MLMap>;
      g.__gzMap[variant] = map;
      if (variant === "main" && !introDone) {
        introDone = true;
        const intro = () => {
          const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
          const target = { center: [55, 33] as [number, number], zoom: 3.45 + zAdj(), pitch: mlProj(useApp.getState().projection) === "flat" ? 0 : 32, bearing: -6 };
          if (reduce) { map.jumpTo(target); return; }
          // Arrive from space: a slow turn of the globe, then settle over the corridors.
          map.easeTo({ center: [12, 24], zoom: 1.55, duration: 1800, easing: (x) => x * (2 - x) });
          setTimeout(() => { if (alive(map)) map.flyTo({ ...target, duration: 3800, curve: 1.2, essential: true }); }, 1750);
        };
        map.once("style.load", () => setTimeout(intro, 350));
      }
      map.on("style.load", () => {
        // The projection lives outside the style so view switches never reload it.
        try { map.setProjection(projSpec(useApp.getState().projection)); } catch { /* ignore */ }
        baseSky.current = map.getStyle().sky ?? null;
        setReady((n) => n + 1);
      });
      map.on("styleimagemissing", (e) => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
      if (variant === "main") {
        map.setPadding(viewPad());
        const onResize = () => map.setPadding(viewPad());
        window.addEventListener("resize", onResize);
        map.once("remove", () => window.removeEventListener("resize", onResize));
      }
      onMap?.(map);
    })();
    return () => { dead = true; map?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Theme / basemap → restyle (projection is not part of it) ──
  useEffect(() => {
    const map = mapRef.current;
    const key = `${theme}|${basemap}`;
    if (!map) { applied.current = key; return; }
    if (applied.current === key) return;
    applied.current = key;
    let dead = false;
    try { drawRef.current?.stop(); } catch { /* ignore */ }
    drawRef.current = null;
    buildStyle(theme, basemap, useApp.getState().projection).then((s) => {
      if (dead) return;
      try { if (map.getTerrain()) map.setTerrain(null); } catch { /* ignore */ }
      map.setStyle(s, { diff: false });
    });
    return () => { dead = true; };
  }, [theme, basemap]);

  // ── Projection and 3D terrain: switched in place ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !styleLoaded(map)) return;
    try { map.setProjection(projSpec(projection)); } catch { /* ignore */ }
    if (projection === "tilt") {
      let dead = false;
      void demOnline().then((online) => {
        if (dead || !styleLoaded(map) || mlProj(useApp.getState().projection) !== "tilt") return;
        if (!online) ensureLocalDem();
        if (!map.getSource("gz-dem")) map.addSource("gz-dem", online ? { type: "raster-dem", tiles: [TERRAIN_TILES], encoding: "terrarium", tileSize: 256, maxzoom: 10 } : { type: "raster-dem", tiles: [LOCAL_DEM], encoding: "terrarium", tileSize: 256, maxzoom: 2 });
        try { map.setTerrain({ source: "gz-dem", exaggeration: online ? 4 : 6 }); } catch { /* terrain unsupported on this GPU */ }
        if (!map.getLayer("gz-hill") && basemap !== "relief") map.addLayer({ id: "gz-hill", type: "hillshade", source: "gz-dem", maxzoom: 11, paint: { "hillshade-exaggeration": 0.3, "hillshade-shadow-color": theme === "dark" ? "#000" : "#6d5f8f" } }, map.getStyle().layers.find((l) => l.type === "symbol")?.id);
        if (map.getPitch() < 40) map.easeTo({ pitch: 55, bearing: -15, duration: 1200 });
      });
      return () => { dead = true; };
    } else {
      try { map.setTerrain(null); } catch { /* ignore */ }
      if (map.getLayer("gz-hill")) map.removeLayer("gz-hill");
      if (map.getPitch() > 1) map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
    }
  }, [ready, projection, theme, basemap]);

  // ── Overlay layers (re-added after every style load) ──
  useEffect(() => {
    const m0 = mapRef.current;
    if (!m0 || !ready) return;
    const map: MLMap = m0;
    const p = palette();
    const dark = dark0(theme, basemap) || (basemap !== "map" && basemap !== "relief" && basemap !== "oceanix");
    let off = false;
    const cleanups: (() => void)[] = [];
    const go = () => void addMarkers(map, p, dark).catch(() => undefined).then(() => {
      if (off || !alive(map)) return;
      if (!map.hasImage("m-origin") || !styleLoaded(map)) { setTimeout(go, 120); return; }
      cleanups.push(setup());
    });
    go();
    return () => { off = true; cleanups.forEach((f) => f()); };
    function setup() {
      const add = (id: string, data: GeoJSON.GeoJSON = EMPTY) => { if (!map.getSource(id)) map.addSource(id, { type: "geojson", data }); };
      add("gz-night", nightShade());
      if (!map.getSource("gz-prov")) map.addSource("gz-prov", { type: "geojson", data: provinces as unknown as GeoJSON.GeoJSON, generateId: true }); add("gz-lines"); add("gz-nodes"); add("gz-faults"); add("gz-dots"); add("gz-veh"); add("gz-area");
      add("gz-cities", { type: "FeatureCollection", features: cities.map((c, i) => ({ type: "Feature", id: i, geometry: { type: "Point", coordinates: c.ll }, properties: { name: c.fa, cap: c.cap ? 1 : 0, prov: c.prov } })) } as GeoJSON.GeoJSON);
      add("gz-fac", { type: "FeatureCollection", features: facilities.map((f) => ({ type: "Feature", geometry: { type: "Point", coordinates: f.ll }, properties: { id: f.id, name: f.name, t: f.type, city: f.city } })) } as GeoJSON.GeoJSON);
      const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol" && !l.id.startsWith("gz-"))?.id;
      const L = (spec: maplibregl.LayerSpecification, before?: string) => { if (!map.getLayer(spec.id)) map.addLayer(spec, before); };
      const halo = dark ? "rgba(8,5,20,0.88)" : "rgba(255,255,255,0.96)", text = dark ? "#f4f1ff" : p.ink;
      // Night side: four stacked caps give a soft twilight edge.
      L({ id: "gz-night", type: "fill", source: "gz-night", paint: { "fill-color": dark ? "#000010" : "#1b2350", "fill-opacity": dark ? 0.13 : 0.05, "fill-antialias": false } }, firstSymbol);
      // Supply against demand by province
      L({ id: "gz-prov-fill", type: "fill", source: "gz-prov", paint: { "fill-color": p.ok, "fill-opacity": 0 } }, firstSymbol);
      L({ id: "gz-prov-line", type: "line", source: "gz-prov", paint: { "line-color": dark ? "rgba(255,255,255,.35)" : "rgba(60,40,110,.35)", "line-width": ["case", ["boolean", ["feature-state", "sel"], false], 2.4, 0.8], "line-opacity": 0 } }, firstSymbol);
      L({ id: "gz-country-fill", type: "fill", source: "gz-countries", paint: { "fill-color": p.brand, "fill-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 0.14, ["boolean", ["feature-state", "hover"], false], 0.06, 0] } });
      L({ id: "gz-country-line", type: "line", source: "gz-countries", paint: { "line-color": p.brand, "line-width": 1.6, "line-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 0.9, 0] } });
      L({ id: "gz-area-fill", type: "fill", source: "gz-area", paint: { "fill-color": p.brand, "fill-opacity": 0.08 } });
      L({ id: "gz-area-line", type: "line", source: "gz-area", paint: { "line-color": p.brand, "line-width": 1.5, "line-dasharray": [2, 2] } });
      const width: maplibregl.ExpressionSpecification = ["*", ["case", ["==", ["get", "sample"], 1], 0.7, 1], ["interpolate", ["linear"], ["get", "w"], 0, 1.4, 20, 2.6, 80, 4.6, 250, 8]];
      // Glow under every live flow; brighter on the picked one. Reads on the relief map in both themes.
      L({ id: "gz-lines-glow", type: "line", source: "gz-lines", filter: ["==", ["get", "dim"], 0], layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-color": lineColor(colorBy, p, useApp.getState().plan.commodities), "line-width": ["+", width, ["case", ["==", ["get", "sel"], 1], 18, 9]], "line-blur": ["case", ["==", ["get", "sel"], 1], 10, 6], "line-offset": ["get", "off"],
        "line-opacity": ["case", ["==", ["get", "sel"], 1], 0.9, ["==", ["coalesce", ["get", "rel"], 0], 1], 0.22, 0.42] } });
      L({ id: "gz-lines-casing", type: "line", source: "gz-lines", filter: ["==", ["get", "dim"], 0], layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-color": dark ? "rgba(5,3,15,0.55)" : "rgba(255,255,255,0.75)", "line-width": ["+", width, 1.6], "line-offset": ["get", "off"], "line-opacity": ["case", ["==", ["coalesce", ["get", "rel"], 0], 1], 0.5, 1] } });
      L({ id: "gz-lines", type: "line", source: "gz-lines", layout: { "line-cap": "round", "line-join": "round" }, paint: {
        "line-color": lineColor(colorBy, p, useApp.getState().plan.commodities), "line-width": width, "line-offset": ["get", "off"],
        "line-opacity": ["case", ["==", ["get", "dim"], 1], 0.12, ["==", ["get", "sel"], 1], 1, ["==", ["coalesce", ["get", "rel"], 0], 1], 0.55, ["==", ["get", "sample"], 1], 0.72, ["==", ["get", "used"], 0], 0.45, 0.95] } });
      L({ id: "gz-lines-air", type: "line", source: "gz-lines", filter: ["==", ["get", "dm"], "air"], layout: { "line-cap": "round" }, paint: { "line-color": dark ? "#0b0a14" : "#ffffff", "line-width": 1.2, "line-dasharray": [2, 3], "line-opacity": ["case", ["==", ["get", "dim"], 1], 0.1, 0.9] } });
      // Faults: a red glow under a dashed core, like a broken circuit.
      L({ id: "gz-fault-glow", type: "line", source: "gz-lines", filter: ["all", ["==", ["get", "fault"], 1], ["==", ["get", "dim"], 0]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": p.bad, "line-width": ["+", width, 9], "line-blur": 6, "line-opacity": 0.45, "line-offset": ["get", "off"] } });
      L({ id: "gz-fault-core", type: "line", source: "gz-lines", filter: ["all", ["==", ["get", "fault"], 1], ["==", ["get", "dim"], 0]], layout: { "line-join": "round" }, paint: { "line-color": p.bad, "line-width": ["+", width, 0.5], "line-dasharray": [1.2, 1.2], "line-offset": ["get", "off"] } });
      L({ id: "gz-lines-sel", type: "line", source: "gz-lines", filter: ["==", ["get", "sel"], 1], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": ["+", width, 7], "line-opacity": 0.35, "line-blur": 3 } }, "gz-lines");
      L({ id: "gz-lines-hit", type: "line", source: "gz-lines", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 16 } });
      L({ id: "gz-dots", type: "circle", source: "gz-dots", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, ["*", ["get", "r"], 0.8], 6, ["*", ["get", "r"], 1.3]],
        "circle-color": ["match", ["get", "dm"], "sea", p.sea, "rail", p.rail, "road", p.road, "reefer", p.reefer, "transit", p.transit, "air", p.air, p.brand],
        "circle-opacity": ["get", "a"], "circle-blur": ["get", "b"], "circle-stroke-color": "rgba(255,255,255,0.95)", "circle-stroke-width": ["case", [">", ["get", "a"], 0.9], 1.2, 0], "circle-pitch-alignment": "map" } });
      L({ id: "gz-veh", type: "symbol", source: "gz-veh", layout: {
        "icon-image": ["concat", "v-", ["get", "dm"]], "icon-rotate": ["get", "rot"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "map",
        "icon-allow-overlap": true, "icon-ignore-placement": true,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 1.5, ["*", ["get", "s"], 0.42], 4, ["*", ["get", "s"], 0.7], 7, ["*", ["get", "s"], 1]] } as maplibregl.SymbolLayerSpecification["layout"],
        paint: { "icon-opacity": ["get", "a"] } });
      // Cities and sample facilities appear as you zoom in.
      L({ id: "gz-city-dot", type: "circle", source: "gz-cities", minzoom: 4.6, filter: ["==", ["get", "cap"], 1], paint: { "circle-radius": 4, "circle-color": dark ? "#e9e4ff" : "#3b2f63", "circle-stroke-color": dark ? "#120f22" : "#fff", "circle-stroke-width": 1.2 } });
      L({ id: "gz-town-dot", type: "circle", source: "gz-cities", minzoom: 6.6, filter: ["==", ["get", "cap"], 0], paint: { "circle-radius": ["case", ["==", ["get", "cap"], 1], 4, 2.6], "circle-color": dark ? "#e9e4ff" : "#3b2f63", "circle-stroke-color": dark ? "#120f22" : "#fff", "circle-stroke-width": 1.2, "circle-opacity": ["interpolate", ["linear"], ["zoom"], 6.6, 0, 7.2, 1] } });
      L({ id: "gz-city-label", type: "symbol", source: "gz-cities", minzoom: 4.6, layout: { "text-field": ["step", ["zoom"], ["case", ["==", ["get", "cap"], 1], ["get", "name"], ""], 7.4, ["get", "name"]], "text-font": MAP_FONT.regular, "text-size": ["case", ["==", ["get", "cap"], 1], 12.5, 11], "text-offset": [0, 0.9], "text-anchor": "top", "text-optional": true, "symbol-sort-key": ["-", 1, ["get", "cap"]] } as maplibregl.SymbolLayerSpecification["layout"], paint: { "text-color": text, "text-halo-color": halo, "text-halo-width": 1.3 } });
      L({ id: "gz-fac", type: "symbol", source: "gz-fac", minzoom: 7.2, layout: { "icon-image": ["concat", "m-fac-", ["get", "t"]], "icon-size": ["interpolate", ["linear"], ["zoom"], 7.2, 0.42, 11, 0.62], "icon-allow-overlap": true, "text-field": ["step", ["zoom"], "", 9, ["get", "name"]], "text-font": MAP_FONT.regular, "text-size": 10.5, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true } as maplibregl.SymbolLayerSpecification["layout"], paint: { "text-color": text, "text-halo-color": halo, "text-halo-width": 1.2, "icon-opacity": ["interpolate", ["linear"], ["zoom"], 7.2, 0, 7.8, 1] } });
      L({ id: "gz-hub-ring", type: "circle", source: "gz-nodes", filter: ["==", ["get", "kind"], "hub"], paint: { "circle-color": "transparent", "circle-stroke-color": p.bad, "circle-stroke-width": ["case", [">", ["get", "short"], 0.5], 2, 0], "circle-stroke-opacity": 0.7, "circle-radius": 20 } });
      L({ id: "gz-nodes", type: "symbol", source: "gz-nodes", layout: {
        "icon-image": ["match", ["get", "kind"], "origin", "m-origin", "dest", "m-dest", "hop", ["concat", "m-hop-", ["get", "dm"]], "hub", ["concat", "m-hub-", ["to-string", ["get", "bucket"]]], ["concat", "m-gw-", ["get", "t"]]],
        "icon-size": ["match", ["get", "kind"], "gateway", 0.78, "origin", 0.72, "dest", 0.72, "hub", 0.72, 0.5],
        "icon-anchor": ["match", ["get", "kind"], "origin", "bottom", "dest", "bottom", "center"],
        "icon-allow-overlap": true, "symbol-sort-key": ["match", ["get", "kind"], "gateway", 0, "origin", 1, "hub", 2, 3],
        "text-field": labels ? ["step", ["zoom"], ["case", ["==", ["get", "kind"], "hop"], "", ["get", "name"]], 4.5, ["get", "name"]] : "", "text-font": MAP_FONT.strong,
        "text-size": ["match", ["get", "kind"], "gateway", 13.5, "origin", 13, "hub", 12, 11],
        "text-offset": ["match", ["get", "kind"], "origin", ["literal", [0, 0.3]], "dest", ["literal", [0, 0.3]], ["literal", [0, 1.5]]], "text-anchor": "top", "text-optional": true } as maplibregl.SymbolLayerSpecification["layout"], paint: {
        "text-color": ["case", [">", ["coalesce", ["get", "short"], 0], 0.5], p.bad, text], "text-halo-color": halo, "text-halo-width": 1.6, "icon-opacity": ["case", ["==", ["get", "dim"], 1], 0.28, 1], "text-opacity": ["case", ["==", ["get", "dim"], 1], 0.3, 1] } });
      L({ id: "gz-faults", type: "symbol", source: "gz-faults", layout: { "icon-image": "m-fault", "icon-size": 0.6, "icon-allow-overlap": true, "text-field": ["get", "label"], "text-font": MAP_FONT.strong, "text-size": 11.5, "text-offset": [0, 1.25], "text-anchor": "top", "text-allow-overlap": false, "text-optional": true } as maplibregl.SymbolLayerSpecification["layout"], paint: { "text-color": "#fff", "text-halo-color": p.bad, "text-halo-width": 2.2, "icon-opacity": 1 } });

      let hovered: string | number | undefined;
      const onMove = (e: maplibregl.MapLayerMouseEvent) => {
        if (useApp.getState().drawing) return;
        const hit = map.queryRenderedFeatures(e.point, { layers: ["gz-nodes", "gz-faults", "gz-fac", "gz-lines-hit"].filter((l) => map.getLayer(l)) });
        const f = hit.find((h) => h.layer.id !== "gz-lines-hit") ?? hit[0];
        if (f) {
          map.getCanvas().style.cursor = "pointer";
          setHover({ x: e.point.x, y: e.point.y, props: f.properties as Record<string, unknown>, layer: f.layer.id });
        } else {
          map.getCanvas().style.cursor = "";
          setHover(null);
        }
        const c = map.queryRenderedFeatures(e.point, { layers: ["gz-country-fill"] })[0];
        if (hovered !== undefined && hovered !== c?.id) map.setFeatureState({ source: "gz-countries", id: hovered }, { hover: false });
        hovered = undefined;
        if (c && !f) { hovered = c.id; map.setFeatureState({ source: "gz-countries", id: c.id! }, { hover: true }); }
      };
      const onClick = (e: maplibregl.MapMouseEvent) => {
        const st = useApp.getState();
        if (st.drawing || performance.now() - lastDrawAt < 600) return;
        if (variant !== "main") return;
        // A click on the map folds the open panel back into the rail.
        if (st.panel && window.innerWidth >= 768) st.set({ panel: null });
        const hit = map.queryRenderedFeatures(e.point, { layers: ["gz-nodes", "gz-faults", "gz-fac", "gz-lines-hit"] });
        const n = hit.find((h) => h.layer.id === "gz-nodes" || h.layer.id === "gz-faults");
        if (n) {
          const pr = n.properties as Record<string, string>;
          if (pr.hub) return st.select({ kind: "hub", id: pr.hub });
          if (pr.kind === "gateway") return st.select({ kind: "gateway", id: pr.gw });
          if (pr.rid) return st.select({ kind: "route", id: pr.rid });
        }
        const fac = hit.find((h) => h.layer.id === "gz-fac");
        if (fac) { const pr = fac.properties as Record<string, string>; return st.select({ kind: "facility", id: pr.id, name: pr.name, type: pr.t, city: pr.city }); }
        const l = hit.find((h) => h.layer.id === "gz-lines-hit");
        if (l) {
          const pr = l.properties as Record<string, string | number>;
          if (Number(pr.sample)) return st.select({ kind: "sample", id: String(pr.rid) });
          return st.select(st.page === "domestic" ? { kind: "domlink", id: String(pr.rid) } : { kind: "route", id: String(pr.rid), leg: Number(pr.leg) });
        }
        const pv = map.getLayoutProperty("gz-prov-fill", "visibility") !== "none" && map.getPaintProperty("gz-prov-fill", "fill-opacity") !== 0 ? map.queryRenderedFeatures(e.point, { layers: ["gz-prov-fill"] })[0] : undefined;
        if (pv) return st.select({ kind: "province", id: String(pv.properties?.id) });
        const c = map.queryRenderedFeatures(e.point, { layers: ["gz-country-fill"] })[0];
        const iso = c && countryByNum[String(c.properties?.id)];
        if (iso) st.select({ kind: "country", iso });
        else if (c) st.select({ kind: "country", iso: `N${c.properties?.id}`, name: String(c.properties?.name ?? "") });
        else st.select(null);
      };
      map.on("mousemove", onMove);
      map.on("click", onClick);
      const out = () => setHover(null);
      map.on("mouseout", out);
      const nightTimer = window.setInterval(() => (map.getSource("gz-night") as GeoJSONSource | undefined)?.setData(nightShade()), 5 * 60e3);
      setDataTick((n) => n + 1);
      return () => { map.off("mousemove", onMove); map.off("click", onClick); map.off("mouseout", out); clearInterval(nightTimer); };
    }
  }, [ready, theme, basemap, labels, variant]);

  // ── Data ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getSource("gz-lines")) return;
    let areaSet: Set<string> | null = null;
    if (area && page === "global") {
      areaSet = new Set(routes.filter((r) => booleanIntersects({ type: "Feature", geometry: { type: "LineString", coordinates: r.coords }, properties: {} }, area)).map((r) => r.id));
    }
    const b = page === "global" ? buildGlobal(res, selection, modeFilter, areaSet, focusC, layers.samples) : buildDomestic(res, selection, modeFilter);
    if (!layers.routes) { b.lines.features = b.lines.features.filter((f) => f.properties?.sample); b.tracks = b.tracks.filter((t) => t.id.startsWith("S")); }
    if (!layers.faults) b.faults.features = [];
    builtRef.current = b;
    const revealKey = `${page}|${selection?.kind ?? ""}:${(selection as { id?: string } | null)?.id ?? ""}|${dataTick}`;
    const src = map.getSource("gz-lines") as GeoJSONSource;
    let raf = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pickChanged = lastReveal.current !== revealKey;
    lastReveal.current = revealKey;
    if (pickChanged && !reduce) {
      const dur = selection ? 1300 : 2400, t0 = performance.now();
      reveal.until = t0 + dur;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
        src.setData(revealLines(b.lines, e));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      src.setData(revealLines(b.lines, 0));
      raf = requestAnimationFrame(step);
    } else src.setData(b.lines);
    (map.getSource("gz-nodes") as GeoJSONSource | undefined)?.setData(b.nodes);
    (map.getSource("gz-faults") as GeoJSONSource | undefined)?.setData(b.faults);
    (map.getSource("gz-area") as GeoJSONSource | undefined)?.setData(area ?? EMPTY);
    if (map.getLayer("gz-lines")) map.setPaintProperty("gz-lines", "line-color", lineColor(colorBy, palette(), res.input.commodities));
    if (map.getLayer("gz-lines-glow")) map.setPaintProperty("gz-lines-glow", "line-color", lineColor(colorBy, palette(), res.input.commodities));
    // Province supply versus demand
    const p = palette();
    const hubPct = Object.fromEntries(res.dom.hubs.map((h) => [h.hub, h.pct]));
    const showProv = page === "domestic" || layers.supply;
    if (map.getLayer("gz-prov-fill")) {
      const hubsWith = Object.keys(hubPct);
      map.setPaintProperty("gz-prov-fill", "fill-color", hubsWith.length
        ? ["interpolate", ["linear"], ["match", ["get", "hub"], ...hubsWith.flatMap((h) => [h, hubPct[h]]), 1], 0.4, p.bad, 0.8, p.warn, 0.97, p.ok] as unknown as maplibregl.ExpressionSpecification
        : p.ok);
      map.setPaintProperty("gz-prov-fill", "fill-opacity", showProv ? ["interpolate", ["linear"], ["zoom"], 4, ["case", ["boolean", ["feature-state", "sel"], false], 0.5, 0.3], 7.5, ["case", ["boolean", ["feature-state", "sel"], false], 0.2, 0.08]] : 0);
      map.setPaintProperty("gz-prov-line", "line-opacity", showProv ? 1 : 0);
    }
    const vis = (id: string, on: boolean) => { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none"); };
    vis("gz-night", layers.daynight && page === "global");
    vis("gz-city-dot", layers.cities); vis("gz-town-dot", layers.cities); vis("gz-city-label", layers.cities);
    vis("gz-fac", layers.facilities);
    return () => cancelAnimationFrame(raf);
  }, [ready, dataTick, page, res, selection, modeFilter, area, colorBy, layers, focusC]);

  // ── Camera on page / selection ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    if (flownPage.current === page) return;
    flownPage.current = page;
    const tilt = mlProj(useApp.getState().projection) === "tilt" ? { pitch: 55, bearing: -15 } : {};
    if (page === "domestic" && !selection) map.flyTo({ center: [53.5, 32.6], zoom: 4.9 + zAdj(), duration: 1600, curve: 1.4, essential: true, ...tilt });
    if (page === "global" && !selection) map.flyTo({ center: [52, 38.5], zoom: 3.75 + zAdj(), duration: 1600, essential: true, ...tilt });
  }, [ready, page]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    countrySel(map, selection?.kind === "country" ? selection.iso : null);
    provSel(map, selection?.kind === "province" ? selection.id : null);
    if (!selection) return;
    const fp = framePad();
    const pad = { top: fp.top, bottom: fp.bottom, left: Math.max(0, fp.left - 24), right: Math.max(0, fp.right - 76) };
    const fit = (b: [[number, number], [number, number]], maxZoom: number) => { if (b[1][0] - b[0][0] > 100) { map.flyTo({ center: [(b[0][0] + b[1][0]) / 2, Math.max(-35, Math.min(45, (b[0][1] + b[1][1]) / 2))], zoom: 1.75 + zAdj(), pitch: 0, duration: 1800, essential: true }); return; } // The sheet docks under the map first; fit once the map has its new size.
      window.setTimeout(() => { try { map.resize(); map.fitBounds(b, { padding: pad, duration: 1200, maxZoom }); } catch { /* padding larger than the map on tiny screens */ } }, 60); };
    if (selection.kind === "route") { const r = routes.find((x) => x.id === selection.id); if (r) fit(routeBounds(r), 6); }
    if (selection.kind === "sample") { const s = SAMPLE_FLOWS.find((x) => x.id === selection.id); if (s) fit(routeBounds({ coords: s.legs.flatMap((l) => sampleCoords(l)) }), 5); }
    if (selection.kind === "domlink") { const r = domLinks.find((x) => x.id === selection.id); if (r) fit(routeBounds(r), 7); }
    if (selection.kind === "province") {
      const f = provinces.features.find((x) => x.properties.id === selection.id);
      if (f) { const cs = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2) as [number, number][]; fit(routeBounds({ coords: cs }), 8); }
    }
    if (selection.kind === "country") {
      const c = networkCountries[selection.iso];
      if (c) map.flyTo({ center: c.center, zoom: c.zoom + zAdj(), duration: 1600, curve: 1.4, essential: true });
    }
  }, [ready, selection]);

  // ── Focus look: a picked flow turns the globe into a dark command view with a grid and a callout ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    const pick = selection?.kind === "route" || selection?.kind === "sample" || selection?.kind === "domlink";
    const on = (pick && theme === "dark") || basemap === "command";
    const textual = basemap === "oceanix" || basemap === "relief" || basemap === "command";
    if (textual && styleLoaded(map) && map.getLayer("gz-cmd")) {
      map.setPaintProperty("gz-cmd", "raster-opacity", on ? 1 : 0);
      if (map.getLayer("gz-grat")) {
        map.setPaintProperty("gz-grat", "line-opacity", on ? 0.3 : 0.1);
        map.setPaintProperty("gz-grat", "line-color", on || theme === "dark" ? "rgba(150,200,255,0.9)" : "rgba(60,70,90,0.9)");
      }
      try { map.setSky((on ? SPACE_SKY : baseSky.current) as maplibregl.SkySpecification); } catch { /* sky unsupported */ }
      const darkNow = on || dark0(theme, basemap);
      const halo = darkNow ? "rgba(4,8,20,0.88)" : "rgba(255,255,255,0.96)", text = darkNow ? "#eef3ff" : cssColor("--ink");
      for (const id of ["gz-nodes", "gz-city-label", "gz-fac"]) if (map.getLayer(id)) { map.setPaintProperty(id, "text-halo-color", halo); if (id !== "gz-nodes") map.setPaintProperty(id, "text-color", text); }
      if (map.getLayer("gz-nodes")) map.setPaintProperty("gz-nodes", "text-color", ["case", [">", ["coalesce", ["get", "short"], 0], 0.5], cssColor("--bad"), text]);
      for (const id of ["gz-city-dot", "gz-town-dot"]) if (map.getLayer(id)) map.setPaintProperty(id, "circle-color", darkNow ? "#dfe8ff" : "#3b2f63");
      if (map.getLayer("gz-lines-casing")) map.setPaintProperty("gz-lines-casing", "line-color", darkNow ? "rgba(2,6,18,0.6)" : "rgba(255,255,255,0.75)");
    }
    document.documentElement.dataset.focus = pick ? "1" : "0";
    // Callout: a target ring on the flow with a leader line to a small glass card.
    let marker: maplibregl.Marker | null = null;
    let cleanupPlace = () => undefined as void;
    const st0 = useApp.getState().projection;
    // The bottom sheet now carries the numbers; the map keeps only the route itself.
    if (pick && st0 !== "earth" && st0 !== "atlas" && SHOW_CALLOUT) {
      const info = calloutInfo(selection!, res);
      if (info) {
        const el = document.createElement("div");
        el.className = "gz-callout";
        el.innerHTML = `<span class="ring"></span><span class="ring r2"></span><span class="dot"></span><svg class="lead" width="120" height="90"><path d="M2 88 L52 38 L118 38" fill="none"/></svg><div class="card"><div class="k">${info.kicker}</div><div class="t">${info.title}</div><div class="row">${info.rows.map(([a, b]) => `<span><i>${a}</i><b>${b}</b></span>`).join("")}</div></div>`;
        marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(info.at).addTo(map);
        const place = () => { const x = map.project(info.at).x; el.classList.toggle("flip", x > map.getCanvas().clientWidth * 0.55); };
        place();
        map.on("moveend", place);
        cleanupPlace = () => map.off("moveend", place);
      }
    }
    return () => { marker?.remove(); cleanupPlace(); };
  }, [ready, selection, basemap, theme, variant, dataTick, res, useApp((s) => s.projection)]);

  // ── Motion: opt-in flow, the follow vehicle, nothing else moves by default ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dots = () => map.getSource("gz-dots") as GeoJSONSource | undefined;
    const sel = selection?.kind === "route" || selection?.kind === "domlink" || selection?.kind === "sample" ? selection : null;
    let ft: Track | null = null;
    if (sel && variant === "main" && follow) {
      if (sel.kind === "sample") { const s = SAMPLE_FLOWS.find((x) => x.id === sel.id); if (s) ft = track(s.id, s.legs.map((l) => ({ ...l, coords: sampleCoords(l) })), 1); }
      else { const r = sel.kind === "route" ? routes.find((x) => x.id === sel.id) : domLinks.find((x) => x.id === sel.id); if (r) ft = routeTrack(r); }
    }
    let vehicle: maplibregl.Marker | null = null;
    if (ft) {
      const v = document.createElement("div");
      v.className = "vehicle";
      vehicle = new maplibregl.Marker({ element: v }).setLngLat(ft.coords[0]).addTo(map);
    }
    if (!animate && !vehicle) { dots()?.setData(EMPTY); (map.getSource("gz-veh") as GeoJSONSource | undefined)?.setData(EMPTY); return () => undefined; }
    let raf = 0, lastMode: string | null = null, lastHop = -1, lastCam = 0;
    const start = performance.now();
    const veh = () => map.getSource("gz-veh") as GeoJSONSource | undefined;
    // Follow: move along the track, then wait a beat at each hop so the hand-off is readable.
    const plan = ft ? (() => {
      const segs: { t0: number; t1: number; f0: number; f1: number; hop: number }[] = [];
      let t = 0;
      ft.hops.forEach((h, i) => {
        if (i === ft!.hops.length - 1) return;
        const f0 = h.at / ft!.km, f1 = ft!.hops[i + 1].at / ft!.km;
        segs.push({ t0: t, t1: t + 1.2, f0, f1: f0, hop: i }); t += 1.2; // pause
        const dur = Math.max(1.6, (f1 - f0) * 16);
        segs.push({ t0: t, t1: t + dur, f0, f1, hop: i }); t += dur;
      });
      segs.push({ t0: t, t1: t + 2.5, f0: 1, f1: 1, hop: ft!.hops.length - 1 });
      return { segs, total: t + 2.5 };
    })() : null;
    let shown = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const ep = useApp.getState();
      if (variant === "main" && ep.projection === "earth") return; // the Three.js globe is on top
      const t = (now - start) / 1000;
      const b = builtRef.current;
      if (animate && b && !reduce) {
        if (now < reveal.until) { if (shown) { dots()?.setData(EMPTY); veh()?.setData(EMPTY); shown = false; } }
        else {
          shown = true;
          const fade = Math.min(1, (now - reveal.until) / 600);
          const feats: GeoJSON.Feature[] = [], cars: GeoJSON.Feature[] = [];
          for (const tr of b.tracks) {
            const dom = tr.modes[Math.floor(tr.modes.length / 2)] ?? "rail";
            const m = PER_MODE[dom];
            const speed = m.speed / Math.max(6, tr.km * 1.4);
            const heads = Math.max(1, Math.min(m.heads + Math.round(Math.sqrt(tr.kt) / 4), 7));
            for (let i = 0; i < heads; i++) {
              const f = (t * speed + i / heads) % 1;
              // Ease in and out at the ends so traffic leaves and arrives softly.
              const edge = Math.min(1, f / 0.04, (1 - f) / 0.04) * fade;
              const head = pointAt(tr, f);
              const vehicleHere = i === 0 || head.mode === "sea";
              if (vehicleHere) cars.push({ type: "Feature", geometry: { type: "Point", coordinates: head.ll }, properties: { dm: head.mode, rot: head.bearing, a: edge, s: head.mode === "sea" ? 1 : head.mode === "air" ? 0.8 : 0.75 } });
              const trail = m.trail * 3;
              for (let k = vehicleHere ? 2 : 0; k < trail; k++) {
                const fk = f - k * (m.gap / 3) * (dom === "rail" || dom === "transit" ? 1 : 1.6);
                if (fk < 0) break;
                const pt = k ? pointAt(tr, fk) : head;
                const fall = 1 - k / trail;
                feats.push({ type: "Feature", geometry: { type: "Point", coordinates: pt.ll }, properties: { dm: pt.mode, a: fall * fall * edge, b: k ? 0.6 : 0, r: (k === 0 ? m.r : m.r * (0.35 + 0.6 * fall)) } });
              }
            }
          }
          dots()?.setData({ type: "FeatureCollection", features: feats });
          veh()?.setData({ type: "FeatureCollection", features: cars });
        }
      }
      if (ft && vehicle && plan) {
        const tt = reduce ? plan.total * 0.5 : t % plan.total;
        const s = plan.segs.find((x) => tt >= x.t0 && tt < x.t1) ?? plan.segs[plan.segs.length - 1];
        const k = s.t1 > s.t0 ? (tt - s.t0) / (s.t1 - s.t0) : 1;
        const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        const pt = pointAt(ft, s.f0 + (s.f1 - s.f0) * ease);
        vehicle.setLngLat(pt.ll);
        const e = vehicle.getElement();
        if (pt.mode !== lastMode) {
          lastMode = pt.mode;
          e.dataset.mode = pt.mode;
          e.innerHTML = renderToStaticMarkup(<ModeIcon mode={pt.mode} size={18} variant="Bold" color="#fff" />);
        }
        e.dataset.wait = s.f0 === s.f1 ? "1" : "0";
        if (s.hop !== lastHop) { lastHop = s.hop; useApp.getState().set({ followHop: s.hop }); }
        if (now - lastCam > 900 && !map.isMoving()) { lastCam = now; map.easeTo({ center: pt.ll, duration: 900, easing: (x) => x }); }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); vehicle?.remove(); if (alive(map)) { dots()?.setData(EMPTY); veh()?.setData(EMPTY); } };
  }, [ready, animate, follow, selection, page, variant, dataTick]);

  // ── Area drawing (2D only; switching the projection is instant, no reload) ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    const stopDraw = () => { try { drawRef.current?.stop(); } catch { /* style replaced under terra-draw */ } drawRef.current = null; };
    if (drawRef.current && drawReady.current !== ready) stopDraw();
    drawReady.current = ready;
    if (!drawing) { stopDraw(); map.doubleClickZoom.enable(); map.getCanvas().style.cursor = ""; return; }
    if (projection !== "flat") return; // on the globe the Three.js view handles drawing itself
    if (!styleLoaded(map)) return;
    map.doubleClickZoom.disable();
    const brand = toHex(cssColor("--brand"));
    const styles = { fillColor: brand, fillOpacity: 0.14, outlineColor: brand, outlineWidth: 2 } as const;
    let draw = drawRef.current;
    if (!draw) {
      draw = new TerraDraw({ adapter: new TerraDrawMapLibreGLAdapter({ map }), modes: [
        new TerraDrawPolygonMode({ styles: { ...styles, closingPointColor: brand, closingPointWidth: 6, closingPointOutlineColor: "#ffffff", closingPointOutlineWidth: 2 } }),
        new TerraDrawRectangleMode({ styles }), new TerraDrawCircleMode({ styles }),
      ] });
      draw.start();
      const d = draw;
      d.on("finish", (id) => {
        const f = d.getSnapshotFeature(id);
        lastDrawAt = performance.now();
        if (f && f.geometry.type === "Polygon") useApp.getState().set({ area: { type: "Feature", properties: {}, geometry: f.geometry as Polygon } as Feature<Polygon>, drawing: null });
        try { d.clear(); } catch { /* ignore */ }
      });
      drawRef.current = draw;
    }
    try { draw.setMode(drawing); } catch { stopDraw(); }
    map.getCanvas().style.cursor = "crosshair";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") useApp.getState().set({ drawing: null }); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [ready, drawing, projection, variant]);

  return (
    <div className="gz-mapbg absolute inset-0" style={{ background: basemap === "map" ? MAP_COLORS[theme].water : theme === "dark" ? "radial-gradient(ellipse at 50% 55%, #121c30 0%, #070b16 70%)" : "radial-gradient(ellipse at 50% 55%, #f4f6f9 0%, #dfe5ec 75%)" }}>
      <div ref={el} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} role="region" aria-label="نقشه کریدورها" />
      {hover && variant === "main" && <MapTooltip hover={hover} />}
    </div>
  );
}

function calloutInfo(sel: NonNullable<ReturnType<typeof useApp.getState>["selection"]>, res: PlanResult): { at: [number, number]; kicker: string; title: string; rows: [string, string][] } | null {
  const f = (n: number, d = 0) => n.toLocaleString("fa-IR", { maximumFractionDigits: d });
  if (sel.kind === "route") {
    const r = routes.find((x) => x.id === sel.id);
    if (!r) return null;
    const kt = res.per[r.commodity]?.result.allocations.find((a) => a.id === r.id)?.kt ?? 0;
    const t = routeTrack(r);
    return { at: pointAt(t, 0.5).ll, kicker: `${r.id} · ${modeFaShort(t.modes)}`, title: `${r.loadingFa} ← ${r.legs[r.legs.length - 1].to}`, rows: [["حجم", `${f(kt, 1)} هزار تن`], ["زمان", `${f(r.eta, 1)} روز`], ["ریسک", f(r.risk, 2)]] };
  }
  if (sel.kind === "sample") {
    const s = SAMPLE_FLOWS.find((x) => x.id === sel.id);
    if (!s) return null;
    const t = track(s.id, s.legs.map((l) => ({ ...l, coords: sampleCoords(l) })), 1);
    return { at: pointAt(t, 0.5).ll, kicker: `${s.id} · ${modeFaShort(t.modes)}`, title: s.title, rows: [["حجم ماهانه", `${f(s.kt)} هزار تن`], ["ایستگاه", f(s.legs.length + 1)]] };
  }
  if (sel.kind === "domlink") {
    const l = domLinks.find((x) => x.id === sel.id);
    if (!l) return null;
    const t = track(l.id, l.legs.map((x) => ({ coords: x.coords, mode: x.mode as DMode, from: x.from, to: x.to })), 1);
    return { at: pointAt(t, 0.5).ll, kicker: "توزیع داخلی", title: `${l.legs[0].from} ← ${l.legs[l.legs.length - 1].to}`, rows: [["حجم", `${f(res.dom.flows[l.id] ?? 0, 1)} هزار تن`]] };
  }
  return null;
}
const MODE_SHORT: Record<DMode, string> = { sea: "دریایی", rail: "ریلی", road: "جاده‌ای", reefer: "یخچالی", transit: "ترانزیت", air: "هوایی" };
const modeFaShort = (m: DMode[]) => [...new Set(m)].map((x) => MODE_SHORT[x]).join(" + ");

let selCountry: string | number | undefined;
function countrySel(map: MLMap, iso: string | null) {
  if (!map.getSource("gz-countries")) return;
  if (selCountry !== undefined) map.setFeatureState({ source: "gz-countries", id: selCountry }, { sel: false });
  selCountry = undefined;
  if (!iso) return;
  const num = iso.startsWith("N") ? iso.slice(1) : networkCountries[iso]?.num;
  if (!num) return;
  selCountry = Number(num);
  map.setFeatureState({ source: "gz-countries", id: selCountry }, { sel: true });
}
let selProv: number | undefined;
function provSel(map: MLMap, id: string | null) {
  if (!map.getSource("gz-prov")) return;
  if (selProv !== undefined) map.setFeatureState({ source: "gz-prov", id: selProv }, { sel: false });
  selProv = undefined;
  if (!id) return;
  const i = provinces.features.findIndex((f) => f.properties.id === id);
  if (i < 0) return;
  selProv = i;
  map.setFeatureState({ source: "gz-prov", id: i }, { sel: true });
}

function toHex(rgb: string): `#${string}` {
  const m = rgb.match(/[\d.]+/g)?.map(Number) ?? [124, 77, 255];
  return ("#" + m.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")) as `#${string}`;
}
