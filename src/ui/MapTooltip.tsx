import { domLinks, gateways, hubs, modeFa, routes, statusFa, type DMode } from "../data/model";
import { facilityFa, type FacilityType } from "../data/iran";
import { fa } from "../engine/scenario";
import { useApp } from "../state";
import { ModeIcon } from "./icons";

export interface Hover { x: number; y: number; props: Record<string, unknown>; layer: string }

function Cell({ k, v, tone }: { k: string; v: string; tone?: "ok" | "warn" | "bad" }) {
  return <div><dt className="text-ink-3">{k}</dt><dd className="num font-semibold" style={tone ? { color: `var(--${tone})` } : undefined}>{v}</dd></div>;
}

export function MapTooltip({ hover }: { hover: Hover }) {
  const res = useApp((s) => s.res);
  const p = hover.props;
  let body: React.ReactNode = null;
  if (hover.layer === "gz-lines-hit") {
    const mode = p.dm as DMode;
    const r = routes.find((x) => x.id === p.rid);
    const d = domLinks.find((x) => x.id === p.rid);
    const cand = r && res.per[r.commodity]?.result.candidates.find((c) => c.route.id === r.id);
    body = (
      <>
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full text-white" style={{ background: `var(--${mode})` }}><ModeIcon mode={mode} size={15} variant="Bold" color="#fff" /></span>
          <div>
            <div className="text-[13px] font-bold leading-5">{p.title ? String(p.title) : `${String(p.from)} ← ${String(p.to)}`}</div>
            <div className="text-[11px] text-ink-3">{p.sample ? `نمونه‌ی جهانی · ${modeFa[mode]}` : `بخش ${modeFa[mode]} · ${fa(Number(p.km))} کیلومتر`}</div>
          </div>
        </div>
        {r && cand && (
          <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
            <Cell k="کل مسیر" v={`${fa(cand.eta, 1)} روز`} />
            <Cell k="بهای تمام‌شده" v={`${fa(cand.landed, 0)} $/t`} />
            <Cell k="ریسک" v={fa(cand.risk, 2)} tone={cand.risk >= 0.5 ? "bad" : cand.risk > 0.42 ? "warn" : "ok"} />
            <Cell k="برنامه" v={`${fa(cand.planKt, 1)} هزار تن`} />
            <Cell k="سناریو" v={`${fa(Number(p.kt), 1)} هزار تن`} />
            <Cell k="وضعیت" v={statusFa[r.status]?.fa ?? r.status} />
          </dl>
        )}
        {d && (
          <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
            <Cell k="مسیر" v={`${gateways[d.gateway].fa} ← ${hubs[d.hub].fa}`} />
            <Cell k="هزینه" v={`${fa(d.cost, 1)} $/t`} />
            <Cell k="جریان" v={`${fa(Number(p.kt), 1)} هزار تن`} />
          </dl>
        )}
        {cand?.excluded && <p className="mt-2 text-[11px] text-bad">کنار رفته: {cand.excluded}</p>}
        <p className="mt-2 text-[10.5px] text-ink-3">کلیک: جزئیات، ایستگاه‌ها و دنبال کردن محموله</p>
      </>
    );
  } else if (hover.layer === "gz-faults") {
    body = <div className="text-[12.5px]"><b className="text-bad">{String(p.label)}</b><div className="mt-0.5 text-[11px] text-ink-3">کلیک برای دیدن علت و راهکار</div></div>;
  } else if (hover.layer === "gz-fac") {
    body = <div className="text-[12.5px] font-semibold">{String(p.name)}<div className="text-[11px] font-normal text-ink-3">{facilityFa[p.t as FacilityType]} · داده‌ی نمونه</div></div>;
  } else {
    const kind = String(p.kind);
    if (kind === "hub") {
      const h = res.dom.hubs.find((x) => x.hub === p.hub);
      body = h && (
        <>
          <div className="text-[13px] font-bold">انبار استانی {hubs[h.hub].fa}</div>
          <dl className="mt-2 grid grid-cols-3 gap-x-3 text-[11px]">
            <Cell k="نیاز" v={`${fa(h.demand, 1)} هزار تن`} />
            <Cell k="دریافت" v={`${fa(h.received, 1)} هزار تن`} />
            <Cell k="کمبود" v={`${fa(h.shortfall, 1)} هزار تن`} tone={h.shortfall > 0.5 ? "bad" : "ok"} />
          </dl>
        </>
      );
    } else body = (
      <div className="text-[13px] font-bold">{String(p.name)}<span className="ms-2 text-[11px] font-normal text-ink-3">{kind === "gateway" ? "مبدأ ورود به ایران" : kind === "origin" ? "مبدأ بارگیری" : kind === "dest" ? "مقصد" : "ایستگاه میانی"}</span>
        {Number(p.kt) > 0 && <div className="num text-[11px] font-normal text-ink-2">{fa(Number(p.kt), 1)} هزار تن در این سناریو</div>}</div>
    );
  }
  const right = hover.x > window.innerWidth / 2;
  return (
    <div className="island pointer-events-none absolute z-30 w-[300px] p-3" style={{ top: Math.min(hover.y + 14, window.innerHeight - 200), left: right ? hover.x - 314 : hover.x + 14, ["--radius" as string]: "16px" }}>
      {body}
    </div>
  );
}
