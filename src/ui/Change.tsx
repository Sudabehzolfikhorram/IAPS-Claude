import { useEffect, useRef, useState } from "react";
import { CloseCircle, Save2, Slider as SliderIcon } from "iconsax-reactjs";
import type { Map as MLMap } from "maplibre-gl";
import { fa } from "../engine/scenario";
import type { Totals } from "../engine/plan";
import { MapStage } from "../map/MapStage";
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

/** Swipe compare: the other scenario on the right, yours underneath on the left; it slides in on open. */
export function CompareOverlay() {
  const compare = useApp((s) => s.compare)!, set = useApp((s) => s.set);
  const [x, setX] = useState(1);
  const dragging = useRef(false);
  const base = useRef<MLMap | null>(null);
  useEffect(() => { const t = setTimeout(() => setX(0.5), 60); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const g = window as unknown as { __gzMap?: Record<string, MLMap> };
    const main = g.__gzMap?.main;
    if (!main) return;
    const sync = () => { const b = base.current; if (b) b.jumpTo({ center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch(), padding: main.getPadding() }); };
    main.on("move", sync);
    const t = setInterval(sync, 400);
    return () => { main.off("move", sync); clearInterval(t); };
  }, []);
  useEffect(() => {
    const move = (e: PointerEvent) => { if (dragging.current) setX(Math.min(0.95, Math.max(0.05, e.clientX / window.innerWidth))); };
    const up = () => (dragging.current = false);
    addEventListener("pointermove", move); addEventListener("pointerup", up);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
  }, []);
  const t = compare.res.totals, cur = useApp.getState().res.totals;
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-[1]" style={{ clipPath: `inset(0 0 0 ${x * 100}%)`, transition: dragging.current ? "none" : "clip-path .9s cubic-bezier(.16,1,.3,1)" }}>
        <MapStage variant="baseline" res={compare.res} onMap={(m) => { base.current = m; m.on("load", () => { const g = (window as unknown as { __gzMap: Record<string, MLMap> }).__gzMap.main; m.jumpTo({ center: g.getCenter(), zoom: g.getZoom(), padding: g.getPadding() }); }); }} />
      </div>
      <div className="swipe-handle no-print" style={{ left: `${x * 100}%`, transition: dragging.current ? "none" : "left .9s cubic-bezier(.16,1,.3,1)" }}>
        <button aria-label="جابه‌جایی مرز مقایسه" onPointerDown={() => (dragging.current = true)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft") setX((v) => Math.max(0.05, v - 0.03)); if (e.key === "ArrowRight") setX((v) => Math.min(0.95, v + 0.03)); }}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full bg-brand px-3 py-2 text-[11.5px] font-bold whitespace-nowrap text-brand-ink shadow-lg">‹ بکشید ›</button>
        <div className="island absolute top-[140px] -translate-x-[calc(100%+12px)] whitespace-nowrap px-3 py-2 text-[12px]" style={{ ["--radius" as string]: "14px" }}>
          <div className="font-bold">سناریوی فعلی</div><div className="num text-[11px] text-ink-3">{fa(cur.coverage * 100)}٪ · {fa(cur.avgLanded, 0)} $ · {fa(cur.avgEta, 1)} روز</div>
        </div>
        <div className="island absolute top-[140px] translate-x-3 whitespace-nowrap px-3 py-2 text-[12px]" style={{ ["--radius" as string]: "14px" }}>
          <div className="font-bold">{compare.label}</div><div className="num text-[11px] text-ink-3">{fa(t.coverage * 100)}٪ · {fa(t.avgLanded, 0)} $ · {fa(t.avgEta, 1)} روز</div>
        </div>
      </div>
      <div className="no-print absolute inset-x-0 bottom-[76px] z-20 mx-auto flex w-fit gap-1.5">
        <button className="btn btn-primary" onClick={() => set({ compare: null })}>پایان مقایسه</button>
        <button className="btn island" onClick={() => useApp.getState().compareWith("plan")}>مقایسه با برنامه‌ی IAPS</button>
      </div>
    </>
  );
}
