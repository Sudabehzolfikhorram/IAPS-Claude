import { useEffect, useRef, useState } from "react";
import { Global, Map, I3DRotate, Shapes, RecordCircle, Trash, ExportSquare, DocumentDownload, Gallery, Code, Printer, TextBlock, Activity, Stop, ArrowUp2, InfoCircle, Location } from "iconsax-reactjs";
import { commodityFa, DMODES_ALL, modeFa } from "../data/model";
import { useApp, type Projection } from "../state";
import { exportCsv, exportJson, exportPng } from "./exporters";
import { IRAN_VIEW, WORLD_VIEW } from "../map/MapStage";
import type { Map as MLMap } from "maplibre-gl";

/** Quick jump to Iran or back out to the world, keeping the current 3D tilt. */
function flyView(v: { center: [number, number]; zoom: number }, pitch: number) {
  const st = useApp.getState();
  const e = (window as unknown as { __gzEarth?: { fly: (lng: number, lat: number, d: number) => void } }).__gzEarth;
  if (e && (st.projection === "earth" || st.projection === "atlas")) { if (st.selection) st.select(null); e.fly(v.center[0], v.center[1], v.zoom > 4 ? 3.4 : 6.2); return; }
  const m = (window as unknown as { __gzMap?: Record<string, MLMap> }).__gzMap?.main;
  if (!m) return;
  if (st.selection) st.select(null);
  const adj = window.innerWidth < 768 ? -0.9 : window.innerWidth < 1200 ? -0.35 : 0;
  m.flyTo({ center: v.center, zoom: v.zoom + adj, pitch: st.projection === "flat" ? 0 : st.projection === "tilt" ? 55 : pitch, bearing: 0, duration: 2200, curve: 1.3, essential: true });
}

const MODE_SHORT: Record<string, string> = { sea: "دریایی", rail: "ریلی", road: "جاده‌ای", reefer: "یخچالی", transit: "ترانزیت", air: "هوایی" };
const PROJ: [Projection, string, typeof Global][] = [["earth", "زمین واقعی", Global], ["atlas", "اطلس ساده", Global], ["globe", "کره‌ی نقشه", Global], ["flat", "دوبعدی", Map], ["tilt", "سه‌بعدی با ارتفاع", I3DRotate]];

/** Shows only the current view; the other two unfold on click. */
function ViewSwitch() {
  const projection = useApp((s) => s.projection), set = useApp((s) => s.set);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const cur = PROJ.find((p) => p[0] === projection)!;
  const Cur = cur[2];
  return (
    <div ref={ref} className="relative">
      <button className="btn gap-1.5 font-semibold text-ink" aria-expanded={open} aria-label={`نما: ${cur[1]}`} onClick={() => setOpen(!open)}><Cur size={16} color="currentColor" />{cur[1]}<ArrowUp2 size={12} color="currentColor" className={open ? "" : "rotate-180"} /></button>
      {open && (
        <div className="island rise absolute bottom-12 start-0 z-40 flex flex-col gap-0.5 p-1" style={{ ["--radius" as string]: "16px" }}>
          {PROJ.map(([k, l, I]) => (
            <button key={k} className="btn justify-start whitespace-nowrap" aria-pressed={projection === k} onClick={() => { set({ projection: k }); setOpen(false); }}><I size={16} color="currentColor" />{l}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Pop({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}<span className="max-md:hidden">{label}</span></button>
      {open && <div className="island rise absolute bottom-12 end-0 z-40 w-60 p-1.5" style={{ ["--radius" as string]: "16px" }} onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
function Opt({ onClick, children, hint }: { onClick: () => void; children: React.ReactNode; hint?: string }) {
  return <button onClick={onClick} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[12.5px] hover:bg-control-hover"><span className="flex-1">{children}</span>{hint && <span className="text-[10.5px] text-ink-3">{hint}</span>}</button>;
}

export function Dock() {
  const s = useApp();
  const draw = (m: "polygon" | "rectangle" | "circle") => s.set({ drawing: s.drawing === m ? null : m, panel: null });
  return (
    <div aria-label="فیلترهای نقشه" className="gz-dock island no-print pointer-events-auto absolute inset-x-0 bottom-3 z-20 mx-auto flex h-13 w-fit max-w-[calc(100vw-16px)] items-center gap-1 px-1.5" style={{ ["--radius" as string]: "999px", height: 52 }}>
      <ViewSwitch />
      <div role="group" aria-label="پرش سریع" className="flex items-center gap-0.5 rounded-full bg-control p-0.5">
        <button className="btn h-8!" title="نمای ایران" onClick={() => flyView(IRAN_VIEW, 40)}><Location size={15} color="currentColor" />ایران</button>
        <button className="btn h-8!" title="نمای جهان" onClick={() => flyView(WORLD_VIEW, 20)}><Global size={15} color="currentColor" />جهان</button>
      </div>
      <span className="h-6 w-px bg-line-strong" />
      <div role="group" aria-label="فیلتر شیوه‌ی حمل و راهنمای رنگ" className="gz-legend flex items-center gap-0.5">
        {DMODES_ALL.map((m) => {
          const on = s.modeFilter[m];
          return (
            <button key={m} className="leg-chip" aria-pressed={on} title={on ? `پنهان کردن ${modeFa[m]}` : `نمایش ${modeFa[m]}`}
              onClick={() => { const next = { ...s.modeFilter, [m]: !on }; if (Object.values(next).some(Boolean)) s.set({ modeFilter: next }); }}>
              <span className="sw" style={{ background: `var(--${m})` }} />{MODE_SHORT[m]}
            </button>
          );
        })}
      </div>
      <span className="h-6 w-px bg-line-strong" />
      <button className="icon-btn size-9!" aria-pressed={s.animate} title={s.animate ? "توقف حرکت روی مسیرها" : "حرکت روی مسیرها"} aria-label="حرکت جریان‌ها" onClick={() => s.set({ animate: !s.animate })}><Activity size={16} color="currentColor" /></button>
      <div role="group" aria-label="انتخاب محدوده" className="flex items-center gap-0.5 rounded-full bg-control p-0.5">
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "polygon"} title="انتخاب محدوده با چندضلعی" aria-label="کشیدن چندضلعی" onClick={() => draw("polygon")}><Shapes size={15} color="currentColor" /></button>
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "rectangle"} title="انتخاب محدوده با مستطیل" aria-label="کشیدن مستطیل" onClick={() => draw("rectangle")}><Stop size={15} color="currentColor" /></button>
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "circle"} title="انتخاب محدوده با دایره" aria-label="کشیدن دایره" onClick={() => draw("circle")}><RecordCircle size={15} color="currentColor" /></button>
        {s.area && <button className="icon-btn size-8!" title="پاک کردن محدوده" aria-label="پاک کردن محدوده" onClick={() => s.set({ area: null })}><Trash size={15} color="var(--bad)" /></button>}
      </div>
      <Pop icon={<InfoCircle size={16} color="currentColor" />} label="نمادها">
        <div className="space-y-1 p-1.5 text-[12px]">
          <p className="pb-1 text-[11px] text-ink-3">رنگ هر خط شیوه‌ی حمل است؛ از نوار پایین هر کدام را روشن یا خاموش کنید.</p>
          <div className="flex items-center gap-2"><span className="h-1.5 w-7 rounded-full" style={{ background: "repeating-linear-gradient(90deg, var(--bad) 0 4px, transparent 4px 7px)", boxShadow: "0 0 6px var(--bad)" }} />اختلال یا مسیر پرریسک</div>
          <div className="flex items-center gap-2"><span className="grid w-7 place-items-center"><svg width="14" height="18" viewBox="0 0 64 80"><path d="M32 76C32 76 8 50 8 31a24 24 0 0 1 48 0c0 19-24 45-24 45Z" fill="var(--brand)" /></svg></span>مبدأ بارگیری</div>
          <div className="flex items-center gap-2"><span className="grid w-7 place-items-center"><svg width="16" height="17" viewBox="0 0 72 76"><path d="M36 4 64 14v22c0 18-13 30-28 36C21 66 8 54 8 36V14L36 4Z" fill="#2b1b66" /></svg></span>مبدأ ورود به ایران</div>
          <div className="flex items-center gap-2"><span className="grid w-7 place-items-center"><span className="size-3.5 rounded-full border-[3px] border-[var(--ok)]" /></span>انبار استانی (حلقه = سهم تأمین)</div>
          <p className="pt-1 text-[10.5px] leading-5 text-ink-3">ضخامت خط = حجم بار. خطوط کم‌رنگ: مسیرهای بی‌سهم یا نمونه‌های جهانی.</p>
        </div>
      </Pop>
      <Pop icon={<ExportSquare size={16} color="currentColor" />} label="خروجی">
        <Opt hint="PDF" onClick={() => window.print()}><span className="flex items-center gap-2"><Printer size={15} color="currentColor" />گزارش تحلیل</span></Opt>
        <Opt hint="CSV" onClick={() => exportCsv()}><span className="flex items-center gap-2"><DocumentDownload size={15} color="currentColor" />جدول تخصیص مسیرها</span></Opt>
        <Opt hint="PNG" onClick={() => exportPng()}><span className="flex items-center gap-2"><Gallery size={15} color="currentColor" />تصویر نقشه</span></Opt>
        <Opt hint="JSON" onClick={() => exportJson()}><span className="flex items-center gap-2"><Code size={15} color="currentColor" />فایل سناریو</span></Opt>
        <Opt onClick={() => navigator.clipboard?.writeText(briefText())}><span className="flex items-center gap-2"><TextBlock size={15} color="currentColor" />کپی خلاصه برای پیام</span></Opt>
      </Pop>
    </div>
  );
}

/** While drawing: what to do next, and how to cancel. */
export function DrawHint() {
  const drawing = useApp((s) => s.drawing), set = useApp((s) => s.set);
  if (!drawing) return null;
  const text = drawing === "polygon" ? "نقطه‌ها را یکی‌یکی بزنید؛ برای بستن، دوباره روی نقطه‌ی اول بزنید." : drawing === "rectangle" ? "یک گوشه را بزنید، موس را ببرید و گوشه‌ی مقابل را بزنید." : "مرکز را بزنید، موس را ببرید و برای تعیین شعاع دوباره بزنید.";
  return (
    <div className="island no-print pointer-events-auto absolute inset-x-0 top-[140px] z-30 mx-auto flex w-fit max-w-[calc(100vw-24px)] items-center gap-3 px-4 py-2.5 text-[12.5px] rise" style={{ ["--radius" as string]: "999px" }} role="status">
      <span className="size-2 animate-pulse rounded-full bg-brand" /><span>{text}</span>
      <span className="text-ink-3"><span className="kbd">Esc</span> لغو</span>
      <button className="chip h-7!" onClick={() => set({ drawing: null })}>لغو</button>
    </div>
  );
}

export function briefText() {
  const { res, plan } = useApp.getState();
  const t = res.totals;
  return [
    `سناریوی ${plan.commodities.map((c) => commodityFa[c]).join("، ")}: تأمین ${Math.round(t.coverage * 100)}٪، کمبود ${t.shortfall.toFixed(1)} هزار تن، ${t.avgLanded.toFixed(0)} دلار بر تن، ${t.avgEta.toFixed(1)} روز.`,
    ...res.issues.filter((i) => i.tone === "bad" || i.tone === "warn").map((i) => `• ${i.title}${i.alternatives[0] ? ` → ${i.alternatives[0].label}` : ""}`),
  ].join("\n");
}
