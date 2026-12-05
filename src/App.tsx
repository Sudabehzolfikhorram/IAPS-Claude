import { MapStage } from "./map/MapStage";
import { EarthStage } from "./map/EarthStage";
import { useApp } from "./state";
import { TopBar } from "./ui/TopBar";
import { Hud } from "./ui/Hud";
import { Rail } from "./ui/Rail";
import { Inspector } from "./ui/Inspector";
import { DrawHint, LegendInfo } from "./ui/Dock";
import { Assistant } from "./ui/Assistant";
import { ChangeToast, CompareOverlay } from "./ui/Change";
import { Report } from "./ui/Report";
import { Guard } from "./ui/Guard";
import { ScenarioFull } from "./ui/ScenarioFull";

export default function App() {
  const compare = useApp((s) => s.compare);
  const earth = useApp((s) => s.projection === "earth");
  return (
    <>
      <main className="fixed inset-0 overflow-hidden print:hidden">
        <Guard name="map"><MapStage /></Guard>
        {earth && <Guard name="earth"><EarthStage /></Guard>}
        <div className="pointer-events-none absolute inset-0">
          <Guard name="TopBar"><TopBar /></Guard>
          <Guard name="Hud"><Hud /></Guard>
          <Guard name="Rail"><Rail /></Guard>
          <Guard name="Assistant"><Assistant /></Guard>
          <Guard name="Inspector"><Inspector /></Guard>
          {compare && <Guard name="compare"><CompareOverlay /></Guard>}
          <Guard name="DrawHint"><DrawHint /></Guard>
          <Guard name="Legend"><LegendInfo /></Guard>
          <Guard name="Change"><ChangeToast /></Guard>
          <Guard name="Full"><ScenarioFull /></Guard>
        </div>
      </main>
      <Guard name="report" quiet><Report /></Guard>
    </>
  );
}
