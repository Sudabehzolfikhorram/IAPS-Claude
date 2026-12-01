import { Map1, Setting4, Chart2 } from "iconsax-reactjs";
import { MapStage } from "./map/MapStage";
import { useApp } from "./state";
import { TopBar } from "./ui/TopBar";
import { ScenarioIsland } from "./ui/ScenarioIsland";
import { InsightIsland } from "./ui/InsightIsland";
import { Inspector } from "./ui/Inspector";
import { Dock } from "./ui/Dock";
import { NewsIsland } from "./ui/NewsIsland";
import { Legend } from "./ui/Legend";
import { CompareOverlay } from "./ui/Compare";
import { Report } from "./ui/Report";
import { Guard } from "./ui/Guard";

/** Phone-only switcher: the two side columns become bottom sheets. */
function SheetTabs() {
  const sheet = useApp((s) => s.sheet), set = useApp((s) => s.set);
  const tabs: [typeof sheet, string, React.ReactNode][] = [
    ["map", "نقشه", <Map1 size={16} color="currentColor" />],
    ["scenario", "سناریو", <Setting4 size={16} color="currentColor" />],
    ["insight", "نتیجه", <Chart2 size={16} color="currentColor" />],
  ];
  return (
    <nav className="gz-sheet-tabs island no-print pointer-events-auto absolute inset-x-0 z-30 mx-auto flex w-fit gap-1 p-1 md:hidden" style={{ ["--radius" as string]: "999px" }} aria-label="بخش‌ها">
      {tabs.map(([k, l, i]) => <button key={k} className="btn" aria-pressed={sheet === k} onClick={() => set({ sheet: k })}>{i}{l}</button>)}
    </nav>
  );
}

export default function App() {
  const compare = useApp((s) => s.compare), sheet = useApp((s) => s.sheet);
  return (
    <>
      <main className="fixed inset-0 overflow-hidden print:hidden">
        <Guard name="map"><MapStage /></Guard>
        {compare && <Guard name="compare"><CompareOverlay /></Guard>}
        <div className="pointer-events-none absolute inset-0">
          <Guard name="TopBar"><TopBar /></Guard>
          {!compare && (
            <div className="gz-col gz-col-start" data-open={sheet === "scenario"}>
              <Guard name="ScenarioIsland"><ScenarioIsland /></Guard>
              <Guard name="NewsIsland"><NewsIsland /></Guard>
            </div>
          )}
          <div className="gz-col gz-col-end" data-open={!compare && sheet === "insight"}>
            {!compare && <Guard name="InsightIsland"><InsightIsland /></Guard>}
            <Guard name="Legend"><Legend /></Guard>
          </div>
          {!compare && <Guard name="Inspector"><Inspector /></Guard>}
          <Guard name="Dock"><Dock /></Guard>
          {!compare && <SheetTabs />}
        </div>
      </main>
      <Guard name="report" quiet><Report /></Guard>
    </>
  );
}
