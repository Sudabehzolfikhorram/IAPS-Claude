import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import { domLinks, gateways, hubs, legMode, routes, statusFa, type DMode, type LngLat, type Route } from "../data/model";
import { SAMPLE_FLOWS, sampleCoords } from "../data/samples";
import type { PlanResult } from "../engine/plan";
import type { Selection } from "../state";

export interface Track { id: string; coords: LngLat[]; cum: number[]; modes: DMode[]; km: number; kt: number; hops: { at: number; name: string; mode: DMode }[] }

export function track(id: string, legs: { coords: LngLat[]; mode: DMode; from: string; to: string }[], kt: number): Track {
  const coords: LngLat[] = [], modes: DMode[] = [], cum: number[] = [], hops: Track["hops"] = [];
  let d = 0;
  legs.forEach((l, li) => {
    hops.push({ at: d, name: l.from, mode: l.mode });
    l.coords.forEach((c, i) => {
      if (li && i === 0) return;
      if (coords.length) { const p = coords[coords.length - 1]; d += Math.hypot((c[0] - p[0]) * Math.cos((c[1] * Math.PI) / 180), c[1] - p[1]); }
      coords.push(c); modes.push(l.mode); cum.push(d);
    });
  });
  if (legs.length) hops.push({ at: d, name: legs[legs.length - 1].to, mode: legs[legs.length - 1].mode });
  return { id, coords, cum, modes, km: d, kt, hops };
}

export function pointAt(t: Track, f: number): { ll: LngLat; mode: DMode; bearing: number } {
  const target = Math.max(0, Math.min(1, f)) * t.km;
  let lo = 0, hi = t.cum.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (t.cum[m] < target) lo = m; else hi = m; }
  const a = t.coords[lo], b = t.coords[hi];
  const seg = t.cum[hi] - t.cum[lo] || 1;
  const s = Math.min(1, Math.max(0, (target - t.cum[lo]) / seg));
  return { ll: [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], mode: t.modes[hi], bearing: (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI };
}

export interface Built {
  lines: FeatureCollection<LineString>;
  nodes: FeatureCollection<Point>;
  faults: FeatureCollection<Point>;
  tracks: Track[];
}

const fc = <T extends LineString | Point>(features: Feature<T>[]): FeatureCollection<T> => ({ type: "FeatureCollection", features });
const mid = (c: LngLat[]) => c[Math.floor(c.length / 2)];

export const routeTrack = (r: Pick<Route, "id" | "legs">, kt = 1) => track(r.id, r.legs.map((l) => ({ coords: l.coords, mode: legMode(l), from: l.from, to: l.to })), kt);

export function buildGlobal(res: PlanResult, sel: Selection, modes: Record<DMode, boolean>, area: Set<string> | null, focusC: string | null, samples: boolean): Built {
  const lines: Feature<LineString>[] = [], faults: Feature<Point>[] = [], tracks: Track[] = [];
  const nodes = new Map<string, Feature<Point>>();
  const node = (key: string, ll: LngLat, kind: string, name: string, extra: Record<string, unknown> = {}) => {
    const n = nodes.get(key);
    if (!n) nodes.set(key, { type: "Feature", geometry: { type: "Point", coordinates: ll }, properties: { key, kind, name, kt: 0, ...extra } });
    return nodes.get(key)!;
  };
  const cs = res.input.commodities;
  const focusRoute = sel?.kind === "route" ? sel.id : null;
  const focusSample = sel?.kind === "sample" ? sel.id : null;
  // When one flow is picked, everything else leaves the map except the flows that depend on it:
  // the same commodity through the same gateway, loading port or a shared hand-off point.
  const keep = (() => {
    if (!focusRoute && !focusSample) return null;
    const k = new Set<string>();
    if (focusRoute) {
      const r0 = routes.find((x) => x.id === focusRoute);
      if (!r0) return null;
      const stops = new Set(r0.legs.flatMap((l) => [l.from, l.to]));
      for (const r of routes) if (r.id === r0.id || (r.commodity === r0.commodity && (r.gateway === r0.gateway || r.loading === r0.loading || r.legs.some((l) => stops.has(l.from) && l !== r.legs[0])))) k.add(r.id);
    } else {
      const s0 = SAMPLE_FLOWS.find((x) => x.id === focusSample);
      if (!s0) return null;
      const ends = new Set(s0.legs.flatMap((l) => [l.from, l.to]));
      for (const s of SAMPLE_FLOWS) if (s.id === s0.id || s.legs.some((l) => ends.has(l.from) || ends.has(l.to))) k.add(s.id);
    }
    return k;
  })();
  cs.forEach((c, ci) => {
    const per = res.per[c];
    if (!per) return;
    const alloc = Object.fromEntries(per.result.allocations.map((a) => [a.id, a.kt]));
    const plan = Object.fromEntries(per.baseline.allocations.map((a) => [a.id, a.kt]));
    const off = (ci - (cs.length - 1) / 2) * 3.2;
    for (const r of routes.filter((x) => x.commodity === c)) {
      if (keep && !keep.has(r.id)) continue;
      const cand = per.result.candidates.find((x) => x.route.id === r.id);
      if (!cand) continue;
      const kt = alloc[r.id] ?? 0, pk = plan[r.id] ?? 0;
      const selected = focusRoute === r.id;
      const inArea = !area || area.has(r.id);
      const inFocus = (!focusC || focusC === c) && inArea;
      const closed = !!res.input.overrides[r.id]?.disabled;
      const disrupted = r.status.startsWith("DISRUPTED");
      const fault = closed ? "مسیر بسته" : disrupted && (kt > 0 || pk > 0) ? statusFa[r.status].fa : kt > 0 && cand.risk >= 0.5 ? "ریسک بالا" : "";
      r.legs.forEach((l, i) => {
        const dm = legMode(l);
        if (!modes[dm]) return;
        lines.push({ type: "Feature", id: lines.length, geometry: { type: "LineString", coordinates: l.coords }, properties: {
          rid: r.id, leg: i, dm, c, off, risk: cand.risk, kt, plan: pk, w: Math.max(kt, pk * 0.6), sel: selected ? 1 : 0, rel: keep && !selected ? 1 : 0,
          dim: inFocus ? 0 : 1, used: kt > 0 ? 1 : 0, fault: fault ? 1 : 0, excluded: cand.excluded ? 1 : 0, from: l.from, to: l.to, km: Math.round(l.km), sample: 0,
        } });
      });
      if (fault && inArea) faults.push({ type: "Feature", geometry: { type: "Point", coordinates: mid(r.coords) }, properties: { rid: r.id, label: fault, kt } });
      if (inFocus && kt > 0) tracks.push({ ...routeTrack(r, kt), id: r.id });
      const o = node(`L:${r.loading}`, r.legs[0].coords[0], "origin", r.loadingFa);
      if (inFocus) { o.properties!.kt = (o.properties!.kt as number) + kt; o.properties!.dim = 0; } else o.properties!.dim ??= 1;
      r.legs.slice(1).forEach((l) => { const n = node(`T:${l.from}`, l.coords[0], "hop", l.from, { dm: legMode(l) }); if (inFocus) n.properties!.dim = 0; else n.properties!.dim ??= 1; });
      const g = gateways[r.gateway];
      const gn = node(`G:${r.gateway}`, g.ll, "gateway", g.fa, { gw: r.gateway, t: g.t });
      if (inFocus) { gn.properties!.kt = (gn.properties!.kt as number) + kt; gn.properties!.dim = 0; } else gn.properties!.dim ??= 1;
    }
  });
  if (samples) {
    for (const s of SAMPLE_FLOWS) {
      if (keep && !keep.has(s.id)) continue;
      const selected = sel?.kind === "sample" && sel.id === s.id;
      const legs = s.legs.filter((l) => modes[l.mode]).map((l) => ({ ...l, coords: sampleCoords(l) }));
      legs.forEach((l, i) => lines.push({ type: "Feature", id: lines.length, geometry: { type: "LineString", coordinates: l.coords }, properties: {
        rid: s.id, leg: i, dm: l.mode, c: s.commodity, off: 0, risk: 0.3, kt: s.kt, plan: 0, w: Math.min(40, s.kt / 6), sel: selected ? 1 : 0, rel: keep && !selected ? 1 : 0,
        dim: 0, used: 1, fault: 0, excluded: 0, from: l.from, to: l.to, km: 0, sample: 1, title: s.title,
      } }));
      if (legs.length) tracks.push(track(s.id, legs, s.kt / 4));
      if (legs.length && (selected || keep)) {
        node(`SO:${s.id}`, legs[0].coords[0], "origin", legs[0].from, { dim: 0, sample: 1 });
        node(`SD:${s.id}`, legs[legs.length - 1].coords[legs[legs.length - 1].coords.length - 1], "dest", legs[legs.length - 1].to, { dim: 0, sample: 1 });
      }
    }
  }
  for (const n of nodes.values()) n.properties!.dim ??= 0;
  return { lines: fc(lines), nodes: fc([...nodes.values()]), faults: fc(faults), tracks };
}

export function buildDomestic(res: PlanResult, sel: Selection, modes: Record<DMode, boolean>): Built {
  const flow = res.dom.flows;
  const lines: Feature<LineString>[] = [], tracks: Track[] = [], faults: Feature<Point>[] = [];
  const used = new Set(res.input.commodities.flatMap((c) => res.per[c]?.dom.gatewayUse.map((g) => g.gateway) ?? []));
  const closed = new Set(res.input.dom.closedLinks);
  const pick = sel?.kind === "domlink" ? domLinks.find((x) => x.id === sel.id) : null;
  for (const l of domLinks) {
    if (!used.has(l.gateway)) continue;
    if (pick && l.id !== pick.id && l.hub !== pick.hub && l.gateway !== pick.gateway) continue;
    const kt = flow[l.id] ?? 0;
    const selected = sel?.kind === "domlink" && sel.id === l.id;
    const focus = sel?.kind === "hub" ? sel.id === l.hub : sel?.kind === "gateway" ? sel.id === l.gateway : sel?.kind === "domlink" ? selected : sel?.kind === "province" ? false : true;
    l.legs.forEach((leg, i) => {
      if (!modes[leg.mode]) return;
      lines.push({ type: "Feature", id: lines.length, geometry: { type: "LineString", coordinates: leg.coords }, properties: {
        rid: l.id, leg: i, dm: leg.mode, c: "", off: 0, kt, plan: 0, w: kt, sel: selected ? 1 : 0, rel: pick && !selected ? 1 : 0, dim: kt === 0 || !focus ? 1 : 0, used: kt > 0 ? 1 : 0,
        fault: closed.has(l.id) ? 1 : 0, excluded: 0, from: leg.from, to: leg.to, km: Math.round(leg.km), risk: 0, sample: 0,
      } });
    });
    if (kt > 0 && focus) tracks.push(track(l.id, l.legs.map((x) => ({ coords: x.coords, mode: x.mode as DMode, from: x.from, to: x.to })), kt));
  }
  const nodes: Feature<Point>[] = [];
  for (const g of used) nodes.push({ type: "Feature", geometry: { type: "Point", coordinates: gateways[g].ll }, properties: { key: `G:${g}`, kind: "gateway", gw: g, name: gateways[g].fa, t: gateways[g].t, dim: 0, kt: 0 } });
  for (const h of res.dom.hubs) {
    const bucket = Math.round(h.pct * 10);
    const dim = sel?.kind === "hub" && sel.id !== h.hub ? 1 : 0;
    nodes.push({ type: "Feature", geometry: { type: "Point", coordinates: hubs[h.hub].ll }, properties: { key: `H:${h.hub}`, kind: "hub", hub: h.hub, name: h.shortfall > 0.5 ? `${hubs[h.hub].fa} · ${Math.round(h.pct * 100).toLocaleString("fa-IR")}٪` : hubs[h.hub].fa, demand: h.demand, short: h.shortfall, pct: h.pct, bucket, dim, kt: h.received } });
  }
  return { lines: fc(lines), nodes: fc(nodes), faults: fc(faults), tracks };
}

export function routeBounds(r: Pick<Route, "coords">): [[number, number], [number, number]] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of r.coords) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [[a, b], [c, d]];
}

/** Cuts every line to a share of its length, legs one after another, for the draw-in reveal. */
export function revealLines(lines: FeatureCollection<LineString>, p: number): FeatureCollection<LineString> {
  if (p >= 1) return lines;
  const out: Feature<LineString>[] = [];
  for (const f of lines.features) {
    const leg = Number(f.properties?.leg ?? 0);
    const local = Math.max(0, Math.min(1, p * 2.2 - leg * 0.35));
    if (local <= 0) continue;
    const c = f.geometry.coordinates;
    if (local >= 1 || c.length < 2) { out.push(f); continue; }
    let total = 0;
    const seg: number[] = [];
    for (let i = 1; i < c.length; i++) { const d = Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); seg.push(d); total += d; }
    let want = total * local;
    const part: number[][] = [c[0]];
    for (let i = 1; i < c.length; i++) {
      if (want >= seg[i - 1]) { part.push(c[i]); want -= seg[i - 1]; continue; }
      const k = seg[i - 1] ? want / seg[i - 1] : 0;
      part.push([c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k]);
      break;
    }
    if (part.length < 2) part.push(part[0]);
    out.push({ ...f, geometry: { type: "LineString", coordinates: part } });
  }
  return { type: "FeatureCollection", features: out };
}
