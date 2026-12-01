import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MLMap } from "maplibre-gl";
import rtlUrl from "../vendor/mapbox-gl-rtl-text.js?url";
import { renderToStaticMarkup } from "react-dom/server";
import { TerraDraw, TerraDrawCircleMode, TerraDrawPolygonMode, TerraDrawRectangleMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import booleanIntersects from "@turf/boolean-intersects";
import type { Feature, Polygon } from "geojson";
import { Ship, Truck, TruckFast, Box, Building, Flag } from "iconsax-reactjs";
import { countryByNum, domLinks, networkCountries, routes, type Mode } from "../data/model";
import { useApp, type ColorBy } from "../state";
import { buildDomestic, buildGlobal, pointAt, routeBounds, type Built, type Track } from "./features";
import { loadMapFonts, MAP_FONT } from "./fonts";
import { buildStyle, cssColor, TERRAIN_TILES } from "./style";
import { ModeIcon, Train } from "../ui/icons";
import { MapTooltip, type Hover } from "../ui/MapTooltip";

let rtlRequested = false;
function ensureRtl() {
  if (rtlRequested) return;
  rtlRequested = true;
  void maplibregl.setRTLTextPlugin(rtlUrl, true).catch(() => { rtlRequested = false; });
}

const MODES: Mode[] = ["sea", "rail", "road", "reefer"];
function palette() {
  return {
    sea: cssColor("--sea"), rail: cssColor("--rail"), road: cssColor("--road"), reefer: cssColor("--reefer"),
    ok: cssColor("--ok"), warn: cssColor("--warn"), bad: cssColor("--bad"), brand: cssColor("--brand"), ink: cssColor("--ink"), ink3: cssColor("--ink-3"), bg: cssColor("--bg"),
  };
}
type Pal = ReturnType<typeof palette>;

function lineColor(by: ColorBy, p: Pal): maplibregl.ExpressionSpecification {
  if (by === "risk") return ["interpolate", ["linear"], ["get", "risk"], 0.3, p.ok, 0.45, p.warn, 0.6, p.bad];
  if (by === "scenario") return ["case", [">", ["get", "kt"], 0], p.brand, [">", ["get", "excluded"], 0], p.bad, p.ink3];
  if (by === "family") return ["match", ["get", "family"], "CASPIAN", p.sea, "CENTRAL_ASIA_RAIL", p.rail, "CAUCASUS", p.brand, "TURKEY", p.road, "IRAQ_WEST", p.warn, "PAKISTAN", p.ok, p.ink3];
  return ["match", ["get", "mode"], "sea", p.sea, "rail", p.rail, "road", p.road, "reefer", p.reefer, p.ink3];
}

async function svgImage(svg: string, size: number): Promise<ImageData> {
  const img = new Image(size, size);
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement("canvas"); c.width = c.height = size;
  const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size);
}
/** A round badge with an Iconsax glyph inside, rasterized for MapLibre symbols. */
function badge(glyph: string, fill: string, ring: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="${fill}" stroke="${ring}" stroke-width="4"/><g transform="translate(18 18) scale(1.1667)">${glyph}</g></svg>`;
}
const glyph = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");

/** Iran's entry gateways: one deep violet in both themes so they read as "home" against every basemap. */
const GW = "#2b1b66";
async function addIcons(map: MLMap, p: Pal) {
  const ring = "rgba(255,255,255,0.95)";
  const set: [string, string][] = [
    ["i-origin", badge(glyph(<Flag variant="Bold" color="#fff" size={24} />), p.brand, ring)],
    ["i-port", badge(glyph(<Ship variant="Bold" color="#fff" size={24} />), p.sea, ring)],
    ["i-transit", badge(glyph(<Train variant="Bold" color="#fff" size={24} />), p.rail, ring)],
    ["i-gw-PORT", badge(glyph(<Ship variant="Bold" color="#fff" size={24} />), GW, ring)],
    ["i-gw-RAIL", badge(glyph(<Train variant="Bold" color="#fff" size={24} />), GW, ring)],
    ["i-gw-ROAD", badge(glyph(<Truck variant="Bold" color="#fff" size={24} />), GW, ring)],
    ["i-hub", badge(glyph(<Box variant="Bold" color="#fff" size={24} />), p.brand, ring)],
    ["i-reefer", badge(glyph(<TruckFast variant="Bold" color="#fff" size={24} />), p.reefer, ring)],
    ["i-city", badge(glyph(<Building variant="Bold" color="#fff" size={24} />), p.ink3, ring)],
  ];
  await Promise.all(set.map(async ([id, svg]) => {
    const im = await svgImage(svg, 64);
    if (!(map as unknown as { style?: unknown }).style) return; // map was removed or is mid-restyle
    try { if (map.hasImage(id)) map.removeImage(id); map.addImage(id, im, { pixelRatio: 2 }); map.triggerRepaint(); } catch { /* retried by the overlay effect */ }
  }));
}

let lastDrawAt = 0;
const styleLoaded = (m: MLMap) => !!(m as unknown as { style?: { _loaded?: boolean } }).style?._loaded;
/** Keeps the camera centred in the free space between the floating columns. */
/** Smaller screens need a wider view to show the same corridor. */
const zAdj = () => (window.innerWidth < 768 ? -0.9 : window.innerWidth < 1200 ? -0.35 : 0);
function viewPad() {
  if (window.innerWidth < 768) return { top: 60, bottom: 130, left: 10, right: 10 };
  const cs = getComputedStyle(document.documentElement);
  const px = (v: string) => parseFloat(cs.getPropertyValue(v)) || 0;
  const side = (w: string) => Math.min(px(w) + 2 * px("--gut"), window.innerWidth * 0.36);
  return { top: 70, bottom: 80, left: side("--col-e"), right: side("--col-s") };
}
const EMPTY = { type: "FeatureCollection", features: [] } as const;

export function MapStage({ variant = "main", onMap }: { variant?: "main" | "baseline"; onMap?: (m: MLMap) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const builtRef = useRef<Built | null>(null);
  const [ready, setReady] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const [dataTick, setDataTick] = useState(0);
  const drawRef = useRef<TerraDraw | null>(null);
  const drawReady = useRef(0);
  const flownPage = useRef<string | null>(null);
  const vehicleRef = useRef<maplibregl.Marker | null>(null);
  const handoffRef = useRef<maplibregl.Marker[]>([]);

  const theme = useApp((s) => s.theme), basemap = useApp((s) => s.basemap), projection = useApp((s) => s.projection);
  const page = useApp((s) => s.page), colorBy = useApp((s) => s.colorBy), flow = useApp((s) => s.flow), labels = useApp((s) => s.labels);
  const modeFilter = useApp((s) => s.modeFilter), selection = useApp((s) => s.selection), area = useApp((s) => s.area);
  const result = useApp((s) => s.result), baseline = useApp((s) => s.baseline), domResult = useApp((s) => s.domResult), drawing = useApp((s) => s.drawing);

  // ── Create once ──
  useEffect(() => {
    ensureRtl();
    let map: MLMap;
    let dead = false;
    (async () => {
      await loadMapFonts();
      const st = useApp.getState();
      const style = await buildStyle(st.theme, st.basemap, st.projection);
      applied.current = `${st.theme}|${st.basemap}|${st.projection}`;
      if (dead) return;
      map = new maplibregl.Map({
        container: el.current!, style, center: [53, 38], zoom: 3.3 + zAdj(), minZoom: 1.2, maxZoom: 14, attributionControl: { compact: true },
        canvasContextAttributes: { preserveDrawingBuffer: true }, fadeDuration: 150, renderWorldCopies: false,
      });
      mapRef.current = map;
      (window as unknown as { __gzMap: Record<string, MLMap> }).__gzMap ??= {} as Record<string, MLMap>;
      (window as unknown as { __gzMap: Record<string, MLMap> }).__gzMap[variant] = map;
      map.on("style.load", () => setReady((n) => n + 1));
      map.on("styleimagemissing", (e) => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });
      // Floating islands cover both sides; keep the network centered in the open water between them.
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

  // ── Theme / basemap / projection → restyle ──
  const applied = useRef("");
  useEffect(() => {
    const map = mapRef.current;
    const key = `${theme}|${basemap}|${projection}`;
    if (!map) { applied.current = key; return; }
    if (applied.current === key) return;
    applied.current = key;
    let dead = false;
    try { drawRef.current?.stop(); } catch { /* ignore */ }
    drawRef.current = null;
    buildStyle(theme, basemap, projection).then((s) => {
      if (dead) return;
      // Terrain must not outlive its style: a globe style with leftover terrain breaks the renderer.
      // The tilt effect turns it back on after style.load.
      try { if (map.getTerrain()) map.setTerrain(null); } catch { /* ignore */ }
      map.setStyle(s, { diff: false });
    });
    return () => { dead = true; };
  }, [theme, basemap, projection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !styleLoaded(map)) return; // a restyle is in flight; style.load re-runs this
    const tilt = projection === "tilt";
    if (tilt) {
      const wantPitch = map.getPitch() < 40;
      if (!map.getSource("gz-dem")) map.addSource("gz-dem", { type: "raster-dem", tiles: [TERRAIN_TILES], encoding: "terrarium", tileSize: 256, maxzoom: 12 });
      try { map.setTerrain({ source: "gz-dem", exaggeration: 8 }); } catch { /* terrain unsupported on this GPU */ }
      if (!map.getLayer("gz-hill")) map.addLayer({ id: "gz-hill", type: "hillshade", source: "gz-dem", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": theme === "dark" ? "#000" : "#5b4b8a" } }, map.getStyle().layers.find((l) => l.type === "symbol")?.id);
      if (wantPitch) map.easeTo({ pitch: 58, bearing: -18, duration: 1400 });
    } else {
      map.setTerrain(null);
      if (map.getPitch() > 1) map.easeTo({ pitch: 0, bearing: 0, duration: 900 });
    }
  }, [ready, projection, theme]);

  // ── Overlay layers (re-added after every style load) ──
  useEffect(() => {
    const m0 = mapRef.current;
    if (!m0 || !ready) return;
    const map: MLMap = m0;
    const p = palette();
    let off = false;
    const cleanups: (() => void)[] = [];
    const go = () => void addIcons(map, p).catch(() => undefined).then(() => { if (off || !(map as unknown as { style?: unknown }).style) return; if (!map.hasImage("i-origin") || !styleLoaded(map)) { setTimeout(go, 120); return; } cleanups.push(setup()); });
    go();
    return () => { off = true; cleanups.forEach((f) => f()); };
    function setup() {
    const add = (id: string, data: GeoJSON.GeoJSON = EMPTY as unknown as GeoJSON.GeoJSON) => { if (!map.getSource(id)) map.addSource(id, { type: "geojson", data }); };
    add("gz-lines"); add("gz-nodes"); add("gz-dots"); add("gz-area");
    const L = (spec: maplibregl.LayerSpecification) => { if (!map.getLayer(spec.id)) map.addLayer(spec); };
    L({ id: "gz-country-fill", type: "fill", source: "gz-countries", paint: { "fill-color": p.brand, "fill-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 0.16, ["boolean", ["feature-state", "hover"], false], 0.07, 0] } });
    L({ id: "gz-country-line", type: "line", source: "gz-countries", paint: { "line-color": p.brand, "line-width": 1.6, "line-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 0.9, 0] } });
    L({ id: "gz-area-fill", type: "fill", source: "gz-area", paint: { "fill-color": p.brand, "fill-opacity": 0.08 } });
    L({ id: "gz-area-line", type: "line", source: "gz-area", paint: { "line-color": p.brand, "line-width": 1.5, "line-dasharray": [2, 2] } });
    L({ id: "gz-lines-casing", type: "line", source: "gz-lines", layout: { "line-cap": "round", "line-join": "round" }, paint: {
      "line-color": theme === "dark" || basemap !== "map" ? "rgba(5,3,15,0.65)" : "rgba(255,255,255,0.9)",
      "line-width": ["interpolate", ["linear"], ["get", "w"], 0, 3, 50, 6, 200, 11],
      "line-opacity": ["case", ["==", ["get", "dim"], 1], 0.25, 1] } });
    L({ id: "gz-lines", type: "line", source: "gz-lines", layout: { "line-cap": "round", "line-join": "round" }, paint: {
      "line-color": lineColor(colorBy, p),
      "line-width": ["interpolate", ["linear"], ["get", "w"], 0, 1.3, 50, 3.4, 200, 7.5],
      "line-opacity": ["case", ["==", ["get", "dim"], 1], 0.22, ["==", ["get", "w"], 0], 0.55, 0.95] } });
    L({ id: "gz-lines-sel", type: "line", source: "gz-lines", filter: ["==", ["get", "sel"], 1], layout: { "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": 2, "line-dasharray": [0, 4, 3] } });
    L({ id: "gz-lines-hit", type: "line", source: "gz-lines", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 16 } });
    L({ id: "gz-dots", type: "circle", source: "gz-dots", paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 2.2, 6, 3.6],
      "circle-color": ["match", ["get", "mode"], "sea", p.sea, "rail", p.rail, "road", p.road, "reefer", p.reefer, p.brand],
      "circle-stroke-color": "rgba(255,255,255,0.95)", "circle-stroke-width": 1, "circle-blur": 0.1 } });
    L({ id: "gz-hub-pulse", type: "circle", source: "gz-nodes", filter: ["all", ["==", ["get", "kind"], "hub"], [">", ["get", "short"], 0.5]], paint: { "circle-color": p.bad, "circle-opacity": 0.25, "circle-radius": 14, "circle-stroke-color": p.bad, "circle-stroke-width": 1.5, "circle-stroke-opacity": 0.6 } });
    L({ id: "gz-hub-demand", type: "circle", source: "gz-nodes", filter: ["==", ["get", "kind"], "hub"], paint: { "circle-color": p.brand, "circle-opacity": 0.14, "circle-radius": ["interpolate", ["linear"], ["get", "demand"], 0, 6, 20, 16, 80, 32] } });
    L({ id: "gz-nodes", type: "symbol", source: "gz-nodes", layout: {
      "icon-image": ["match", ["get", "kind"], "origin", "i-origin", "port", "i-port", "transit", "i-transit", "hub", "i-hub", ["concat", "i-gw-", ["get", "t"]]],
      "icon-size": ["match", ["get", "kind"], "gateway", 0.62, "origin", 0.62, "hub", 0.6, 0.42], "icon-allow-overlap": true,
      "text-field": labels ? ["get", "name"] : "", "text-font": MAP_FONT.strong, "text-size": ["match", ["get", "kind"], "transit", 10.5, "port", 10.5, 12],
      "text-offset": [0, 1.35], "text-anchor": "top", "text-optional": true } as maplibregl.SymbolLayerSpecification["layout"], paint: {
      "text-color": theme === "dark" || basemap !== "map" ? "#f4f1ff" : p.ink, "text-halo-color": theme === "dark" || basemap !== "map" ? "rgba(8,5,20,0.85)" : "rgba(255,255,255,0.95)", "text-halo-width": 1.4 } });
    // Country hover/click
    let hovered: string | number | undefined;
    const onMove = (e: maplibregl.MapLayerMouseEvent) => {
      const hit = map.queryRenderedFeatures(e.point, { layers: ["gz-lines-hit", "gz-nodes"] });
      const f = hit.find((h) => h.layer.id === "gz-nodes") ?? hit[0];
      if (f) {
        map.getCanvas().style.cursor = "pointer";
        setHover({ x: e.point.x, y: e.point.y, props: f.properties as Record<string, unknown>, layer: f.layer.id });
      } else {
        map.getCanvas().style.cursor = "";
        setHover(null);
      }
      const c = map.queryRenderedFeatures(e.point, { layers: ["gz-country-fill"] })[0];
      if (hovered !== undefined && hovered !== c?.id) map.setFeatureState({ source: "gz-countries", id: hovered }, { hover: false });
      if (c && !f) { hovered = c.id; map.setFeatureState({ source: "gz-countries", id: c.id! }, { hover: true }); }
    };
    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (useApp.getState().drawing || performance.now() - lastDrawAt < 600) return;
      const hit = map.queryRenderedFeatures(e.point, { layers: ["gz-nodes", "gz-lines-hit"] });
      const n = hit.find((h) => h.layer.id === "gz-nodes");
      const st = useApp.getState();
      if (n) {
        const pr = n.properties as Record<string, string>;
        if (pr.kind === "hub") return st.set({ selection: { kind: "hub", id: pr.hub } });
        if (pr.kind === "gateway") return st.set({ selection: { kind: "gateway", id: pr.gw } });
      }
      const l = hit.find((h) => h.layer.id === "gz-lines-hit");
      if (l) {
        const pr = l.properties as Record<string, string | number>;
        return st.set({ selection: st.page === "domestic" ? { kind: "domlink", id: String(pr.rid) } : { kind: "route", id: String(pr.rid), leg: Number(pr.leg) } });
      }
      const c = map.queryRenderedFeatures(e.point, { layers: ["gz-country-fill"] })[0];
      const iso = c && countryByNum[String(c.properties?.id)];
      if (iso) st.set({ selection: { kind: "country", iso } });
      else if (c) st.set({ selection: { kind: "country", iso: `N${c.properties?.id}`, name: String(c.properties?.name ?? "") } });
      else st.set({ selection: null });
    };
    map.on("mousemove", onMove);
    map.on("click", onClick);
    const out = () => setHover(null);
    map.on("mouseout", out);
    setDataTick((n) => n + 1);
    return () => { map.off("mousemove", onMove); map.off("click", onClick); map.off("mouseout", out); };
    }
  }, [ready, theme, basemap, colorBy, labels]);

  // ── Data ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let areaSet: Set<string> | null = null;
    if (area && page === "global") {
      areaSet = new Set(routes.filter((r) => booleanIntersects({ type: "Feature", geometry: { type: "LineString", coordinates: r.coords }, properties: {} }, area)).map((r) => r.id));
    }
    const view = variant === "baseline" ? baseline : result;
    const b = page === "global" ? buildGlobal(view, baseline, selection, modeFilter, areaSet) : buildDomestic(domResult, selection, modeFilter);
    builtRef.current = b;
    (map.getSource("gz-lines") as GeoJSONSource | undefined)?.setData(b.lines);
    (map.getSource("gz-nodes") as GeoJSONSource | undefined)?.setData(b.nodes);
    (map.getSource("gz-area") as GeoJSONSource | undefined)?.setData(area ?? (EMPTY as unknown as GeoJSON.GeoJSON));
    if (map.getLayer("gz-lines")) map.setPaintProperty("gz-lines", "line-color", lineColor(colorBy, palette()));
  }, [ready, dataTick, page, result, baseline, domResult, selection, modeFilter, area, colorBy, variant]);

  // ── Camera on page / selection ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    // Fly home only when the page really changes, not on every restyle (theme, basemap, projection).
    if (flownPage.current === page) return;
    flownPage.current = page;
    const tilt = useApp.getState().projection === "tilt" ? { pitch: 58, bearing: -18 } : {};
    if (page === "domestic" && !selection) map.flyTo({ center: [53.5, 32.8], zoom: 4.9 + zAdj(), duration: 1800, curve: 1.4, essential: true, ...tilt });
    if (page === "global" && !selection) map.flyTo({ center: [53, 38], zoom: 3.3 + zAdj(), duration: 1800, essential: true, ...tilt });
  }, [ready, page]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main" || !selection) return;
    countrySel(map, selection.kind === "country" ? selection.iso : null);
    const pad = { top: 60, bottom: 320, left: 40, right: 40 };
    if (selection.kind === "route") { const r = routes.find((x) => x.id === selection.id); if (r) map.fitBounds(routeBounds(r), { padding: pad, duration: 1600, maxZoom: 6 }); }
    if (selection.kind === "domlink") { const r = domLinks.find((x) => x.id === selection.id); if (r) map.fitBounds(routeBounds(r), { padding: pad, duration: 1400, maxZoom: 7 }); }
    if (selection.kind === "country") {
      const c = networkCountries[selection.iso];
      if (c) map.flyTo({ center: c.center, zoom: c.zoom + zAdj(), duration: 2000, curve: 1.5, essential: true });
    }
  }, [ready, selection]);

  // ── Animation: flow particles, selected-route vehicle, shortage pulse, selection dash ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0;
    const start = performance.now();
    const sel = selection?.kind === "route" || selection?.kind === "domlink" ? selection.id : null;
    // vehicle marker
    vehicleRef.current?.remove(); vehicleRef.current = null;
    handoffRef.current.forEach((m) => m.remove()); handoffRef.current = [];
    let selTrack: Track | undefined;
    const selRoute = sel ? (page === "global" ? routes.find((r) => r.id === sel) : domLinks.find((r) => r.id === sel)) : undefined;
    if (selRoute && variant === "main") {
      const legs = selRoute.legs.filter((l) => modeFilter[l.mode]);
      selTrack = { ...trackOf(legs), id: selRoute.id, kt: 1 };
      const v = document.createElement("div");
      v.className = "vehicle";
      vehicleRef.current = new maplibregl.Marker({ element: v }).setLngLat(selTrack.coords[0]).addTo(map);
      // handoff badges where the mode changes
      legs.forEach((l, i) => {
        if (i === 0 || legs[i - 1].mode === l.mode) return;
        const h = document.createElement("div");
        h.className = "handoff"; h.title = `${l.from}: تغییر حمل`;
        h.innerHTML = renderToStaticMarkup(<ModeIcon mode={l.mode} size={13} />);
        handoffRef.current.push(new maplibregl.Marker({ element: h }).setLngLat(l.coords[0]).addTo(map));
      });
    }
    let lastMode: Mode | null = null;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      const t = (now - start) / 1000;
      const b = builtRef.current;
      if (flow && b && !reduce) {
        const feats: GeoJSON.Feature[] = [];
        for (const tr of b.tracks) {
          const n = Math.max(2, Math.min(14, Math.round(Math.sqrt(tr.kt) * 1.2)));
          const speed = 1 / Math.max(5, tr.km / 2.2);
          for (let i = 0; i < n; i++) {
            const f = (t * speed + i / n) % 1;
            const pt = pointAt(tr, f);
            feats.push({ type: "Feature", geometry: { type: "Point", coordinates: pt.ll }, properties: { mode: pt.mode } });
          }
        }
        (map.getSource("gz-dots") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: feats });
      } else (map.getSource("gz-dots") as GeoJSONSource | undefined)?.setData(EMPTY as unknown as GeoJSON.GeoJSON);
      if (selTrack && vehicleRef.current) {
        const dur = Math.min(14, Math.max(7, selTrack.km / 2));
        const pt = pointAt(selTrack, reduce ? 0.5 : (t / dur) % 1);
        vehicleRef.current.setLngLat(pt.ll);
        if (pt.mode !== lastMode) {
          lastMode = pt.mode;
          const e = vehicleRef.current.getElement();
          e.dataset.mode = pt.mode;
          e.innerHTML = renderToStaticMarkup(<ModeIcon mode={pt.mode} size={17} variant="Bold" color="#fff" />);
        }
      }
      if (map.getLayer("gz-lines-sel")) {
        const step = Math.floor(t * 8) % 7;
        const seq = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0]];
        map.setPaintProperty("gz-lines-sel", "line-dasharray", seq[step]);
      }
      if (map.getLayer("gz-hub-pulse") && !reduce) map.setPaintProperty("gz-hub-pulse", "circle-radius", 12 + ((t * 10) % 14));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, flow, selection, page, modeFilter, variant]);

  // ── Area drawing (2D only; the UI switches to flat first) ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || variant !== "main") return;
    const stopDraw = () => { try { drawRef.current?.stop(); } catch { /* style was replaced under terra-draw */ } drawRef.current = null; };
    if (drawRef.current && drawReady.current !== ready) stopDraw();
    drawReady.current = ready;
    if (!drawing) { stopDraw(); map.doubleClickZoom.enable(); return; }
    if (projection !== "flat") { useApp.getState().set({ projection: "flat" }); return; }
    if (!styleLoaded(map)) return; // re-runs on style.load
    map.doubleClickZoom.disable();
    const brand = toHex(cssColor("--brand"));
    const styles = { fillColor: brand, fillOpacity: 0.12, outlineColor: brand, outlineWidth: 2 } as const;
    const draw = drawRef.current ?? new TerraDraw({ adapter: new TerraDrawMapLibreGLAdapter({ map }), modes: [new TerraDrawPolygonMode({ styles }), new TerraDrawRectangleMode({ styles }), new TerraDrawCircleMode({ styles })] });
    if (!drawRef.current) {
      draw.start();
      draw.on("finish", (id) => {
        const f = draw.getSnapshotFeature(id);
        lastDrawAt = performance.now();
        if (f && f.geometry.type === "Polygon") useApp.getState().set({ area: { type: "Feature", properties: {}, geometry: f.geometry as Polygon } as Feature<Polygon>, drawing: null });
        try { draw.clear(); } catch { /* ignore */ }
      });
      drawRef.current = draw;
    }
    draw.setMode(drawing);
  }, [ready, drawing, projection, variant]);

  return (
    <div className="absolute inset-0">
      <div ref={el} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} role="region" aria-label="نقشه کریدورها" />
      {hover && variant === "main" && <MapTooltip hover={hover} />}
    </div>
  );
}

function trackOf(legs: { coords: [number, number][]; mode: Mode }[]) {
  const coords: [number, number][] = [], modes: Mode[] = [], cum: number[] = [];
  let d = 0;
  legs.forEach((l, li) => l.coords.forEach((c, i) => {
    if (li && i === 0) return;
    if (coords.length) { const p = coords[coords.length - 1]; d += Math.hypot((c[0] - p[0]) * Math.cos((c[1] * Math.PI) / 180), c[1] - p[1]); }
    coords.push(c); modes.push(l.mode); cum.push(d);
  }));
  return { coords, modes, cum, km: d };
}

let selCountry: string | number | undefined;
function countrySel(map: MLMap, iso: string | null) {
  if (selCountry !== undefined) map.setFeatureState({ source: "gz-countries", id: selCountry }, { sel: false });
  selCountry = undefined;
  if (!iso) return;
  const num = iso.startsWith("N") ? iso.slice(1) : networkCountries[iso]?.num;
  if (!num) return;
  selCountry = Number(num);
  map.setFeatureState({ source: "gz-countries", id: selCountry }, { sel: true });
}

function toHex(rgb: string): `#${string}` {
  const m = rgb.match(/[\d.]+/g)?.map(Number) ?? [124, 77, 255];
  return ("#" + m.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")) as `#${string}`;
}
void MODES;
