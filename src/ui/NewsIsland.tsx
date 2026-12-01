import { useState } from "react";
import { ArrowDown2, Flash } from "iconsax-reactjs";
import { NEWS } from "../engine/news";
import { useApp } from "../state";

const TOPIC: Record<string, string> = { fx: "ارز", fuel: "سوخت", conflict: "جنگ", weather: "آب‌وهوا", transit: "ترانزیت", insurance: "بیمه" };

export function NewsIsland() {
  const { newsOn, toggleNews } = useApp();
  const [open, setOpen] = useState(false);
  const active = NEWS.filter((n) => newsOn[n.id]).length;
  return (
    <aside className="island no-print pointer-events-auto relative shrink-0" aria-label="اخبار اثرگذار">
      <button className="flex w-full items-center gap-2 px-4 py-3 text-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Flash size={16} color="var(--warn)" variant="Bold" />
        <span className="flex-1 text-[13px] font-bold">اخبار اثرگذار</span>
        <span className="text-[11px] text-ink-3">{active ? `${active} خبر در تحلیل` : "هیچ خبری در تحلیل نیست"}</span>
        <ArrowDown2 size={14} color="currentColor" className={`text-ink-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="max-h-[min(300px,34vh)] space-y-1 overflow-y-auto px-2 pb-2 rise">
          {NEWS.map((n) => (
            <li key={n.id}>
              <label className={`flex cursor-pointer gap-2.5 rounded-2xl p-2.5 ${newsOn[n.id] ? "bg-brand-soft" : "hover:bg-control-hover"}`}>
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--brand)]" checked={!!newsOn[n.id]} onChange={() => toggleNews(n.id)} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[10.5px] text-ink-3"><span className="rounded-full bg-control px-1.5 py-px font-semibold text-ink-2">{TOPIC[n.topic]}</span>{n.when} · {n.source}</span>
                  <span className="mt-0.5 block text-[12.5px] font-semibold leading-5">{n.title}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-5 text-ink-2">{n.impact}</span>
                </span>
              </label>
            </li>
          ))}
          <li className="px-2.5 pt-1 text-[10.5px] leading-5 text-ink-3">این‌ها خبرهای نمونه‌اند و اثرشان فرض قابل‌ویرایش است؛ در نسخه واقعی از سرویس خبر خوانده می‌شوند.</li>
        </ul>
      )}
    </aside>
  );
}
