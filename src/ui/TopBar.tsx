import { useEffect, useRef, useState } from "react";
import { ArrowDown2, ArrowLeft2, ArrowRight2, Moon, Sun1, Global, Map1, TickCircle } from "iconsax-reactjs";
import { commodityList, months } from "../data/model";
import { fa } from "../engine/scenario";
import { useApp } from "../state";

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

export function TopBar() {
  const { page, theme, input, set, patch } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("gz-theme", theme);
  }, [theme]);
  const cur = commodityList.find((c) => c.code === input.commodity)!;
  return (
    <header className="gz-top island no-print pointer-events-auto absolute inset-x-0 top-4 z-20 mx-auto flex h-14 w-fit max-w-[calc(100vw-16px)] items-center gap-1.5 px-2.5" style={{ ["--radius" as string]: "999px" }}>
      <div className="flex items-center gap-2.5 ps-1 pe-3">
        <Mark />
        <div className="leading-tight max-md:hidden">
          <div className="text-[15px] font-extrabold tracking-tight">گذرگاه</div>
          <div className="text-[10.5px] text-ink-3 max-lg:hidden">اطلس سناریوی کالاهای اساسی</div>
        </div>
      </div>
      <span className="h-6 w-px bg-line-strong" />
      <nav className="flex gap-1 px-1" role="tablist" aria-label="صفحه">
        <button role="tab" aria-selected={page === "global"} className="btn" onClick={() => set({ page: "global", selection: null })}><Global size={16} color="currentColor" /><span className="max-md:hidden">کریدور جهانی</span><span className="md:hidden">جهانی</span></button>
        <button role="tab" aria-selected={page === "domestic"} className="btn" onClick={() => set({ page: "domestic", selection: null })}><Map1 size={16} color="currentColor" /><span className="max-md:hidden">توزیع داخلی</span><span className="md:hidden">داخلی</span></button>
      </nav>
      <span className="h-6 w-px bg-line-strong" />
      <div ref={ref} className="relative">
        <button className="btn gap-2 font-semibold text-ink" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {cur.fa}<span className="num text-[11px] font-normal text-ink-3 max-xl:hidden">{fa(cur.annualKt / 1000, 2)} میلیون تن در سال</span><ArrowDown2 size={14} color="currentColor" />
        </button>
        {open && (
          <ul role="listbox" className="island rise absolute top-12 start-0 z-40 w-[300px] p-1.5" style={{ ["--radius" as string]: "18px" }}>
            {commodityList.map((c) => (
              <li key={c.code}>
                <button role="option" aria-selected={c.code === input.commodity} onClick={() => { patch({ commodity: c.code }); set({ selection: null }); setOpen(false); }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-[13px] hover:bg-control-hover">
                  <span className="flex-1 font-medium">{c.fa}</span>
                  <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-control"><span className="absolute inset-y-0 start-0 rounded-full bg-brand" style={{ width: `${(c.annualKt / 4800) * 100}%` }} /></span>
                  <span className="num w-14 text-end text-[11px] text-ink-3">{fa(c.annualKt / 1000, 2)} Mt</span>
                  {c.code === input.commodity && <TickCircle size={16} color="var(--brand)" variant="Bold" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center gap-0.5 rounded-full bg-control p-0.5">
        <button className="icon-btn size-7!" aria-label="ماه قبل" disabled={input.month === 0} onClick={() => patch({ month: input.month - 1 })}><ArrowRight2 size={14} color="currentColor" /></button>
        <span className="num min-w-[76px] text-center text-[12.5px] font-semibold">{months[input.month]}</span>
        <button className="icon-btn size-7!" aria-label="ماه بعد" disabled={input.month === 11} onClick={() => patch({ month: input.month + 1 })}><ArrowLeft2 size={14} color="currentColor" /></button>
      </div>
      <button className="icon-btn ms-1" aria-label={theme === "dark" ? "حالت روشن" : "حالت تیره"} onClick={() => set({ theme: theme === "dark" ? "light" : "dark" })}>
        {theme === "dark" ? <Sun1 size={18} color="currentColor" /> : <Moon size={18} color="currentColor" />}
      </button>
    </header>
  );
}
