import { Archive, CloseCircle, type Danger, Flash, Layer, Routing, Setting4 } from "iconsax-reactjs";
import { fa } from "../engine/scenario";
import { useApp, type PanelId } from "../state";
import { EventsPanel, LayersPanel, RoutesPanel, SavedPanel, ScenarioWorkspace } from "./panels";

const ITEMS: [PanelId, string, typeof Danger][] = [
  ["scenario", "سناریو: ویرایش، بررسی و کمبودها", Setting4],
  ["routes", "مسیرها و جریان‌ها", Routing],
  ["events", "رویدادها و اخبار", Flash],
  ["layers", "نما و لایه‌ها", Layer],
  ["saved", "سناریوهای ذخیره‌شده", Archive],
];

/** Panel buttons, now part of the top bar. One panel open at a time; a click on the map folds it back. */
export function PanelTabs() {
  const panel = useApp((s) => s.panel), set = useApp((s) => s.set), commit = useApp((s) => s.commit);
  const res = useApp((s) => s.res), plan = useApp((s) => s.plan), saved = useApp((s) => s.saved);
  const nIssues = res.issues.filter((i) => i.tone === "bad" || i.tone === "warn").length;
  const anyBad = res.issues.some((i) => i.tone === "bad");
  const nEvents = Object.values(plan.newsLevel).filter((v) => v > 0).length + plan.countryEvents.length;
  const badge: Partial<Record<PanelId, [number, string]>> = { scenario: [nIssues, anyBad ? "var(--bad)" : "var(--warn)"], events: [nEvents, "var(--ink-3)"], saved: [saved.length, "var(--ink-3)"] };
  const open = (id: PanelId) => {
    const ws = panel === "scenario" || panel === "issues";
    if (ws && id !== "scenario") commit();
    set({ panel: panel === id || (ws && id === "scenario") ? null : id, selection: null, full: false });
  };
  return (
    <nav className="gz-tabs flex items-center gap-0.5" aria-label="پنل‌ها">
      {ITEMS.map(([id, label, Icon]) => {
        const on = panel === id || (id === "scenario" && panel === "issues");
        return (
          <button key={id} className="tab-btn" aria-expanded={on} aria-label={label} title={label} onClick={() => open(id)}>
            <Icon size={19} color="currentColor" variant={on ? "Bold" : "Linear"} />
            {badge[id] && badge[id]![0] > 0 && <span className="badge num" style={{ background: badge[id]![1] }}>{fa(badge[id]![0])}</span>}
            <span className="tip">{SHORT[id]}</span>
          </button>
        );
      })}
    </nav>
  );
}
const SHORT: Record<PanelId, string> = { scenario: "سناریو", issues: "سناریو", routes: "مسیرها", events: "رویدادها", layers: "لایه‌ها", saved: "ذخیره‌ها" };

export function Rail() {
  const panel = useApp((s) => s.panel), set = useApp((s) => s.set), commit = useApp((s) => s.commit);
  const open = (id: PanelId) => {
    const ws = panel === "scenario" || panel === "issues";
    if (ws && id !== "scenario") commit();
    set({ panel: panel === id || (ws && id === "scenario") ? null : id });
  };
  return (
    <>
      {(panel === "issues" || panel === "scenario") && (
        <div className="gz-modal-back no-print pointer-events-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) open("scenario"); }}>
          <aside className="gz-modal island rise" role="dialog" aria-modal aria-label="سناریو">
            <button className="icon-btn absolute end-3 top-3 z-10" aria-label="بستن" onClick={() => open("scenario")}><CloseCircle size={20} color="currentColor" /></button>
            <ScenarioWorkspace />
          </aside>
        </div>
      )}
      {panel && panel !== "issues" && panel !== "scenario" && (
        <aside key={panel} className="gz-panel island no-print pointer-events-auto rise" aria-label={ITEMS.find((x) => x[0] === panel)![1]}>
          <button className="icon-btn absolute end-2 top-2 z-10" aria-label="بستن پنل" onClick={() => open(panel)}><CloseCircle size={18} color="currentColor" /></button>
          {panel === "routes" && <RoutesPanel />}
          {panel === "events" && <EventsPanel />}
          {panel === "layers" && <LayersPanel />}
          {panel === "saved" && <SavedPanel />}
        </aside>
      )}
    </>
  );
}
