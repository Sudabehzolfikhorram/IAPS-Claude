import { useEffect, useMemo, useState } from "react";
import { runPlan } from "../engine/plan";
import { ArrowRight, CloseCircle, Edit2, Location, MagicStar, Maximize4, Pause, Play, Routing2, Trash } from "iconsax-reactjs";
import { commodityFa, countryFa, domLinks, gateways, hubs, legMode, loadingCountryIso, modeFa, networkCountries, routes, statusFa, type DMode } from "../data/model";
import { SAMPLE_FLOWS } from "../data/samples";
import { cities, facilities, facilityFa, provinceById, provinces, type FacilityType } from "../data/iran";
import { fa } from "../engine/scenario";
import { useApp, type Selection } from "../state";
import { commColor } from "../map/colors";
import { IssueCard, Slider, Stat } from "./common";
import { ModeIcon } from "./icons";

/** Title line for the sheet header, per selection kind. */
function headOf(sel: NonNullable<Selection>): { kicker: string; title: string } {
  if (sel.kind === "route") { const r = routes.find((x) => x.id === sel.id); return r ? { kicker: `مسیر ${commodityFa[r.commodity]} · ${countryFa[r.country] ?? r.country}`, title: `${r.loadingFa} ← ${gateways[r.gateway].fa}` } : { kicker: "مسیر", title: sel.id }; }
  if (sel.kind === "sample") { const x = SAMPLE_FLOWS.find((y) => y.id === sel.id); return { kicker: "جریان نمونه‌ی جهانی", title: x?.title ?? sel.id }; }
  if (sel.kind === "domlink") { const l = domLinks.find((x) => x.id === sel.id); return { kicker: "توزیع داخلی", title: l ? `${gateways[l.gateway].fa} ← ${hubs[l.hub].fa}` : sel.id }; }
  if (sel.kind === "gateway") return { kicker: "مبدأ ورود به ایران", title: gateways[sel.id]?.fa ?? sel.id };
  if (sel.kind === "hub") return { kicker: "انبار استانی", title: hubs[sel.id]?.fa ?? sel.id };
  if (sel.kind === "province") return { kicker: "استان", title: provinceById[sel.id]?.fa ?? sel.id };
  if (sel.kind === "facility") return { kicker: "تأسیسات", title: sel.name };
  return { kicker: "کشور", title: sel.kind === "country" ? (networkCountries[sel.iso]?.fa ?? sel.name ?? sel.iso) : "" };
}

/** Bottom sheet: what was picked, grouped by what the user needs next. */
export function Inspector() {
  const sel = useApp((s) => s.selection), set = useApp((s) => s.set), back = useApp((s) => s.back), history = useApp((s) => s.history), full = useApp((s) => s.full);
  const [min, setMin] = useState(false);
  // The sheet docks under the map: the map area shrinks to the space above it instead of being covered.
  useEffect(() => { document.documentElement.dataset.sheet = sel && !full ? (min ? "min" : "1") : "0"; }, [sel, full, min]);
  if (!sel || full) return null;
  const flow = sel.kind === "route" || sel.kind === "sample" || sel.kind === "domlink";
  const h = headOf(sel);
  return (
    <section key={JSON.stringify(sel)} data-min={min} className="gz-sheet island no-print pointer-events-auto absolute z-20 flex flex-col sheet-up" aria-label="جزئیات">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <button className="sheet-grip" aria-label={min ? "باز کردن" : "جمع کردن"} onClick={() => setMin(!min)}><span /></button>
        {history.length > 0 && <button className="icon-btn size-8!" aria-label="بازگشت" title="بازگشت" onClick={back}><ArrowRight size={16} color="currentColor" /></button>}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[11.5px] text-ink-3">{h.kicker}</div>
          <h3 className="truncate text-[16px] font-extrabold">{h.title}</h3>
        </div>
        {flow && <button className="btn h-9! gap-1.5 border border-line" onClick={() => set({ assistant: true })}><MagicStar size={15} color="var(--brand)" variant="Bold" />تحلیل با دستیار</button>}
        {flow && <button className="btn btn-primary h-9! gap-1.5" onClick={() => set({ full: true, assistant: false })}><Maximize4 size={15} color="currentColor" />نمای کامل سناریو</button>}
        <button className="icon-btn" aria-label="بستن" onClick={() => set({ selection: null, history: [], follow: false })}><CloseCircle size={18} color="currentColor" /></button>
      </header>
      {!min && <div className="sheet-body min-h-0 flex-1 overflow-y-auto p-4">
        <Body sel={sel} />
      </div>}
    </section>
  );
}

export function Body({ sel }: { sel: NonNullable<Selection> }) {
  return (
    <>
      {sel.kind === "route" && <RouteCard id={sel.id} />}
      {sel.kind === "sample" && <SampleCard id={sel.id} />}
      {sel.kind === "country" && <div className="sheet-one"><CountryCard iso={sel.iso} name={sel.name} /></div>}
      {sel.kind === "province" && <div className="sheet-one"><ProvinceCard id={sel.id} /></div>}
      {sel.kind === "gateway" && <div className="sheet-one"><GatewayCard id={sel.id} /></div>}
      {sel.kind === "hub" && <div className="sheet-one"><HubCard id={sel.id} /></div>}
      {sel.kind === "domlink" && <div className="sheet-one"><DomLinkCard id={sel.id} /></div>}
      {sel.kind === "facility" && <div className="sheet-one"><FacilityCard id={sel.id} name={sel.name} type={sel.type as FacilityType} city={sel.city} /></div>}
    </>
  );
}

function Group({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return <section className={`sheet-group ${className}`}><h4 className="mb-2 text-[11.5px] font-bold tracking-wide text-ink-3">{title}</h4>{children}</section>;
}

/** Stops along the way, traceroute-style; the current hop lights up while following. */
function Hops({ legs }: { legs: { from: string; to: string; mode: DMode; km: number }[] }) {
  const follow = useApp((s) => s.follow), hop = useApp((s) => s.followHop), set = useApp((s) => s.set);
  const stops = [...legs.map((l) => ({ name: l.from, mode: l.mode, km: l.km })), { name: legs[legs.length - 1].to, mode: null as DMode | null, km: 0 }];
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <h4 className="text-[12.5px] font-bold">ایستگاه به ایستگاه</h4>
        <button className="btn btn-primary h-8! text-[12px]!" aria-pressed={follow} onClick={() => set({ follow: !follow, followHop: 0 })}>{follow ? <Pause size={14} color="currentColor" /> : <Play size={14} color="currentColor" />}{follow ? "توقف" : "دنبال کردن محموله"}</button>
      </div>
      <ol className="relative mt-2 space-y-0">
        {stops.map((s, i) => {
          const active = follow && i === hop, done = follow && i < hop;
          return (
            <li key={i} className="relative flex items-start gap-2.5 pb-2 last:pb-0">
              {i < stops.length - 1 && <span className="absolute top-6 bottom-0 start-[11px] w-0.5 rounded-full" style={{ background: `var(--${s.mode})`, opacity: done ? 1 : 0.55 }} />}
              <span className="relative z-[1] grid size-6 shrink-0 place-items-center rounded-full text-white ring-2 ring-[var(--glass-strong)] transition-transform" style={{ background: s.mode ? `var(--${s.mode})` : "var(--ink)", transform: active ? "scale(1.25)" : undefined, boxShadow: active ? "0 0 0 5px var(--brand-soft)" : undefined }}>
                {s.mode ? <ModeIcon mode={s.mode} size={12} variant="Bold" color="#fff" /> : <Location size={12} color="#fff" variant="Bold" />}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className={`text-[12.5px] ${active ? "font-extrabold text-brand" : "font-semibold"}`}>{s.name}{i === 0 && <span className="ms-1.5 rounded-full bg-control px-1.5 text-[10px] text-ink-3">مبدأ</span>}{i === stops.length - 1 && <span className="ms-1.5 rounded-full bg-control px-1.5 text-[10px] text-ink-3">مقصد</span>}</div>
                {s.mode && <div className="num text-[11px] text-ink-3">{modeFa[s.mode]} · {fa(Math.round(s.km))} کیلومتر{active ? " · در حرکت" : ""}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function RouteCard({ id }: { id: string }) {
  const res = useApp((s) => s.res), plan = useApp((s) => s.plan), setPlan = useApp((s) => s.setPlan);
  const [edit, setEdit] = useState(false);
  const r = routes.find((x) => x.id === id);
  const per = r && res.per[r.commodity];
  const c = per?.result.candidates.find((x) => x.route.id === id);
  if (!r || !per || !c) return <p className="pe-8 text-[13px] text-ink-2">این مسیر برای کالاها یا بازه‌ی انتخاب‌شده فعال نیست.</p>;
  const a = per.result.allocations.find((x) => x.id === id);
  const o = plan.overrides[id] ?? {};
  const setO = (p: Partial<typeof o>) => setPlan({ overrides: { ...plan.overrides, [id]: { ...o, ...p } } });
  const kmTot = r.legs.reduce((s, l) => s + l.km, 0);
  const issues = res.issues.filter((i) => i.at?.routeId === id);
  const capDefault = Math.round(Math.max(...r.monthly) * plan.headroom);
  const share = a?.kt ?? 0, dPlan = share - c.planKt;
  const tone = c.excluded || issues.some((i) => i.tone === "bad") ? "bad" : issues.length || c.risk >= 0.5 ? "warn" : "ok";
  const verdict = c.excluded ? "کنار رفته از سناریو" : tone === "bad" ? "نیاز به اقدام" : tone === "warn" ? "زیر نظر" : "روی برنامه";
  return (
    <div className="space-y-3">
      {/* 1. The answer first: is this route doing its job, and at what cost */}
      <div className="kpi-strip">
        <div className="kpi verdict" data-tone={tone}>
          <span className="k">وضعیت</span>
          <span className="v">{verdict}</span>
          <span className="s">{statusFa[r.status]?.fa} · {issues.length ? `${fa(issues.length)} هشدار` : "بدون هشدار"}</span>
        </div>
        <div className="kpi"><span className="k">سهم این مسیر</span><span className="v num">{fa(share, 1)}<small> هزار تن</small></span><span className="s num" style={{ color: Math.abs(dPlan) < 0.05 ? undefined : dPlan > 0 ? "var(--ok)" : "var(--bad)" }}>{Math.abs(dPlan) < 0.05 ? "مثل برنامه" : `${dPlan > 0 ? "+" : "−"}${fa(Math.abs(dPlan), 1)} نسبت به برنامه`}</span></div>
        <div className="kpi"><span className="k">بهای تمام‌شده</span><span className="v num">{fa(c.landed, 1)}<small> $/t</small></span><span className="s num">خرید {fa(r.purchase, 1)} + حمل</span></div>
        <div className="kpi"><span className="k">زمان تحویل</span><span className="v num">{fa(c.eta, 1)}<small> روز</small></span><span className="s num">{fa(Math.round(kmTot))} کیلومتر</span></div>
        <div className="kpi" data-tone={c.risk >= 0.5 ? "bad" : c.risk >= 0.35 ? "warn" : "ok"}><span className="k">ریسک</span><span className="v num">{fa(c.risk, 2)}</span><span className="s"><span className="riskbar"><i style={{ width: `${Math.min(100, c.risk * 100)}%` }} /></span></span></div>
      </div>
      {/* 2. The path in one line; the full stop-by-stop view opens on demand */}
      <PathLine legs={r.legs.map((l) => ({ from: l.from, to: l.to, mode: legMode(l), km: l.km }))} />
      {/* 3. What could happen, what to do about it, and what it touches */}
      <div className="sheet-cols">
        <WhatIf id={id} />
        <Group title={issues.length || c.excluded ? `اختلال و راهکار · ${fa(issues.length + (c.excluded ? 1 : 0))}` : "اختلال‌ها"}>
          {c.excluded && <p className="mb-2 rounded-xl bg-[color-mix(in_oklch,var(--bad)_8%,transparent)] px-3 py-2 text-[12px] text-bad">کنار رفته: {c.excluded}</p>}
          {issues.map((i) => <div key={i.id} className="mb-2"><IssueCard issue={i} /></div>)}
          {!issues.length && !c.excluded && <p className="flex items-center gap-2 text-[12.5px] text-ink-2"><span className="size-2 rounded-full bg-[var(--ok)]" />این مسیر اختلالی ندارد.</p>}
          <button className="btn mt-1 h-8! border border-line text-[12px]!" aria-expanded={edit} onClick={() => setEdit(!edit)}><Edit2 size={14} color="currentColor" />{edit ? "بستن تنظیم دستی" : "تنظیم دستی فرض‌ها"}{plan.overrides[id] ? " · تغییر داده شده" : ""}</button>
          {edit && <div className="mt-2 rounded-2xl border border-line p-3 rise">
            <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={!!o.disabled} onChange={(e) => setO({ disabled: e.target.checked })} />بستن مسیر</label>
            <div className="mt-2 grid grid-cols-1 gap-y-2">
              <Slider label="ظرفیت ماهانه" unit="هزار تن" min={0} max={Math.max(60, capDefault * 2)} step={1} value={o.capacityKt ?? capDefault} onChange={(v) => setO({ capacityKt: v })} />
              <Slider label="تغییر کرایه" unit="٪" min={-30} max={60} step={5} value={o.freightPct ?? 0} onChange={(v) => setO({ freightPct: v })} signed />
              <Slider label="تأخیر" unit="روز" min={-5} max={20} step={1} value={o.etaAdd ?? 0} onChange={(v) => setO({ etaAdd: v })} signed />
              <Slider label="تغییر ریسک" unit="" min={-0.2} max={0.4} step={0.01} value={o.riskAdd ?? 0} onChange={(v) => setO({ riskAdd: v })} d={2} signed />
            </div>
            {plan.overrides[id] && <button className="btn mt-2 h-7! text-[11.5px]!" onClick={() => { const { [id]: _, ...rest } = plan.overrides; void _; setPlan({ overrides: rest }); }}><Trash size={13} color="currentColor" />برگرداندن به داده‌ی برنامه</button>}
          </div>}
        </Group>
        <Related id={id} />
      </div>
    </div>
  );
}

/** One-line path with a toggle to the full stop-by-stop line. */
function PathLine({ legs }: { legs: { from: string; to: string; mode: DMode; km: number }[] }) {
  const [open, setOpen] = useState(false);
  const follow = useApp((s) => s.follow), set = useApp((s) => s.set);
  return (
    <div className="pathline">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[11.5px] font-bold text-ink-3">مسیر</span>
        <ol className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {legs.map((l, i) => (
            <li key={i} className="flex shrink-0 items-center gap-1 text-[12px] font-semibold">
              <span>{l.from}</span>
              <span className="h-1 w-6 rounded-full" style={{ background: `var(--${l.mode})` }} title={modeFa[l.mode]} />
            </li>
          ))}
          <li className="shrink-0 text-[12px] font-extrabold">{legs[legs.length - 1].to}</li>
        </ol>
        <button className="btn btn-primary h-8! shrink-0 text-[12px]!" aria-pressed={follow} onClick={() => set({ follow: !follow, followHop: 0 })}>{follow ? <Pause size={14} color="currentColor" /> : <Play size={14} color="currentColor" />}{follow ? "توقف" : "دنبال کردن محموله"}</button>
        <button className="btn h-8! shrink-0 border border-line text-[12px]!" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "بستن" : "ایستگاه به ایستگاه"}</button>
      </div>
      {open && <div className="mt-3 rise"><Journey legs={legs} bare /></div>}
    </div>
  );
}

const WHATIF: { key: string; label: string; o: Record<string, number | boolean> }[] = [
  { key: "delay", label: "۷ روز تأخیر", o: { etaAdd: 7 } },
  { key: "fare", label: "کرایه ۲۰٪ گران‌تر", o: { freightPct: 20 } },
  { key: "risk", label: "ریسک بالاتر", o: { riskAdd: 0.2 } },
  { key: "close", label: "بسته شدن مسیر", o: { disabled: true } },
];

/** "If this happens": rerun the whole scenario with one assumption changed on this route, show the KPI shift and where the cargo goes. */
function WhatIf({ id }: { id: string }) {
  const plan = useApp((s) => s.plan), res = useApp((s) => s.res), setPlan = useApp((s) => s.setPlan), select = useApp((s) => s.select);
  const [k, setK] = useState<string | null>(null);
  const out = useMemo(() => {
    if (!k) return null;
    const w = WHATIF.find((x) => x.key === k)!;
    const r2 = runPlan({ ...plan, overrides: { ...plan.overrides, [id]: { ...(plan.overrides[id] ?? {}), ...w.o } } }, { alternatives: false });
    const was = new Map<string, number>(), now = new Map<string, number>();
    for (const c of Object.keys(res.per)) for (const a of res.per[c].result.allocations) was.set(a.id, a.kt);
    for (const c of Object.keys(r2.per)) for (const a of r2.per[c].result.allocations) now.set(a.id, a.kt);
    const gain = [...now].map(([rid, kt]) => ({ rid, d: kt - (was.get(rid) ?? 0) })).filter((x) => x.rid !== id && x.d > 0.3).sort((a, b) => b.d - a.d).slice(0, 3);
    return { w, t: r2.totals, gain, own: (now.get(id) ?? 0) - (was.get(id) ?? 0) };
  }, [k, plan, res, id]);
  const t0 = res.totals;
  const D = ({ a, b, unit, d = 1, better = "down" }: { a: number; b: number; unit: string; d?: number; better?: "down" | "up" }) => {
    const x = b - a, same = Math.abs(x) < 10 ** -d / 2, good = better === "down" ? x < 0 : x > 0;
    return <span className="num" style={{ color: same ? "var(--ink-3)" : good ? "var(--ok)" : "var(--bad)" }}>{fa(b, d)}{unit}<small className="ms-1">{same ? "" : `(${x > 0 ? "+" : "−"}${fa(Math.abs(x), d)})`}</small></span>;
  };
  return (
    <Group title="اگر این اتفاق بیفتد؟">
      <div className="flex flex-wrap gap-1">
        {WHATIF.map((w) => <button key={w.key} className="chip h-8!" aria-pressed={k === w.key} onClick={() => setK(k === w.key ? null : w.key)}>{w.label}</button>)}
      </div>
      {!out && <p className="mt-2 text-[11.5px] leading-5 text-ink-3">یک حالت را بزنید تا کل سناریو با همان فرض دوباره حساب شود.</p>}
      {out && <div className="mt-2 space-y-2 rise">
        <div className="grid grid-cols-3 gap-1.5 text-[12px]">
          <div className="whatif-kpi"><i>تأمین</i><D a={t0.coverage * 100} b={out.t.coverage * 100} unit="٪" d={0} better="up" /></div>
          <div className="whatif-kpi"><i>بها $/t</i><D a={t0.avgLanded} b={out.t.avgLanded} unit="" /></div>
          <div className="whatif-kpi"><i>زمان</i><D a={t0.avgEta} b={out.t.avgEta} unit=" روز" /></div>
        </div>
        <p className="text-[11.5px] text-ink-2">{out.own < -0.3 ? `${fa(-out.own, 1)} هزار تن از این مسیر جابه‌جا می‌شود` : "بار این مسیر تقریباً ثابت می‌ماند"}{out.gain.length ? " و به این مسیرها می‌رود:" : "."}</p>
        {out.gain.map((g) => { const r = routes.find((x) => x.id === g.rid); return r && (
          <button key={g.rid} className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[12px] hover:bg-control-hover" onClick={() => select({ kind: "route", id: g.rid })} title="دیدن روی نقشه">
            <span className="h-1 w-4 shrink-0 rounded-full" style={{ background: `var(--${legMode(r.legs[0])})` }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{[r.legs[0].from, ...r.legs.map((l) => l.to)].join(" ← ")}</span>
            <span className="num shrink-0 text-[11px] text-ok">+{fa(g.d, 1)}</span>
          </button>
        ); })}
        <button className="btn h-8! w-full justify-center border border-line text-[12px]! text-brand!" onClick={() => setPlan({ overrides: { ...plan.overrides, [id]: { ...(plan.overrides[id] ?? {}), ...out.w.o } } })}>اعمال «{out.w.label}» در سناریو</button>
      </div>}
    </Group>
  );
}

/** The route as one horizontal line that fills the width: stops as nodes, legs sized by distance, the followed shipment lit up. */
export function Journey({ legs, bare = false }: { legs: { from: string; to: string; mode: DMode; km: number }[]; bare?: boolean }) {
  const follow = useApp((s) => s.follow), hop = useApp((s) => s.followHop), set = useApp((s) => s.set);
  const tot = legs.reduce((a, l) => a + l.km, 0);
  return (
    <div>
      <div className="journey">
        {legs.map((l, i) => {
          const active = follow && i === hop, done = follow && i < hop;
          return (
            <div key={i} className="seg" data-active={active} data-done={done} style={{ flexGrow: tot ? Math.max(0.6, (l.km / tot) * legs.length) : 1, ["--c" as string]: `var(--${l.mode})` }}>
              <span className="node"><ModeIcon mode={l.mode} size={12} variant="Bold" color="#fff" /></span>
              <span className="line" />
              <span className="name">{l.from}{i === 0 && <em>مبدأ</em>}</span>
              <span className="meta num">{modeFa[l.mode]}{l.km ? ` · ${fa(Math.round(l.km))} کیلومتر` : ""}{active ? " · در حرکت" : ""}</span>
            </div>
          );
        })}
        <div className="seg end" data-active={follow && hop >= legs.length}>
          <span className="node"><Location size={12} color="#fff" variant="Bold" /></span>
          <span className="name">{legs[legs.length - 1].to}<em>مقصد</em></span>
        </div>
      </div>
      {!bare && <div className="mt-3 flex items-center gap-2">
        <button className="btn btn-primary h-8! text-[12px]!" aria-pressed={follow} onClick={() => set({ follow: !follow, followHop: 0 })}>{follow ? <Pause size={14} color="currentColor" /> : <Play size={14} color="currentColor" />}{follow ? "توقف" : "دنبال کردن محموله"}</button>
        <span className="text-[11.5px] text-ink-3">{follow ? "محموله روی نقشه حرکت می‌کند و ایستگاه فعلی این‌جا روشن می‌شود." : `${fa(legs.length)} بخش${tot ? ` · ${fa(Math.round(tot))} کیلومتر` : ""}`}</span>
      </div>}
    </div>
  );
}

/** Flows tied to this one: same entry point, same origin country, or same commodity. Mirrors the fan of thin arcs on the globe. */
export function relatedRoutes(id: string, res: ReturnType<typeof useApp.getState>["res"]) {
  const r = routes.find((x) => x.id === id);
  if (!r) return [];
  const used = new Map<string, number>();
  for (const c of Object.keys(res.per)) for (const a of res.per[c].result.allocations) used.set(a.id, a.kt);
  return routes.filter((x) => x.id !== id && (used.get(x.id) ?? 0) > 0 && (x.gateway === r.gateway || x.country === r.country))
    .map((x) => ({ r: x, kt: used.get(x.id)!, why: x.gateway === r.gateway && x.country === r.country ? "هم‌مبدأ و هم‌ورودی" : x.gateway === r.gateway ? `ورود از ${gateways[r.gateway].fa}` : `بارگیری در ${countryFa[r.country] ?? r.country}` }))
    .sort((a, b) => b.kt - a.kt).slice(0, 12);
}

function Related({ id }: { id: string }) {
  const res = useApp((s) => s.res), select = useApp((s) => s.select);
  const all = relatedRoutes(id, res);
  const [more, setMore] = useState(false);
  const rel = more ? all : all.slice(0, 3);
  return (
    <Group title={`جریان‌های مرتبط · ${fa(all.length)}`}>
      {!all.length && <p className="text-[12px] text-ink-3">جریان فعال دیگری با این مبدأ یا مبدأ ورود نیست.</p>}
      <ul className="space-y-0.5">
        {rel.map(({ r, kt, why }) => (
          <li key={r.id}><button className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[12px] hover:bg-control-hover" onClick={() => select({ kind: "route", id: r.id })}>
            <span className="h-1 w-4 shrink-0 rounded-full" style={{ background: `var(--${legMode(r.legs[0])})` }} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.loadingFa} ← {gateways[r.gateway].fa}</span><span className="block truncate text-[10.5px] text-ink-3">{commodityFa[r.commodity]} · {why}</span></span>
            <span className="num text-[11px] text-ink-3">{fa(kt, 1)} هزار تن</span>
          </button></li>
        ))}
      </ul>
      {all.length > 3 && <button className="btn mt-1 h-7! w-full justify-center text-[11.5px]!" onClick={() => setMore(!more)}>{more ? "کمتر" : `${fa(all.length - 3)} جریان دیگر`}</button>}
    </Group>
  );
}

function SampleCard({ id }: { id: string }) {
  const s = SAMPLE_FLOWS.find((x) => x.id === id);
  if (!s) return null;
  return (
    <>
      <div className="space-y-3">
        <div className="kpi-strip" style={{ gridTemplateColumns: "1.25fr repeat(3, 1fr)" }}>
          <div className="kpi verdict" data-tone="ok"><span className="k">نوع جریان</span><span className="v">نمونه‌ی جهانی</span><span className="s">خارج از محاسبه‌ی سناریو</span></div>
          <div className="kpi"><span className="k">کالا</span><span className="v">{commodityFa[s.commodity] ?? s.commodity}</span><span className="s">رقیب خرید در بازار جهانی</span></div>
          <div className="kpi"><span className="k">حجم ماهانه</span><span className="v num">{fa(s.kt)}<small> هزار تن</small></span><span className="s">عدد نمایشی</span></div>
          <div className="kpi"><span className="k">بخش‌های مسیر</span><span className="v num">{fa(s.legs.length)}</span><span className="s">{[...new Set(s.legs.map((l) => modeFa[l.mode]))].join("، ")}</span></div>
        </div>
        <PathLine legs={s.legs.map((l) => ({ from: l.from, to: l.to, mode: l.mode, km: 0 }))} />
      </div>
    </>
  );
}

const FA_NAMES: Record<string, string> = {
  Afghanistan: "افغانستان", Pakistan: "پاکستان", Iraq: "عراق", Turkey: "ترکیه", Syria: "سوریه", "Saudi Arabia": "عربستان سعودی", Kuwait: "کویت", Qatar: "قطر", "United Arab Emirates": "امارات متحده‌ی عربی", Oman: "عمان", Bahrain: "بحرین", Yemen: "یمن",
  Jordan: "اردن", Lebanon: "لبنان", Egypt: "مصر", China: "چین", Mongolia: "مغولستان", Kyrgyzstan: "قرقیزستان", Tajikistan: "تاجیکستان", Ukraine: "اوکراین", Belarus: "بلاروس", Romania: "رومانی", Bulgaria: "بلغارستان", Greece: "یونان",
  Cyprus: "قبرس", Nepal: "نپال", Bangladesh: "بنگلادش", Sudan: "سودان", Ethiopia: "اتیوپی", Somalia: "سومالی", Libya: "لیبی", Italy: "ایتالیا", Germany: "آلمان", France: "فرانسه", Poland: "لهستان", Moldova: "مولداوی", Spain: "اسپانیا", Netherlands: "هلند",
  Brazil: "برزیل", Argentina: "آرژانتین", "United States of America": "ایالات متحده", Australia: "استرالیا", Indonesia: "اندونزی", Japan: "ژاپن", Thailand: "تایلند", Vietnam: "ویتنام",
};

function CountryCard({ iso, name }: { iso: string; name?: string }) {
  const plan = useApp((s) => s.plan), select = useApp((s) => s.select), set = useApp((s) => s.set), setPlan = useApp((s) => s.setPlan), res = useApp((s) => s.res);
  const c = networkCountries[iso];
  if (!c) return (
    <div className="pe-8">
      <h3 className="text-[16px] font-extrabold">{(name && FA_NAMES[name]) || name || "کشور"}</h3>
      <p className="mt-1 text-[13px] leading-6 text-ink-2">در برنامه‌ی IAPS مسیر بارگیری یا ترانزیتی از این کشور ثبت نشده است. تفکیک استانی فعلاً فقط برای ایران در دسترس است.</p>
    </div>
  );
  if (iso === "IRN") {
    const byHub = Object.fromEntries(res.dom.hubs.map((h) => [h.hub, h]));
    const rows = provinces.features.map((f) => ({ p: f.properties, h: byHub[f.properties.hub] })).sort((a, b) => (a.h?.pct ?? 1) - (b.h?.pct ?? 1));
    return (
      <>
        <div className="pe-8"><div className="text-[12px] text-ink-3">مقصد همه‌ی کریدورها</div><h3 className="text-[20px] font-extrabold">ایران · تفکیک استانی</h3></div>
        <button className="btn btn-primary mt-2 h-8! text-[12px]!" onClick={() => set({ page: "domestic", layers: { ...useApp.getState().layers, supply: true } })}>دیدن استان‌ها روی نقشه</button>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
          {rows.map(({ p, h }) => (
            <button key={p.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-start text-[12px] hover:bg-control-hover" onClick={() => { set({ page: "domestic" }); select({ kind: "province", id: p.id }); }}>
              <span className="size-2 shrink-0 rounded-full" style={{ background: !h ? "var(--ink-3)" : h.pct < 0.8 ? "var(--bad)" : h.pct < 0.98 ? "var(--warn)" : "var(--ok)" }} />
              <span className="flex-1 truncate">{p.fa}</span>
              <span className="num text-[10.5px] text-ink-3">{h ? `${fa(h.pct * 100)}٪` : "—"}</span>
            </button>
          ))}
        </div>
      </>
    );
  }
  const origin = routes.filter((r) => loadingCountryIso[r.country] === iso || (iso === "KAZ" && r.country.includes("Kazakhstan")));
  const transit = routes.filter((r) => r.countries.includes(iso) && !origin.includes(r));
  const mine = [...origin, ...transit].filter((r) => plan.commodities.includes(r.commodity));
  const ev = plan.countryEvents.find((e) => e.iso === iso);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">{origin.length ? "کشور مبدأ و بارگیری" : "کشور ترانزیت"}</div><h3 className="text-[20px] font-extrabold">{c.fa}</h3></div>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Stat k="مسیر مبدأ" v={fa(origin.length)} />
        <Stat k="مسیر ترانزیت" v={fa(transit.length)} />
        <Stat k="مسیر کالاهای انتخابی" v={fa(mine.length)} />
      </div>
      <div className="mt-3 rounded-2xl border border-line p-3">
        <div className="flex items-center justify-between"><h4 className="text-[13px] font-bold">اگر در {c.fa} اختلال شود؟</h4>
          {ev ? <button className="chip h-7!" onClick={() => setPlan({ countryEvents: plan.countryEvents.filter((e) => e.iso !== iso) })}>برداشتن اختلال</button>
            : <button className="btn btn-primary h-7! text-[11.5px]!" onClick={() => setPlan({ countryEvents: [...plan.countryEvents, { iso, severity: 0.6 }] })}>آزمودن اختلال</button>}
        </div>
        {ev && <Slider label="شدت" unit="٪" min={10} max={100} step={10} value={Math.round(ev.severity * 100)} onChange={(x) => setPlan({ countryEvents: plan.countryEvents.map((e) => (e.iso === iso ? { ...e, severity: x / 100 } : e)) })} />}
        <p className="mt-1 text-[11.5px] leading-5 text-ink-2">{ev ? `اثر روی نتیجه: تأمین ${fa(res.totals.coverage * 100)}٪، بها ${fa(res.totals.avgLanded, 0)} دلار، زمان ${fa(res.totals.avgEta, 1)} روز. فهرست اختلال‌ها راهکار جایگزین را نشان می‌دهد.` : `${fa(mine.length)} مسیر از کالاهای انتخابی از این کشور می‌گذرد.`}</p>
      </div>
      {mine.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{mine.map((r) => <button key={r.id} className="chip h-7!" onClick={() => select({ kind: "route", id: r.id })}>{commodityFa[r.commodity]}: {r.loadingFa} ← {gateways[r.gateway].fa}</button>)}</div>}
    </>
  );
}

function shortageAdvice(pct: number, received: number) {
  if (received < 0.1) return "هیچ مبدأ فعالی به این استان بار نمی‌دهد. یک مبدأ نزدیک را باز کنید یا ظرفیتش را بالا ببرید.";
  if (pct < 0.8) return "ظرفیت مبادی ورود پیش از رسیدن بار به این استان پر می‌شود. ظرفیت مبدأ نزدیک را بالا ببرید یا توزیع را بر پایه‌ی زمان بچینید.";
  return "کمبود کم است و با جابه‌جایی سهم استان‌های همسایه یا برداشت کوتاه‌مدت از ذخیره جبران می‌شود.";
}

function ProvinceCard({ id }: { id: string }) {
  const res = useApp((s) => s.res), select = useApp((s) => s.select);
  const p = provinceById[id];
  if (!p) return null;
  const h = res.dom.hubs.find((x) => x.hub === p.hub);
  const cs = cities.filter((c) => c.prov === id).sort((a, b) => Number(b.cap) - Number(a.cap));
  const fac = facilities.filter((f) => f.prov === id);
  const issue = res.issues.find((i) => i.at?.hub === p.hub);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">استان {p.direct ? "" : `· تأمین از انبار ${hubs[p.hub]?.fa} (فرض)`}</div><h3 className="text-[20px] font-extrabold">{p.fa}</h3></div>
      {h && <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-1.5">
        <Stat k="نیاز انبار" v={`${fa(h.demand, 1)} هزار تن`} />
        <Stat k="دریافت" v={`${fa(h.received, 1)} هزار تن`} />
        <Stat k="کمبود" v={`${fa(h.shortfall, 1)} هزار تن`} tone={h.shortfall > 0.5 ? "bad" : "ok"} />
        <Stat k="پوشش" v={`${fa(h.pct * 100)}٪`} tone={h.pct < 0.8 ? "bad" : h.pct < 0.98 ? "warn" : "ok"} />
      </div>}
      {h && h.shortfall > 0.5 && <p className="mt-2 rounded-xl bg-[color-mix(in_oklch,var(--bad)_8%,transparent)] px-3 py-2 text-[12px] leading-6"><b className="text-bad">چه باید کرد؟ </b>{shortageAdvice(h.pct, h.received)}</p>}
      {issue && <div className="mt-2"><IssueCard issue={issue} compact /></div>}
      <h4 className="mt-3 text-[12.5px] font-bold">شهرها <span className="font-normal text-ink-3">({fa(cs.length)})</span></h4>
      <div className="mt-1 flex flex-wrap gap-1">{cs.slice(0, 40).map((c) => <span key={c.fa} className={`rounded-full px-2 py-0.5 text-[11.5px] ${c.cap ? "bg-ink font-bold text-bg" : "bg-control"}`}>{c.fa}</span>)}{cs.length > 40 && <span className="text-[11px] text-ink-3">و {fa(cs.length - 40)} شهر دیگر</span>}</div>
      <h4 className="mt-3 text-[12.5px] font-bold">انبار، تولیدکننده و بازار <span className="font-normal text-ink-3">(نمونه، با زوم روی نقشه دیده می‌شوند)</span></h4>
      <div className="mt-1 grid grid-cols-3 gap-1.5">{(["w", "p", "m"] as const).map((t) => <Stat key={t} k={facilityFa[t]} v={fa(fac.filter((f) => f.type === t).length)} />)}</div>
      {h && <button className="chip mt-2 h-7!" onClick={() => select({ kind: "hub", id: p.hub })}>جریان‌های ورودی انبار {hubs[p.hub].fa}</button>}
    </>
  );
}

function FacilityCard({ id, name, type, city }: { id: string; name: string; type: FacilityType; city: string }) {
  const f = facilities.find((x) => x.id === id);
  return (
    <div className="pe-8">
      <div className="text-[12px] text-ink-3">{facilityFa[type]} · {city} · <span className="lock lock-on">داده‌ی نمونه</span></div>
      <h3 className="text-[18px] font-extrabold">{name}</h3>
      <p className="mt-1 text-[12px] leading-6 text-ink-2">ظرفیت نمایشی حدود {fa(f?.capKt ?? 0)} هزار تن. فهرست واقعی انبارها و تولیدکنندگان پس از اتصال به سامانه‌ی ثبت (مثل سامانه‌ی جامع انبارها) جایگزین این نمونه‌ها می‌شود.</p>
    </div>
  );
}

function GatewayCard({ id }: { id: string }) {
  const res = useApp((s) => s.res), page = useApp((s) => s.page), set = useApp((s) => s.set);
  const g = gateways[id];
  const inflow = res.input.commodities.reduce((a, c) => a + (res.per[c]?.result.allocations.filter((x) => x.adj.route.gateway === id).reduce((s, x) => s + x.kt, 0) ?? 0), 0);
  const rs = routes.filter((r) => r.gateway === id && res.input.commodities.includes(r.commodity));
  const out = domLinks.filter((l) => l.gateway === id);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">مبدأ ورود {g.t === "PORT" ? "دریایی" : g.t === "RAIL" ? "ریلی" : "جاده‌ای"} ایران</div><h3 className="text-[20px] font-extrabold">{g.fa}</h3></div>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Stat k="ورودی سناریو" v={`${fa(inflow, 1)} هزار تن`} />
        <Stat k="مسیر بین‌المللی" v={fa(rs.length)} />
        <Stat k="مسیر داخلی" v={fa(out.length)} />
      </div>
      {page === "global" && <button className="btn btn-primary mt-3 h-8! text-[12px]!" onClick={() => set({ page: "domestic", selection: { kind: "gateway", id } })}><Routing2 size={14} color="currentColor" />پخش این بار در استان‌ها</button>}
    </>
  );
}

function HubCard({ id }: { id: string }) {
  const res = useApp((s) => s.res), select = useApp((s) => s.select);
  const h = res.dom.hubs.find((x) => x.hub === id);
  const flows = Object.entries(res.dom.flows).map(([lid, kt]) => ({ kt, l: domLinks.find((l) => l.id === lid)! })).filter((x) => x.l?.hub === id && x.kt > 0.01).sort((a, b) => b.kt - a.kt);
  const issue = res.issues.find((i) => i.at?.hub === id);
  const provs = provinces.features.filter((f) => f.properties.hub === id).map((f) => f.properties);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">انبار و مرکز توزیع استانی</div><h3 className="text-[20px] font-extrabold">{hubs[id].fa}</h3></div>
      {h && <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-1.5">
        <Stat k="نیاز" v={`${fa(h.demand, 1)} هزار تن`} />
        <Stat k="دریافت" v={`${fa(h.received, 1)} هزار تن`} />
        <Stat k="کمبود" v={`${fa(h.shortfall, 1)} هزار تن`} tone={h.shortfall > 0.5 ? "bad" : "ok"} />
      </div>}
      {h && h.shortfall > 0.5 && <p className="mt-2 rounded-xl bg-[color-mix(in_oklch,var(--bad)_8%,transparent)] px-3 py-2 text-[12px] leading-6"><b className="text-bad">چرا و چه باید کرد؟ </b>{shortageAdvice(h.pct, h.received)}</p>}
      {issue && <div className="mt-2"><IssueCard issue={issue} compact /></div>}
      {flows.length > 0 && <ul className="mt-3 space-y-1 text-[12px]">{flows.map(({ kt, l }) => <li key={l.id}><button className="flex w-full items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-control-hover" onClick={() => select({ kind: "domlink", id: l.id })}><ModeIcon mode={l.mode === "reefer road" ? "reefer" : l.mode === "road" ? "road" : "rail"} size={14} />{gateways[l.gateway].fa}<span className="text-ink-3">{l.mode === "rail+road" ? "ریل + جاده" : l.mode === "road" ? "جاده" : "یخچالی"}</span><span className="num ms-auto font-semibold">{fa(kt, 1)} هزار تن</span></button></li>)}</ul>}
      {provs.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{provs.map((p) => <button key={p.id} className="chip h-7!" onClick={() => select({ kind: "province", id: p.id })}>استان {p.fa}</button>)}</div>}
    </>
  );
}

function DomLinkCard({ id }: { id: string }) {
  const res = useApp((s) => s.res), plan = useApp((s) => s.plan), setPlan = useApp((s) => s.setPlan);
  const l = domLinks.find((x) => x.id === id);
  if (!l) return null;
  const kt = res.dom.flows[id] ?? 0;
  const closed = plan.dom.closedLinks.includes(id);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">پیوند توزیع داخلی · {l.mode === "rail+road" ? "ریل + جاده" : l.mode === "road" ? "جاده‌ای" : "جاده‌ای یخچالی"}</div><h3 className="text-[18px] font-extrabold">{gateways[l.gateway].fa} ← {hubs[l.hub].fa}</h3></div>
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        <Stat k="جریان سناریو" v={`${fa(kt, 1)} هزار تن`} />
        <Stat k="هزینه" v={`${fa(l.cost, 1)} $/t`} />
        <Stat k="زمان" v={`${fa(l.eta, 1)} روز`} />
        <Stat k="فاصله" v={`${fa(Math.round(l.km))} km`} />
      </div>
      <Hops legs={l.legs.map((g) => ({ from: g.from, to: g.to, mode: g.mode as DMode, km: g.km }))} />
      <label className="mt-3 flex items-center gap-2 text-[12px]"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={closed} onChange={(e) => setPlan({ dom: { ...plan.dom, closedLinks: e.target.checked ? [...plan.dom.closedLinks, id] : plan.dom.closedLinks.filter((x) => x !== id) } })} />این پیوند را در سناریو ببند</label>
    </>
  );
}
