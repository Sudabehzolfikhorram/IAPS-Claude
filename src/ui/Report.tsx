import { commodityFa, gateways, hubs, months } from "../data/model";
import { fa } from "../engine/scenario";
import { useApp } from "../state";

/** Print-only analysis report (Export → گزارش تحلیل). */
export function Report() {
  const { result: r, baseline: b, input, domResult } = useApp();
  return (
    <article className="hidden p-10 text-[12px] leading-6 text-black print:block" dir="rtl">
      <h1 className="text-[22px] font-extrabold">گزارش سناریوی تأمین {commodityFa[input.commodity]} · {months[input.month]}</h1>
      <p className="text-[11px]">گذرگاه · IAPS · {new Date().toLocaleString("fa-IR")} · داده: API کریدور جهانی و توزیع داخلی IAPS (استخراج ۱۰ آذر ۱۴۰۵)</p>
      <h2 className="mt-5 text-[15px] font-bold">خلاصه</h2>
      <ul className="list-disc ps-5">{r.explanations.map((e, i) => <li key={i}><b>{e.title}:</b> {e.body}</li>)}</ul>
      <h2 className="mt-5 text-[15px] font-bold">سناریو در برابر برنامه</h2>
      <table className="mt-2 w-full border-collapse text-[11px]"><thead><tr className="border-b">{["", "تأمین (هزار تن)", "کمبود", "بهای تمام‌شده $/t", "زمان (روز)", "ریسک"].map((h) => <th key={h} className="p-1 text-start">{h}</th>)}</tr></thead>
        <tbody>{[["برنامه", b], ["سناریو", r]].map(([n, x]) => { const v = x as typeof r; return <tr key={n as string} className="border-b"><td className="p-1 font-bold">{n as string}</td><td>{fa(v.allocatedKt, 1)}</td><td>{fa(Math.max(0, input.targetKt - v.allocatedKt), 1)}</td><td>{fa(v.avgLanded, 1)}</td><td>{fa(v.avgEta, 1)}</td><td>{fa(v.avgRisk, 2)}</td></tr>; })}</tbody></table>
      <h2 className="mt-5 text-[15px] font-bold">مسیرها</h2>
      <table className="mt-2 w-full border-collapse text-[11px]"><thead><tr className="border-b">{["مسیر", "سهم", "برنامه", "$/t", "روز", "ریسک", "توضیح"].map((h) => <th key={h} className="p-1 text-start">{h}</th>)}</tr></thead>
        <tbody>{r.candidates.map((c) => <tr key={c.route.id} className="border-b"><td className="p-1">{c.route.loadingFa} ← {gateways[c.route.gateway].fa}</td><td>{fa(r.allocations.find((a) => a.id === c.route.id)?.kt ?? 0, 1)}</td><td>{fa(c.planKt, 1)}</td><td>{fa(c.landed, 1)}</td><td>{fa(c.eta, 1)}</td><td>{fa(c.risk, 2)}</td><td>{c.excluded ?? ""}</td></tr>)}</tbody></table>
      <h2 className="mt-5 text-[15px] font-bold">توزیع استانی</h2>
      <p>{domResult.hubs.map((h) => `${hubs[h.hub].fa}: ${fa(h.received, 1)} از ${fa(h.demand, 1)}`).join(" · ")}</p>
      <h2 className="mt-5 text-[15px] font-bold">فرض‌ها و محدودیت‌ها</h2>
      <ul className="list-disc ps-5">
        <li>ظرفیت هر مسیر بین‌المللی = بیشترین حجم ماهانه برنامه × {fa(input.headroom, 2)} (داده ظرفیت در IAPS نیست).</li>
        <li>سهم استان‌ها از نیاز، از توزیع سالانه برنامه هر کالا گرفته شده است.</li>
        <li>اخبار فعال: {input.news.length ? input.news.map((n) => n.title).join("؛ ") : "هیچ"} (خبرهای نمونه، اثر فرضی).</li>
        <li>وزن تصمیم: هزینه {fa(input.weights.cost, 2)}، ریسک {fa(input.weights.risk, 2)}، زمان {fa(input.weights.time, 2)}.</li>
      </ul>
    </article>
  );
}
