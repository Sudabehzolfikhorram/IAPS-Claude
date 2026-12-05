import { createContext, useContext, useState } from "react";
import { ArrowDown2, ArrowLeft, Danger, InfoCircle, Location, TickCircle, Warning2 } from "iconsax-reactjs";
import type { Issue } from "../engine/plan";
import { fa } from "../engine/scenario";
import { useApp } from "../state";

export const toneColor = (t: string) => (t === "bad" ? "var(--bad)" : t === "warn" ? "var(--warn)" : t === "good" ? "var(--ok)" : "var(--info)");
export function ToneIcon({ tone, size = 18 }: { tone: string; size?: number }) {
  const I = tone === "bad" ? Danger : tone === "warn" ? Warning2 : tone === "good" ? TickCircle : InfoCircle;
  return <I size={size} color={toneColor(tone)} variant="Bold" className="shrink-0" />;
}

/** When sections sit inside an Accordion, only one is open at a time. */
const AccordionCtx = createContext<[string | null, (k: string | null) => void] | null>(null);
export function Accordion({ first, children }: { first: string; children: React.ReactNode }) {
  const st = useState<string | null>(first);
  return <AccordionCtx.Provider value={st}>{children}</AccordionCtx.Provider>;
}

export function Section({ title, icon, children, open: o = true, hint, badge }: { title: string; icon?: React.ReactNode; children: React.ReactNode; open?: boolean; hint?: string; badge?: React.ReactNode }) {
  const [own, setOwn] = useState(o);
  const acc = useContext(AccordionCtx);
  const open = acc ? acc[0] === title : own;
  const toggle = () => (acc ? acc[1](open ? null : title) : setOwn(!own));
  return (
    <section className="acc border-t border-line pt-3 first:border-0 first:pt-0" data-open={open}>
      <button className="flex w-full items-center gap-2 rounded-xl py-1 text-start" aria-expanded={open} onClick={toggle}>
        {icon && <span className="text-brand">{icon}</span>}
        <span className="text-[13px] font-bold">{title}</span>
        {badge}
        <span className="flex-1" />
        {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
        <ArrowDown2 size={14} color="currentColor" className={`text-ink-3 transition-transform ${open ? "" : "rotate-90"}`} />
      </button>
      {open && <div className="mt-3 space-y-3 rise">{children}</div>}
    </section>
  );
}

export function Slider({ label, unit, min, max, step, value, onChange, d = 0, signed }: { label: React.ReactNode; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; d?: number; signed?: boolean }) {
  return (
    <label className="block text-[12px]">
      <span className="flex justify-between gap-2"><span className="text-ink-2">{label}</span><span className="num font-bold">{signed && value > 0 ? "+" : ""}{fa(value, d)} {unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full" />
    </label>
  );
}

export function Stat({ k, v, tone, sub }: { k: string; v: string; tone?: string; sub?: React.ReactNode }) {
  return <div className="well px-3 py-2"><div className="text-[10.5px] text-ink-3">{k}</div><div className="num text-[14px] font-bold" style={tone ? { color: `var(--${tone})` } : undefined}>{v}</div>{sub}</div>;
}

export function Delta({ v, base, unit, better = "down", d = 1 }: { v: number; base: number; unit: string; better?: "down" | "up"; d?: number }) {
  const diff = v - base;
  if (!isFinite(diff) || Math.abs(diff) < 10 ** -d / 2) return <span className="text-[10.5px] text-ink-3">مثل برنامه</span>;
  const good = better === "down" ? diff < 0 : diff > 0;
  return <span className="num text-[10.5px] font-bold" style={{ color: good ? "var(--ok)" : "var(--bad)" }}>{diff > 0 ? "+" : "−"}{fa(Math.abs(diff), d)} {unit}</span>;
}

export function Ring({ pct, size = 52 }: { pct: number; size?: number }) {
  const R = size / 2 - 5, C = 2 * Math.PI * R;
  const color = pct >= 0.999 ? "var(--ok)" : pct > 0.8 ? "var(--warn)" : "var(--bad)";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0" role="img" aria-label={`${fa(pct * 100)} درصد تأمین`}>
      <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="var(--control-hover)" strokeWidth="5.5" />
      <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke={color} strokeWidth="5.5" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray .6s cubic-bezier(.16,1,.3,1)" }} />
      <text x={size / 2} y={size / 2 + 4} textAnchor="middle" fontSize="12" fontWeight="800" fill="var(--ink)">{fa(Math.round(pct * 100))}٪</text>
    </svg>
  );
}

/** A problem, where it is, and the fixes the engine has already tested. */
export function IssueCard({ issue, compact }: { issue: Issue; compact?: boolean }) {
  const setPlan = useApp((s) => s.setPlan), select = useApp((s) => s.select), set = useApp((s) => s.set);
  const [open, setOpen] = useState(!compact && (issue.tone === "bad" || issue.tone === "warn"));
  const at = issue.at;
  const show = () => {
    if (at?.routeId) { set({ page: "global" }); select({ kind: "route", id: at.routeId }); }
    else if (at?.hub) { set({ page: "domestic" }); select({ kind: "hub", id: at.hub }); }
  };
  return (
    <article className="rounded-2xl border p-3" style={{ borderColor: issue.tone === "bad" ? "color-mix(in oklch, var(--bad) 40%, transparent)" : "var(--line)", background: issue.tone === "bad" ? "color-mix(in oklch, var(--bad) 6%, transparent)" : "var(--control)" }}>
      <div className="flex gap-2.5">
        <ToneIcon tone={issue.tone} />
        <div className="min-w-0 flex-1">
          <h4 className="text-[13px] font-bold leading-5">{issue.title}</h4>
          <p className="mt-0.5 text-[12px] leading-[1.8] text-ink-2">{issue.body}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {(at?.routeId || at?.hub) && <button className="chip h-7!" onClick={show}><Location size={13} color="currentColor" />روی نقشه</button>}
            {issue.alternatives.length > 0 && <button className="chip h-7!" aria-expanded={open} onClick={() => setOpen(!open)} style={{ color: "var(--brand)" }}>{issue.alternatives.length} راهکار<ArrowDown2 size={12} color="currentColor" className={open ? "rotate-180" : ""} /></button>}
          </div>
        </div>
      </div>
      {open && issue.alternatives.length > 0 && (
        <ol className="mt-2.5 space-y-1.5 rise">
          {issue.alternatives.map((a, i) => (
            <li key={i} className="flex items-start gap-2 rounded-xl bg-[var(--glass-strong)] p-2.5 ring-1 ring-line">
              <span className="num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-[10.5px] font-bold text-brand-ink">{fa(i + 1)}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-bold leading-5">{a.label}</div>
                <div className="text-[11.5px] leading-5 text-ink-2">{a.detail}</div>
              </div>
              {Object.keys(a.patch).length > 0 && <button className="btn btn-primary h-7! shrink-0 px-2.5! text-[11.5px]!" onClick={() => setPlan(a.patch)}>اعمال<ArrowLeft size={12} color="currentColor" /></button>}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function PanelHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 border-b border-line p-4 pb-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] font-extrabold leading-6">{title}</h2>
        {sub && <p className="mt-0.5 text-[11.5px] leading-5 text-ink-3">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
