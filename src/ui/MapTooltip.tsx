import { domLinks, gateways, hubs, modeFa, routes, statusFa, type Mode } from "../data/model";
import { fa } from "../engine/scenario";
import { useApp } from "../state";
import { ModeIcon } from "./icons";

export interface Hover { x: number; y: number; props: Record<string, unknown>; layer: string }

export function MapTooltip({ hover }: { hover: Hover }) {
  const result = useApp((s) => s.result);
  const dom = useApp((s) => s.domResult);
  const p = hover.props;
  let body: React.ReactNode = null;
  if (hover.layer === "gz-lines-hit") {
    const mode = p.mode as Mode;
    const r = routes.find((x) => x.id === p.rid);
    const d = domLinks.find((x) => x.id === p.rid);
    const cand = r && result.candidates.find((c) => c.route.id === r.id);
    body = (
      <>
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full text-white" style={{ background: `var(--${mode})` }}><ModeIcon mode={mode} size={15} variant="Bold" color="#fff" /></span>
          <div>
            <div className="text-[13px] font-semibold leading-5">{String(p.from)} ← {String(p.to)}</div>
            <div className="text-[11px] text-ink-3">بخش {modeFa[mode]} · {fa(Number(p.km))} کیلومتر</div>
          </div>
        </div>
        {r && cand && (
          <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
            <Cell k="کل مسیر" v={`${fa(cand.eta, 1)} روز`} />
            <Cell k="بهای تمام‌شده" v={`${fa(cand.landed, 0)} $/t`} />
            <Cell k="ریسک" v={fa(cand.risk, 2)} tone={cand.risk > 0.5 ? "bad" : cand.risk > 0.4 ? "warn" : "ok"} />
            <Cell k="برنامه ماه" v={`${fa(cand.planKt, 1)} kt`} />
            <Cell k="سناریو" v={`${fa(Number(p.kt), 1)} kt`} />
            <Cell k="وضعیت" v={statusFa[r.status]?.fa ?? r.status} />
          </dl>
        )}
        {d && (
          <dl className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
            <Cell k="مسیر" v={`${gateways[d.gateway].fa} ← ${hubs[d.hub].fa}`} />
            <Cell k="هزینه توزیع" v={`${fa(d.cost, 1)} $/t`} />
            <Cell k="زمان" v={`${fa(d.eta, 1)} روز`} />
            <Cell k="جریان سناریو" v={`${fa(Number(p.kt), 1)} kt`} />
            <Cell k="جریان سالانه برنامه" v={`${fa(d.annual, 0)} kt`} />
          </dl>
        )}
        {cand?.excluded && <p className="mt-2 text-[11px] text-bad">کنار رفته: {cand.excluded}</p>}
        <p className="mt-2 text-[10.5px] text-ink-3">برای جزئیات کامل کلیک کنید</p>
      </>
    );
  } else {
    const kind = String(p.kind);
    if (kind === "hub") {
      const h = dom.hubs.find((x) => x.hub === p.hub) ?? result.hubs.find((x) => x.hub === p.hub);
      body = h && (
        <>
          <div className="text-[13px] font-semibold">انبار استانی {hubs[h.hub].fa}</div>
          <dl className="mt-2 grid grid-cols-3 gap-x-3 text-[11px]">
            <Cell k="نیاز ماه" v={`${fa(h.demand, 1)} kt`} />
            <Cell k="دریافت" v={`${fa(h.received, 1)} kt`} />
            <Cell k="کمبود" v={`${fa(h.shortfall, 1)} kt`} tone={h.shortfall > 0.5 ? "bad" : "ok"} />
          </dl>
        </>
      );
    } else body = (
      <div className="text-[13px] font-semibold">{String(p.name)}<span className="ms-2 text-[11px] font-normal text-ink-3">{kind === "gateway" ? "مبدأ ورود ایران" : kind === "origin" ? "بندر بارگیری" : kind === "port" ? "بندر میانی" : "گره ترانزیت"}</span></div>
    );
  }
  const right = hover.x > window.innerWidth / 2;
  return (
    <div className="island pointer-events-none absolute z-30 w-[300px] rounded-[16px] p-3 rise" style={{ top: hover.y + 14, left: right ? hover.x - 314 : hover.x + 14, ["--radius" as string]: "16px" }}>
      {body}
    </div>
  );
}

function Cell({ k, v, tone }: { k: string; v: string; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div>
      <dt className="text-ink-3">{k}</dt>
      <dd className="num font-semibold" style={tone ? { color: `var(--${tone})` } : undefined}>{v}</dd>
    </div>
  );
}
