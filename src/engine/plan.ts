/**
 * A plan scenario: several commodities over one period, sharing limits, events and route edits.
 * Each commodity runs through the single-commodity engine; this layer adds consolidation,
 * merges the results and turns every problem into an issue with ranked, tested alternatives.
 */
import { commodityFa, gateways, hubs, monthlyNeed, networkCountries, routes } from "../data/model";
import { countryEvent, NEWS, type NewsItem } from "./news";
import { firstMonth, periodWeights, type Period } from "./calendar";
import {
  defaultDomestic, fa, runBaseline, runDomestic, runScenario, wdot,
  type DomesticInput, type DomesticResult, type RouteOverride, type ScenarioInput, type ScenarioResult,
} from "./scenario";

export interface PlanInput {
  commodities: string[];
  period: Period;
  maxDays: number | null;
  maxLanded: number | null;
  maxRisk: number | null;
  weights: { cost: number; risk: number; time: number };
  requiredGateways: string[];
  excludedGateways: string[];
  excludedFamilies: string[];
  headroom: number;
  overrides: Record<string, RouteOverride>;
  targets: Record<string, number>;
  consolidate: boolean;
  consolidation: { saving: number; days: number };
  newsLevel: Record<string, number>; // 0 = ignored, 1 = as written, up to 2
  countryEvents: { iso: string; severity: number }[];
  dom: DomesticInput;
}

export const defaultPlan = (period: Period, commodities = ["BARLEY"]): PlanInput => ({
  commodities, period, maxDays: null, maxLanded: null, maxRisk: null,
  weights: { cost: 0.45, risk: 0.35, time: 0.2 }, requiredGateways: [], excludedGateways: [], excludedFamilies: [],
  headroom: 1.15, overrides: {}, targets: {}, consolidate: true, consolidation: { saving: 0.06, days: 1 },
  newsLevel: Object.fromEntries(NEWS.map((n) => [n.id, 1])), countryEvents: [], dom: defaultDomestic(),
});

export interface Alternative { label: string; detail: string; gainKt?: number; deltaCost?: number; patch: Partial<PlanInput> }
export interface Issue {
  id: string;
  tone: "bad" | "warn" | "info" | "good";
  scope: "global" | "domestic";
  commodity?: string;
  title: string;
  body: string;
  at?: { routeId?: string; hub?: string; gateway?: string };
  alternatives: Alternative[];
}

export interface Totals { target: number; allocated: number; shortfall: number; coverage: number; avgLanded: number; avgEta: number; avgRisk: number; costMusd: number; fxPct: number; routes: number }
export interface Consolidation { key: string; loadingFa: string; gatewayFa: string; commodities: string[]; routeIds: string[]; kt: number; savingMusd: number; days: number }
export interface PlanResult {
  input: PlanInput;
  per: Record<string, { result: ScenarioResult; baseline: ScenarioResult; dom: DomesticResult }>;
  totals: Totals;
  baseTotals: Totals;
  dom: { shortfall: number; hubs: { hub: string; demand: number; received: number; shortfall: number; pct: number }[]; flows: Record<string, number> };
  consolidations: Consolidation[];
  issues: Issue[];
}

export function activeNews(p: PlanInput): NewsItem[] {
  const list: NewsItem[] = NEWS.filter((n) => (p.newsLevel[n.id] ?? 0) > 0).map((n) => ({ ...n, level: p.newsLevel[n.id] }));
  for (const e of p.countryEvents) list.push(countryEvent(e.iso, networkCountries[e.iso]?.fa ?? e.iso, e.severity));
  return list;
}

export function toInput(p: PlanInput, c: string, extra: Partial<ScenarioInput> = {}): ScenarioInput {
  const w = periodWeights(p.period);
  return {
    commodity: c, month: firstMonth(p.period), w, targetKt: p.targets[c] ?? wdot(w, monthlyNeed[c]),
    maxDays: p.maxDays, maxLanded: p.maxLanded, maxRisk: p.maxRisk, weights: p.weights,
    requiredGateways: p.requiredGateways, excludedGateways: p.excludedGateways, excludedFamilies: p.excludedFamilies,
    headroom: p.headroom, overrides: p.overrides, news: activeNews(p), ...extra,
  };
}

const corridorKey = (id: string) => { const r = routes.find((x) => x.id === id)!; return `${r.loading}|${r.gateway}`; };

function totalsOf(list: ScenarioResult[]): Totals {
  const target = list.reduce((a, r) => a + r.input.targetKt, 0);
  const allocated = list.reduce((a, r) => a + r.allocatedKt, 0);
  const all = list.flatMap((r) => r.allocations);
  const wavg = (f: (x: (typeof all)[number]) => number) => (allocated ? all.reduce((a, x) => a + x.kt * f(x), 0) / allocated : 0);
  const fxPct = list[0]?.fxPct ?? 0;
  return {
    target, allocated, shortfall: Math.max(0, target - allocated), coverage: target ? Math.min(1, allocated / target) : 1,
    avgLanded: wavg((x) => x.adj.landed), avgEta: wavg((x) => x.adj.eta), avgRisk: wavg((x) => x.adj.risk),
    costMusd: (all.reduce((a, x) => a + x.kt * x.adj.landed, 0) / 1000) * (1 + fxPct / 100), fxPct, routes: all.length,
  };
}

/** Runs one commodity; the cheap engine lets us re-run freely to test alternatives. */
function runOne(p: PlanInput, c: string, consolidated: Record<string, RouteOverride>) {
  const overrides = { ...p.overrides };
  for (const [id, o] of Object.entries(consolidated)) {
    const cur = overrides[id] ?? {};
    overrides[id] = { ...cur, freightPct: (cur.freightPct ?? 0) + (o.freightPct ?? 0), etaAdd: (cur.etaAdd ?? 0) + (o.etaAdd ?? 0) };
  }
  return runScenario(toInput(p, c, { overrides }));
}

export function runPlan(p: PlanInput, opts: { alternatives?: boolean } = {}): PlanResult {
  const cs = p.commodities.length ? p.commodities : ["BARLEY"];
  let results = Object.fromEntries(cs.map((c) => [c, runOne(p, c, {})]));

  // Consolidation: two or more commodities using the same loading port and entry gateway share bookings.
  const consolidations: Consolidation[] = [];
  if (p.consolidate && cs.length > 1) {
    const groups = new Map<string, { c: string; id: string; kt: number }[]>();
    for (const c of cs) for (const a of results[c].allocations) {
      const k = corridorKey(a.id);
      groups.set(k, [...(groups.get(k) ?? []), { c, id: a.id, kt: a.kt }]);
    }
    const disc: Record<string, RouteOverride> = {};
    for (const [k, g] of groups) {
      const comms = [...new Set(g.map((x) => x.c))];
      if (comms.length < 2) continue;
      for (const x of g) disc[x.id] = { freightPct: -p.consolidation.saving * 100, etaAdd: -p.consolidation.days };
      const r0 = routes.find((r) => r.id === g[0].id)!;
      const saving = g.reduce((a, x) => a + x.kt * routes.find((r) => r.id === x.id)!.freight * p.consolidation.saving, 0) / 1000;
      consolidations.push({ key: k, loadingFa: r0.loadingFa, gatewayFa: gateways[r0.gateway].fa, commodities: comms, routeIds: g.map((x) => x.id), kt: g.reduce((a, x) => a + x.kt, 0), savingMusd: saving, days: p.consolidation.days });
    }
    if (consolidations.length) results = Object.fromEntries(cs.map((c) => [c, runOne(p, c, disc)]));
  }

  const per: PlanResult["per"] = {};
  for (const c of cs) {
    const result = results[c];
    per[c] = { result, baseline: runBaseline(result.input), dom: runDomestic(result, p.dom) };
  }

  // Domestic merge across commodities
  const hubAgg: Record<string, { demand: number; received: number }> = {};
  const flows: Record<string, number> = {};
  for (const c of cs) {
    for (const h of per[c].dom.hubs) { const x = (hubAgg[h.hub] ??= { demand: 0, received: 0 }); x.demand += h.demand; x.received += h.received; }
    for (const f of per[c].dom.flows) flows[f.linkId] = (flows[f.linkId] ?? 0) + f.kt;
  }
  const domHubs = Object.entries(hubAgg).map(([hub, x]) => ({ hub, ...x, shortfall: Math.max(0, x.demand - x.received), pct: x.demand ? Math.min(1, x.received / x.demand) : 1 })).sort((a, b) => b.shortfall - a.shortfall);

  const res: PlanResult = {
    input: p, per, consolidations,
    totals: totalsOf(cs.map((c) => per[c].result)),
    baseTotals: totalsOf(cs.map((c) => per[c].baseline)),
    dom: { shortfall: domHubs.reduce((a, h) => a + h.shortfall, 0), hubs: domHubs, flows },
    issues: [],
  };
  res.issues = buildIssues(res, opts.alternatives !== false);
  return res;
}

// ── Issues and alternatives ────────────────────────────────────────────────────────────────
const gwFa = (g: string) => gateways[g]?.fa ?? g;

function trial(p: PlanInput, c: string, patch: Partial<PlanInput>) {
  return runScenario(toInput({ ...p, ...patch }, c));
}

function shortfallAlternatives(r: PlanResult, c: string): Alternative[] {
  const p = r.input, base = r.per[c].result;
  const tries: { label: string; patch: Partial<PlanInput> }[] = [];
  if (p.maxDays != null) {
    const ex = base.candidates.filter((x) => x.excluded?.includes("روز طول")).sort((a, b) => a.eta - b.eta);
    let acc = 0;
    for (const x of ex) { acc += x.capKt; if (acc >= base.shortfallKt) { tries.push({ label: `سقف زمان را ${fa(Math.ceil(x.eta))} روز کن`, patch: { maxDays: Math.ceil(x.eta) } }); break; } }
    if (ex.length && acc < base.shortfallKt) tries.push({ label: "سقف زمان را بردار", patch: { maxDays: null } });
  }
  if (p.maxLanded != null) tries.push({ label: "سقف بها را بردار", patch: { maxLanded: null } });
  if (p.maxRisk != null) tries.push({ label: "سقف ریسک را بردار", patch: { maxRisk: null } });
  if (p.excludedGateways.length) tries.push({ label: `مبدأهای حذف‌شده را برگردان (${p.excludedGateways.map(gwFa).join("، ")})`, patch: { excludedGateways: [] } });
  const closed = Object.entries(p.overrides).filter(([id, o]) => o.disabled && routes.find((x) => x.id === id)?.commodity === c);
  if (closed.length) tries.push({ label: "مسیرهای بسته را باز کن", patch: { overrides: Object.fromEntries(Object.entries(p.overrides).map(([id, o]) => [id, { ...o, disabled: false }])) } });
  if (p.headroom < 1.3) tries.push({ label: "ظرفیت مسیرها را ۳۰٪ بالای اوج برنامه فرض کن", patch: { headroom: 1.3 } });
  const hot = Object.entries(p.newsLevel).filter(([, v]) => v > 0);
  if (hot.length || p.countryEvents.length) tries.push({ label: "اثر رویدادها را نصف کن", patch: { newsLevel: Object.fromEntries(hot.map(([k, v]) => [k, v / 2])), countryEvents: p.countryEvents.map((e) => ({ ...e, severity: e.severity / 2 })) } });
  const out: Alternative[] = [];
  for (const t of tries) {
    const x = trial(p, c, t.patch);
    const gain = base.shortfallKt - x.shortfallKt;
    if (gain > 0.05) out.push({ label: t.label, detail: `${fa(gain, 1)} هزار تن جبران می‌شود${x.shortfallKt < 0.05 ? " و کمبود کامل برطرف می‌شود" : ""} · بها ${x.avgLanded > base.avgLanded ? "+" : ""}${fa(x.avgLanded - base.avgLanded, 1)} دلار بر تن`, gainKt: gain, deltaCost: x.avgLanded - base.avgLanded, patch: t.patch });
  }
  out.sort((a, b) => (b.gainKt ?? 0) - (a.gainKt ?? 0));
  return out.slice(0, 3);
}

function buildIssues(r: PlanResult, withAlt: boolean): Issue[] {
  const p = r.input, issues: Issue[] = [];
  for (const c of p.commodities) {
    const res = r.per[c].result;
    if (res.shortfallKt > 0.05) {
      const alts = withAlt ? shortfallAlternatives(r, c) : [];
      const fastest = [...res.candidates].sort((a, b) => a.eta - b.eta)[0];
      const timeNote = p.maxDays != null && fastest && p.maxDays < fastest.eta
        ? ` هیچ مسیری زیر ${fa(fastest.eta, 1)} روز نیست؛ در ${fa(p.maxDays)} روز فقط محموله‌های در راه (حدود ${fa(res.pipeline3d * (p.maxDays / 3), 1)} هزار تن) می‌رسند.` : "";
      issues.push({
        id: `short-${c}`, tone: "bad", scope: "global", commodity: c,
        title: `کمبود ${fa(res.shortfallKt, 1)} هزار تن ${commodityFa[c]}`,
        body: `از نیاز ${fa(res.input.targetKt, 1)} هزار تن، ${fa(res.allocatedKt, 1)} هزار تن تأمین می‌شود (${fa((res.allocatedKt / Math.max(res.input.targetKt, 1e-6)) * 100)}٪).${timeNote}`,
        alternatives: alts.length ? alts : [{ label: "برداشت از ذخیره‌ی راهبردی", detail: `${fa(res.shortfallKt, 1)} هزار تن باید از ذخایر داخلی جبران شود؛ مسیر وارداتی دیگری باز نیست.`, patch: {} }],
      });
    }
    // Routes carrying volume while disrupted or risky
    for (const a of res.allocations) {
      const rt = a.adj.route;
      const disrupted = rt.status.startsWith("DISRUPTED") || a.adj.risk >= 0.5;
      if (!disrupted) continue;
      const alt = withAlt ? trial(p, c, { overrides: { ...p.overrides, [rt.id]: { ...(p.overrides[rt.id] ?? {}), disabled: true } } }) : null;
      const moved = alt ? alt.allocations.filter((x) => x.id !== rt.id).sort((x, y) => y.kt - x.kt)[0] : null;
      issues.push({
        id: `risk-${rt.id}`, tone: "warn", scope: "global", commodity: c, at: { routeId: rt.id },
        title: `مسیر پرریسک: ${rt.loadingFa} ← ${gwFa(rt.gateway)}`,
        body: `${fa(a.kt, 1)} هزار تن ${commodityFa[c]} از مسیری می‌آید که ریسکش ${fa(a.adj.risk, 2)} است${rt.status.startsWith("DISRUPTED") ? " و در IAPS «اختلال دریای سیاه» ثبت شده" : ""}.`,
        alternatives: alt ? [{
          label: "این مسیر را ببند و بار را جابه‌جا کن",
          detail: moved ? `بار به ${moved.adj.route.loadingFa} ← ${gwFa(moved.adj.route.gateway)} می‌رود · بها ${alt.avgLanded >= res.avgLanded ? "+" : ""}${fa(alt.avgLanded - res.avgLanded, 1)} دلار، ریسک ${fa(alt.avgRisk, 2)} · ${alt.shortfallKt > res.shortfallKt + 0.05 ? `کمبود ${fa(alt.shortfallKt - res.shortfallKt, 1)} هزار تن بیشتر` : "بدون کمبود تازه"}` : "جایگزینی با ظرفیت آزاد پیدا نشد.",
          gainKt: res.shortfallKt - alt.shortfallKt, deltaCost: alt.avgLanded - res.avgLanded,
          patch: { overrides: { ...p.overrides, [rt.id]: { ...(p.overrides[rt.id] ?? {}), disabled: true } } },
        }] : [],
      });
    }
    // Planned routes that lost volume to a disruption or an edit: say where the load went.
    const base = r.per[c].baseline;
    const now = Object.fromEntries(res.allocations.map((x) => [x.id, x.kt]));
    const was = Object.fromEntries(base.allocations.map((x) => [x.id, x.kt]));
    for (const cand of res.candidates) {
      const rt = cand.route, pk = was[rt.id] ?? 0, kt = now[rt.id] ?? 0;
      if (pk < 0.5 || kt > pk - 0.5 || issues.some((i) => i.id === `risk-${rt.id}`)) continue;
      const disrupted = rt.status.startsWith("DISRUPTED");
      const why = p.overrides[rt.id]?.disabled ? "این مسیر را بسته‌اید" : cand.excluded ? `کنار رفت: ${cand.excluded}` : disrupted ? "اختلال دریای سیاه ظرفیت و امنیتش را کم کرده" : "گزینه‌های بهتری جایش را گرفتند";
      const gainers = res.allocations.filter((x) => (x.kt - (was[x.id] ?? 0)) > 0.3).sort((x, y) => (y.kt - (was[y.id] ?? 0)) - (x.kt - (was[x.id] ?? 0))).slice(0, 2);
      issues.push({
        id: `lost-${rt.id}`, tone: disrupted ? "warn" : "info", scope: "global", commodity: c, at: { routeId: rt.id },
        title: `${disrupted ? "اختلال" : "جابه‌جایی"}: ${rt.loadingFa} ← ${gwFa(rt.gateway)}`,
        body: `در برنامه ${fa(pk, 1)} هزار تن ${commodityFa[c]} از این مسیر می‌آمد؛ در این سناریو ${fa(kt, 1)} هزار تن. ${why}.`,
        alternatives: gainers.length ? gainers.map((g) => ({ label: `جایگزین: ${g.adj.route.loadingFa} ← ${gwFa(g.adj.route.gateway)}`, detail: `${fa(g.kt - (was[g.id] ?? 0), 1)} هزار تن بیشتر · ${fa(g.adj.eta, 1)} روز · ریسک ${fa(g.adj.risk, 2)} · ${fa(g.adj.landed, 0)} دلار بر تن`, patch: {} }))
          : [{ label: "جایگزین آزادی نیست", detail: "کمبود این مسیر در کارت کمبود و راهکارهایش آمده است.", patch: {} }],
      });
    }
    // The user's preferred gateway versus the best option
    if (p.requiredGateways.length) {
      const req = res.allocations.filter((a) => a.reason === "required");
      const best = res.candidates.filter((x) => !x.excluded).sort((a, b) => b.score - a.score)[0];
      if (best && req.length && !p.requiredGateways.includes(best.route.gateway)) {
        const d = req[0].adj.landed - best.landed;
        issues.push({ id: `pref-${c}`, tone: d > 0 ? "warn" : "info", scope: "global", commodity: c, title: `پیشنهاد شما در برابر پیشنهاد سامانه`, body: `${p.requiredGateways.map(gwFa).join("، ")} ${d > 0 ? `${fa(d, 1)} دلار بر تن گران‌تر` : `${fa(-d, 1)} دلار بر تن ارزان‌تر`} از ${best.route.loadingFa} ← ${gwFa(best.route.gateway)} است. ریسک ${fa(req[0].adj.risk, 2)} در برابر ${fa(best.risk, 2)}، زمان ${fa(req[0].adj.eta, 1)} در برابر ${fa(best.eta, 1)} روز.`, alternatives: [{ label: "پیشنهاد سامانه را بپذیر", detail: "اجبار مبدأ برداشته می‌شود", patch: { requiredGateways: [] } }] });
      }
    }
  }
  // Domestic shortages with tested fixes
  for (const h of r.dom.hubs.filter((x) => x.shortfall > 0.5).slice(0, 4)) {
    const alts: Alternative[] = [];
    if (withAlt) {
      const used = new Set(p.commodities.flatMap((c) => r.per[c].dom.gatewayUse.map((g) => g.gateway)));
      for (const g of used) {
        const cur = p.dom.gatewayCapPct[g] ?? 100;
        const dom = { ...p.dom, gatewayCapPct: { ...p.dom.gatewayCapPct, [g]: cur + 30 } };
        const got = p.commodities.reduce((a, c) => a + (runDomestic(r.per[c].result, dom).hubs.find((x) => x.hub === h.hub)?.received ?? 0), 0);
        const gain = got - h.received;
        if (gain > 0.2) alts.push({ label: `ظرفیت توزیع ${gwFa(g)} را ${fa(cur + 30)}٪ کن`, detail: `${fa(gain, 1)} هزار تن بیشتر به ${hubs[h.hub].fa} می‌رسد`, gainKt: gain, patch: { dom } });
      }
      if (p.dom.closedGateways.length || p.dom.closedLinks.length) alts.push({ label: "مسیرهای داخلی بسته را باز کن", detail: "همه‌ی مبدأها و لینک‌های بسته دوباره فعال می‌شوند", patch: { dom: { ...p.dom, closedGateways: [], closedLinks: [] } } });
      if (p.dom.objective === "cost") alts.push({ label: "توزیع را بر پایه‌ی زمان بچین", detail: "استان‌های دورتر زودتر سهم می‌گیرند", patch: { dom: { ...p.dom, objective: "time" } } });
      alts.sort((a, b) => (b.gainKt ?? 0) - (a.gainKt ?? 0));
    }
    issues.push({
      id: `hub-${h.hub}`, tone: h.pct < 0.8 ? "bad" : "warn", scope: "domestic", at: { hub: h.hub },
      title: `${hubs[h.hub].fa} ${fa(h.shortfall, 1)} هزار تن کم دارد`,
      body: `${fa(h.received, 1)} از ${fa(h.demand, 1)} هزار تن نیاز (${fa(h.pct * 100)}٪) می‌رسد. ${h.received < 0.1 ? "هیچ مبدأ فعالی به این استان بار نمی‌دهد." : "ظرفیت مبدأهای ورودی پیش از رسیدن بار به این استان پر شده است."}`,
      alternatives: alts.slice(0, 3),
    });
  }
  for (const k of r.consolidations)
    issues.push({ id: `cons-${k.key}`, tone: "good", scope: "global", title: `ارسال تجمیعی: ${k.commodities.map((c) => commodityFa[c]).join(" + ")}`, body: `از ${k.loadingFa} به ${k.gatewayFa}، ${fa(k.kt, 1)} هزار تن با رزرو مشترک. صرفه‌جویی حدود ${fa(k.savingMusd, 2)} میلیون دلار و ${fa(k.days)} روز.`, alternatives: [] });
  if (r.totals.fxPct) issues.push({ id: "fx", tone: "info", scope: "global", title: `اثر نرخ دلار: ${fa(r.totals.fxPct)}٪`, body: "هزینه‌ی ریالی کل بالا می‌رود. چون همه‌ی مسیرها به دلار قیمت دارند، ترتیب مسیرها عوض نمی‌شود.", alternatives: [] });
  const order = { bad: 0, warn: 1, info: 2, good: 3 } as const;
  return issues.sort((a, b) => order[a.tone] - order[b.tone]);
}

/** Which inputs come from IAPS (read-only) and which are assumptions you can edit. */
export const LOCKED_FIELDS = ["بهای خرید", "مسافت و مسیر", "حجم برنامه‌ی ماهانه", "نیاز ماهانه‌ی کالا", "سهم استان‌ها از نیاز"];
export const EDITABLE_FIELDS = ["هدف تأمین", "سقف زمان، بها و ریسک", "ظرفیت هر مسیر", "کرایه، تأخیر و ریسک هر مسیر", "شدت رویدادها", "ظرفیت مبدأهای داخلی", "ارسال تجمیعی"];

/** Plain-language list of what changed between two plan inputs. */
export function describeChanges(a: PlanInput, b: PlanInput): string[] {
  const out: string[] = [];
  const rFa = (id: string) => { const r = routes.find((x) => x.id === id); return r ? `${r.loadingFa} ← ${gwFa(r.gateway)}` : id; };
  if (a.commodities.join() !== b.commodities.join()) out.push(`کالاها: ${b.commodities.map((c) => commodityFa[c]).join("، ")}`);
  if (a.period.from !== b.period.from || a.period.to !== b.period.to) out.push("بازه‌ی زمانی عوض شد");
  if (a.maxDays !== b.maxDays) out.push(b.maxDays == null ? "سقف زمان برداشته شد" : `سقف زمان ${fa(b.maxDays)} روز`);
  if (a.maxLanded !== b.maxLanded) out.push(b.maxLanded == null ? "سقف بها برداشته شد" : `سقف بها ${fa(b.maxLanded)} دلار`);
  if (a.maxRisk !== b.maxRisk) out.push(b.maxRisk == null ? "سقف ریسک برداشته شد" : `سقف ریسک ${fa(b.maxRisk, 2)}`);
  if (a.headroom !== b.headroom) out.push(`حاشیه‌ی ظرفیت ${fa(Math.round((b.headroom - 1) * 100))}٪`);
  if (a.requiredGateways.join() !== b.requiredGateways.join()) out.push(b.requiredGateways.length ? `اجبار مبدأ: ${b.requiredGateways.map(gwFa).join("، ")}` : "اجبار مبدأ برداشته شد");
  if (a.excludedGateways.join() !== b.excludedGateways.join()) out.push(b.excludedGateways.length ? `حذف مبدأ: ${b.excludedGateways.map(gwFa).join("، ")}` : "مبدأهای حذف‌شده برگشتند");
  for (const id of new Set([...Object.keys(a.overrides), ...Object.keys(b.overrides)])) {
    const x = a.overrides[id] ?? {}, y = b.overrides[id] ?? {};
    if (!!x.disabled !== !!y.disabled) out.push(`${rFa(id)} ${y.disabled ? "بسته شد" : "باز شد"}`);
    if (x.capacityKt !== y.capacityKt) out.push(`ظرفیت ${rFa(id)}: ${y.capacityKt == null ? "پیش‌فرض" : `${fa(y.capacityKt, 1)} هزار تن`}`);
    if ((x.freightPct ?? 0) !== (y.freightPct ?? 0)) out.push(`کرایه‌ی ${rFa(id)} ${fa(y.freightPct ?? 0)}٪`);
    if ((x.etaAdd ?? 0) !== (y.etaAdd ?? 0)) out.push(`تأخیر ${rFa(id)} ${fa(y.etaAdd ?? 0)} روز`);
    if ((x.riskAdd ?? 0) !== (y.riskAdd ?? 0)) out.push(`ریسک ${rFa(id)} ${fa(y.riskAdd ?? 0, 2)}+`);
  }
  for (const c of new Set([...Object.keys(a.targets), ...Object.keys(b.targets)])) if (a.targets[c] !== b.targets[c]) out.push(`هدف ${commodityFa[c]}: ${b.targets[c] == null ? "برنامه" : `${fa(b.targets[c], 1)} هزار تن`}`);
  if (a.consolidate !== b.consolidate) out.push(b.consolidate ? "ارسال تجمیعی روشن شد" : "ارسال تجمیعی خاموش شد");
  if (JSON.stringify(a.newsLevel) !== JSON.stringify(b.newsLevel) || JSON.stringify(a.countryEvents) !== JSON.stringify(b.countryEvents)) out.push("رویدادها و شدتشان عوض شد");
  if (JSON.stringify(a.dom) !== JSON.stringify(b.dom)) out.push("تنظیمات توزیع داخلی عوض شد");
  if (JSON.stringify(a.weights) !== JSON.stringify(b.weights)) out.push("وزن هزینه، ریسک و زمان عوض شد");
  return out;
}
