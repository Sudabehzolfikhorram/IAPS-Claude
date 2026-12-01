import { domLinks, gateways, hubCommodity, hubs, monthlyNeed, routes, type Mode, type Route } from "../data/model";
import type { NewsEffect, NewsItem } from "./news";

export interface RouteOverride { disabled?: boolean; capacityKt?: number; freightPct?: number; etaAdd?: number; riskAdd?: number }

export interface ScenarioInput {
  commodity: string;
  month: number; // 0..11, first month touched by the period (for labels)
  /** Share of each plan month covered by the selected period (0..1). Volumes and capacities scale with it. */
  w: number[];
  targetKt: number;
  maxDays: number | null;
  maxLanded: number | null;
  maxRisk: number | null;
  weights: { cost: number; risk: number; time: number };
  requiredGateways: string[];
  excludedGateways: string[];
  excludedFamilies: string[];
  headroom: number; // capacity = peak monthly plan volume × headroom
  overrides: Record<string, RouteOverride>;
  news: NewsItem[];
}

export interface AdjRoute {
  route: Route;
  landed: number;
  eta: number;
  risk: number;
  capKt: number;
  planKt: number;
  excluded: string | null; // reason
  score: number;
}

export interface Allocation { id: string; kt: number; adj: AdjRoute; reason: "required" | "best" }

export interface HubResult { hub: string; demand: number; received: number; shortfall: number; cost: number; eta: number }

export interface ScenarioResult {
  input: ScenarioInput;
  candidates: AdjRoute[];
  allocations: Allocation[];
  allocatedKt: number;
  shortfallKt: number;
  avgLanded: number;
  avgEta: number;
  avgRisk: number;
  totalCostMusd: number;
  fxPct: number;
  explanations: Explanation[];
  hubs: HubResult[];
  domesticBottlenecks: { gateway: string; loadKt: number; capKt: number }[];
  pipeline3d: number;
}

export interface Explanation { tone: "info" | "warn" | "bad" | "good"; title: string; body: string; action?: { label: string; patch: Partial<ScenarioInput> } }

/** News items carry a strength the user can turn up or down (1 = as written). */
export function scaleEffect(e: NewsEffect, k: number): NewsEffect {
  if (k === 1) return e;
  const mul = (m?: number) => (m == null ? m : 1 + (m - 1) * k);
  const add = (a?: number) => (a == null ? a : a * k);
  switch (e.kind) {
    case "fx": case "fuel": return { ...e, pct: e.pct * k };
    case "sea": return { ...e, freightMul: 1 + (e.freightMul - 1) * k, riskAdd: add(e.riskAdd) };
    default: return { ...e, riskAdd: add(e.riskAdd), etaAdd: add(e.etaAdd), capMul: Math.max(0, mul(e.capMul) ?? 1) } as NewsEffect;
  }
}

const FUEL_SHARE: Record<Mode, number> = { road: 0.35, reefer: 0.38, rail: 0.18, sea: 0.22 };

export const fa = (n: number, d = 0) => n.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: 0 });

export const monthWeight = (m: number) => { const w = Array(12).fill(0); w[m] = 1; return w as number[]; };
export const wsum = (w: number[]) => w.reduce((a, b) => a + b, 0);
export const wdot = (w: number[], v: number[]) => w.reduce((a, x, i) => a + x * (v[i] ?? 0), 0);

export function defaultInput(commodity = "BARLEY", month = 4, w = monthWeight(month)): ScenarioInput {
  return {
    commodity, month, w, targetKt: wdot(w, monthlyNeed[commodity]), maxDays: null, maxLanded: null, maxRisk: null,
    weights: { cost: 0.45, risk: 0.35, time: 0.2 }, requiredGateways: [], excludedGateways: [], excludedFamilies: [],
    headroom: 1.15, overrides: {}, news: [],
  };
}

export function adjustRoute(route: Route, inp: ScenarioInput): AdjRoute {
  const o = inp.overrides[route.id] ?? {};
  let freight = route.freight, eta = route.eta, risk = route.risk;
  const peak = Math.max(...route.monthly);
  let cap = o.capacityKt ?? peak * inp.headroom * wsum(inp.w);
  const kmTot = route.legs.reduce((a, l) => a + l.km, 0) || 1;
  for (const n of inp.news) {
    const e = scaleEffect(n.effect, n.level ?? 1);
    if (e.kind === "fuel") {
      const share = route.legs.reduce((a, l) => a + (l.km / kmTot) * FUEL_SHARE[l.mode], 0);
      freight *= 1 + (e.pct / 100) * share;
    } else if (e.kind === "family" && e.family === route.family) {
      risk += e.riskAdd ?? 0; eta += e.etaAdd ?? 0; cap *= e.capMul ?? 1; freight *= e.freightMul ?? 1;
    } else if (e.kind === "status" && e.status === route.status) {
      risk += e.riskAdd ?? 0; eta += e.etaAdd ?? 0; cap *= e.capMul ?? 1;
    } else if (e.kind === "country" && route.countries.includes(e.iso)) {
      risk += e.riskAdd ?? 0; eta += e.etaAdd ?? 0; cap *= e.capMul ?? 1;
    } else if (e.kind === "sea") {
      const seaShare = route.legs.filter((l) => l.mode === "sea").reduce((a, l) => a + l.km, 0) / kmTot;
      if (seaShare > 0) { freight *= 1 + (e.freightMul - 1) * seaShare; risk += (e.riskAdd ?? 0) * seaShare; }
    }
  }
  freight *= 1 + (o.freightPct ?? 0) / 100;
  eta += o.etaAdd ?? 0;
  risk = Math.min(1, Math.max(0, risk + (o.riskAdd ?? 0)));
  const landed = route.landed - route.freight + freight;
  let excluded: string | null = null;
  if (o.disabled) excluded = "شما این مسیر را بستید";
  else if (inp.excludedGateways.includes(route.gateway)) excluded = `مبدأ ورود ${gateways[route.gateway].fa} کنار گذاشته شد`;
  else if (inp.excludedFamilies.includes(route.family)) excluded = "این خانواده کریدور کنار گذاشته شد";
  else if (inp.maxDays != null && eta > inp.maxDays) excluded = `${fa(eta, 1)} روز طول می‌کشد؛ سقف شما ${fa(inp.maxDays)} روز است`;
  else if (inp.maxLanded != null && landed > inp.maxLanded) excluded = `بهای تمام‌شده ${fa(landed, 1)} دلار؛ سقف شما ${fa(inp.maxLanded)} دلار است`;
  else if (inp.maxRisk != null && risk > inp.maxRisk) excluded = `ریسک ${fa(risk, 2)}؛ سقف شما ${fa(inp.maxRisk, 2)} است`;
  else if (cap <= 0.05) excluded = "ظرفیتی برای این ماه نمانده";
  return { route, landed, eta, risk, capKt: Math.max(0, cap), planKt: wdot(inp.w, route.monthly), excluded, score: 0 };
}

function normalize(v: number, lo: number, hi: number) { return hi - lo < 1e-9 ? 0 : (v - lo) / (hi - lo); }

export function runScenario(inp: ScenarioInput): ScenarioResult {
  const cands = routes.filter((r) => r.commodity === inp.commodity).map((r) => adjustRoute(r, inp));
  const ok = cands.filter((c) => !c.excluded);
  const W = inp.weights, ws = W.cost + W.risk + W.time || 1;
  const lo = (f: (a: AdjRoute) => number) => Math.min(...cands.map(f)), hi = (f: (a: AdjRoute) => number) => Math.max(...cands.map(f));
  const [lL, hL, lR, hR, lT, hT] = [lo((a) => a.landed), hi((a) => a.landed), lo((a) => a.risk), hi((a) => a.risk), lo((a) => a.eta), hi((a) => a.eta)];
  for (const c of cands)
    c.score = 100 - 100 * ((W.cost * normalize(c.landed, lL, hL) + W.risk * normalize(c.risk, lR, hR) + W.time * normalize(c.eta, lT, hT)) / ws);

  // Several routes share one physical corridor (e.g., Aktau→Sarakhs carries corn, wheat, sugar). Capacity here is per commodity route.
  let need = inp.targetKt;
  const allocations: Allocation[] = [];
  const req = ok.filter((c) => inp.requiredGateways.includes(c.route.gateway)).sort((a, b) => b.score - a.score);
  for (const c of req) { if (need <= 0) break; const kt = Math.min(c.capKt, need); if (kt > 0) { allocations.push({ id: c.route.id, kt, adj: c, reason: "required" }); need -= kt; } }
  for (const c of [...ok].sort((a, b) => b.score - a.score)) {
    if (need <= 1e-6) break;
    if (allocations.some((a) => a.id === c.route.id)) continue;
    const kt = Math.min(c.capKt, need);
    if (kt > 0.01) { allocations.push({ id: c.route.id, kt, adj: c, reason: "best" }); need -= kt; }
  }
  const allocatedKt = allocations.reduce((a, x) => a + x.kt, 0);
  const wavg = (f: (a: AdjRoute) => number) => (allocatedKt ? allocations.reduce((a, x) => a + x.kt * f(x.adj), 0) / allocatedKt : 0);
  const fxPct = inp.news.reduce((a, n) => a + (n.effect.kind === "fx" ? n.effect.pct : 0), 0);
  const shortfallKt = Math.max(0, inp.targetKt - allocatedKt);

  // Domestic propagation: each gateway's inflow is spread to hubs by its historic link shares, then compared with hub demand.
  const hubShare: Record<string, number> = {};
  const totC = Object.values(hubCommodity).reduce((a, h) => a + (h[inp.commodity] ?? 0), 0) || 1;
  for (const h of Object.keys(hubs)) hubShare[h] = (hubCommodity[h][inp.commodity] ?? 0) / totC;
  const gwIn: Record<string, number> = {};
  for (const a of allocations) gwIn[a.adj.route.gateway] = (gwIn[a.adj.route.gateway] ?? 0) + a.kt;
  const hubAgg: Record<string, { rec: number; cost: number; eta: number }> = {};
  const domesticBottlenecks: ScenarioResult["domesticBottlenecks"] = [];
  for (const [g, kt] of Object.entries(gwIn)) {
    const links = domLinks.filter((l) => l.gateway === g);
    const sum = links.reduce((a, l) => a + l.annual, 0) || 1;
    const capKt = links.length ? (Math.max(...links.map((l) => l.capacityYear)) / 12) * wsum(inp.w) : 0;
    if (capKt && kt > capKt) domesticBottlenecks.push({ gateway: g, loadKt: kt, capKt });
    for (const l of links) {
      const v = (kt * l.annual) / sum;
      const h = (hubAgg[l.hub] ??= { rec: 0, cost: 0, eta: 0 });
      h.rec += v; h.cost += v * l.cost; h.eta += v * l.eta;
    }
  }
  const hubRes: HubResult[] = Object.keys(hubs).map((h) => {
    const demand = inp.targetKt * hubShare[h];
    const a = hubAgg[h] ?? { rec: 0, cost: 0, eta: 0 };
    return { hub: h, demand, received: a.rec, shortfall: Math.max(0, demand - a.rec), cost: a.rec ? a.cost / a.rec : 0, eta: a.rec ? a.eta / a.rec : 0 };
  }).sort((a, b) => b.shortfall - a.shortfall);

  const res: ScenarioResult = {
    input: inp, candidates: cands, allocations, allocatedKt, shortfallKt,
    avgLanded: wavg((a) => a.landed), avgEta: wavg((a) => a.eta), avgRisk: wavg((a) => a.risk),
    totalCostMusd: allocations.reduce((a, x) => a + x.kt * x.adj.landed, 0) / 1000,
    fxPct, explanations: [], hubs: hubRes, domesticBottlenecks,
    pipeline3d: (baselineKt(inp) / Math.max(wsum(inp.w), 1e-6)) * (3 / 30),
  };
  res.explanations = explain(res);
  return res;
}

export function baselineKt(inp: Pick<ScenarioInput, "commodity" | "w">) {
  return routes.filter((r) => r.commodity === inp.commodity).reduce((a, r) => a + wdot(inp.w, r.monthly), 0);
}

/** The plan as recorded in IAPS for that commodity/month, evaluated with the same adjustments. */
export function runBaseline(inp: ScenarioInput): ScenarioResult {
  const base: ScenarioInput = { ...inp, maxDays: null, maxLanded: null, maxRisk: null, requiredGateways: [], excludedGateways: [], excludedFamilies: [], overrides: {} };
  const r = runScenario(base);
  const cands = r.candidates;
  const allocations: Allocation[] = cands.filter((c) => c.planKt > 0).map((c) => ({ id: c.route.id, kt: Math.min(c.planKt, c.capKt), adj: c, reason: "best" as const }));
  const allocatedKt = allocations.reduce((a, x) => a + x.kt, 0);
  const wavg = (f: (a: AdjRoute) => number) => (allocatedKt ? allocations.reduce((a, x) => a + x.kt * f(x.adj), 0) / allocatedKt : 0);
  return { ...r, allocations, allocatedKt, shortfallKt: Math.max(0, inp.targetKt - allocatedKt), avgLanded: wavg((a) => a.landed), avgEta: wavg((a) => a.eta), avgRisk: wavg((a) => a.risk), totalCostMusd: allocations.reduce((a, x) => a + x.kt * x.adj.landed, 0) / 1000, explanations: [] };
}

function explain(r: ScenarioResult): Explanation[] {
  const out: Explanation[] = [];
  const inp = r.input;
  const gwFa = (g: string) => gateways[g].fa;
  if (r.shortfallKt > 0.05) {
    out.push({ tone: "bad", title: `کمبود ${fa(r.shortfallKt, 1)} هزار تن`, body: `از نیاز ${fa(inp.targetKt, 1)} هزار تن، فقط ${fa(r.allocatedKt, 1)} هزار تن با شرایط فعلی تأمین می‌شود (${fa((r.allocatedKt / inp.targetKt) * 100)}٪).` });
    // Which constraint binds, and how much relaxing it recovers
    const ex = r.candidates.filter((c) => c.excluded);
    if (inp.maxDays != null) {
      const byTime = ex.filter((c) => c.excluded!.includes("روز طول")).sort((a, b) => a.eta - b.eta);
      const fastest = [...r.candidates].sort((a, b) => a.eta - b.eta)[0];
      if (byTime.length) {
        let acc = 0, need = r.shortfallKt, th = inp.maxDays;
        for (const c of byTime) { if (acc >= need) break; acc += c.capKt; th = c.eta; }
        out.push({
          tone: "warn", title: "سقف زمان تحویل، مسیرها را بسته است",
          body: `${fa(byTime.length)} مسیر به خاطر سقف ${fa(inp.maxDays)} روز کنار رفت. سریع‌ترین مسیر ممکن ${fastest.route.loadingFa} به ${gwFa(fastest.route.gateway)} است با ${fa(fastest.eta, 1)} روز. ${acc >= need ? `با سقف ${fa(Math.ceil(th))} روز کمبود برطرف می‌شود.` : "حتی با باز کردن همه این مسیرها کمبود کامل جبران نمی‌شود."}`,
          action: { label: `سقف را ${fa(Math.ceil(th))} روز کن`, patch: { maxDays: Math.ceil(th) } },
        });
        if (inp.maxDays < fastest.eta)
          out.push({ tone: "info", title: `تحویل در ${fa(inp.maxDays)} روز فقط از محموله‌های در راه ممکن است`, body: `هیچ مسیر وارداتی زیر ${fa(fastest.eta, 1)} روز نیست. اگر جریان برنامه این ماه یکنواخت برسد، در ${fa(inp.maxDays)} روز آینده حدود ${fa((baselineKt(inp) / Math.max(wsum(inp.w), 1e-6)) * (inp.maxDays / 30), 1)} هزار تن از محموله‌هایی که پیش‌تر بارگیری شده‌اند وارد کشور می‌شود. باقی نیاز باید از ذخایر داخلی بیاید.` });
      }
    }
    if (inp.maxLanded != null) {
      const byCost = ex.filter((c) => c.excluded!.includes("بهای تمام")).sort((a, b) => a.landed - b.landed);
      if (byCost.length) {
        const c = byCost[0];
        out.push({ tone: "warn", title: "سقف هزینه، ارزان‌ترین جایگزین را هم بسته است", body: `ارزان‌ترین مسیر کنارگذاشته ${c.route.loadingFa} به ${gwFa(c.route.gateway)} با ${fa(c.landed, 1)} دلار بر تن است.`, action: { label: `سقف را ${fa(Math.ceil(c.landed))} دلار کن`, patch: { maxLanded: Math.ceil(c.landed) } } });
      }
    }
    if (inp.maxRisk != null) {
      const byRisk = ex.filter((c) => c.excluded!.includes("ریسک")).sort((a, b) => a.risk - b.risk);
      if (byRisk.length) out.push({ tone: "warn", title: "سقف ریسک مسیرها را محدود کرده", body: `کم‌ریسک‌ترین مسیر کنارگذاشته ${byRisk[0].route.loadingFa} به ${gwFa(byRisk[0].route.gateway)} با ریسک ${fa(byRisk[0].risk, 2)} است.`, action: { label: `سقف ریسک ${fa(Math.ceil(byRisk[0].risk * 100) / 100, 2)}`, patch: { maxRisk: Math.ceil(byRisk[0].risk * 100) / 100 } } });
    }
    const full = r.allocations.filter((a) => a.kt >= a.adj.capKt - 0.01);
    if (full.length) out.push({ tone: "info", title: "ظرفیت این مسیرها پر شد", body: full.map((a) => `${a.adj.route.loadingFa} ← ${gwFa(a.adj.route.gateway)}: ${fa(a.adj.capKt, 1)} هزار تن`).join("، ") + `. ظرفیت هر مسیر را ${fa((inp.headroom - 1) * 100)}٪ بالاتر از بیشترین حجم ماهانه برنامه فرض کرده‌ایم.`, action: { label: "حاشیه ظرفیت ۳۰٪", patch: { headroom: 1.3 } } });
  } else {
    out.push({ tone: "good", title: "نیاز کامل تأمین می‌شود", body: `${fa(inp.targetKt, 1)} هزار تن از ${fa(r.allocations.length)} مسیر، با میانگین ${fa(r.avgEta, 1)} روز و ${fa(r.avgLanded, 1)} دلار بر تن.` });
  }
  const reqGw = inp.requiredGateways;
  if (reqGw.length) {
    const reqRoutes = r.allocations.filter((a) => a.reason === "required");
    const best = r.candidates.filter((c) => !c.excluded).sort((a, b) => b.score - a.score)[0];
    if (best && reqRoutes.length && !reqGw.includes(best.route.gateway)) {
      const d = reqRoutes[0].adj.landed - best.landed;
      out.push({ tone: d > 0 ? "warn" : "info", title: `اولویت شما: ${reqGw.map(gwFa).join("، ")}`, body: `${d > 0 ? `این انتخاب ${fa(d, 1)} دلار بر تن گران‌تر` : `این انتخاب ${fa(-d, 1)} دلار بر تن ارزان‌تر`} از بهترین گزینه (${best.route.loadingFa} ← ${gwFa(best.route.gateway)}) است؛ ریسک ${fa(reqRoutes[0].adj.risk, 2)} در برابر ${fa(best.risk, 2)} و زمان ${fa(reqRoutes[0].adj.eta, 1)} در برابر ${fa(best.eta, 1)} روز.`, action: { label: "بدون اولویت دوباره حساب کن", patch: { requiredGateways: [] } } });
    } else if (!reqRoutes.length) out.push({ tone: "bad", title: "مبدأ انتخابی شما مسیری برای این کالا ندارد", body: "برای این کالا و ماه، هیچ مسیر فعالی از این مبدأ ورود نیست یا شرط‌های شما آن را بسته‌اند." });
  }
  if (r.fxPct) out.push({ tone: "info", title: `اثر نرخ دلار: ${fa(r.fxPct)}٪`, body: `هزینه ریالی کل ${fa(r.fxPct)}٪ بیشتر می‌شود. چون همه مسیرها به دلار قیمت دارند، ترتیب پیشنهاد مسیرها تغییر نمی‌کند.` });
  for (const b of r.domesticBottlenecks)
    out.push({ tone: "warn", title: `گلوگاه داخلی در ${gwFa(b.gateway)}`, body: `ورودی ${fa(b.loadKt, 1)} هزار تن است ولی ظرفیت ماهانه توزیع از این مبدأ ${fa(b.capKt, 1)} هزار تن است. بخشی از بار باید در مبدأ انبار یا به مبدأ دیگری منتقل شود.` });
  const hubShort = r.hubs.filter((h) => h.shortfall > 0.5).slice(0, 3);
  if (hubShort.length) out.push({ tone: "warn", title: "استان‌هایی که کم می‌آورند", body: hubShort.map((h) => `${hubs[h.hub].fa}: ${fa(h.shortfall, 1)} هزار تن`).join("، ") + ". سهم هر استان از نیاز، بر پایه توزیع سال برنامه حساب شده است." });
  return out;
}

// ── Domestic distribution: entry gateways → provincial hubs ─────────────────────────────────────────────
export interface DomesticInput {
  closedLinks: string[];
  closedGateways: string[];
  gatewayCapPct: Record<string, number>; // 100 = as planned
  hubDemandPct: Record<string, number>; // 100 = as planned
  objective: "cost" | "time";
}
export const defaultDomestic = (): DomesticInput => ({ closedLinks: [], closedGateways: [], gatewayCapPct: {}, hubDemandPct: {}, objective: "cost" });

export interface DomFlow { linkId: string; kt: number }
export interface DomesticResult {
  flows: DomFlow[];
  hubs: (HubResult & { pct: number })[];
  gatewayUse: { gateway: string; inflow: number; used: number; capKt: number }[];
  avgCost: number;
  avgEta: number;
  shortfall: number;
  notes: Explanation[];
}

export function runDomestic(sc: ScenarioResult, d: DomesticInput): DomesticResult {
  const c = sc.input.commodity;
  const totC = Object.values(hubCommodity).reduce((a, h) => a + (h[c] ?? 0), 0) || 1;
  const inflow: Record<string, number> = {};
  for (const a of sc.allocations) inflow[a.adj.route.gateway] = (inflow[a.adj.route.gateway] ?? 0) + a.kt;
  const remaining: Record<string, number> = {};
  const capOf: Record<string, number> = {};
  for (const g of Object.keys(inflow)) {
    const links = domLinks.filter((l) => l.gateway === g);
    const cap = (links.length ? (Math.max(...links.map((l) => l.capacityYear)) / 12) * wsum(sc.input.w) : 0) * ((d.gatewayCapPct[g] ?? 100) / 100);
    capOf[g] = cap;
    remaining[g] = d.closedGateways.includes(g) ? 0 : Math.min(inflow[g], cap);
  }
  const demand: Record<string, number> = {};
  for (const h of Object.keys(hubs)) demand[h] = sc.input.targetKt * ((hubCommodity[h][c] ?? 0) / totC) * ((d.hubDemandPct[h] ?? 100) / 100);
  const open = domLinks.filter((l) => remaining[l.gateway] !== undefined && !d.closedLinks.includes(l.id));
  const key = (l: (typeof domLinks)[number]) => (d.objective === "cost" ? l.cost + l.eta * 4 : l.eta * 30 + l.cost * 0.2);
  // Serve the largest hubs first along their cheapest open links; repeat until nothing moves.
  const flows: Record<string, number> = {};
  const got: Record<string, number> = {};
  const order = Object.keys(demand).sort((a, b) => demand[b] - demand[a]);
  for (let pass = 0; pass < 3; pass++)
    for (const h of order) {
      let need = demand[h] - (got[h] ?? 0);
      if (need <= 1e-6) continue;
      for (const l of open.filter((x) => x.hub === h).sort((a, b) => key(a) - key(b))) {
        if (need <= 1e-6) break;
        const v = Math.min(need, remaining[l.gateway]);
        if (v <= 1e-6) continue;
        flows[l.id] = (flows[l.id] ?? 0) + v; remaining[l.gateway] -= v; got[h] = (got[h] ?? 0) + v; need -= v;
      }
    }
  const fl = Object.entries(flows).map(([linkId, kt]) => ({ linkId, kt }));
  const tot = fl.reduce((a, f) => a + f.kt, 0) || 1;
  const L = Object.fromEntries(domLinks.map((l) => [l.id, l]));
  const hubRes = Object.keys(hubs).map((h) => {
    const inn = fl.filter((f) => L[f.linkId].hub === h);
    const rec = inn.reduce((a, f) => a + f.kt, 0);
    return { hub: h, demand: demand[h], received: rec, shortfall: Math.max(0, demand[h] - rec), pct: demand[h] ? rec / demand[h] : 1,
      cost: rec ? inn.reduce((a, f) => a + f.kt * L[f.linkId].cost, 0) / rec : 0, eta: rec ? inn.reduce((a, f) => a + f.kt * L[f.linkId].eta, 0) / rec : 0 };
  }).sort((a, b) => b.shortfall - a.shortfall);
  const gatewayUse = Object.keys(inflow).map((g) => ({ gateway: g, inflow: inflow[g], used: fl.filter((f) => L[f.linkId].gateway === g).reduce((a, f) => a + f.kt, 0), capKt: capOf[g] }));
  const shortfall = hubRes.reduce((a, h) => a + h.shortfall, 0);
  const notes: Explanation[] = [];
  if (shortfall > 0.5) {
    const worst = hubRes.filter((h) => h.shortfall > 0.5).slice(0, 3);
    notes.push({ tone: "bad", title: `${fa(shortfall, 1)} هزار تن به استان‌ها نمی‌رسد`, body: worst.map((h) => `${hubs[h.hub].fa} ${fa(h.shortfall, 1)} (${fa(h.pct * 100)}٪ تأمین)`).join("، ") });
    for (const g of gatewayUse) if (g.inflow > g.capKt + 0.1) notes.push({ tone: "warn", title: `ظرفیت توزیع ${gateways[g.gateway].fa} کم است`, body: `${fa(g.inflow, 1)} هزار تن وارد می‌شود اما فقط ${fa(g.capKt, 1)} هزار تن در ماه قابل توزیع است.` });
  } else notes.push({ tone: "good", title: "همه استان‌ها تأمین می‌شوند", body: `میانگین هزینه توزیع ${fa(fl.reduce((a, f) => a + f.kt * L[f.linkId].cost, 0) / tot, 1)} دلار بر تن و ${fa(fl.reduce((a, f) => a + f.kt * L[f.linkId].eta, 0) / tot, 1)} روز.` });
  return { flows: fl, hubs: hubRes, gatewayUse, avgCost: fl.reduce((a, f) => a + f.kt * L[f.linkId].cost, 0) / tot, avgEta: fl.reduce((a, f) => a + f.kt * L[f.linkId].eta, 0) / tot, shortfall, notes };
}
