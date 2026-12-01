import { useState } from "react";
import { Global, Map, I3DRotate, Layer, Brush, Shapes, RecordCircle, Trash, ExportSquare, DocumentDownload, Gallery, Code, Printer, Play, Pause, TextBlock } from "iconsax-reactjs";
import { useApp, type Basemap, type ColorBy, type Projection } from "../state";
import { ModeIcon } from "./icons";
import { exportCsv, exportJson, exportPng } from "./exporters";
import type { Mode } from "../data/model";

function Group({ children, label }: { children: React.ReactNode; label: string }) {
  return <div role="group" aria-label={label} className="flex items-center gap-0.5 rounded-full bg-control p-0.5">{children}</div>;
}
function Pop({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}{label}</button>
      {open && <div className="island rise absolute bottom-12 left-1/2 z-40 w-64 -translate-x-1/2 p-2" style={{ ["--radius" as string]: "18px" }} onMouseLeave={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
function Opt({ on, onClick, children, hint }: { on: boolean; onClick: () => void; children: React.ReactNode; hint?: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[12.5px] ${on ? "bg-brand-soft font-semibold text-ink" : "hover:bg-control-hover"}`}>
      <span className="flex-1">{children}</span>{hint && <span className="text-[10.5px] text-ink-3">{hint}</span>}
    </button>
  );
}

export function Dock() {
  const s = useApp();
  const proj: [Projection, string, React.ReactNode][] = [["globe", "کره", <Global size={16} color="currentColor" />], ["flat", "دوبعدی", <Map size={16} color="currentColor" />], ["tilt", "سه‌بعدی", <I3DRotate size={16} color="currentColor" />]];
  const bases: [Basemap, string, string][] = [["map", "نقشه", "CARTO"], ["bluemarble", "ماهواره ناسا", "Blue Marble"], ["night", "شب ناسا", "Black Marble"], ["modis", "تصویر دیروز", "MODIS Terra"]];
  const colors: [ColorBy, string][] = [["mode", "نوع حمل"], ["risk", "ریسک"], ["scenario", "سهم سناریو"], ["family", "خانواده کریدور"]];
  const modes: [Mode, string][] = [["sea", "دریایی"], ["rail", "ریلی"], ["road", "جاده‌ای"], ["reefer", "یخچالی"]];
  return (
    <div className="gz-dock island no-print pointer-events-auto absolute inset-x-0 bottom-4 z-20 mx-auto flex h-14 w-fit max-w-[calc(100vw-16px)] items-center gap-1.5 px-2" style={{ ["--radius" as string]: "999px" }}>
      <Group label="نمای نقشه">{proj.map(([k, l, i]) => <button key={k} className="btn" aria-pressed={s.projection === k} onClick={() => s.set({ projection: k })} aria-label={l}>{i}<span className="max-lg:hidden">{l}</span></button>)}</Group>
      <Pop icon={<Layer size={16} color="currentColor" />} label="لایه‌ها">
        <div className="px-2 pb-1 pt-1 text-[11px] font-bold text-ink-3">نقشه پایه</div>
        {bases.map(([k, l, h]) => <Opt key={k} on={s.basemap === k} hint={h} onClick={() => s.set({ basemap: k })}>{l}</Opt>)}
        <div className="px-2 pb-1 pt-2 text-[11px] font-bold text-ink-3">رنگ مسیرها بر اساس</div>
        {colors.map(([k, l]) => <Opt key={k} on={s.colorBy === k} onClick={() => s.set({ colorBy: k })}>{l}</Opt>)}
        <div className="px-2 pb-1 pt-2 text-[11px] font-bold text-ink-3">نمایش</div>
        <Opt on={s.labels} onClick={() => s.set({ labels: !s.labels })}>نام شهرها و بنادر</Opt>
      </Pop>
      <Group label="فیلتر نوع حمل">
        {modes.map(([m, l]) => (
          <button key={m} className="icon-btn size-8!" aria-pressed={s.modeFilter[m]} title={l} aria-label={l} onClick={() => s.set({ modeFilter: { ...s.modeFilter, [m]: !s.modeFilter[m] } })}
            style={s.modeFilter[m] ? { background: `var(--${m})`, color: "#fff" } : undefined}><ModeIcon mode={m} size={15} variant={s.modeFilter[m] ? "Bold" : "Linear"} /></button>
        ))}
      </Group>
      <button className="icon-btn" aria-pressed={s.flow} aria-label={s.flow ? "توقف جریان" : "پخش جریان"} title="انیمیشن جریان" onClick={() => s.set({ flow: !s.flow })}>{s.flow ? <Pause size={17} color="currentColor" /> : <Play size={17} color="currentColor" />}</button>
      <span className="h-6 w-px bg-line-strong" />
      <Group label="انتخاب محدوده">
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "polygon"} title="کشیدن چندضلعی" aria-label="کشیدن چندضلعی" onClick={() => s.set({ drawing: s.drawing === "polygon" ? null : "polygon" })}><Shapes size={15} color="currentColor" /></button>
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "rectangle"} title="کشیدن مستطیل" aria-label="کشیدن مستطیل" onClick={() => s.set({ drawing: s.drawing === "rectangle" ? null : "rectangle" })}><Brush size={15} color="currentColor" /></button>
        <button className="icon-btn size-8!" aria-pressed={s.drawing === "circle"} title="کشیدن دایره" aria-label="کشیدن دایره" onClick={() => s.set({ drawing: s.drawing === "circle" ? null : "circle" })}><RecordCircle size={15} color="currentColor" /></button>
        {s.area && <button className="icon-btn size-8!" title="پاک کردن محدوده" aria-label="پاک کردن محدوده" onClick={() => s.set({ area: null })}><Trash size={15} color="currentColor" /></button>}
      </Group>
      <Pop icon={<ExportSquare size={16} color="currentColor" />} label="خروجی">
        <Opt on={false} hint="PDF" onClick={() => window.print()}><span className="flex items-center gap-2"><Printer size={15} color="currentColor" />گزارش تحلیل</span></Opt>
        <Opt on={false} hint="CSV" onClick={() => exportCsv()}><span className="flex items-center gap-2"><DocumentDownload size={15} color="currentColor" />جدول تخصیص مسیرها</span></Opt>
        <Opt on={false} hint="PNG" onClick={() => exportPng()}><span className="flex items-center gap-2"><Gallery size={15} color="currentColor" />تصویر نقشه</span></Opt>
        <Opt on={false} hint="JSON" onClick={() => exportJson()}><span className="flex items-center gap-2"><Code size={15} color="currentColor" />سناریو برای بازگشایی</span></Opt>
        <Opt on={false} onClick={() => navigator.clipboard?.writeText(briefText())}><span className="flex items-center gap-2"><TextBlock size={15} color="currentColor" />کپی خلاصه برای پیام</span></Opt>
      </Pop>
    </div>
  );
}

export function briefText() {
  const { result: r, input } = useApp.getState();
  return [`سناریوی ${input.commodity} · ماه ${input.month + 1}`, ...r.explanations.map((e) => `• ${e.title}: ${e.body}`)].join("\n");
}
