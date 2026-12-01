import { useState } from "react";
import { ArrowDown2, Clock, DollarCircle, Refresh, ShieldTick, Setting4, Location, CloseCircle } from "iconsax-reactjs";
import { gateways, hubs, monthlyNeed, months, commodityFa, routes } from "../data/model";
import { defaultInput, fa } from "../engine/scenario";
import { useApp } from "../state";

function Section({ title, icon, children, open: o = true, hint }: { title: string; icon: React.ReactNode; children: React.ReactNode; open?: boolean; hint?: string }) {
  const [open, setOpen] = useState(o);
  return (
    <section className="border-t border-line pt-3 first:border-0 first:pt-0">
      <button className="flex w-full items-center gap-2 text-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="text-brand">{icon}</span>
        <span className="flex-1 text-[13px] font-bold">{title}</span>
        {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
        <ArrowDown2 size={14} color="currentColor" className={`text-ink-3 transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function Limit({ label, value, onChange, unit, presets, step = 1, min = 0 }: { label: string; value: number | null; onChange: (v: number | null) => void; unit: string; presets: number[]; step?: number; min?: number }) {
  const on = value != null;
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-[12.5px] font-medium">
          <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={on} onChange={(e) => onChange(e.target.checked ? presets[1] ?? presets[0] : null)} />
          {label}
        </label>
        {on && (
          <span className="flex items-center gap-1">
            <input type="number" className="field num h-8! w-20 text-center" value={value!} step={step} min={min} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} aria-label={label} />
            <span className="text-[11px] text-ink-3">{unit}</span>
          </span>
        )}
      </div>
      {on && (
        <div className="mt-2 flex flex-wrap gap-1">
          {presets.map((p) => (
            <button key={p} className="btn h-7! px-2.5! text-[11.5px]!" aria-pressed={value === p} onClick={() => onChange(p)}>{fa(p, 2)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScenarioIsland() {
  const page = useApp((s) => s.page);
  return (
    <aside className="island no-print pointer-events-auto relative flex min-h-0 flex-col rise" aria-label="سناریو">
      {page === "global" ? <GlobalScenario /> : <DomesticScenario />}
    </aside>
  );
}

function GlobalScenario() {
  const { input, patch } = useApp();
  const need = monthlyNeed[input.commodity][input.month];
  const gws = [...new Set(routes.filter((r) => r.commodity === input.commodity).map((r) => r.gateway))];
  const W = input.weights;
  const setW = (k: keyof typeof W, v: number) => patch({ weights: { ...W, [k]: v } });
  return (
    <>
      <div className="flex items-start gap-3 p-4 pb-3">
        <div className="flex-1">
          <h2 className="text-[17px] font-extrabold leading-6">سناریوی تأمین {commodityFa[input.commodity]}</h2>
          <p className="mt-0.5 text-[12px] text-ink-3">{months[input.month]} · هر عدد را عوض کنید، نتیجه همان لحظه حساب می‌شود</p>
        </div>
        <button className="icon-btn" aria-label="بازگشت به برنامه" title="بازگشت به برنامه" onClick={() => patch({ ...defaultInput(input.commodity, input.month), news: input.news })}><Refresh size={17} color="currentColor" /></button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <Section title="هدف تأمین" icon={<Location size={16} color="currentColor" variant="Bold" />} hint={`نیاز برنامه ${fa(need)} kt`}>
          <div className="flex items-center gap-3">
            <input type="range" min={0} max={Math.round(need * 2)} step={1} value={input.targetKt} onChange={(e) => patch({ targetKt: Number(e.target.value) })} className="flex-1" aria-label="مقدار هدف" />
            <span className="num w-24 text-end text-[15px] font-bold">{fa(input.targetKt)} <span className="text-[11px] font-normal text-ink-3">هزار تن</span></span>
          </div>
        </Section>
        <Section title="محدودیت‌ها" icon={<Clock size={16} color="currentColor" variant="Bold" />}>
          <Limit label="حداکثر زمان تحویل" unit="روز" value={input.maxDays} onChange={(v) => patch({ maxDays: v })} presets={[3, 15, 18, 20, 25]} />
          <Limit label="سقف بهای تمام‌شده" unit="$/t" value={input.maxLanded} onChange={(v) => patch({ maxLanded: v })} presets={[320, 350, 400, 600]} step={5} />
          <Limit label="سقف ریسک" unit="از ۱" value={input.maxRisk} onChange={(v) => patch({ maxRisk: v })} presets={[0.35, 0.45, 0.55]} step={0.01} />
        </Section>
        <Section title="پیشنهاد شما" icon={<ShieldTick size={16} color="currentColor" variant="Bold" />} hint="اجبار یا حذف مبدأ ورود">
          <div className="flex flex-wrap gap-1.5">
            {gws.map((g) => {
              const req = input.requiredGateways.includes(g), ex = input.excludedGateways.includes(g);
              return (
                <button key={g} className="btn h-8! gap-1.5 border border-line px-3! text-[12px]!" aria-pressed={req}
                  style={ex ? { textDecoration: "line-through", opacity: 0.55 } : undefined}
                  title="کلیک: اجبار · کلیک دوباره: حذف · بار سوم: آزاد"
                  onClick={() => {
                    if (!req && !ex) patch({ requiredGateways: [...input.requiredGateways, g] });
                    else if (req) patch({ requiredGateways: input.requiredGateways.filter((x) => x !== g), excludedGateways: [...input.excludedGateways, g] });
                    else patch({ excludedGateways: input.excludedGateways.filter((x) => x !== g) });
                  }}>
                  {gateways[g].fa}{ex && <CloseCircle size={13} color="currentColor" />}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-5 text-ink-3">یک بار کلیک: «حتماً از این مبدأ». دوباره: کنار گذاشتن. بار سوم: آزاد.</p>
        </Section>
        <Section title="وزن تصمیم" icon={<DollarCircle size={16} color="currentColor" variant="Bold" />} hint="کدام مهم‌تر است؟">
          {([["cost", "هزینه"], ["risk", "ریسک"], ["time", "زمان"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-3 text-[12.5px]">
              <span className="w-12">{l}</span>
              <input type="range" min={0} max={1} step={0.05} value={W[k]} onChange={(e) => setW(k, Number(e.target.value))} className="flex-1" />
              <span className="num w-10 text-end text-ink-3">{fa(Math.round((W[k] / (W.cost + W.risk + W.time || 1)) * 100))}٪</span>
            </label>
          ))}
          <div className="flex gap-1">
            <button className="btn h-7! text-[11.5px]!" onClick={() => patch({ weights: { cost: 1, risk: 0.1, time: 0.1 } })}>ارزان‌ترین</button>
            <button className="btn h-7! text-[11.5px]!" onClick={() => patch({ weights: { cost: 0.1, risk: 1, time: 0.1 } })}>امن‌ترین</button>
            <button className="btn h-7! text-[11.5px]!" onClick={() => patch({ weights: { cost: 0.1, risk: 0.1, time: 1 } })}>سریع‌ترین</button>
          </div>
        </Section>
        <Section title="فرض ظرفیت" icon={<Setting4 size={16} color="currentColor" variant="Bold" />} open={false}>
          <label className="flex items-center gap-3 text-[12.5px]">
            <span className="flex-1 leading-5">ظرفیت هر مسیر = بیشترین حجم ماهانه برنامه +</span>
            <input type="range" min={1} max={1.6} step={0.05} value={input.headroom} onChange={(e) => patch({ headroom: Number(e.target.value) })} className="w-24" />
            <span className="num w-9 text-end">{fa(Math.round((input.headroom - 1) * 100))}٪</span>
          </label>
          <p className="text-[11px] leading-5 text-ink-3">داده IAPS ظرفیت مسیرهای بین‌المللی را ندارد؛ این عدد یک فرض قابل‌ویرایش است، نه داده.</p>
        </Section>
      </div>
    </>
  );
}

function DomesticScenario() {
  const { dom, patchDom, domResult, input } = useApp();
  return (
    <>
      <div className="p-4 pb-3">
        <h2 className="text-[17px] font-extrabold leading-6">سناریوی توزیع داخلی</h2>
        <p className="mt-0.5 text-[12px] text-ink-3">{commodityFa[input.commodity]} · {months[input.month]} · ورودی از سناریوی کریدور جهانی</p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <Section title="معیار توزیع" icon={<DollarCircle size={16} color="currentColor" variant="Bold" />}>
          <div className="flex gap-1">
            <button className="btn" aria-pressed={dom.objective === "cost"} onClick={() => patchDom({ objective: "cost" })}>کمترین هزینه</button>
            <button className="btn" aria-pressed={dom.objective === "time"} onClick={() => patchDom({ objective: "time" })}>کمترین زمان</button>
          </div>
        </Section>
        <Section title="ظرفیت مبادی ورود" icon={<Setting4 size={16} color="currentColor" variant="Bold" />} hint="٪ از برنامه">
          {domResult.gatewayUse.map((g) => {
            const v = dom.gatewayCapPct[g.gateway] ?? 100;
            const closed = dom.closedGateways.includes(g.gateway);
            return (
              <div key={g.gateway} className="flex items-center gap-2 text-[12.5px]">
                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={!closed} onChange={(e) => patchDom({ closedGateways: e.target.checked ? dom.closedGateways.filter((x) => x !== g.gateway) : [...dom.closedGateways, g.gateway] })} aria-label={`باز بودن ${gateways[g.gateway].fa}`} />
                <span className="w-24 truncate">{gateways[g.gateway].fa}</span>
                <input type="range" min={0} max={150} step={5} value={v} disabled={closed} onChange={(e) => patchDom({ gatewayCapPct: { ...dom.gatewayCapPct, [g.gateway]: Number(e.target.value) } })} className="flex-1" />
                <span className="num w-9 text-end">{fa(v)}٪</span>
              </div>
            );
          })}
        </Section>
        <Section title="نیاز استان‌ها" icon={<Location size={16} color="currentColor" variant="Bold" />} hint="٪ از برنامه" open={false}>
          {Object.keys(hubs).map((h) => {
            const v = dom.hubDemandPct[h] ?? 100;
            return (
              <label key={h} className="flex items-center gap-2 text-[12.5px]">
                <span className="w-28 truncate">{hubs[h].fa}</span>
                <input type="range" min={50} max={200} step={5} value={v} onChange={(e) => patchDom({ hubDemandPct: { ...dom.hubDemandPct, [h]: Number(e.target.value) } })} className="flex-1" />
                <span className="num w-10 text-end">{fa(v)}٪</span>
              </label>
            );
          })}
        </Section>
      </div>
    </>
  );
}
