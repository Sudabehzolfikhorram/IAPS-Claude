import { CloseCircle, MessageText1, Pause, Play } from "iconsax-reactjs";
import { domLinks, legMode, routes, type DMode, type LngLat } from "../data/model";
import { SAMPLE_FLOWS, sampleCoords } from "../data/samples";
import { useApp, type Selection } from "../state";
import { Chat } from "./Assistant";
import { Body } from "./Inspector";
import dayUrl from "../map/assets/earth-day.jpg?url";

interface MiniLeg { mode: DMode; coords: LngLat[]; from: string; to: string }

function legsOf(sel: NonNullable<Selection>): MiniLeg[] {
  if (sel.kind === "route") return routes.find((x) => x.id === sel.id)?.legs.map((l) => ({ mode: legMode(l), coords: l.coords, from: l.from, to: l.to })) ?? [];
  if (sel.kind === "domlink") return domLinks.find((x) => x.id === sel.id)?.legs.map((l) => ({ mode: l.mode, coords: l.coords, from: l.from, to: l.to })) ?? [];
  if (sel.kind === "sample") return SAMPLE_FLOWS.find((x) => x.id === sel.id)?.legs.map((l) => ({ mode: l.mode, coords: sampleCoords(l), from: l.from, to: l.to })) ?? [];
  return [];
}

/** Corner map: only the origin, the destination and the legs between them, on the same Earth imagery (works offline). */
export function MiniMap({ legs, w = 340, h = 220 }: { legs: MiniLeg[]; w?: number; h?: number }) {
  const follow = useApp((s) => s.follow), hop = useApp((s) => s.followHop);
  const all = legs.flatMap((l) => l.coords);
  if (!all.length) return null;
  let x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0]));
  let y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  // Pad, then widen the short side so the box keeps its aspect ratio.
  const px = Math.max(2, (x1 - x0) * 0.18), py = Math.max(2, (y1 - y0) * 0.22);
  x0 -= px; x1 += px; y0 -= py; y1 += py;
  const k = w / h;
  if ((x1 - x0) / (y1 - y0) < k) { const c = (x0 + x1) / 2, half = ((y1 - y0) * k) / 2; x0 = c - half; x1 = c + half; }
  else { const c = (y0 + y1) / 2, half = (x1 - x0) / k / 2; y0 = c - half; y1 = c + half; }
  const X = (lng: number) => ((lng - x0) / (x1 - x0)) * w, Y = (lat: number) => ((y1 - lat) / (y1 - y0)) * h;
  const fullW = (w * 360) / (x1 - x0), fullH = fullW / 2;
  const bg = { backgroundImage: `url(${dayUrl})`, backgroundSize: `${fullW}px ${fullH}px`, backgroundPosition: `${-((x0 + 180) / 360) * fullW}px ${-((90 - y1) / 180) * fullH}px` };
  const o = legs[0].coords[0], d = legs[legs.length - 1].coords[legs[legs.length - 1].coords.length - 1];
  return (
    <div className="gz-mini" style={{ width: w, height: h, ...bg }} role="img" aria-label={`نقشه‌ی کوچک: از ${legs[0].from} تا ${legs[legs.length - 1].to}`}>
      <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(5,10,25,.25), rgba(5,10,25,.45))" }} />
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        {legs.map((l, i) => {
          const dPath = l.coords.map((p, j) => `${j ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(" ");
          const on = follow && i === hop;
          return (
            <g key={i}>
              <path d={dPath} fill="none" stroke={`var(--${l.mode})`} strokeWidth={on ? 7 : 5} strokeOpacity={0.35} strokeLinecap="round" />
              <path d={dPath} fill="none" stroke={`var(--${l.mode})`} strokeWidth={on ? 3.2 : 2.4} strokeLinecap="round" strokeDasharray={on ? "6 5" : undefined}>
                {on && <animate attributeName="stroke-dashoffset" from="22" to="0" dur=".8s" repeatCount="indefinite" />}
              </path>
            </g>
          );
        })}
        {legs.slice(1).map((l, i) => <circle key={i} cx={X(l.coords[0][0])} cy={Y(l.coords[0][1])} r={3.5} fill="#fff" stroke="#111" strokeWidth={1} />)}
        {[{ p: o, t: legs[0].from, c: "var(--brand)" }, { p: d, t: legs[legs.length - 1].to, c: "var(--ok)" }].map((e, i) => (
          <g key={i}>
            <circle cx={X(e.p[0])} cy={Y(e.p[1])} r={10} fill={e.c} opacity={0.25}><animate attributeName="r" values="6;14;6" dur="2.4s" repeatCount="indefinite" /></circle>
            <circle cx={X(e.p[0])} cy={Y(e.p[1])} r={5} fill={e.c} stroke="#fff" strokeWidth={2} />
            <text x={X(e.p[0])} y={Y(e.p[1]) - 12} textAnchor="middle" fontSize="11.5" fontWeight={800} fill="#fff" stroke="rgba(5,10,25,.75)" strokeWidth={3} paintOrder="stroke">{i ? "مقصد · " : "مبدأ · "}{e.t}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Full-screen view of one flow: everything about it, the assistant beside it, and a corner map of just this route. */
export function ScenarioFull() {
  const full = useApp((s) => s.full), sel = useApp((s) => s.selection), set = useApp((s) => s.set), follow = useApp((s) => s.follow);
  if (!full || !sel) return null;
  const legs = legsOf(sel);
  return (
    <div className="gz-full no-print" role="dialog" aria-modal aria-label="نمای کامل سناریو">
      <section className="island" style={{ ["--radius" as string]: "24px" }}>
        <header className="flex items-center gap-2 border-b border-line px-5 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] text-ink-3">نمای کامل سناریو</div>
            <h2 className="truncate text-[19px] font-extrabold">{legs.length ? `${legs[0].from} ← ${legs[legs.length - 1].to}` : ""}</h2>
          </div>
          <button className="btn btn-primary h-9!" aria-pressed={follow} onClick={() => set({ follow: !follow, followHop: 0 })}>{follow ? <Pause size={15} color="currentColor" /> : <Play size={15} color="currentColor" />}{follow ? "توقف" : "دنبال کردن محموله"}</button>
          <button className="btn h-9! border border-line" onClick={() => set({ full: false })}>بازگشت به نقشه</button>
          <button className="icon-btn" aria-label="بستن" onClick={() => set({ full: false, selection: null, follow: false })}><CloseCircle size={20} color="currentColor" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="mb-4 flex flex-wrap items-start gap-4">
            <MiniMap legs={legs} />
            <div className="min-w-[220px] flex-1 space-y-2 text-[12.5px] leading-6 text-ink-2">
              <h3 className="text-[13px] font-bold text-ink">این مسیر در یک نگاه</h3>
              <ol className="space-y-1">
                {legs.map((l, i) => (
                  <li key={i} className="flex items-center gap-2"><span className="num grid size-5 place-items-center rounded-full text-[10.5px] font-bold text-white" style={{ background: `var(--${l.mode})` }}>{(i + 1).toLocaleString("fa-IR")}</span>{l.from} ← {l.to}</li>
                ))}
              </ol>
            </div>
          </div>
          <Body sel={sel} />
        </div>
      </section>
      <section className="island" style={{ ["--radius" as string]: "24px" }} aria-label="گفت‌وگو با دستیار">
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-soft"><MessageText1 size={18} color="var(--brand)" variant="Bold" /></span>
          <div><h3 className="text-[14.5px] font-extrabold">دستیار سناریو</h3><p className="text-[11px] text-ink-3">پرسش درباره‌ی همین مسیر و اثرش بر کل سناریو</p></div>
        </header>
        <Chat compact suggest={["اگر این کشور بسته شود؟", "چرا کمبود داریم؟", "ارزان‌ترین گزینه", "بهترین مسیر", "مقایسه با برنامه"]} />
      </section>
    </div>
  );
}
