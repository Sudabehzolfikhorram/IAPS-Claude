import { useState } from "react";
import { CloseCircle, Trash, Edit2 } from "iconsax-reactjs";
import { commodityFa, countryFa, domLinks, gateways, hubs, loadingCountryIso, modeFa, networkCountries, routes, statusFa } from "../data/model";
import { fa } from "../engine/scenario";
import { useApp } from "../state";
import { ModeIcon } from "./icons";

export function Inspector() {
  const sel = useApp((s) => s.selection);
  const set = useApp((s) => s.set);
  if (!sel) return null;
  return (
    <section className="gz-inspector island no-print pointer-events-auto absolute left-1/2 z-20 -translate-x-1/2 rise" aria-label="جزئیات">
      <button className="icon-btn absolute end-2 top-2" aria-label="بستن" onClick={() => set({ selection: null })}><CloseCircle size={18} color="currentColor" /></button>
      <div className="max-h-[34vh] overflow-y-auto p-4">
        {sel.kind === "route" && <RouteCard id={sel.id} />}
        {sel.kind === "country" && <CountryCard iso={sel.iso} name={sel.name} />}
        {sel.kind === "gateway" && <GatewayCard id={sel.id} />}
        {sel.kind === "hub" && <HubCard id={sel.id} />}
        {sel.kind === "domlink" && <DomLinkCard id={sel.id} />}
      </div>
    </section>
  );
}

function Stat({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return <div className="well px-3 py-2"><div className="text-[10.5px] text-ink-3">{k}</div><div className="num text-[14px] font-bold" style={tone ? { color: `var(--${tone})` } : undefined}>{v}</div></div>;
}

function RouteCard({ id }: { id: string }) {
  const { result } = useApp();
  const r = routes.find((x) => x.id === id);
  const c = result.candidates.find((x) => x.route.id === id);
  if (!r || !c) return <p className="text-[13px] text-ink-2">این مسیر برای کالا یا ماه انتخاب‌شده فعال نیست.</p>;
  return <RouteCardBody id={id} />;
}

function RouteCardBody({ id }: { id: string }) {
  const { result, input, patch } = useApp();
  const r = routes.find((x) => x.id === id)!;
  const c = result.candidates.find((x) => x.route.id === id)!;
  const a = result.allocations.find((x) => x.id === id);
  const o = input.overrides[id] ?? {};
  const setO = (p: Partial<typeof o>) => patch({ overrides: { ...input.overrides, [id]: { ...o, ...p } } });
  const kmTot = r.legs.reduce((s, l) => s + l.km, 0);
  const [edit, setEdit] = useState(false);
  return (
    <>
      <div className="pe-8">
        <div className="text-[12px] text-ink-3">{commodityFa[r.commodity]} · {countryFa[r.country] ?? r.country} · <span style={{ color: statusFa[r.status]?.tone === "bad" ? "var(--bad)" : undefined }}>{statusFa[r.status]?.fa}</span></div>
        <h3 className="text-[18px] font-extrabold">{r.loadingFa} ← {gateways[r.gateway].fa}</h3>
      </div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
        <Stat k="سهم سناریو" v={`${fa(a?.kt ?? 0, 1)} kt`} />
        <Stat k="برنامه ماه" v={`${fa(c.planKt, 1)} kt`} />
        <Stat k="بهای تمام‌شده" v={`${fa(c.landed, 1)} $`} />
        <Stat k="زمان" v={`${fa(c.eta, 1)} روز`} />
        <Stat k="ریسک" v={fa(c.risk, 2)} tone={c.risk > 0.5 ? "bad" : undefined} />
      </div>
      {/* Leg strip: proportional to distance, each leg in its mode color */}
      <div className="mt-4">
        <div className="flex h-9 overflow-hidden rounded-xl">
          {r.legs.map((l, i) => (
            <div key={i} title={`${l.from} ← ${l.to}`} className="flex min-w-9 items-center justify-center gap-1 border-s border-white/40 text-[11px] font-semibold text-white first:border-0" style={{ flex: l.km / kmTot, background: `var(--${l.mode})` }}>
              <ModeIcon mode={l.mode} size={14} variant="Bold" color="#fff" />{l.km / kmTot > 0.14 && <span className="num">{fa(Math.round(l.km))} km</span>}
            </div>
          ))}
        </div>
        <ol className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 text-[11.5px] text-ink-2">
          {r.legs.map((l, i) => (
            <li key={i} className="flex items-center gap-1">{i === 0 && <b>{l.from}</b>}<span className="text-ink-3">—{modeFa[l.mode]}→</span><b>{l.to}</b></li>
          ))}
        </ol>
      </div>
      <button className="btn mt-3 h-8! border border-line text-[12px]! text-brand!" aria-expanded={edit} onClick={() => setEdit(!edit)}><Edit2 size={14} color="currentColor" />{edit ? "بستن ویرایش" : "ویرایش این مسیر در سناریو"}{input.overrides[id] ? " ·  تغییر داده شده" : ""}</button>
      {edit && <div className="mt-2 rounded-2xl border border-line p-3 rise">
        <div className="flex items-center justify-between"><h4 className="text-[13px] font-bold">فرض‌های این مسیر</h4>
          <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={!!o.disabled} onChange={(e) => setO({ disabled: e.target.checked })} />بستن مسیر</label>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-x-5 gap-y-2 text-[12px]">
          <Slider label="ظرفیت ماهانه" unit="kt" min={0} max={Math.max(60, Math.ceil(Math.max(...r.monthly) * 2))} step={1} value={o.capacityKt ?? Math.round(Math.max(...r.monthly) * input.headroom)} onChange={(v) => setO({ capacityKt: v })} />
          <Slider label="تغییر کرایه" unit="٪" min={-30} max={60} step={5} value={o.freightPct ?? 0} onChange={(v) => setO({ freightPct: v })} />
          <Slider label="تأخیر" unit="روز" min={-5} max={20} step={1} value={o.etaAdd ?? 0} onChange={(v) => setO({ etaAdd: v })} />
          <Slider label="تغییر ریسک" unit="" min={-0.2} max={0.4} step={0.01} value={o.riskAdd ?? 0} onChange={(v) => setO({ riskAdd: v })} d={2} />
        </div>
        {input.overrides[id] && <button className="btn mt-2 h-7! text-[11.5px]!" onClick={() => { const { [id]: _, ...rest } = input.overrides; void _; patch({ overrides: rest }); }}><Trash size={13} color="currentColor" />برگرداندن به داده برنامه</button>}
      </div>}
      <p className="mt-2 text-[11px] text-ink-3">خرید {fa(r.purchase, 1)} + حمل {fa(c.landed - r.purchase, 1)} = {fa(c.landed, 1)} دلار بر تن · {fa(Math.round(r.km))} کیلومتر · امتیاز IAPS {fa(r.score, 1)} · امتیاز سناریو {fa(c.score, 0)}</p>
    </>
  );
}

function Slider({ label, unit, min, max, step, value, onChange, d = 0 }: { label: string; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; d?: number }) {
  return (
    <label className="block">
      <span className="flex justify-between"><span>{label}</span><span className="num font-semibold">{value > 0 && min < 0 ? "+" : ""}{fa(value, d)} {unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full" />
    </label>
  );
}

const FA_NAMES: Record<string, string> = {
  Afghanistan: "افغانستان", Pakistan: "پاکستان", Iraq: "عراق", Turkey: "ترکیه", Syria: "سوریه", "Saudi Arabia": "عربستان سعودی",
  Kuwait: "کویت", Qatar: "قطر", "United Arab Emirates": "امارات متحده عربی", Oman: "عمان", Bahrain: "بحرین", Yemen: "یمن",
  Jordan: "اردن", Israel: "اسرائیل", Lebanon: "لبنان", Egypt: "مصر", China: "چین", Mongolia: "مغولستان", Kyrgyzstan: "قرقیزستان",
  Tajikistan: "تاجیکستان", Ukraine: "اوکراین", Belarus: "بلاروس", Romania: "رومانی", Bulgaria: "بلغارستان", Greece: "یونان",
  Cyprus: "قبرس", India: "هند", Nepal: "نپال", Bangladesh: "بنگلادش", Sudan: "سودان", Ethiopia: "اتیوپی", Somalia: "سومالی",
  Libya: "لیبی", Italy: "ایتالیا", Germany: "آلمان", France: "فرانسه", Poland: "لهستان", Moldova: "مولداوی", Eritrea: "اریتره",
  Djibouti: "جیبوتی", "Sri Lanka": "سریلانکا", Myanmar: "میانمار", Thailand: "تایلند", Brazil: "برزیل", Argentina: "آرژانتین",
};

function CountryCard({ iso, name }: { iso: string; name?: string }) {
  const { input, set } = useApp();
  const c = networkCountries[iso];
  if (!c) return (
    <div className="pe-8">
      <h3 className="text-[16px] font-extrabold">{(name && FA_NAMES[name]) || name || "کشور"}</h3>
      <p className="mt-1 text-[13px] text-ink-2">در برنامه‌ی IAPS هیچ مسیر بارگیری یا ترانزیتی از این کشور ثبت نشده است.</p>
    </div>
  );
  const origin = routes.filter((r) => loadingCountryIso[r.country] === iso || (iso === "KAZ" && r.country.includes("Kazakhstan")));
  const transit = routes.filter((r) => r.countries.includes(iso) && !origin.includes(r));
  const byComm: Record<string, number> = {};
  for (const r of iso === "IRN" ? routes : [...origin, ...transit]) byComm[r.commodity] = (byComm[r.commodity] ?? 0) + r.monthly.reduce((a, b) => a + b, 0);
  const total = Object.values(byComm).reduce((a, b) => a + b, 0);
  const role = iso === "IRN" ? "مقصد: همه کریدورها به ایران می‌رسند" : origin.length ? "کشور مبدأ و بارگیری" : "کشور ترانزیت";
  const list = iso === "IRN" ? [] : [...origin, ...transit].filter((r) => r.commodity === input.commodity);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">{role}</div><h3 className="text-[20px] font-extrabold">{c.fa}</h3></div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
        <Stat k="حجم سالانه از این مسیرها" v={`${fa(total / 1000, 2)} Mt`} />
        <Stat k="مسیر مبدأ" v={fa(origin.length)} />
        <Stat k="مسیر ترانزیت" v={fa(transit.length)} />
        <Stat k="کالاها" v={fa(Object.keys(byComm).length)} />
      </div>
      <h4 className="mt-4 text-[13px] font-bold">دسته‌بندی کالاها</h4>
      <div className="mt-2 space-y-1.5">
        {Object.entries(byComm).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
          <div key={k} className="flex items-center gap-2 text-[12px]">
            <span className="w-28">{commodityFa[k]}</span>
            <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-control"><span className="absolute inset-y-0 start-0 rounded-full bg-brand" style={{ width: `${(v / total) * 100}%` }} /></span>
            <span className="num w-16 text-end text-ink-3">{fa(v, 0)} kt</span>
          </div>
        ))}
      </div>
      {list.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {list.map((r) => <button key={r.id} className="btn h-7! border border-line text-[11.5px]!" onClick={() => set({ selection: { kind: "route", id: r.id } })}>{r.loadingFa} ← {gateways[r.gateway].fa}</button>)}
        </div>
      )}
    </>
  );
}

function GatewayCard({ id }: { id: string }) {
  const { result, domResult, page } = useApp();
  const g = gateways[id];
  const inflow = result.allocations.filter((a) => a.adj.route.gateway === id).reduce((s, a) => s + a.kt, 0);
  const use = domResult.gatewayUse.find((x) => x.gateway === id);
  const rs = routes.filter((r) => r.gateway === id);
  const out = domLinks.filter((l) => l.gateway === id);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">مبدأ ورود {g.t === "PORT" ? "دریایی" : g.t === "RAIL" ? "ریلی" : "جاده‌ای"}</div><h3 className="text-[20px] font-extrabold">{g.fa}</h3></div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
        <Stat k="ورودی سناریو" v={`${fa(inflow, 1)} kt`} />
        <Stat k="ظرفیت توزیع ماهانه" v={use ? `${fa(use.capKt, 0)} kt` : "—"} />
        <Stat k="مسیر بین‌المللی" v={fa(rs.length)} />
        <Stat k="مسیر داخلی" v={fa(out.length)} />
      </div>
      <p className="mt-3 text-[12px] leading-6 text-ink-2">کالاها: {[...new Set(rs.map((r) => commodityFa[r.commodity]))].join("، ")}. {page === "global" ? "برای دیدن پخش این بار در استان‌ها به «توزیع داخلی» بروید." : ""}</p>
    </>
  );
}

function HubCard({ id }: { id: string }) {
  const { domResult } = useApp();
  const h = domResult.hubs.find((x) => x.hub === id);
  const flows = domResult.flows.map((f) => ({ f, l: domLinks.find((l) => l.id === f.linkId)! })).filter((x) => x.l.hub === id).sort((a, b) => b.f.kt - a.f.kt);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">انبار و مرکز توزیع استانی</div><h3 className="text-[20px] font-extrabold">{hubs[id].fa}</h3></div>
      {h && <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
        <Stat k="نیاز ماه" v={`${fa(h.demand, 1)} kt`} />
        <Stat k="دریافت" v={`${fa(h.received, 1)} kt`} />
        <Stat k="کمبود" v={`${fa(h.shortfall, 1)} kt`} tone={h.shortfall > 0.5 ? "bad" : "ok"} />
        <Stat k="هزینه / زمان" v={`${fa(h.cost, 0)}$ · ${fa(h.eta, 1)} روز`} />
      </div>}
      {flows.length > 0 && <ul className="mt-3 space-y-1 text-[12px]">{flows.map(({ f, l }) => <li key={l.id} className="flex items-center gap-2"><ModeIcon mode={l.mode === "reefer road" ? "reefer" : l.mode === "road" ? "road" : "rail"} size={14} />{gateways[l.gateway].fa}<span className="text-ink-3">{l.mode === "rail+road" ? "ریل + جاده" : l.mode === "road" ? "جاده" : "یخچالی"}</span><span className="num ms-auto font-semibold">{fa(f.kt, 1)} kt</span></li>)}</ul>}
      {h && h.shortfall > 0.5 && <p className="mt-2 text-[12px] leading-6 text-bad">این استان {fa(h.shortfall, 1)} هزار تن کم دارد: یا ظرفیت مبادی متصل پر شده، یا بار به استان‌های بزرگ‌تر رسیده است. ظرفیت مبدأ نزدیک‌تر را در پنل سناریو بالا ببرید.</p>}
    </>
  );
}

function DomLinkCard({ id }: { id: string }) {
  const { domResult, dom, patchDom } = useApp();
  const l = domLinks.find((x) => x.id === id)!;
  const f = domResult.flows.find((x) => x.linkId === id);
  const closed = dom.closedLinks.includes(id);
  return (
    <>
      <div className="pe-8"><div className="text-[12px] text-ink-3">پیوند توزیع داخلی · {l.mode === "rail+road" ? "ریل + جاده" : l.mode === "road" ? "جاده‌ای" : "جاده‌ای یخچالی"}</div><h3 className="text-[18px] font-extrabold">{gateways[l.gateway].fa} ← {hubs[l.hub].fa}</h3></div>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-1.5">
        <Stat k="جریان سناریو" v={`${fa(f?.kt ?? 0, 1)} kt`} />
        <Stat k="هزینه" v={`${fa(l.cost, 1)} $/t`} />
        <Stat k="زمان" v={`${fa(l.eta, 1)} روز`} />
        <Stat k="فاصله" v={`${fa(Math.round(l.km))} km`} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1 text-[11.5px] text-ink-2">{l.legs.map((g, i) => <span key={i} className="flex items-center gap-1">{i === 0 && <b>{g.from}</b>}<span className="text-ink-3">—{modeFa[g.mode]}→</span><b>{g.to}</b></span>)}</div>
      <label className="mt-3 flex items-center gap-2 text-[12px]"><input type="checkbox" className="size-4 accent-[var(--brand)]" checked={closed} onChange={(e) => patchDom({ closedLinks: e.target.checked ? [...dom.closedLinks, id] : dom.closedLinks.filter((x) => x !== id) })} />این پیوند را در سناریو ببند</label>
    </>
  );
}
