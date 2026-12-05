import { useEffect, useRef, useState } from "react";
import { CloseCircle, Save2, Slider as SliderIcon } from "iconsax-reactjs";
import { fa } from "../engine/scenario";
import type { Totals } from "../engine/plan";
import { commodityFa, gateways, routes } from "../data/model";
import { useApp } from "../state";

/** Commits edits once the editor closes (or after a pause elsewhere), so the summary compares settled states. */
export function useAutoCommit() {
  const plan = useApp((s) => s.plan), committed = useApp((s) => s.committed), panel = useApp((s) => s.panel), commit = useApp((s) => s.commit);
  useEffect(() => {
    if (plan === committed || panel === "scenario") return;
    const t = setTimeout(commit, 900);
    return () => clearTimeout(t);
  }, [plan, committed, panel, commit]);
}

function Row({ k, a, b, d = 1, unit, better = "down", pct }: { k: string; a: number; b: number; d?: number; unit: string; better?: "down" | "up"; pct?: boolean }) {
  const diff = b - a, same = Math.abs(diff) < 10 ** -d / 2, good = better === "down" ? diff < 0 : diff > 0;
  const f = (x: number) => (pct ? `${fa(x * 100)}٪` : fa(x, d));
  return (
    <div className="well px-2.5 py-1.5">
      <div className="text-[10.5px] text-ink-3">{k}</div>
      <div className="num text-[12.5px] font-bold">{f(a)} ← <span style={{ color: same ? undefined : good ? "var(--ok)" : "var(--bad)" }}>{f(b)}</span> <span className="text-[10px] font-normal text-ink-3">{unit}</span></div>
    </div>
  );
}

function verdict(a: Totals, b: Totals) {
  if (b.coverage > a.coverage + 0.005) return { tone: "ok", text: `کمبود ${fa(a.shortfall - b.shortfall, 1)} هزار تن کم شد.` };
  if (b.coverage < a.coverage - 0.005) return { tone: "bad", text: `${fa(b.shortfall - a.shortfall, 1)} هزار تن کمبود تازه ایجاد شد.` };
  if (b.avgLanded < a.avgLanded - 0.05) return { tone: "ok", text: `همان مقدار، ${fa(a.avgLanded - b.avgLanded, 1)} دلار بر تن ارزان‌تر.` };
  if (b.avgLanded > a.avgLanded + 0.05) return { tone: "warn", text: `همان مقدار، ${fa(b.avgLanded - a.avgLanded, 1)} دلار بر تن گران‌تر.` };
  if (b.avgEta < a.avgEta - 0.05) return { tone: "ok", text: `${fa(a.avgEta - b.avgEta, 1)} روز سریع‌تر.` };
  return { tone: "info", text: "نتیجه تقریباً تغییری نکرد." };
}

/** "You changed X; the result is Y" — with a one-tap swipe comparison. */
export function ChangeToast() {
  const change = useApp((s) => s.change), set = useApp((s) => s.set), compareWith = useApp((s) => s.compareWith), save = useApp((s) => s.saveScenario), compare = useApp((s) => s.compare);
  const [hidden, setHidden] = useState<number | null>(null);
  const selection = useApp((s) => s.selection);
  useAutoCommit();
  useEffect(() => { if (!change) return; const t = setTimeout(() => setHidden(change.id), 20000); return () => clearTimeout(t); }, [change]);
  if (selection) return null;
  if (!change || hidden === change.id || compare) return null;
  const v = verdict(change.before, change.after);
  return (
    <section className="toast island no-print pointer-events-auto p-3.5 rise" role="status" aria-live="polite">
      <button className="icon-btn absolute end-1.5 top-1.5 size-8!" aria-label="بستن" onClick={() => setHidden(change.id)}><CloseCircle size={17} color="currentColor" /></button>
      <div className="pe-8 text-[11.5px] text-ink-3">شما تغییر دادید:</div>
      <ul className="mt-0.5 flex flex-wrap gap-1 pe-8">{change.lines.slice(0, 5).map((l) => <li key={l} className="rounded-full bg-control px-2 py-0.5 text-[11.5px] font-semibold">{l}</li>)}{change.lines.length > 5 && <li className="text-[11px] text-ink-3">و {fa(change.lines.length - 5)} مورد دیگر</li>}</ul>
      <p className="mt-2 text-[13.5px] font-extrabold" style={{ color: `var(--${v.tone})` }}>نتیجه: {v.text}</p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        <Row k="تأمین" a={change.before.coverage} b={change.after.coverage} unit="" better="up" pct />
        <Row k="بها" a={change.before.avgLanded} b={change.after.avgLanded} unit="$/t" />
        <Row k="زمان" a={change.before.avgEta} b={change.after.avgEta} unit="روز" />
        <Row k="ریسک" a={change.before.avgRisk} b={change.after.avgRisk} unit="" d={2} />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button className="btn btn-primary h-8! text-[12px]!" onClick={() => { compareWith("before"); setHidden(change.id); set({ selection: null }); }}><SliderIcon size={15} color="currentColor" />مقایسه‌ی کشویی قبل و بعد</button>
        <button className="btn h-8! border border-line text-[12px]!" onClick={() => { save(`سناریوی ${new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}`); setHidden(change.id); }}><Save2 size={15} color="currentColor" />ذخیره</button>
      </div>
    </section>
  );
}

/** Compare without a second map: one light modal with the KPIs side by side and the routes whose load changed. */
export function CompareOverlay() {
  const compare = useApp((s) => s.compare)!, set = useApp((s) => s.set), res = useApp((s) => s.res), select = useApp((s) => s.select);
  const t = compare.res.totals, cur = res.totals;
  const kt = (r: typeof res) => { const m = new Map<string, number>(); for (const c of Object.keys(r.per)) for (const a of r.per[c].result.allocations) m.set(a.id, (m.get(a.id) ?? 0) + a.kt); return m; };
  const a = kt(compare.res), b = kt(res);
  const diff = [...new Set([...a.keys(), ...b.keys()])].map((id) => ({ id, was: a.get(id) ?? 0, now: b.get(id) ?? 0 })).filter((x) => Math.abs(x.now - x.was) > 0.3).sort((x, y) => Math.abs(y.now - y.was) - Math.abs(x.now - x.was)).slice(0, 8);
  const rows: [string, number, number, string, number, "up" | "down"][] = [["تأمین", t.coverage * 100, cur.coverage * 100, "٪", 0, "up"], ["کمبود", t.shortfall, cur.shortfall, " هزار تن", 1, "down"], ["بهای تمام‌شده", t.avgLanded, cur.avgLanded, " $/t", 1, "down"], ["زمان تحویل", t.avgEta, cur.avgEta, " روز", 1, "down"], ["ریسک", t.avgRisk, cur.avgRisk, "", 2, "down"], ["هزینه‌ی کل", t.costMusd, cur.costMusd, " M$", 1, "down"]];
  return (
    <div className="gz-modal-back no-print pointer-events-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) set({ compare: null }); }}>
      <section className="gz-modal island rise" style={{ height: "auto", maxHeight: "calc(100vh - 40px)", width: "min(760px, 100%)" }} role="dialog" aria-modal aria-label="مقایسه">
        <header className="flex items-center gap-2 border-b border-line px-5 py-3">
          <div className="flex-1"><div className="text-[11.5px] text-ink-3">مقایسه</div><h2 className="text-[17px] font-extrabold">سناریوی فعلی در برابر «{compare.label}»</h2></div>
          <button className="btn h-9! border border-line" onClick={() => useApp.getState().compareWith("plan")}>با برنامه‌ی IAPS</button>
          <button className="icon-btn" aria-label="بستن" onClick={() => set({ compare: null })}>✕</button>
        </header>
        <div className="overflow-y-auto p-5">
          <table className="w-full text-[13px]">
            <thead><tr className="text-[11.5px] text-ink-3"><th className="pb-2 text-start font-medium">شاخص</th><th className="pb-2 text-start font-medium">{compare.label}</th><th className="pb-2 text-start font-medium">سناریوی فعلی</th><th className="pb-2 text-start font-medium">تغییر</th></tr></thead>
            <tbody>{rows.map(([k, x, y, u, d, better]) => { const dd = y - x, same = Math.abs(dd) < 10 ** -d / 2, good = better === "up" ? dd > 0 : dd < 0; return (
              <tr key={k} className="border-t border-line"><td className="py-2 font-semibold">{k}</td><td className="num py-2">{fa(x, d)}{u}</td><td className="num py-2 font-bold">{fa(y, d)}{u}</td><td className="num py-2 font-bold" style={{ color: same ? "var(--ink-3)" : good ? "var(--ok)" : "var(--bad)" }}>{same ? "بدون تغییر" : `${dd > 0 ? "+" : "−"}${fa(Math.abs(dd), d)}`}</td></tr>
            ); })}</tbody>
          </table>
          <h3 className="mt-5 mb-2 text-[12.5px] font-bold text-ink-3">مسیرهایی که بارشان عوض شد</h3>
          {!diff.length && <p className="text-[12.5px] text-ink-3">تخصیص مسیرها تغییری نکرده است.</p>}
          <ul className="space-y-1">{diff.map((x) => { const r = routes.find((y) => y.id === x.id); return r && (
            <li key={x.id}><button className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[12.5px] hover:bg-control-hover" onClick={() => { set({ compare: null }); select({ kind: "route", id: x.id }); }}>
              <span className="min-w-0 flex-1 truncate font-semibold">{r.loadingFa} ← {gateways[r.gateway].fa} <span className="text-[11px] font-normal text-ink-3">· {commodityFa[r.commodity]}</span></span>
              <span className="num text-[11.5px] text-ink-3">{fa(x.was, 1)} ← {fa(x.now, 1)}</span>
              <span className="num w-16 text-end text-[11.5px] font-bold" style={{ color: x.now > x.was ? "var(--ok)" : "var(--bad)" }}>{x.now > x.was ? "+" : "−"}{fa(Math.abs(x.now - x.was), 1)}</span>
            </button></li>
          ); })}</ul>
        </div>
      </section>
    </div>
  );
}
