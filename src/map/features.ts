import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import { domLinks, gateways, hubs, placeFa, routes, type LngLat, type Mode, type Route } from "../data/model";
import { PLACES } from "../data/raw";
import type { DomesticResult, ScenarioResult } from "../engine/scenario";
import type { Selection } from "../state";

export interface Track { id: string; coords: LngLat[]; cum: number[]; modes: Mode[]; km: number; kt: number }

function track(id: string, legs: { coords: LngLat[]; mode: Mode }[], kt: number): Track {
  const coords: LngLat[] = [], modes: Mode[] = [], cum: number[] = [];
  let d = 0;
  legs.forEach((l, li) => l.coords.forEach((c, i) => {
    if (li && i === 0) return;
    if (coords.length) { const p = coords[coords.length - 1]; d += Math.hypot((c[0] - p[0]) * Math.cos((c[1] * Math.PI) / 180), c[1] - p[1]); }
    coords.push(c); modes.push(l.mode); cum.push(d);
  }));
  return { id, coords, cum, modes, km: d, kt };
}

export function pointAt(t: Track, f: number): { ll: LngLat; mode: Mode; bearing: number } {
  const target = f * t.km;
  let lo = 0, hi = t.cum.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (t.cum[m] < target) lo = m; else hi = m; }
  const a = t.coords[lo], b = t.coords[hi];
  const seg = t.cum[hi] - t.cum[lo] || 1;
  const s = Math.min(1, Math.max(0, (target - t.cum[lo]) / seg));
  return { ll: [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], mode: t.modes[hi], bearing: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

export interface Built {
  lines: FeatureCollection<LineString>;
  nodes: FeatureCollection<Point>;
  tracks: Track[];
}

const placeLL = (name: string): LngLat | null => { const p = PLACES.find((x) => (placeFa[x[0]] ?? x[0]) === name || x[0] === name); return p ? [p[1], p[2]] : null; };

export function buildGlobal(res: ScenarioResult, base: ScenarioResult, sel: Selection, modes: Record<Mode, boolean>, area: Set<string> | null): Built {
  const alloc = Object.fromEntries(res.allocations.map((a) => [a.id, a.kt]));
  const plan = Object.fromEntries(base.allocations.map((a) => [a.id, a.kt]));
  const list = routes.filter((r) => r.commodity === res.input.commodity);
  const lines: Feature<LineString>[] = [];
  const tracks: Track[] = [];
  const nodes = new Map<string, Feature<Point>>();
  const node = (key: string, ll: LngLat, kind: string, name: string, extra: Record<string, unknown> = {}) => {
    if (!nodes.has(key)) nodes.set(key, { type: "Feature", geometry: { type: "Point", coordinates: ll }, properties: { key, kind, name, ...extra } });
  };
  for (const r of list) {
    const cand = res.candidates.find((c) => c.route.id === r.id)!;
    const kt = alloc[r.id] ?? 0, pk = plan[r.id] ?? 0;
    const selected = sel?.kind === "route" && sel.id === r.id;
    const inArea = !area || area.has(r.id);
    r.legs.forEach((l, i) => {
      if (!modes[l.mode]) return;
      lines.push({ type: "Feature", id: lines.length, geometry: { type: "LineString", coordinates: l.coords }, properties: {
        rid: r.id, leg: i, mode: l.mode, risk: cand.risk, family: r.family, kt, plan: pk, w: Math.max(kt, pk), sel: selected ? 1 : 0,
        dim: (sel?.kind === "route" && !selected) || !inArea ? 1 : 0, excluded: cand.excluded ? 1 : 0, from: l.from, to: l.to, km: Math.round(l.km),
      } });
    });
    if (inArea && (kt > 0 || pk > 0)) tracks.push(track(r.id, r.legs.filter((l) => modes[l.mode]), Math.max(kt, pk)));
    node(`L:${r.loading}`, r.legs[0].coords[0], "origin", r.loadingFa);
    r.legs.slice(1).forEach((l) => { node(`T:${l.from}`, l.coords[0], l.mode === "sea" ? "port" : "transit", l.from); });
    const g = gateways[r.gateway];
    node(`G:${r.gateway}`, g.ll, "gateway", g.fa, { gw: r.gateway, t: g.t });
  }
  void placeLL;
  return { lines: { type: "FeatureCollection", features: lines }, nodes: { type: "FeatureCollection", features: [...nodes.values()] }, tracks };
}

export function buildDomestic(dr: DomesticResult, sel: Selection, modes: Record<Mode, boolean>): Built {
  const flow = Object.fromEntries(dr.flows.map((f) => [f.linkId, f.kt]));
  const lines: Feature<LineString>[] = [];
  const tracks: Track[] = [];
  const used = new Set(dr.gatewayUse.map((g) => g.gateway));
  for (const l of domLinks) {
    if (!used.has(l.gateway)) continue;
    const kt = flow[l.id] ?? 0;
    const selected = sel?.kind === "domlink" && sel.id === l.id;
    const focus = sel?.kind === "hub" ? sel.id === l.hub : sel?.kind === "gateway" ? sel.id === l.gateway : true;
    l.legs.forEach((leg, i) => {
      if (!modes[leg.mode]) return;
      lines.push({ type: "Feature", id: lines.length, geometry: { type: "LineString", coordinates: leg.coords }, properties: {
        rid: l.id, leg: i, mode: leg.mode, kt, plan: 0, w: kt, sel: selected ? 1 : 0, dim: kt === 0 || !focus ? 1 : 0, from: leg.from, to: leg.to, km: Math.round(leg.km), risk: 0, family: "",
      } });
    });
    if (kt > 0 && focus) tracks.push(track(l.id, l.legs, kt));
  }
  const nodes: Feature<Point>[] = [];
  for (const g of dr.gatewayUse) nodes.push({ type: "Feature", geometry: { type: "Point", coordinates: gateways[g.gateway].ll }, properties: { key: `G:${g.gateway}`, kind: "gateway", gw: g.gateway, name: gateways[g.gateway].fa, t: gateways[g.gateway].t } });
  for (const h of dr.hubs) nodes.push({ type: "Feature", geometry: { type: "Point", coordinates: hubs[h.hub].ll }, properties: { key: `H:${h.hub}`, kind: "hub", hub: h.hub, name: hubs[h.hub].fa, demand: h.demand, short: h.shortfall, pct: h.pct } });
  return { lines: { type: "FeatureCollection", features: lines }, nodes: { type: "FeatureCollection", features: nodes }, tracks };
}

export function routeBounds(r: Pick<Route, "coords">): [[number, number], [number, number]] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of r.coords) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [[a, b], [c, d]];
}
