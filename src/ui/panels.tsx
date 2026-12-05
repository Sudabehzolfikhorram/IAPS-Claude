import { useMemo, useState } from "react";
import { Add, ArrowDown2, Clock, CloseCircle, DollarCircle, Global, I3DRotate, Location, Lock, Map as MapIcon, Refresh, Save2, Setting4, ShieldTick, Star1, Trash, Unlock, Box, Eye } from "iconsax-reactjs";
import { commodityFa, DMODES_ALL, gateways, hubs, modeFa, monthlyNeed, networkCountries, routes, type DMode } from "../data/model";
import { SAMPLE_FLOWS } from "../data/samples";
import { periodLabel, periodWeights } from "../engine/calendar";
import { FEEDS, NEWS } from "../engine/news";
import { EDITABLE_FIELDS, LOCKED_FIELDS, type Totals } from "../engine/plan";
import { fa, wdot } from "../engine/scenario";
import { planOf, useApp, type Basemap, type ColorBy, type Projection } from "../state";
import { commColor } from "../map/colors";
import { Accordion, IssueCard, PanelHead, Section, Slider } from "./common";
import { ModeIcon } from "./icons";

// ── Issues and the decision ─────────────────────────────────────────────────────────────────
function score(t: Totals) { return t.coverage * 1000 - t.avgLanded * 0.5 - t.avgRisk * 100 - t.avgEta; }

function Decision() {
  const res = useApp((s) => s.res), saved = useApp((s) => s.saved), mainId = useApp((s) => s.mainId), setMain = useApp((s) => s.setMain), save = useApp((s) => s.saveScenario), plan = useApp((s) => s.plan);
  const rows: { id: string; name: string; t: Totals; cur?: boolean }[] = [
    { id: "cur", name: "سناریوی فعلی", t: res.totals, cur: true },
    { id: "plan", name: "برنامه‌ی IAPS", t: res.baseTotals },
    ...saved.filter((s) => JSON.stringify(s.plan.commodities) === JSON.stringify(plan.commodities)).slice(0, 4).map((s) => ({ id: s.id, name: s.name, t: s.totals })),
  ];
  const best = rows.reduce((a, b) => (score(b.t) > score(a.t) ? b : a));
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex items-baseline justify-between"><h3 className="text-[13px] font-bold">کدام سناریو بهتر است؟</h3><span className="text-[10.5px] text-ink-3">پوشش، سپس بها، ریسک و زمان</span></div>
      <table className="num mt-2 w-full text-[11.5px]">
        <thead className="text-ink-3"><tr><th className="pb-1 text-start font-medium">سناریو</th><th className="font-medium">تأمین</th><th className="font-medium">$/t</th><th className="font-medium">روز</th><th className="font-medium">ریسک</th><th /></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.id === best.id ? "font-bold" : ""} style={r.id === best.id ? { background: "color-mix(in oklch, var(--ok) 10%, transparent)" } : undefined}>
              <td className="max-w-[110px] truncate py-1 ps-1">{r.id === mainId && <Star1 size={12} color="var(--warn)" variant="Bold" className="me-1 inline" />}{r.name}</td>
              <td className="text-center" style={{ color: r.t.coverage < 0.999 ? "var(--bad)" : undefined }}>{fa(r.t.coverage * 100)}٪</td>
              <td className="text-center">{fa(r.t.avgLanded, 0)}</td>
              <td className="text-center">{fa(r.t.avgEta, 1)}</td>
              <td className="text-center">{fa(r.t.avgRisk, 2)}</td>
              <td className="text-end">{r.id === best.id && <span className="rounded-full bg-[var(--ok)] px-1.5 text-[10px] text-white">بهتر</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {best.cur && <button className="btn btn-primary h-8! text-[12px]!" onClick={() => { save(`سناریوی ${new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}`); setMain(useApp.getState().saved[0].id); }}><Star1 size={14} color="currentColor" variant="Bold" />ذخیره و انتخاب به‌عنوان اصلی</button>}
        {!best.cur && best.id !== "plan" && best.id !== mainId && <button className="btn btn-primary h-8! text-[12px]!" onClick={() => setMain(best.id)}><Star1 size={14} color="currentColor" variant="Bold" />«{best.name}» اصلی شود</button>}
        {best.id === "plan" && <p className="text-[11.5px] text-ink-2">برنامه‌ی ثبت‌شده هنوز بهتر از تغییرات شماست.</p>}
      </div>
    </div>
  );
}

export function IssuesPanel() {
  const res = useApp((s) => s.res), page = useApp((s) => s.page);
  const [scope, setScope] = useState<"global" | "domestic">(page);
  const list = res.issues.filter((i) => i.scope === scope);
  const nG = res.issues.filter((i) => i.scope === "global" && (i.tone === "bad" || i.tone === "warn")).length;
  const nD = res.issues.filter((i) => i.scope === "domestic" && (i.tone === "bad" || i.tone === "warn")).length;
  return (
    <>
      <PanelHead title="اختلال‌ها و راهکارها" sub="هر مشکل با راهکارهایی که موتور آزموده است؛ «اعمال» نتیجه را همان لحظه حساب می‌کند." />
      <div className="flex-1 space-y-3 overflow-y-auto p-4 pt-3">
        <Decision />
        <div className="flex gap-1 rounded-full bg-control p-0.5" role="tablist">
          <button role="tab" aria-selected={scope === "global"} className="btn flex-1 justify-center" onClick={() => setScope("global")}>کریدور جهانی {nG ? `(${fa(nG)})` : ""}</button>
          <button role="tab" aria-selected={scope === "domestic"} className="btn flex-1 justify-center" onClick={() => setScope("domestic")}>توزیع داخلی {nD ? `(${fa(nD)})` : ""}</button>
        </div>
        {list.length === 0 && <p className="py-6 text-center text-[12.5px] text-ink-3">در این بخش مشکلی نیست.</p>}
        <div className="space-y-2">{list.map((i) => <IssueCard key={i.id} issue={i} />)}</div>
      </div>
    </>
  );
}

/** Where the plan falls short: per commodity, then province by province. Clicking a province shows it on the map. */
function Shortages() {
  const res = useApp((s) => s.res), select = useApp((s) => s.select), set = useApp((s) => s.set);
  const cs = res.input.commodities;
  const hubsShort = [...res.dom.hubs].filter((h) => h.shortfall > 0.05).sort((a, b) => b.shortfall - a.shortfall);
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex items-baseline justify-between"><h3 className="text-[13px] font-bold">کمبودها</h3><span className="text-[10.5px] text-ink-3">هزار تن در این دوره</span></div>
      <div className="mt-2 space-y-2">
        {cs.map((c) => {
          const r = res.per[c]?.result;
          if (!r) return null;
          const need = r.allocatedKt + r.shortfallKt, pct = need ? r.allocatedKt / need : 1;
          return (
            <div key={c} className="text-[12px]">
              <div className="flex items-center justify-between"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: commColor(cs, c) }} />{commodityFa[c]}</span>
                <span className="num" style={{ color: r.shortfallKt > 0.05 ? "var(--bad)" : "var(--ok)" }}>{r.shortfallKt > 0.05 ? `${fa(r.shortfallKt, 1)} کمبود` : "کامل"}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-control"><div className="h-full rounded-full" style={{ width: `${Math.min(100, pct * 100)}%`, background: pct >= 0.999 ? "var(--ok)" : pct > 0.8 ? "var(--warn)" : "var(--bad)" }} /></div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 text-[11.5px] font-semibold text-ink-2">استان‌های با کمبود</div>
      {hubsShort.length === 0 ? <p className="mt-1 text-[11.5px] text-ink-3">همه‌ی استان‌ها تأمین می‌شوند.</p> : (
        <div className="mt-1 space-y-0.5">{hubsShort.slice(0, 8).map((h) => (
          <button key={h.hub} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-start text-[12px] hover:bg-control-hover" onClick={() => { set({ page: "domestic" }); select({ kind: "hub", id: h.hub }); }}>
            <span className="flex-1 truncate">{hubs[h.hub]?.fa ?? h.hub}</span>
            <span className="num text-ink-3">{fa(h.pct * 100)}٪</span>
            <span className="num w-16 text-end font-bold" style={{ color: "var(--bad)" }}>−{fa(h.shortfall, 1)}</span>
          </button>))}</div>
      )}
    </div>
  );
}

/** One place for editing, reviewing and the shortages: change an assumption on the left, see the result on the right at once. */
export function ScenarioWorkspace() {
  const res = useApp((s) => s.res), page = useApp((s) => s.page), panel = useApp((s) => s.panel);
  const issuesFirst = panel === "issues";
  const [scope, setScope] = useState<"global" | "domestic">(page);
  const list = res.issues.filter((i) => i.scope === scope);
  const nG = res.issues.filter((i) => i.scope === "global" && (i.tone === "bad" || i.tone === "warn")).length;
  const nD = res.issues.filter((i) => i.scope === "domestic" && (i.tone === "bad" || i.tone === "warn")).length;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-2 max-lg:grid-cols-1 max-lg:overflow-y-auto">
      <div className="flex min-h-0 flex-col border-e border-line"><ScenarioPanel /></div>
      <div className="flex min-h-0 flex-col">
        <PanelHead title={issuesFirst ? "اختلال‌ها و راهکارها" : "بررسی نتیجه"} sub={issuesFirst ? "هر اختلال: کجاست، چقدر بار را می‌گیرد و کدام جایگزین آن را جبران می‌کند." : "هر تغییر سمت راست همین‌جا دوباره حساب می‌شود."} />
        <div className="flex-1 space-y-3 overflow-y-auto p-4 pt-3">
          {!issuesFirst && <><Decision /><Shortages /></>}
          <div className="flex gap-1 rounded-full bg-control p-0.5" role="tablist">
            <button role="tab" aria-selected={scope === "global"} className="btn flex-1 justify-center" onClick={() => setScope("global")}>اختلال کریدور {nG ? `(${fa(nG)})` : ""}</button>
            <button role="tab" aria-selected={scope === "domestic"} className="btn flex-1 justify-center" onClick={() => setScope("domestic")}>اختلال داخلی {nD ? `(${fa(nD)})` : ""}</button>
          </div>
          {list.length === 0 && <p className="py-4 text-center text-[12.5px] text-ink-3">در این بخش مشکلی نیست.</p>}
          <div className="space-y-2">{list.map((i) => <IssueCard key={i.id} issue={i} />)}</div>
          {issuesFirst && <><Decision /><Shortages /></>}
        </div>
      </div>
    </div>
  );
}

// ── Scenario editor ───────────────────────────────────────────────────────────────────────
function Limit({ label, value, onChange, unit, presets, step = 1 }: { label: string; value: number | null; onChange: (v: number | null) => void; unit: string; presets: number[]; step?: number }) {
  const on = value != null;
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[12.5px] font-medium">
          <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={on} onChange={(e) => onChange(e.target.checked ? presets[1] ?? presets[0] : null)} />{label}
        </label>
        {on && <span className="flex items-center gap-1"><input type="number" className="field num h-8! w-20 text-center" value={value!} step={step} min={0} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} aria-label={label} /><span className="text-[11px] text-ink-3">{unit}</span></span>}
      </div>
      {on && <div className="mt-2 flex flex-wrap gap-1">{presets.map((p) => <button key={p} className="chip h-7!" aria-pressed={value === p} onClick={() => onChange(p)}>{fa(p, 2)}</button>)}</div>}
    </div>
  );
}
const Editable = () => <span className="lock lock-off"><Unlock size={11} color="currentColor" />قابل ویرایش</span>;

export function ScenarioPanel() {
  const plan = useApp((s) => s.plan), setPlan = useApp((s) => s.setPlan), page = useApp((s) => s.page), res = useApp((s) => s.res);
  const save = useApp((s) => s.saveScenario);
  const [name, setName] = useState("");
  const w = periodWeights(plan.period);
  const gws = [...new Set(routes.filter((r) => plan.commodities.includes(r.commodity)).map((r) => r.gateway))];
  const W = plan.weights;
  const dom = plan.dom;
  const domGw = [...new Set(plan.commodities.flatMap((c) => res.per[c]?.dom.gatewayUse.map((g) => g.gateway) ?? []))];
  return (
    <>
      <PanelHead title="ویرایش سناریو" sub={<>{periodLabel(plan.period)} · با بستن پنل، جمع‌بندی تغییرات و مقایسه‌ی قبل و بعد نمایش داده می‌شود.</>} />
      <div className="flex-1 space-y-4 overflow-y-auto p-4 pt-3">
        <Accordion first="هدف تأمین">
        <Section title="هدف تأمین" icon={<Location size={16} color="currentColor" variant="Bold" />} badge={<Editable />}>
          {plan.commodities.map((c) => {
            const need = wdot(w, monthlyNeed[c]);
            const v = plan.targets[c] ?? need;
            return <Slider key={c} label={<span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: commColor(plan.commodities, c) }} />{commodityFa[c]} <span className="text-ink-3">(برنامه {fa(need, 0)})</span></span>} unit="هزار تن" min={0} max={Math.max(10, Math.round(need * 2))} step={1} value={Math.round(v)} onChange={(x) => setPlan({ targets: { ...plan.targets, [c]: x } })} />;
          })}
        </Section>
        <Section title="محدودیت‌ها" icon={<Clock size={16} color="currentColor" variant="Bold" />} badge={<Editable />}>
          <Limit label="حداکثر زمان تحویل" unit="روز" value={plan.maxDays} onChange={(v) => setPlan({ maxDays: v })} presets={[3, 15, 18, 20, 25]} />
          <Limit label="سقف بهای تمام‌شده" unit="$/t" value={plan.maxLanded} onChange={(v) => setPlan({ maxLanded: v })} presets={[320, 350, 400, 600]} step={5} />
          <Limit label="سقف ریسک" unit="از ۱" value={plan.maxRisk} onChange={(v) => setPlan({ maxRisk: v })} presets={[0.35, 0.45, 0.55]} step={0.01} />
        </Section>
        {plan.commodities.length > 1 && (
          <Section title="ارسال تجمیعی" icon={<Box size={16} color="currentColor" variant="Bold" />} badge={<Editable />} hint={res.consolidations.length ? `${fa(res.consolidations.length)} کریدور مشترک` : "کریدور مشترکی نیست"}>
            <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={plan.consolidate} onChange={(e) => setPlan({ consolidate: e.target.checked })} />کالاهایی که از یک بندر به یک مبدأ می‌روند، با هم رزرو شوند</label>
            {plan.consolidate && <>
              <Slider label="کاهش کرایه با بار مشترک" unit="٪" min={0} max={20} step={1} value={Math.round(plan.consolidation.saving * 100)} onChange={(v) => setPlan({ consolidation: { ...plan.consolidation, saving: v / 100 } })} />
              <Slider label="کاهش زمان (یک نوبت بارگیری)" unit="روز" min={0} max={4} step={0.5} value={plan.consolidation.days} d={1} onChange={(v) => setPlan({ consolidation: { ...plan.consolidation, days: v } })} />
            </>}
          </Section>
        )}
        <Section title="پیشنهاد شما: مبدأ ورود" icon={<ShieldTick size={16} color="currentColor" variant="Bold" />} badge={<Editable />}>
          <div className="flex flex-wrap gap-1.5">
            {gws.map((g) => {
              const req = plan.requiredGateways.includes(g), ex = plan.excludedGateways.includes(g);
              return (
                <button key={g} className="chip" aria-pressed={req} style={ex ? { textDecoration: "line-through", opacity: 0.55 } : undefined} title="کلیک: اجبار · دوباره: حذف · بار سوم: آزاد"
                  onClick={() => {
                    if (!req && !ex) setPlan({ requiredGateways: [...plan.requiredGateways, g] });
                    else if (req) setPlan({ requiredGateways: plan.requiredGateways.filter((x) => x !== g), excludedGateways: [...plan.excludedGateways, g] });
                    else setPlan({ excludedGateways: plan.excludedGateways.filter((x) => x !== g) });
                  }}>{gateways[g].fa}{ex && <CloseCircle size={13} color="currentColor" />}</button>
              );
            })}
          </div>
          <p className="text-[11px] leading-5 text-ink-3">یک بار: «حتماً از این مبدأ». دوباره: کنار گذاشتن. بار سوم: آزاد.</p>
        </Section>
        <Section title="وزن تصمیم" icon={<DollarCircle size={16} color="currentColor" variant="Bold" />} badge={<Editable />} open={false}>
          {([["cost", "هزینه"], ["risk", "ریسک"], ["time", "زمان"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-3 text-[12.5px]">
              <span className="w-12">{l}</span>
              <input type="range" min={0} max={1} step={0.05} value={W[k]} onChange={(e) => setPlan({ weights: { ...W, [k]: Number(e.target.value) } })} className="flex-1" />
              <span className="num w-10 text-end text-ink-3">{fa(Math.round((W[k] / (W.cost + W.risk + W.time || 1)) * 100))}٪</span>
            </label>
          ))}
          <div className="flex gap-1">
            <button className="chip h-7!" onClick={() => setPlan({ weights: { cost: 1, risk: 0.1, time: 0.1 } })}>ارزان‌ترین</button>
            <button className="chip h-7!" onClick={() => setPlan({ weights: { cost: 0.1, risk: 1, time: 0.1 } })}>امن‌ترین</button>
            <button className="chip h-7!" onClick={() => setPlan({ weights: { cost: 0.1, risk: 0.1, time: 1 } })}>سریع‌ترین</button>
          </div>
        </Section>
        <Section title="فرض ظرفیت مسیرها" icon={<Setting4 size={16} color="currentColor" variant="Bold" />} badge={<Editable />} open={false}>
          <Slider label="ظرفیت هر مسیر: بیشترین حجم ماهانه‌ی برنامه به‌اضافه‌ی" unit="٪" min={0} max={60} step={5} value={Math.round((plan.headroom - 1) * 100)} onChange={(v) => setPlan({ headroom: 1 + v / 100 })} />
          <p className="text-[11px] leading-5 text-ink-3">IAPS ظرفیت مسیرهای بین‌المللی را ندارد؛ این عدد فرض شماست. ظرفیت هر مسیر را جداگانه از کارت مسیر (کلیک روی خط) عوض کنید.</p>
        </Section>
        <Section title="توزیع داخلی" icon={<MapIcon size={16} color="currentColor" variant="Bold" />} badge={<Editable />} open={page === "domestic"}>
          <div className="flex gap-1">
            <button className="chip" aria-pressed={dom.objective === "cost"} onClick={() => setPlan({ dom: { ...dom, objective: "cost" } })}>کمترین هزینه</button>
            <button className="chip" aria-pressed={dom.objective === "time"} onClick={() => setPlan({ dom: { ...dom, objective: "time" } })}>کمترین زمان</button>
          </div>
          <div className="text-[11.5px] font-semibold text-ink-2">ظرفیت مبادی ورود (٪ از برنامه)</div>
          {domGw.map((g) => {
            const v = dom.gatewayCapPct[g] ?? 100, closed = dom.closedGateways.includes(g);
            return (
              <div key={g} className="flex items-center gap-2 text-[12px]">
                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={!closed} onChange={(e) => setPlan({ dom: { ...dom, closedGateways: e.target.checked ? dom.closedGateways.filter((x) => x !== g) : [...dom.closedGateways, g] } })} aria-label={`باز بودن ${gateways[g].fa}`} />
                <span className="w-24 truncate">{gateways[g].fa}</span>
                <input type="range" min={0} max={150} step={5} value={v} disabled={closed} onChange={(e) => setPlan({ dom: { ...dom, gatewayCapPct: { ...dom.gatewayCapPct, [g]: Number(e.target.value) } } })} className="flex-1" />
                <span className="num w-9 text-end">{fa(v)}٪</span>
              </div>
            );
          })}
          <details className="text-[12px]"><summary className="cursor-pointer font-semibold text-ink-2">نیاز استان‌ها (٪ از برنامه)</summary>
            <div className="mt-2 space-y-1.5">{Object.keys(hubs).map((h) => { const v = dom.hubDemandPct[h] ?? 100; return (
              <label key={h} className="flex items-center gap-2"><span className="w-28 truncate">{hubs[h].fa}</span><input type="range" min={50} max={200} step={5} value={v} onChange={(e) => setPlan({ dom: { ...dom, hubDemandPct: { ...dom.hubDemandPct, [h]: Number(e.target.value) } } })} className="flex-1" /><span className="num w-10 text-end">{fa(v)}٪</span></label>); })}</div>
          </details>
        </Section>
        <Section title="چه چیزی قفل است؟" icon={<Lock size={16} color="currentColor" variant="Bold" />} open={false}>
          <div className="grid grid-cols-2 gap-2 text-[11.5px]">
            <div><div className="lock lock-on mb-1.5"><Lock size={11} color="currentColor" />داده‌ی IAPS</div><ul className="space-y-1 text-ink-2">{LOCKED_FIELDS.map((f) => <li key={f}>{f}</li>)}</ul></div>
            <div><div className="lock lock-off mb-1.5"><Unlock size={11} color="currentColor" />فرض‌های شما</div><ul className="space-y-1 text-ink-2">{EDITABLE_FIELDS.map((f) => <li key={f}>{f}</li>)}</ul></div>
          </div>
        </Section>
        </Accordion>
      </div>
      <div className="flex items-center gap-1.5 border-t border-line p-3">
        <input className="field h-9! flex-1" placeholder="نام سناریو، مثلاً «جو و ذرت با تجمیع»" value={name} onChange={(e) => setName(e.target.value)} aria-label="نام سناریو" />
        <button className="btn btn-primary h-9!" onClick={() => { save(name.trim() || `سناریوی ${new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}`); setName(""); }}><Save2 size={15} color="currentColor" />ذخیره</button>
        <button className="icon-btn" title="بازگشت به برنامه" aria-label="بازگشت به برنامه" onClick={() => setPlan({ ...planOf(plan), newsLevel: plan.newsLevel, countryEvents: plan.countryEvents, consolidate: true })}><Refresh size={17} color="currentColor" /></button>
      </div>
    </>
  );
}

// ── Routes ────────────────────────────────────────────────────────────────────────────────
function RouteLine({ id, kt, rank, light }: { id: string; kt: number; rank?: number; light?: boolean }) {
  const select = useApp((s) => s.select), sel = useApp((s) => s.selection), res = useApp((s) => s.res);
  const r = routes.find((x) => x.id === id)!;
  const cand = res.per[r.commodity]?.result.candidates.find((x) => x.route.id === id);
  const modes = r.legs.map((l) => (l.transit ? "transit" : l.mode) as DMode).filter((m, i, a) => a[i - 1] !== m);
  const active = sel?.kind === "route" && sel.id === id;
  return (
    <button onClick={() => select({ kind: "route", id })} aria-pressed={active} className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[12px] ${active ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-control-hover"} ${light ? "opacity-60" : ""}`}>
      <span className="num grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold" style={{ background: rank ? "var(--ink)" : "var(--control)", color: rank ? "var(--bg)" : "var(--ink-3)" }}>{rank ? fa(rank) : "–"}</span>
      <span className="min-w-0 flex-1 truncate font-semibold">{r.loadingFa} ← {gateways[r.gateway].fa}</span>
      <span className="flex shrink-0 gap-0.5">{modes.map((m, i) => <span key={i} className="grid size-[18px] place-items-center rounded-full" style={{ background: `var(--${m})` }}><ModeIcon mode={m} size={10} variant="Bold" color="#fff" /></span>)}</span>
      <span className="num w-12 shrink-0 text-end font-bold">{kt > 0 ? fa(kt, 1) : "—"}</span>
      <span className="num w-12 shrink-0 text-end text-ink-3">{cand ? `${fa(cand.eta, 0)} روز` : ""}</span>
      <span className="size-2 shrink-0 rounded-full" title={cand ? `ریسک ${fa(cand.risk, 2)}` : ""} style={{ background: !cand ? "var(--ink-3)" : cand.risk >= 0.5 ? "var(--bad)" : cand.risk >= 0.42 ? "var(--warn)" : "var(--ok)" }} />
    </button>
  );
}

export function RoutesPanel() {
  const res = useApp((s) => s.res), page = useApp((s) => s.page), focusC = useApp((s) => s.focusC), set = useApp((s) => s.set), select = useApp((s) => s.select), sel = useApp((s) => s.selection);
  const [showIdle, setShowIdle] = useState<Record<string, boolean>>({});
  const cs = res.input.commodities;
  if (page === "domestic") {
    const max = Math.max(...res.dom.hubs.map((h) => h.demand), 1);
    return (
      <>
        <PanelHead title="نیاز و دریافت استان‌ها" sub="برای دیدن شهرها، انبارها و دلیل کمبود روی استان کلیک کنید." />
        <div className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {res.dom.hubs.map((h) => {
            const act = sel?.kind === "hub" && sel.id === h.hub;
            return (
              <button key={h.hub} aria-pressed={act} onClick={() => select({ kind: "hub", id: h.hub })} className={`w-full rounded-xl p-2 text-start ${act ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-control-hover"}`}>
                <div className="flex items-center text-[12.5px]"><span className="font-semibold">{hubs[h.hub].fa}</span><span className="num ms-auto text-[11.5px]" style={{ color: h.shortfall > 0.5 ? "var(--bad)" : "var(--ink-3)" }}>{fa(h.received, 1)} از {fa(h.demand, 1)} هزار تن</span></div>
                <span className="relative mt-1.5 block h-1.5 overflow-hidden rounded-full bg-control">
                  <span className="absolute inset-y-0 start-0 rounded-full bg-line-strong" style={{ width: `${(h.demand / max) * 100}%` }} />
                  <span className="absolute inset-y-0 start-0 rounded-full" style={{ width: `${(Math.min(h.received, h.demand) / max) * 100}%`, background: h.pct < 0.8 ? "var(--bad)" : h.pct < 0.98 ? "var(--warn)" : "var(--ok)" }} />
                </span>
              </button>
            );
          })}
        </div>
      </>
    );
  }
  return (
    <>
      <PanelHead title="مسیرها و جریان‌ها" sub="عدد پررنگ: سهم سناریو به هزار تن · نقطه‌ی رنگی: ریسک. مسیرهای بی‌سهم جمع شده‌اند." />
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {cs.map((c) => {
          const per = res.per[c];
          if (!per) return null;
          const alloc = new Map(per.result.allocations.map((a) => [a.id, a.kt]));
          const used = [...alloc.entries()].sort((a, b) => b[1] - a[1]);
          const idle = per.result.candidates.filter((x) => !alloc.has(x.route.id));
          const cov = per.result.input.targetKt ? per.result.allocatedKt / per.result.input.targetKt : 1;
          return (
            <section key={c} className="rounded-2xl border border-line p-2" style={focusC && focusC !== c ? { opacity: 0.55 } : undefined}>
              <div className="flex items-center gap-2 px-1 pb-1">
                <span className="size-2.5 rounded-full" style={{ background: commColor(cs, c) }} />
                <h3 className="text-[13px] font-bold">{commodityFa[c]}</h3>
                <span className="num text-[11px]" style={{ color: cov < 0.999 ? "var(--bad)" : "var(--ok)" }}>{fa(Math.min(1, cov) * 100)}٪ تأمین</span>
                {cs.length > 1 && <button className="chip ms-auto h-6! px-2! text-[11px]!" aria-pressed={focusC === c} onClick={() => set({ focusC: focusC === c ? null : c })}><Eye size={12} color="currentColor" />{focusC === c ? "همه" : "فقط این"}</button>}
              </div>
              {used.map(([id, kt], i) => <RouteLine key={id} id={id} kt={kt} rank={i + 1} />)}
              {idle.length > 0 && <button className="mt-0.5 flex w-full items-center gap-1 px-2 py-1 text-[11.5px] text-ink-3" onClick={() => setShowIdle({ ...showIdle, [c]: !showIdle[c] })}><ArrowDown2 size={12} color="currentColor" className={showIdle[c] ? "rotate-180" : ""} />{fa(idle.length)} مسیر بدون سهم</button>}
              {showIdle[c] && idle.map((x) => <RouteLine key={x.route.id} id={x.route.id} kt={0} light />)}
            </section>
          );
        })}
        <section className="rounded-2xl border border-dashed border-line-strong p-2">
          <div className="flex items-center gap-2 px-1 pb-1"><Global size={15} color="currentColor" /><h3 className="text-[13px] font-bold">جریان‌های نمونه‌ی جهانی</h3><span className="text-[10.5px] text-ink-3">خارج از داده‌ی IAPS</span></div>
          {SAMPLE_FLOWS.map((s) => {
            const act = sel?.kind === "sample" && sel.id === s.id;
            const ms = [...new Set(s.legs.map((l) => l.mode))];
            return (
              <button key={s.id} aria-pressed={act} onClick={() => select({ kind: "sample", id: s.id })} className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[12px] ${act ? "bg-brand-soft ring-1 ring-brand" : "hover:bg-control-hover"}`}>
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                <span className="flex gap-0.5">{ms.map((m) => <span key={m} className="grid size-[18px] place-items-center rounded-full" style={{ background: `var(--${m})` }}><ModeIcon mode={m} size={10} variant="Bold" color="#fff" /></span>)}</span>
              </button>
            );
          })}
        </section>
      </div>
    </>
  );
}

// ── Events ────────────────────────────────────────────────────────────────────────────────
const TOPIC: Record<string, string> = { fx: "ارز", fuel: "سوخت", conflict: "امنیت", weather: "آب‌وهوا", transit: "ترانزیت", insurance: "بیمه" };

export function EventsPanel() {
  const plan = useApp((s) => s.plan), setPlan = useApp((s) => s.setPlan);
  const [iso, setIso] = useState("AZE");
  const [sev, setSev] = useState(0.6);
  const countries = useMemo(() => Object.entries(networkCountries).filter(([k]) => k !== "IRN"), []);
  const lv = plan.newsLevel;
  const setLv = (id: string, v: number) => setPlan({ newsLevel: { ...lv, [id]: v } });
  return (
    <>
      <PanelHead title="رویدادها و اخبار" sub="همه‌ی رویدادها پیش‌فرض در تحلیل هستند. شدت هر کدام را از صفر تا دو برابر تنظیم کنید." />
      <div className="flex-1 space-y-4 overflow-y-auto p-4 pt-3">
        <ul className="space-y-1.5">
          {NEWS.map((n) => {
            const v = lv[n.id] ?? 0, on = v > 0;
            return (
              <li key={n.id} className={`rounded-2xl p-2.5 ${on ? "bg-brand-soft" : "bg-control"}`}>
                <label className="flex cursor-pointer gap-2.5">
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--brand)]" checked={on} onChange={() => setLv(n.id, on ? 0 : 1)} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-ink-3"><span className="rounded-full bg-[var(--glass-strong)] px-1.5 py-px font-bold text-ink-2">{TOPIC[n.topic]}</span>{n.where} · {n.when}</span>
                    <span className="mt-0.5 block text-[13px] font-bold leading-5">{n.title}</span>
                    <span className="mt-0.5 block text-[11.5px] leading-5 text-ink-2">{n.impact}</span>
                  </span>
                </label>
                {on && <div className="mt-1.5 ps-6"><Slider label="شدت اثر" unit="٪" min={10} max={200} step={10} value={Math.round(v * 100)} onChange={(x) => setLv(n.id, x / 100)} /></div>}
              </li>
            );
          })}
        </ul>
        <Section title="اگر در یک کشور اختلال شود؟" icon={<Global size={16} color="currentColor" variant="Bold" />}>
          <div className="flex items-center gap-1.5">
            <select className="field h-9! flex-1" value={iso} onChange={(e) => setIso(e.target.value)} aria-label="کشور">
              {countries.map(([k, c]) => <option key={k} value={k}>{c.fa}</option>)}
            </select>
            <button className="btn btn-primary h-9!" onClick={() => setPlan({ countryEvents: [...plan.countryEvents.filter((e) => e.iso !== iso), { iso, severity: sev }] })}><Add size={15} color="currentColor" />بیفزا</button>
          </div>
          <Slider label="شدت اختلال" unit="٪" min={10} max={100} step={10} value={Math.round(sev * 100)} onChange={(x) => setSev(x / 100)} />
          {plan.countryEvents.map((e) => (
            <div key={e.iso} className="rounded-xl bg-[color-mix(in_oklch,var(--bad)_8%,transparent)] p-2.5">
              <div className="flex items-center gap-2 text-[12.5px] font-bold"><span className="size-2 rounded-full bg-[var(--bad)]" />اختلال در {networkCountries[e.iso]?.fa}
                <button className="icon-btn ms-auto size-7!" aria-label="حذف" onClick={() => setPlan({ countryEvents: plan.countryEvents.filter((x) => x.iso !== e.iso) })}><Trash size={14} color="currentColor" /></button></div>
              <Slider label="شدت" unit="٪" min={10} max={100} step={10} value={Math.round(e.severity * 100)} onChange={(x) => setPlan({ countryEvents: plan.countryEvents.map((y) => (y.iso === e.iso ? { ...y, severity: x / 100 } : y)) })} />
            </div>
          ))}
          <p className="text-[11px] leading-5 text-ink-3">مسیرهایی که از این کشور می‌گذرند کندتر، کم‌ظرفیت‌تر و پرریسک‌تر می‌شوند و موتور بار را جابه‌جا می‌کند.</p>
        </Section>
        <Section title="منابع خبر" open={false}>
          <div className="flex flex-wrap gap-1.5">{FEEDS.map((f) => <span key={f} className="chip">{f}</span>)}</div>
          <p className="text-[11px] leading-5 text-ink-3">این رویدادها نمونه‌اند. در نسخه‌ی عملیاتی، خبر از این منابع خوانده و با تأیید کارشناس به رویداد تبدیل می‌شود.</p>
        </Section>
      </div>
    </>
  );
}

// ── View and layers ───────────────────────────────────────────────────────────────────────
function Toggle({ on, onChange, children, hint }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-[12.5px] hover:bg-control-hover">
      <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex-1">{children}</span>{hint && <span className="text-[10.5px] text-ink-3">{hint}</span>}
    </label>
  );
}

export function LayersPanel() {
  const s = useApp();
  const L = s.layers;
  const setL = (k: keyof typeof L, v: boolean) => s.set({ layers: { ...L, [k]: v } });
  const proj: [Projection, string, React.ReactNode][] = [["earth", "کره‌ی سه‌بعدی", <Global size={16} color="currentColor" />], ["flat", "نقشه‌ی دوبعدی", <MapIcon size={16} color="currentColor" />]];
  const bases: [Basemap, string, string][] = [["oceanix", "برجسته‌ی ساده", "پیش‌فرض"], ["command", "فرماندهی", "تیره"], ["relief", "ناهمواری", "رنگی"], ["map", "نقشه", "CARTO"], ["bluemarble", "ماهواره", "NASA"], ["night", "شب زمین", "NASA"], ["modis", "تصویر دیروز", "MODIS"]];
  const colors: [ColorBy, string][] = [["mode", "نوع حمل"], ["commodity", "کالا"], ["risk", "ریسک"], ["scenario", "سهم سناریو"]];
  return (
    <>
      <PanelHead title="نما و لایه‌ها" />
      <div className="flex-1 space-y-4 overflow-y-auto p-4 pt-3">
        <div className="grid grid-cols-2 gap-1">{proj.map(([k, l, i]) => <button key={k} className="chip h-9! justify-center" aria-pressed={s.projection === k} onClick={() => s.set({ projection: k })}>{i}{l}</button>)}</div>
        <div>
          <div className="mb-1 text-[11.5px] font-bold text-ink-3">نقشه‌ی پایه</div>
          <div className="grid grid-cols-2 gap-1">{bases.map(([k, l, h]) => <button key={k} className="chip h-9! justify-between" aria-pressed={s.basemap === k} onClick={() => s.set({ basemap: k })}>{l}<span className="text-[10px] opacity-70">{h}</span></button>)}</div>
        </div>
        <div>
          <div className="mb-1 text-[11.5px] font-bold text-ink-3">رنگ مسیرها بر اساس</div>
          <div className="flex flex-wrap gap-1">{colors.map(([k, l]) => <button key={k} className="chip" aria-pressed={s.colorBy === k} onClick={() => s.set({ colorBy: k })}>{l}</button>)}</div>
        </div>
        <div>
          <div className="mb-1 text-[11.5px] font-bold text-ink-3">نوع حمل (برای پنهان کردن بزنید)</div>
          <div className="grid grid-cols-2 gap-1">
            {DMODES_ALL.map((m) => (
              <button key={m} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-[12px] hover:bg-control-hover" aria-pressed={s.modeFilter[m]} onClick={() => s.set({ modeFilter: { ...s.modeFilter, [m]: !s.modeFilter[m] } })} style={{ opacity: s.modeFilter[m] ? 1 : 0.4 }}>
                <span className="h-1.5 w-6 rounded-full" style={{ background: `var(--${m})`, backgroundImage: m === "air" ? "repeating-linear-gradient(90deg, transparent 0 3px, rgba(255,255,255,.9) 3px 5px)" : undefined }} />
                <ModeIcon mode={m} size={14} />{modeFa[m]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1 text-[11.5px] font-bold text-ink-3">لایه‌ها</div>
          <Toggle on={L.routes} onChange={(v) => setL("routes", v)}>مسیرهای برنامه‌ی IAPS</Toggle>
          <Toggle on={L.faults} onChange={(v) => setL("faults", v)}>نشانگر اختلال‌ها</Toggle>
          <Toggle on={L.samples} onChange={(v) => setL("samples", v)} hint="نمونه">جریان‌های تجاری جهانی</Toggle>
          <Toggle on={L.supply} onChange={(v) => setL("supply", v)}>عرضه در برابر تقاضای استان‌ها</Toggle>
          <Toggle on={L.daynight} onChange={(v) => setL("daynight", v)} hint="زنده">روز و شب</Toggle>
          <Toggle on={L.cities} onChange={(v) => setL("cities", v)} hint="از زوم ۵">شهرها</Toggle>
          <Toggle on={L.facilities} onChange={(v) => setL("facilities", v)} hint="نمونه، از زوم ۷">انبار، تولیدکننده، بازار</Toggle>
          <Toggle on={s.labels} onChange={(v) => s.set({ labels: v })}>نام بندرها و مبادی</Toggle>
        </div>
        {L.supply || s.page === "domestic" ? (
          <div className="rounded-xl bg-control p-2.5 text-[11px]">
            <div className="mb-1 font-bold">سهم نیاز که به استان می‌رسد</div>
            <div className="h-2 rounded-full" style={{ background: "linear-gradient(90deg, var(--bad), var(--warn), var(--ok))" }} />
            <div className="num mt-1 flex justify-between text-ink-3"><span>۴۰٪ یا کمتر</span><span>۸۰٪</span><span>کامل</span></div>
            <p className="mt-1 text-ink-3">استان‌هایی که انبار مستقل ندارند، رنگ نزدیک‌ترین انبار را می‌گیرند (فرض).</p>
          </div>
        ) : null}
      </div>
    </>
  );
}

// ── Saved scenarios ───────────────────────────────────────────────────────────────────────
export function SavedPanel() {
  const saved = useApp((s) => s.saved), mainId = useApp((s) => s.mainId), setMain = useApp((s) => s.setMain), load = useApp((s) => s.loadSaved), remove = useApp((s) => s.removeSaved), compareWith = useApp((s) => s.compareWith), save = useApp((s) => s.saveScenario), res = useApp((s) => s.res);
  const [name, setName] = useState("");
  return (
    <>
      <PanelHead title="سناریوهای ذخیره‌شده" sub="روی همین مرورگر نگه داشته می‌شوند. یکی را «اصلی» کنید تا معیار تصمیم باشد." />
      <div className="flex items-center gap-1.5 border-b border-line p-3">
        <input className="field h-9! flex-1" placeholder="نام سناریوی فعلی" value={name} onChange={(e) => setName(e.target.value)} aria-label="نام سناریو" />
        <button className="btn btn-primary h-9!" onClick={() => { save(name.trim() || `سناریوی ${new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}`); setName(""); }}><Save2 size={15} color="currentColor" />ذخیره</button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {saved.length === 0 && <p className="py-8 text-center text-[12.5px] leading-6 text-ink-3">هنوز سناریویی ذخیره نشده.<br />تغییرات را در «ویرایش سناریو» بدهید و این‌جا ذخیره کنید.</p>}
        {saved.map((s) => (
          <article key={s.id} className={`rounded-2xl border p-3 ${s.id === mainId ? "border-[var(--warn)]" : "border-line"}`}>
            <div className="flex items-center gap-2">
              <button className="icon-btn size-7!" aria-label={s.id === mainId ? "سناریوی اصلی" : "اصلی شود"} title={s.id === mainId ? "سناریوی اصلی" : "اصلی شود"} onClick={() => setMain(s.id === mainId ? null : s.id)}><Star1 size={16} color={s.id === mainId ? "var(--warn)" : "currentColor"} variant={s.id === mainId ? "Bold" : "Linear"} /></button>
              <h3 className="min-w-0 flex-1 truncate text-[13px] font-bold">{s.name}</h3>
              <span className="text-[10.5px] text-ink-3">{new Date(s.at).toLocaleDateString("fa-IR")}</span>
            </div>
            <div className="num mt-1 text-[11px] text-ink-2">{s.plan.commodities.map((c) => commodityFa[c]).join("، ")} · {periodLabel(s.plan.period)}</div>
            <div className="num mt-1.5 grid grid-cols-4 gap-1 text-center text-[11px]">
              <span className="well py-1" style={{ color: s.totals.coverage < 0.999 ? "var(--bad)" : undefined }}>{fa(s.totals.coverage * 100)}٪</span>
              <span className="well py-1">{fa(s.totals.avgLanded, 0)} $</span>
              <span className="well py-1">{fa(s.totals.avgEta, 1)} روز</span>
              <span className="well py-1">ریسک {fa(s.totals.avgRisk, 2)}</span>
            </div>
            {s.note && <p className="mt-1.5 line-clamp-2 text-[11px] leading-5 text-ink-3">{s.note}</p>}
            <div className="mt-2 flex flex-wrap gap-1">
              <button className="chip h-7!" onClick={() => load(s.id)}>بارگذاری</button>
              <button className="chip h-7!" onClick={() => compareWith(s.id)}>مقایسه‌ی کشویی با فعلی</button>
              <button className="chip ms-auto h-7!" aria-label="حذف" onClick={() => remove(s.id)}><Trash size={13} color="currentColor" /></button>
            </div>
          </article>
        ))}
        <p className="px-1 pt-1 text-[10.5px] text-ink-3">سناریوی فعلی: {fa(res.totals.coverage * 100)}٪ تأمین · {fa(res.totals.avgLanded, 0)} دلار بر تن</p>
      </div>
    </>
  );
}
