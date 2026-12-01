import { commodityFa, gateways, hubs } from "../data/model";
import { periodLabel } from "../engine/calendar";
import { activeNews } from "../engine/plan";
import { fa } from "../engine/scenario";
import { useApp } from "../state";

/** Print-only analysis report (Export → گزارش تحلیل). */
export function Report() {
  const res = useApp((s) => s.res), plan = useApp((s) => s.plan);
  const t = res.totals, b = res.baseTotals;
  return (
    <article className="hidden p-10 text-[12px] leading-6 text-black print:block" dir="rtl">
      <h1 className="text-[22px] font-extrabold">گزارش سناریوی تأمین {plan.commodities.map((c) => commodityFa[c]).join("، ")} · {periodLabel(plan.period)}</h1>
      <p className="text-[11px]">گذرگاه · IAPS · {new Date().toLocaleString("fa-IR")}</p>
      <h2 className="mt-5 text-[15px] font-bold">سناریو در برابر برنامه</h2>
      <table className="mt-2 w-full border-collapse text-[11px]"><thead><tr className="border-b">{["", "تأمین (هزار تن)", "کمبود", "بهای تمام‌شده $/t", "زمان (روز)", "ریسک", "هزینه‌ی کل M$"].map((h) => <th key={h} className="p-1 text-start">{h}</th>)}</tr></thead>
        <tbody>{([["برنامه", b], ["سناریو", t]] as const).map(([n, v]) => <tr key={n} className="border-b"><td className="p-1 font-bold">{n}</td><td>{fa(v.allocated, 1)}</td><td>{fa(v.shortfall, 1)}</td><td>{fa(v.avgLanded, 1)}</td><td>{fa(v.avgEta, 1)}</td><td>{fa(v.avgRisk, 2)}</td><td>{fa(v.costMusd, 1)}</td></tr>)}</tbody></table>
      <h2 className="mt-5 text-[15px] font-bold">اختلال‌ها و راهکارها</h2>
      <ul className="list-disc ps-5">{res.issues.map((i) => <li key={i.id}><b>{i.title}:</b> {i.body}{i.alternatives[0] ? ` راهکار: ${i.alternatives[0].label} (${i.alternatives[0].detail})` : ""}</li>)}</ul>
      <h2 className="mt-5 text-[15px] font-bold">مسیرها</h2>
      <table className="mt-2 w-full border-collapse text-[11px]"><thead><tr className="border-b">{["کالا", "مسیر", "سهم", "برنامه", "$/t", "روز", "ریسک", "توضیح"].map((h) => <th key={h} className="p-1 text-start">{h}</th>)}</tr></thead>
        <tbody>{plan.commodities.flatMap((c) => (res.per[c]?.result.candidates ?? []).map((x) => <tr key={x.route.id} className="border-b"><td className="p-1">{commodityFa[c]}</td><td>{x.route.loadingFa} ← {gateways[x.route.gateway].fa}</td><td>{fa(res.per[c].result.allocations.find((a) => a.id === x.route.id)?.kt ?? 0, 1)}</td><td>{fa(x.planKt, 1)}</td><td>{fa(x.landed, 1)}</td><td>{fa(x.eta, 1)}</td><td>{fa(x.risk, 2)}</td><td>{x.excluded ?? ""}</td></tr>))}</tbody></table>
      <h2 className="mt-5 text-[15px] font-bold">توزیع استانی</h2>
      <p>{res.dom.hubs.map((h) => `${hubs[h.hub].fa}: ${fa(h.received, 1)} از ${fa(h.demand, 1)}`).join(" · ")}</p>
      <h2 className="mt-5 text-[15px] font-bold">فرض‌ها</h2>
      <ul className="list-disc ps-5">
        <li>ظرفیت هر مسیر بین‌المللی = بیشترین حجم ماهانه‌ی برنامه × {fa(plan.headroom, 2)} (داده‌ی ظرفیت در IAPS نیست).</li>
        <li>رویدادهای فعال: {activeNews(plan).map((n) => `${n.title} (${fa((n.level ?? 1) * 100)}٪)`).join("؛ ") || "هیچ"}. رویدادها نمونه‌اند.</li>
        <li>ارسال تجمیعی: {plan.consolidate ? `روشن، ${fa(plan.consolidation.saving * 100)}٪ کرایه و ${fa(plan.consolidation.days)} روز` : "خاموش"}.</li>
      </ul>
    </article>
  );
}
