import { Danger, Star1, Category2 } from "iconsax-reactjs";
import { commodityFa } from "../data/model";
import { fa } from "../engine/scenario";
import { useApp } from "../state";
import { Ring } from "./common";

function Num({ k, v, unit, base, d = 1, better = "down" }: { k: string; v: number; unit: string; base: number; d?: number; better?: "down" | "up" }) {
  const diff = v - base, same = Math.abs(diff) < 10 ** -d / 2, good = better === "down" ? diff < 0 : diff > 0;
  return (
    <div className="px-2.5 leading-tight max-lg:px-1.5">
      <div className="text-[10.5px] text-ink-3">{k}</div>
      <div className="num text-[15px] font-extrabold">{fa(v, d)}<span className="ms-0.5 text-[10.5px] font-medium text-ink-3">{unit}</span></div>
      <div className="num text-[10px] font-bold" style={{ color: same ? "var(--ink-3)" : good ? "var(--ok)" : "var(--bad)" }}>{same ? "مثل برنامه" : `${diff > 0 ? "+" : "−"}${fa(Math.abs(diff), d)} نسبت به برنامه`}</div>
    </div>
  );
}

/** The one line that answers "are we covered, at what cost, and what is broken" — always visible. */
export function Hud() {
  const res = useApp((s) => s.res), page = useApp((s) => s.page), set = useApp((s) => s.set), panel = useApp((s) => s.panel);
  const saved = useApp((s) => s.saved), mainId = useApp((s) => s.mainId), plan = useApp((s) => s.plan);
  const t = res.totals, b = res.baseTotals;
  const nBad = res.issues.filter((i) => i.tone === "bad").length, nWarn = res.issues.filter((i) => i.tone === "warn").length;
  const main = saved.find((s) => s.id === mainId);
  const isMain = main && JSON.stringify(main.plan) === JSON.stringify(plan);
  const dom = page === "domestic";
  const short = dom ? res.dom.shortfall : t.shortfall;
  const pct = dom ? (res.dom.hubs.reduce((a, h) => a + h.received, 0) / Math.max(1e-6, res.dom.hubs.reduce((a, h) => a + h.demand, 0))) : t.coverage;
  // Plain words: how much of the planned need this scenario delivers, and what is missing.
  const head = short < 0.05 ? (dom ? "همه‌ی نیاز استان‌ها می‌رسد" : `${fa(Math.min(1, pct) * 100)}٪ نیاز وارداتی تأمین می‌شود`) : dom ? `${fa(short, 1)} هزار تن به استان‌ها نمی‌رسد` : `${fa(short, 1)} هزار تن از نیاز تأمین نمی‌شود`;
  return (
    <section className="gz-hud island no-print pointer-events-auto flex items-center gap-1 overflow-x-auto px-2 py-1.5 rise" style={{ ["--radius" as string]: "20px", scrollbarWidth: "none" }} aria-label="وضعیت سناریو">
      <Ring pct={Math.min(1, pct)} size={46} />
      <div className="min-w-[150px] px-2 leading-tight">
        <div className="text-[14.5px] font-extrabold" style={{ color: short >= 0.05 ? "var(--bad)" : undefined }}>{head}</div>
        <div className="mt-0.5 max-w-[380px] truncate text-[11px] text-ink-3" title={plan.commodities.map((c) => commodityFa[c]).join("، ")}>وضعیت تأمین {plan.commodities.length === 11 ? "همه‌ی ۱۱ کالا" : plan.commodities.map((c) => commodityFa[c]).join("، ")} · {fa(t.routes)} مسیر فعال</div>
      </div>
      <span className="h-9 w-px bg-line" />
      {t.allocated > 0 ? (
        <>
          <Num k="بهای تمام‌شده" v={t.avgLanded} base={b.avgLanded} unit="$/t" />
          <Num k="زمان تحویل" v={t.avgEta} base={b.avgEta} unit="روز" />
          <Num k="ریسک" v={t.avgRisk} base={b.avgRisk} unit="" d={2} />
          <Num k="هزینه‌ی کل" v={t.costMusd} base={b.costMusd} unit="M$" />
        </>
      ) : <span className="px-3 text-[12px] text-ink-3">هیچ مسیری در این شرایط بار نمی‌برد</span>}
      <span className="h-9 w-px bg-line" />
      <button className={`btn h-9! gap-1.5 ${nBad ? "pulse-bad" : ""}`} aria-pressed={panel === "issues"} onClick={() => set({ panel: panel === "issues" ? null : "issues" })}
        style={nBad && panel !== "issues" ? { background: "var(--bad)", color: "white" } : undefined}>
        <Danger size={16} color="currentColor" variant="Bold" />{nBad + nWarn ? `${fa(nBad + nWarn)} اختلال · دیدن راهکار` : "بدون اختلال"}
      </button>
      <button className="btn h-9! gap-1.5" onClick={() => set({ panel: "saved" })} title="سناریوی اصلی">
        {isMain ? <><Star1 size={15} color="var(--warn)" variant="Bold" /><span className="max-w-[120px] truncate">{main!.name}</span></> : <><Category2 size={15} color="currentColor" /><span>{main ? "سناریوی آزمایشی" : "ذخیره نشده"}</span></>}
      </button>
    </section>
  );
}
