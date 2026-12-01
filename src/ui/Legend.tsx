import { useApp } from "../state";
import { ModeIcon } from "./icons";
import type { Mode } from "../data/model";

export function Legend() {
  const colorBy = useApp((s) => s.colorBy), area = useApp((s) => s.area), drawing = useApp((s) => s.drawing);
  const modes: [Mode, string][] = [["sea", "دریایی"], ["rail", "ریلی"], ["road", "جاده‌ای"], ["reefer", "یخچالی"]];
  return (
    <div className="island no-print pointer-events-auto relative shrink-0 px-3.5 py-2.5 text-[11.5px] max-md:hidden" style={{ ["--radius" as string]: "18px" }}>
      {drawing && <div className="mb-1.5 font-semibold text-brand">روی نقشه بکشید؛ دوبار کلیک برای پایان چندضلعی</div>}
      {area && !drawing && <div className="mb-1.5 font-semibold text-brand">فقط مسیرهایی که از محدوده رد می‌شوند پررنگ‌اند</div>}
      {colorBy === "mode" && <div className="flex gap-3">{modes.map(([m, l]) => <span key={m} className="flex items-center gap-1.5"><span className="grid size-5 place-items-center rounded-full" style={{ background: `var(--${m})` }}><ModeIcon mode={m} size={11} variant="Bold" color="#fff" /></span>{l}</span>)}</div>}
      {colorBy === "risk" && <div className="flex items-center gap-2"><span>ریسک کم</span><span className="h-2 w-32 rounded-full" style={{ background: "linear-gradient(to left, var(--ok), var(--warn), var(--bad))" }} /><span>ریسک زیاد</span></div>}
      {colorBy === "scenario" && <div className="flex gap-3"><span className="flex items-center gap-1.5"><i className="h-1 w-5 rounded bg-brand" />در سناریو</span><span className="flex items-center gap-1.5"><i className="h-1 w-5 rounded bg-bad" />کنار رفته</span><span className="flex items-center gap-1.5"><i className="h-1 w-5 rounded bg-ink-3" />بی‌استفاده</span></div>}
      {colorBy === "family" && <div className="text-ink-2">هر رنگ یک خانواده کریدور: خزر، آسیای میانه، قفقاز، ترکیه، عراق، پاکستان</div>}
      <div className="mt-1 text-[10.5px] text-ink-3">ضخامت خط = حجم · نقطه‌های متحرک = جریان کالا</div>
    </div>
  );
}
