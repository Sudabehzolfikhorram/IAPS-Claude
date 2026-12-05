import { useEffect, useRef, useState } from "react";
import { CloseCircle, MessageText1, Send2 } from "iconsax-reactjs";
import { commodityFa, commodityList, gateways, hubs, networkCountries } from "../data/model";
import { provinces } from "../data/iran";
import { fa } from "../engine/scenario";
import { periodLabel } from "../engine/calendar";
import { useApp } from "../state";

interface Msg { who: "me" | "ai"; text: string; actions?: { label: string; run: () => void }[] }

const digits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const totalsLine = () => { const t = useApp.getState().res.totals; return `تأمین ${fa(t.coverage * 100)}٪، کمبود ${fa(t.shortfall, 1)} هزار تن، بها ${fa(t.avgLanded, 1)} دلار بر تن، زمان ${fa(t.avgEta, 1)} روز، ریسک ${fa(t.avgRisk, 2)}.`; };

/** Reads the question against the live scenario and acts on the map. Rule-based on purpose: every answer comes from the engine's own numbers. */
function answer(q0: string): Msg {
  const q = digits(q0.trim());
  const st = useApp.getState();
  const { plan, res } = st;
  const before = res.totals;
  const delta = () => { const a = useApp.getState().res.totals; return `قبل: ${fa(before.coverage * 100)}٪ تأمین و ${fa(before.avgLanded, 1)} دلار؛ حالا: ${fa(a.coverage * 100)}٪ و ${fa(a.avgLanded, 1)} دلار.`; };

  // Country what-if
  const country = Object.entries(networkCountries).find(([k, c]) => k !== "IRN" && q.includes(c.fa));
  if (country && /(بسته|اختلال|جنگ|تحریم|اگر|قطع|مشکل)/.test(q)) {
    const [iso, c] = country;
    const sev = /(کامل|کلا|کلاً|بسته)/.test(q) ? 1 : 0.6;
    st.setPlan({ countryEvents: [...plan.countryEvents.filter((e) => e.iso !== iso), { iso, severity: sev }] });
    st.select({ kind: "country", iso });
    const issues = useApp.getState().res.issues.filter((i) => i.tone === "bad" || i.tone === "warn").slice(0, 2);
    return { who: "ai", text: `اختلال ${sev === 1 ? "کامل" : "۶۰ درصدی"} در ${c.fa} را در سناریو گذاشتم. ${delta()}${issues.length ? ` مهم‌ترین اثر: ${issues.map((i) => i.title).join("؛ ")}.` : ""}`,
      actions: [{ label: "دیدن راهکارها", run: () => useApp.getState().set({ panel: "issues" }) }, { label: "برداشتن اختلال", run: () => useApp.getState().setPlan({ countryEvents: useApp.getState().plan.countryEvents.filter((e) => e.iso !== iso) }) }] };
  }
  // Delivery window, e.g. "۳ روزه چقدر می‌رسد"
  const days = q.match(/(\d+)\s*(روز|روزه)/);
  if (days) {
    const n = Number(days[1]);
    st.setPlan({ maxDays: n });
    const r = useApp.getState().res;
    const first = r.issues.find((i) => i.id.startsWith("short-"));
    return { who: "ai", text: `سقف زمان را ${fa(n)} روز گذاشتم. ${totalsLine()}${first ? ` ${first.body}` : ""}`, actions: first?.alternatives[0] && Object.keys(first.alternatives[0].patch).length ? [{ label: first.alternatives[0].label, run: () => useApp.getState().setPlan(first.alternatives[0].patch) }] : undefined };
  }
  // Objective
  if (/ارزان/.test(q)) { st.setPlan({ weights: { cost: 1, risk: 0.1, time: 0.1 } }); return { who: "ai", text: `وزن تصمیم را روی هزینه گذاشتم. ${delta()}` }; }
  if (/(سریع|زودتر|فوری)/.test(q)) { st.setPlan({ weights: { cost: 0.1, risk: 0.1, time: 1 } }); return { who: "ai", text: `وزن تصمیم را روی زمان گذاشتم. ${delta()}` }; }
  if (/(امن|کم‌ریسک|کم ریسک|ریسک کمتر)/.test(q)) { st.setPlan({ weights: { cost: 0.1, risk: 1, time: 0.1 } }); return { who: "ai", text: `وزن تصمیم را روی ریسک گذاشتم. ${delta()}` }; }
  // Add commodities
  const comms = commodityList.filter((c) => q.includes(c.fa) || (c.code === "CORN" && q.includes("ذرت")) || (c.code === "SOYMEAL" && q.includes("کنجاله")));
  if (comms.length && /(اضافه|هم|با|کنار|همراه|تجمیع)/.test(q)) {
    const next = [...new Set([...plan.commodities, ...comms.map((c) => c.code)])];
    st.setPlan({ commodities: next, consolidate: true });
    const r = useApp.getState().res;
    return { who: "ai", text: `کالاها: ${next.map((c) => commodityFa[c]).join("، ")}. ${r.consolidations.length ? `${fa(r.consolidations.length)} کریدور مشترک پیدا شد و ارسال تجمیعی حدود ${fa(r.consolidations.reduce((a, k) => a + k.savingMusd, 0), 2)} میلیون دلار صرفه‌جویی می‌کند.` : "کریدور مشترکی برای تجمیع نیست."} ${totalsLine()}` };
  }
  // Province
  const prov = provinces.features.find((f) => q.includes(f.properties.fa));
  if (prov) {
    st.set({ page: "domestic" });
    st.select({ kind: "province", id: prov.properties.id });
    const h = res.dom.hubs.find((x) => x.hub === prov.properties.hub);
    return { who: "ai", text: h ? `استان ${prov.properties.fa} از انبار ${hubs[h.hub].fa} تأمین می‌شود: ${fa(h.received, 1)} از ${fa(h.demand, 1)} هزار تن (${fa(h.pct * 100)}٪).${h.shortfall > 0.5 ? " جزئیات و راهکار را در کارت پایین صفحه آورده‌ام." : ""}` : `استان ${prov.properties.fa} را روی نقشه نشان دادم.` };
  }
  // Why shortage / problems
  if (/(کمبود|چرا|مشکل|اختلال|خطر)/.test(q)) {
    const bad = res.issues.filter((i) => i.tone === "bad" || i.tone === "warn");
    if (!bad.length) return { who: "ai", text: `در این سناریو مشکلی نیست. ${totalsLine()}` };
    st.set({ panel: "issues" });
    return { who: "ai", text: bad.slice(0, 3).map((i) => `• ${i.title}: ${i.alternatives[0] ? `راهکار اول «${i.alternatives[0].label}»` : i.body}`).join("\n"),
      actions: bad[0].alternatives[0] && Object.keys(bad[0].alternatives[0].patch).length ? [{ label: `اعمال: ${bad[0].alternatives[0].label}`, run: () => useApp.getState().setPlan(bad[0].alternatives[0].patch) }] : undefined };
  }
  // Best route
  if (/(بهترین|پیشنهاد|کدام مسیر|مسیر اصلی)/.test(q)) {
    const lines = plan.commodities.map((c) => { const a = [...(res.per[c]?.result.allocations ?? [])].sort((x, y) => y.kt - x.kt)[0]; return a ? `${commodityFa[c]}: ${a.adj.route.loadingFa} ← ${gateways[a.adj.route.gateway].fa} با ${fa(a.kt, 1)} هزار تن، ${fa(a.adj.eta, 1)} روز` : `${commodityFa[c]}: مسیری بار نمی‌برد`; });
    const top = [...(res.per[plan.commodities[0]]?.result.allocations ?? [])].sort((x, y) => y.kt - x.kt)[0];
    if (top) st.select({ kind: "route", id: top.id });
    return { who: "ai", text: lines.join("\n"), actions: top ? [{ label: "دنبال کردن محموله", run: () => useApp.getState().set({ follow: true }) }] : undefined };
  }
  if (/(مقایسه|برنامه)/.test(q)) { st.compareWith("plan"); return { who: "ai", text: `مقایسه‌ی کشویی با برنامه‌ی IAPS را باز کردم. ${totalsLine()}` }; }
  if (/(ذخیره)/.test(q)) { st.saveScenario(`سناریوی گفت‌وگو`); return { who: "ai", text: "سناریوی فعلی را ذخیره کردم. از پنل «سناریوهای ذخیره‌شده» می‌توانید آن را اصلی کنید." }; }
  if (/(خلاصه|وضعیت|نتیجه)/.test(q)) return { who: "ai", text: `${plan.commodities.map((c) => commodityFa[c]).join("، ")} · ${periodLabel(plan.period)}: ${totalsLine()}` };
  return { who: "ai", text: "این‌ها را می‌فهمم: «اگر آذربایجان بسته شود؟»، «۳ روزه چقدر جو می‌رسد؟»، «ذرت را هم اضافه کن»، «ارزان‌ترین گزینه»، «چرا کمبود داریم؟»، «بهترین مسیر»، «وضعیت تهران»، «مقایسه با برنامه»." };
}

const SUGGEST = ["چرا کمبود داریم؟", "اگر آذربایجان بسته شود؟", "۳ روزه چقدر می‌رسد؟", "ذرت را هم اضافه کن", "بهترین مسیر", "وضعیت تهران"];

/** Reveals text a few characters at a time. */
function Typer({ text, onDone, onTick }: { text: string; onDone: () => void; onTick: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) { onDone(); return; }
    const t = window.setTimeout(() => { setN((x) => Math.min(text.length, x + 3)); onTick(); }, 16);
    return () => window.clearTimeout(t);
  }, [n, text]);
  return <>{text.slice(0, n)}<span className="caret" /></>;
}

const hello: Msg = { who: "ai", text: "سلام. درباره‌ی همین سناریو بپرسید یا بگویید چه چیزی را بیازمایم. هر پاسخ مستقیم از عددهای موتور محاسبه می‌آید و روی نقشه هم نشان داده می‌شود." };
// One conversation shared by the side panel and the full-screen view.
let shared: Msg[] = [hello];

/** Messages, suggestions and the input box. */
export function Chat({ suggest = SUGGEST, compact = false }: { suggest?: string[]; compact?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>(shared);
  const [q, setQ] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { shared = msgs; end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);
  const [thinking, setThinking] = useState(false);
  const [typed, setTyped] = useState<number | null>(null);
  const ask = (text: string) => {
    if (!text.trim() || thinking) return;
    setMsgs((m) => [...m, { who: "me", text }]); setQ(""); setThinking(true);
    // A short "analysing" beat, then the answer types itself out.
    window.setTimeout(() => { const a = answer(text); setThinking(false); setMsgs((m) => { setTyped(m.length); return [...m, a]; }); }, 900 + Math.random() * 700);
  };
  useEffect(() => { if (thinking) end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [thinking]);
  return (
    <>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.who === "me" ? "justify-start" : "justify-end"}`}>
            <div className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3 py-2 text-[12.5px] leading-6 ${m.who === "me" ? "bg-brand text-brand-ink" : "bg-control"}`}>
              {typed === i ? <Typer text={m.text} onDone={() => setTyped(null)} onTick={() => end.current?.scrollIntoView({ block: "end" })} /> : m.text}
              {typed !== i && m.actions && <div className="mt-1.5 flex flex-wrap gap-1">{m.actions.map((a) => <button key={a.label} className="chip h-7! bg-[var(--glass-strong)]!" onClick={a.run}>{a.label}</button>)}</div>}
            </div>
          </div>
        ))}
        {thinking && <div className="flex justify-end"><div className="flex items-center gap-2 rounded-2xl bg-control px-3 py-2 text-[12px] text-ink-3"><span className="dots"><i /><i /><i /></span>در حال تحلیل سناریو…</div></div>}
        <div ref={end} />
      </div>
      <div className={`flex flex-wrap gap-1 px-3 pb-2 ${compact ? "max-h-20 overflow-y-auto" : ""}`}>{suggest.map((s) => <button key={s} className="chip h-7!" onClick={() => ask(s)}>{s}</button>)}</div>
      <form className="flex items-center gap-1.5 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input className="field h-10! flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="بپرسید یا دستور دهید…" aria-label="پیام به دستیار" />
        <button className="btn btn-primary size-10! justify-center p-0!" aria-label="ارسال"><Send2 size={17} color="currentColor" variant="Bold" /></button>
      </form>
    </>
  );
}

export function Assistant() {
  const open = useApp((s) => s.assistant), set = useApp((s) => s.set), full = useApp((s) => s.full);
  if (!open || full) return null;
  return (
    <aside className="gz-assist island no-print pointer-events-auto rise" aria-label="دستیار سناریو">
      <div className="flex items-start gap-2 border-b border-line p-4 pb-3">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-soft"><MessageText1 size={18} color="var(--brand)" variant="Bold" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-extrabold">دستیار سناریو</h2>
          <p className="text-[11px] leading-5 text-ink-3">قاعده‌محور و روی همین داده؛ مدل زبانی نیست و چیزی را حدس نمی‌زند.</p>
        </div>
        <button className="icon-btn" aria-label="بستن دستیار" onClick={() => set({ assistant: false })}><CloseCircle size={18} color="currentColor" /></button>
      </div>
      <Chat />
    </aside>
  );
}
