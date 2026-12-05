import { useEffect, useRef, useState } from "react";
import { ArrowDown2, ArrowLeft2, ArrowRight2, Calendar, Global, Map1, Moon, Sun1, TickSquare } from "iconsax-reactjs";
import { commodityList } from "../data/model";
import { dateLabel, dayToDate, monthPeriod, monthStart, PLAN_DAYS, PLAN_MONTHS, periodDays, periodLabel, TODAY, type Period } from "../engine/calendar";
import { fa } from "../engine/scenario";
import { useApp } from "../state";
import { commColor } from "../map/colors";
import { PanelTabs } from "./Rail";
import { Dock } from "./Dock";
import { MagicStar, Setting4 } from "iconsax-reactjs";

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect width="32" height="32" rx="10" fill="var(--brand)" />
      <path d="M6 21.5c3.2 0 5-1.2 6.6-4.4C14.4 13.4 17 9 25.5 9" stroke="var(--brand-ink)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20.5 6v19M15 16.5h11" stroke="var(--brand-ink)" strokeWidth="1.4" strokeLinecap="round" opacity=".7" />
      <circle cx="6" cy="21.5" r="1.9" fill="var(--brand-ink)" /><circle cx="20.5" cy="9.8" r="1.9" fill="var(--brand-ink)" /><circle cx="25.5" cy="16.5" r="1.6" fill="var(--brand-ink)" />
    </svg>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [open, close]);
  return ref;
}

function CommodityPicker() {
  const plan = useApp((s) => s.plan), setPlan = useApp((s) => s.setPlan);
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const cs = plan.commodities;
  const toggle = (c: string) => {
    const next = cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c];
    if (next.length) setPlan({ commodities: next });
  };
  const all = cs.length === commodityList.length;
  const label = all ? `همه‌ی کالاها · ${fa(cs.length)}` : cs.length === 1 ? commodityList.find((c) => c.code === cs[0])!.fa : `${fa(cs.length)} کالا از ${fa(commodityList.length)}`;
  return (
    <div ref={ref} className="relative">
      <button className="btn gap-2 font-bold text-ink" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="flex -space-x-1 rtl:space-x-reverse">{cs.slice(0, 4).map((c) => <span key={c} className="size-2.5 rounded-full ring-2 ring-[var(--glass-strong)]" style={{ background: commColor(cs, c) }} />)}</span>
        {label}<ArrowDown2 size={14} color="currentColor" />
      </button>
      {open && (
        <div className="island rise absolute top-12 start-0 z-40 w-[320px] p-1.5" style={{ ["--radius" as string]: "18px" }}>
          <div className="flex items-center justify-between px-3 pb-1 pt-2 text-[11.5px] text-ink-3">
            <span className="font-bold text-ink">کالاهای روی نقشه</span>
            <span className="num">{fa(cs.length)} از {fa(commodityList.length)} انتخاب شده</span>
          </div>
          <p className="px-3 pb-1.5 text-[11.5px] leading-5 text-ink-2">پیش‌فرض همه‌ی کالاها دیده می‌شوند. با زدن هر کالا آن را کم یا اضافه کنید؛ بارهای هم‌مسیر خودکار تجمیع می‌شوند.</p>
          <div className="flex flex-wrap gap-1 px-2 pb-1.5">
            <button className="chip h-7!" aria-pressed={all} onClick={() => setPlan({ commodities: commodityList.map((c) => c.code) })}>همه‌ی کالاها</button>
            <button className="chip h-7!" onClick={() => setPlan({ commodities: ["CORN", "BARLEY", "SOYBEAN", "SOYMEAL"] })}>خوراک دام</button>
            <button className="chip h-7!" onClick={() => setPlan({ commodities: ["WHEAT", "RICE", "SUGAR", "EDIBLE_OIL"] })}>سبد خانوار</button>
          </div>
          <ul role="listbox" aria-multiselectable className="max-h-[56vh] overflow-y-auto">
            {commodityList.map((c) => {
              const on = cs.includes(c.code);
              return (
                <li key={c.code}>
                  <button role="option" aria-selected={on} onClick={() => toggle(c.code)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-[13px] ${on ? "bg-brand-soft" : "hover:bg-control-hover"}`}>
                    <span className="grid size-5 place-items-center rounded-md border border-line-strong" style={on ? { background: commColor(cs, c.code), borderColor: "transparent" } : undefined}>{on && <TickSquare size={14} color="#fff" variant="Bold" />}</span>
                    <span className="flex-1 font-semibold">{c.fa}</span>
                    <span className="relative h-1.5 w-16 overflow-hidden rounded-full bg-control"><span className="absolute inset-y-0 start-0 rounded-full bg-brand" style={{ width: `${(c.annualKt / 4800) * 100}%` }} /></span>
                    <span className="num w-20 text-end text-[11px] text-ink-3">{fa(c.annualKt / 1000, 2)} میلیون تن</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

const WEEK = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
// 1 Mordad 1405 is a Thursday: index 5 in a Saturday-first week.
const weekday = (d: number) => (5 + d) % 7;

function PeriodPicker() {
  const period = useApp((s) => s.plan.period), setPlan = useApp((s) => s.setPlan);
  const [open, setOpen] = useState(false);
  const [mi, setMi] = useState(dayToDate(period.from).mi);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const ref = useOutside(open, () => { setOpen(false); setAnchor(null); });
  const apply = (p: Period) => { setPlan({ period: p }); setAnchor(null); setOpen(false); };
  const s = monthStart(mi), n = PLAN_MONTHS[mi].days;
  const lo = anchor != null ? Math.min(anchor, hoverDay ?? anchor) : period.from;
  const hi = anchor != null ? Math.max(anchor, hoverDay ?? anchor) : period.to;
  const presets: [string, Period | null][] = [
    ["این ماه", monthPeriod(dayToDate(TODAY).mi)],
    ["۳۰ روز آینده", { from: TODAY, to: Math.min(PLAN_DAYS - 1, TODAY + 29) }],
    ["سه ماه آینده", { from: monthStart(dayToDate(TODAY).mi), to: monthStart(Math.min(11, dayToDate(TODAY).mi + 2)) + PLAN_MONTHS[Math.min(11, dayToDate(TODAY).mi + 2)].days - 1 }],
    ["کل سال برنامه", { from: 0, to: PLAN_DAYS - 1 }],
    ["۱۰ سال گذشته", null],
    ["۵۰ سال گذشته", null],
  ];
  return (
    <div ref={ref} className="relative">
      <button className="btn gap-2 font-semibold text-ink" aria-expanded={open} onClick={() => { setOpen((o) => !o); setMi(dayToDate(period.from).mi); }}>
        <Calendar size={16} color="currentColor" /><span className="num">{periodLabel(period)}</span><span className="num text-[11px] font-normal text-ink-3 max-xl:hidden">{fa(periodDays(period))} روز</span><ArrowDown2 size={14} color="currentColor" />
      </button>
      {open && (
        <div className="island rise absolute top-12 start-0 z-40 w-[330px] p-3" style={{ ["--radius" as string]: "18px" }} role="dialog" aria-label="انتخاب بازه‌ی زمانی">
          <div className="flex flex-wrap gap-1">
            {presets.map(([l, p]) => (
              <button key={l} className="chip h-7!" disabled={!p} title={p ? undefined : "داده‌ی IAPS فقط ۱۲ ماه برنامه (مرداد ۱۴۰۵ تا تیر ۱۴۰۶) را دارد"} style={!p ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
                aria-pressed={!!p && p.from === period.from && p.to === period.to} onClick={() => p && apply(p)}>{l}</button>
            ))}
          </div>
          <p className="mt-1.5 text-[10.5px] leading-5 text-ink-3">بازه‌های چندساله نیاز به داده‌ی تاریخی دارند که در IAPS نیست.</p>
          <div className="mt-2 flex items-center justify-between">
            <button className="icon-btn size-8!" aria-label="ماه قبل" disabled={mi === 0} onClick={() => setMi(mi - 1)}><ArrowRight2 size={15} color="currentColor" /></button>
            <span className="num text-[13px] font-bold">{PLAN_MONTHS[mi].name} {fa(PLAN_MONTHS[mi].y).replace(/٬/g, "")}</span>
            <button className="icon-btn size-8!" aria-label="ماه بعد" disabled={mi === 11} onClick={() => setMi(mi + 1)}><ArrowLeft2 size={15} color="currentColor" /></button>
          </div>
          <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center text-[11px] text-ink-3">{WEEK.map((w) => <span key={w}>{w}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-y-0.5" onMouseLeave={() => setHoverDay(null)}>
            {Array.from({ length: weekday(s) }, (_, i) => <span key={`e${i}`} />)}
            {Array.from({ length: n }, (_, i) => {
              const d = s + i, inR = d >= lo && d <= hi, edge = d === lo || d === hi;
              return (
                <button key={d} onMouseEnter={() => setHoverDay(d)}
                  onClick={() => { if (anchor == null) setAnchor(d); else apply({ from: Math.min(anchor, d), to: Math.max(anchor, d) }); }}
                  className={`num h-8 text-[12px] ${edge ? "rounded-lg bg-brand font-bold text-brand-ink" : inR ? "bg-brand-soft font-semibold" : "rounded-lg hover:bg-control-hover"}`}
                  aria-label={dateLabel(d)} aria-pressed={inR}>
                  <span className={d === TODAY ? "underline decoration-2 underline-offset-4" : ""}>{fa(i + 1)}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-3">
            <span>{anchor == null ? "روز آغاز را بزنید، سپس روز پایان" : `از ${dateLabel(anchor, false)}… روز پایان را بزنید`}</span>
            <button className="chip h-7!" onClick={() => apply(monthPeriod(mi))}>کل {PLAN_MONTHS[mi].name}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TopBar() {
  const page = useApp((s) => s.page), theme = useApp((s) => s.theme), set = useApp((s) => s.set), assistant = useApp((s) => s.assistant);
  const [more, setMore] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("gz-theme", theme);
  }, [theme]);
  return (
    <header className="gz-top island no-print pointer-events-auto absolute inset-x-0 top-3 z-30 flex flex-col px-3" style={{ ["--radius" as string]: "22px", insetInline: 12 }}>
      <div className="flex h-14 items-center gap-1.5">
      <div className="flex items-center gap-2.5 ps-1 pe-2">
        <Mark />
        <div className="leading-tight max-md:hidden">
          <div className="text-[15px] font-extrabold tracking-tight">گذرگاه</div>
          <div className="text-[10.5px] text-ink-3 max-lg:hidden">اطلس سناریوی کالاهای اساسی</div>
        </div>
      </div>
      <span className="h-6 w-px bg-line-strong" />
      <nav className="flex gap-1 px-1" role="tablist" aria-label="صفحه">
        <button role="tab" aria-selected={page === "global"} className="btn" onClick={() => set({ page: "global", selection: null, history: [] })}><Global size={16} color="currentColor" /><span className="max-md:hidden">کریدور جهانی</span><span className="md:hidden">جهانی</span></button>
        <button role="tab" aria-selected={page === "domestic"} className="btn" onClick={() => set({ page: "domestic", selection: null, history: [] })}><Map1 size={16} color="currentColor" /><span className="max-md:hidden">توزیع داخلی</span><span className="md:hidden">داخلی</span></button>
      </nav>
      <span className="h-6 w-px bg-line-strong" />
      <PanelTabs />
      <span className="h-6 w-px bg-line-strong" />
      <CommodityPicker />
      <PeriodPicker />
      <span className="flex-1" />
      <button className="btn h-9! gap-1.5 border border-line font-semibold text-ink" aria-expanded={more} onClick={() => setMore(!more)}><Setting4 size={16} color="currentColor" />{more ? "بستن فیلترها" : "فیلترها و نما"}<ArrowDown2 size={13} color="currentColor" className={more ? "rotate-180 transition-transform" : "transition-transform"} /></button>
      <button className="icon-btn ms-1" aria-pressed={assistant} aria-label="دستیار سناریو" title="دستیار سناریو" onClick={() => set({ assistant: !assistant })}><MagicStar size={18} color="currentColor" variant={assistant ? "Bold" : "Linear"} /></button>
      <button className="icon-btn" aria-label={theme === "dark" ? "حالت روشن" : "حالت تیره"} onClick={() => set({ theme: theme === "dark" ? "light" : "dark" })}>
        {theme === "dark" ? <Sun1 size={18} color="currentColor" /> : <Moon size={18} color="currentColor" />}
      </button>
      </div>
      {more && <div className="more-row flex min-h-12 items-center border-t border-line py-1.5"><Dock /></div>}
    </header>
  );
}
