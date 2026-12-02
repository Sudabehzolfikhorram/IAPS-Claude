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

/** Icon rail: one panel open at a time; a click on the map folds it back. */
export function Rail() {
  const panel = useApp((s) => s.panel), set = useApp((s) => s.set), commit = useApp((s) => s.commit);
  const res = useApp((s) => s.res), plan = useApp((s) => s.plan), saved = useApp((s) => s.saved);
  const nIssues = res.issues.filter((i) => i.tone === "bad" || i.tone === "warn").length;
  const anyBad = res.issues.some((i) => i.tone === "bad");
  const nEvents = Object.values(plan.newsLevel).filter((v) => v > 0).length + plan.countryEvents.length;
  const badge: Partial<Record<PanelId, [number, string]>> = { scenario: [nIssues, anyBad ? "var(--bad)" : "var(--warn)"], events: [nEvents, "var(--ink-3)"], saved: [saved.length, "var(--ink-3)"] };
  const open = (id: PanelId) => {
    const ws = panel === "scenario" || panel === "issues";
    if (ws && id !== "scenario") commit();
    set({ panel: panel === id || (ws && id === "scenario") ? null : id });
  };
  return (
    <>
      <nav className="gz-rail island no-print pointer-events-auto" style={{ ["--radius" as string]: "20px" }} aria-label="پنل‌ها">
        {ITEMS.map(([id, label, Icon]) => (
          <button key={id} className="rail-btn" aria-expanded={panel === id || (id === "scenario" && panel === "issues")} aria-label={label} onClick={() => open(id)}>
            <Icon size={22} color="currentColor" variant={panel === id ? "Bold" : "Linear"} />
            {badge[id] && badge[id]![0] > 0 && <span className="badge num" style={{ background: badge[id]![1] }}>{fa(badge[id]![0])}</span>}
            <span className="tip">{label}</span>
          </button>
        ))}
      </nav>
      {panel && (
        <aside key={panel === "issues" ? "scenario" : panel} data-wide={panel === "issues" || panel === "scenario"} className="gz-panel island no-print pointer-events-auto rise" aria-label={ITEMS.find((x) => x[0] === (panel === "issues" ? "scenario" : panel))![1]}>
          <button className="icon-btn absolute end-2 top-2 z-10" aria-label="بستن پنل" onClick={() => open(panel === "issues" ? "scenario" : panel)}><CloseCircle size={18} color="currentColor" /></button>
          {(panel === "issues" || panel === "scenario") && <ScenarioWorkspace />}
          {panel === "routes" && <RoutesPanel />}
          {panel === "events" && <EventsPanel />}
          {panel === "layers" && <LayersPanel />}
          {panel === "saved" && <SavedPanel />}
        </aside>
      )}
    </>
  );
}
