import { ArrowLeft, Danger, InfoCircle, TickCircle, Warning2 } from "iconsax-reactjs";
import { commodityFa, gateways, hubs, months, statusFa } from "../data/model";
import { fa, type Explanation, type ScenarioResult } from "../engine/scenario";
import { useApp } from "../state";
import { ModeIcon } from "./icons";

function Delta({ v, base, unit, better = "down", d = 1 }: { v: number; base: number; unit: string; better?: "down" | "up"; d?: number }) {
  const diff = v - base;
  if (Math.abs(diff) < 10 ** -d / 2) return <span className="text-[10.5px] text-ink-3">مثل برنامه</span>;
  const good = better === "down" ? diff < 0 : diff > 0;
  return <span className="num text-[10.5px] font-semibold" style={{ color: good ? "var(--ok)" : "var(--bad)" }}>{diff > 0 ? "+" : "−"}{fa(Math.abs(diff), d)} {unit}</span>;
}

function Kpi({ label, value, unit, delta }: { label: string; value: string; unit: string; delta?: React.ReactNode }) {
  return (
    <div className="well px-3 py-2.5">
      <div className="text-[11px] text-ink-3">{label}</div>
      <div className="num mt-0.5 text-[18px] font-extrabold leading-6">{value}<span className="ms-1 text-[10.5px] font-medium text-ink-3">{unit}</span></div>
      <div className="h-4">{delta}</div>
    </div>
  );
}

export function ExplanationCard({ e }: { e: Explanation }) {
  const patch = useApp((s) => s.patch);
  const Icon = e.tone === "bad" ? Danger : e.tone === "warn" ? Warning2 : e.tone === "good" ? TickCircle : InfoCircle;
  const color = e.tone === "bad" ? "var(--bad)" : e.tone === "warn" ? "var(--warn)" : e.tone === "good" ? "var(--ok)" : "var(--info)";
  return (
    <div className="well flex gap-2.5 p-3">
      <Icon size={18} color={color} variant="Bold" className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold leading-5">{e.title}</div>
        <p className="mt-0.5 text-[12px] leading-[1.75] text-ink-2">{e.body}</p>
        {e.action && <button className="btn mt-1.5 h-7! border border-line px-2.5! text-[11.5px]! text-brand!" onClick={() => patch(e.action!.patch)}>{e.action.label}<ArrowLeft size={13} color="currentColor" /></button>}
      </div>
    </div>
  );
}

export function RouteRow({ r, kt, max, rank }: { r: ScenarioResult["candidates"][number]; kt: number; max: number; rank?: number }) {
  const set = useApp((s) => s.set);
  const sel = useApp((s) => s.selection);
  const active = sel?.kind === "route" && sel.id === r.route.id;
  const modes = r.route.legs.map((l) => l.mode).filter((m, i, a) => a[i - 1] !== m);
  return (
    <button onClick={() => set({ selection: { kind: "route", id: r.route.id } })} aria-pressed={active}
      className={`group w-full rounded-2xl p-2.5 text-start transition-colors ${active ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-control-hover"}`}>
      <div className="flex items-center gap-2">
        {rank != null && <span className="num grid size-5 shrink-0 place-items-center rounded-full bg-ink text-[10.5px] font-bold text-bg">{fa(rank)}</span>}
        <span className="truncate text-[12.5px] font-semibold">{r.route.loadingFa} ← {gateways[r.route.gateway].fa}</span>
        <span className="ms-auto flex shrink-0 items-center gap-0.5">
          {modes.map((m, i) => <span key={i} className="grid size-5 place-items-center rounded-full text-white" style={{ background: `var(--${m})` }}><ModeIcon mode={m} size={11} variant="Bold" color="#fff" /></span>)}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-control">
          <span className="absolute inset-y-0 start-0 rounded-full" style={{ width: `${(kt / (max || 1)) * 100}%`, background: r.excluded ? "var(--ink-3)" : "var(--brand)" }} />
        </span>
        <span className="num w-16 text-end text-[11.5px] font-semibold">{fa(kt, 1)} kt</span>
      </div>
      <div className="num mt-1.5 flex gap-3 text-[11px] text-ink-3">
        <span>{fa(r.eta, 1)} روز</span><span>{fa(r.landed, 0)} $/t</span>
        <span style={{ color: r.risk > 0.5 ? "var(--bad)" : undefined }}>ریسک {fa(r.risk, 2)}</span>
        <span className="ms-auto">{statusFa[r.route.status]?.tone === "bad" ? <span className="text-bad">{statusFa[r.route.status].fa}</span> : `امتیاز ${fa(r.score, 0)}`}</span>
      </div>
      {r.excluded && <div className="mt-1 text-[11px] text-bad">{r.excluded}</div>}
    </button>
  );
}

export function InsightIsland() {
  const page = useApp((s) => s.page);
  return (
    <aside className="island no-print pointer-events-auto relative flex min-h-0 flex-col rise" aria-label="نتیجه تحلیل">
      {page === "global" ? <GlobalInsight /> : <DomesticInsight />}
    </aside>
  );
}

function GlobalInsight() {
  const { result: r, baseline: b, input, set, compare } = useApp();
  const pct = input.targetKt ? Math.min(1, r.allocatedKt / input.targetKt) : 1;
  const allocated = new Map(r.allocations.map((a) => [a.id, a.kt]));
  const ranked = [...r.candidates].sort((a, b2) => (allocated.get(b2.route.id) ?? 0) - (allocated.get(a.route.id) ?? 0) || b2.score - a.score);
  const max = Math.max(...r.candidates.map((c) => Math.max(c.capKt, allocated.get(c.route.id) ?? 0)), 1);
  const none = r.allocations.length === 0;
  return (
    <>
      <div className="p-4 pb-3">
        <div className="flex items-center gap-3">
          <Ring pct={pct} />
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-extrabold leading-6">{pct >= 0.999 ? "نیاز کامل تأمین می‌شود" : `${fa(r.shortfallKt, 1)} هزار تن کمبود`}</h2>
            <p className="text-[12px] text-ink-3">{commodityFa[input.commodity]} · {months[input.month]} · {fa(r.allocations.length)} مسیر فعال</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Kpi label="بهای تمام‌شده" value={none ? "—" : fa(r.avgLanded, 1)} unit={none ? "" : "$/t"} delta={none ? null : <Delta v={r.avgLanded} base={b.avgLanded} unit="$" />} />
          <Kpi label="زمان تحویل" value={none ? "—" : fa(r.avgEta, 1)} unit={none ? "" : "روز"} delta={none ? null : <Delta v={r.avgEta} base={b.avgEta} unit="روز" />} />
          <Kpi label="ریسک وزنی" value={none ? "—" : fa(r.avgRisk, 2)} unit="" delta={none ? null : <Delta v={r.avgRisk} base={b.avgRisk} unit="" d={2} />} />
        </div>
        <div className="mt-2 flex items-center gap-2 text-[11.5px] text-ink-3">
          <span>هزینه کل <b className="num text-ink">{fa(r.totalCostMusd * (1 + r.fxPct / 100), 1)}</b> میلیون دلار{r.fxPct ? " (با اثر نرخ ارز)" : ""}</span>
          <button className="btn ms-auto h-7! border border-line px-2.5! text-[11.5px]!" aria-pressed={compare} onClick={() => set({ compare: !compare })}>مقایسه کشویی با برنامه</button>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        <div className="space-y-1.5">{r.explanations.map((e, i) => <ExplanationCard key={i} e={e} />)}</div>
        <div>
          <div className="mb-1 flex items-baseline justify-between"><h3 className="text-[13px] font-bold">مسیرهای پیشنهادی</h3><span className="text-[11px] text-ink-3">به ترتیب سهم در سناریو</span></div>
          <div className="-mx-1.5 space-y-0.5">
            {ranked.map((c, i) => <RouteRow key={c.route.id} r={c} kt={allocated.get(c.route.id) ?? 0} max={max} rank={allocated.has(c.route.id) ? i + 1 : undefined} />)}
          </div>
        </div>
      </div>
    </>
  );
}

function Ring({ pct }: { pct: number }) {
  const R = 22, C = 2 * Math.PI * R;
  const color = pct >= 0.999 ? "var(--ok)" : pct > 0.8 ? "var(--warn)" : "var(--bad)";
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0" role="img" aria-label={`${fa(pct * 100)} درصد تأمین`}>
      <circle cx="28" cy="28" r={R} fill="none" stroke="var(--control-hover)" strokeWidth="6" />
      <circle cx="28" cy="28" r={R} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 28 28)" style={{ transition: "stroke-dasharray .6s cubic-bezier(.16,1,.3,1)" }} />
      <text x="28" y="32" textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--ink)">{fa(Math.round(pct * 100))}٪</text>
    </svg>
  );
}

function DomesticInsight() {
  const { domResult: d, set, selection } = useApp();
  const max = Math.max(...d.hubs.map((h) => h.demand), 1);
  return (
    <>
      <div className="p-4 pb-3">
        <h2 className="text-[17px] font-extrabold leading-6">{d.shortfall > 0.5 ? `${fa(d.shortfall, 1)} هزار تن به استان‌ها نمی‌رسد` : "همه استان‌ها تأمین می‌شوند"}</h2>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Kpi label="هزینه توزیع" value={fa(d.avgCost, 1)} unit="$/t" />
          <Kpi label="زمان توزیع" value={fa(d.avgEta, 1)} unit="روز" />
          <Kpi label="مبادی فعال" value={fa(d.gatewayUse.length)} unit="" />
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        <div className="space-y-1.5">{d.notes.map((e, i) => <ExplanationCard key={i} e={e} />)}</div>
        <h3 className="text-[13px] font-bold">نیاز و دریافت استان‌ها</h3>
        <div className="-mx-1.5 space-y-0.5">
          {d.hubs.map((h) => {
            const act = selection?.kind === "hub" && selection.id === h.hub;
            return (
              <button key={h.hub} aria-pressed={act} onClick={() => set({ selection: { kind: "hub", id: h.hub } })} className={`w-full rounded-2xl p-2.5 text-start ${act ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-control-hover"}`}>
                <div className="flex items-center text-[12.5px]"><span className="font-semibold">{hubs[h.hub].fa}</span><span className="num ms-auto text-[11.5px]" style={{ color: h.shortfall > 0.5 ? "var(--bad)" : "var(--ink-3)" }}>{fa(h.received, 1)} از {fa(h.demand, 1)} kt</span></div>
                <span className="relative mt-1.5 block h-1.5 overflow-hidden rounded-full bg-control">
                  <span className="absolute inset-y-0 start-0 rounded-full bg-line-strong" style={{ width: `${(h.demand / max) * 100}%` }} />
                  <span className="absolute inset-y-0 start-0 rounded-full" style={{ width: `${(Math.min(h.received, h.demand) / max) * 100}%`, background: h.shortfall > 0.5 ? "var(--warn)" : "var(--brand)" }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
