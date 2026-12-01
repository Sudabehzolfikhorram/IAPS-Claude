import { create } from "zustand";
import type { Feature, Polygon } from "geojson";
import { NEWS } from "./engine/news";
import { defaultDomestic, defaultInput, runBaseline, runDomestic, runScenario, type DomesticInput, type DomesticResult, type ScenarioInput, type ScenarioResult } from "./engine/scenario";

export type Theme = "light" | "dark";
export type Page = "global" | "domestic";
export type Basemap = "map" | "bluemarble" | "night" | "modis";
export type Projection = "globe" | "flat" | "tilt";
export type ColorBy = "mode" | "risk" | "scenario" | "family";
export type Selection =
  | { kind: "route"; id: string; leg?: number }
  | { kind: "country"; iso: string; name?: string }
  | { kind: "gateway"; id: string }
  | { kind: "hub"; id: string }
  | { kind: "domlink"; id: string }
  | null;

interface State {
  theme: Theme;
  page: Page;
  basemap: Basemap;
  projection: Projection;
  colorBy: ColorBy;
  flow: boolean;
  labels: boolean;
  modeFilter: Record<"sea" | "rail" | "road" | "reefer", boolean>;
  selection: Selection;
  area: Feature<Polygon> | null;
  drawing: null | "polygon" | "rectangle" | "circle";
  sheet: "map" | "scenario" | "insight";
  compare: boolean;
  input: ScenarioInput;
  result: ScenarioResult;
  baseline: ScenarioResult;
  dom: DomesticInput;
  domResult: DomesticResult;
  newsOn: Record<string, boolean>;
  set: (p: Partial<State>) => void;
  patch: (p: Partial<ScenarioInput>) => void;
  patchDom: (p: Partial<DomesticInput>) => void;
  toggleNews: (id: string) => void;
}

function compute(input: ScenarioInput, dom: DomesticInput) {
  const result = runScenario(input);
  return { result, baseline: runBaseline(input), domResult: runDomestic(result, dom) };
}

const initialTheme: Theme = (localStorage.getItem("gz-theme") as Theme) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const input0 = defaultInput("BARLEY", 4);
const dom0 = defaultDomestic();

export const useApp = create<State>((set, get) => ({
  theme: initialTheme,
  page: "global",
  basemap: "map",
  projection: "globe",
  colorBy: "mode",
  flow: true,
  labels: true,
  modeFilter: { sea: true, rail: true, road: true, reefer: true },
  selection: null,
  area: null,
  drawing: null,
  sheet: "map",
  compare: false,
  input: input0,
  dom: dom0,
  ...compute(input0, dom0),
  newsOn: {},
  set: (p) => set(p),
  patch: (p) => {
    const cur = get().input;
    let next = { ...cur, ...p };
    if ((p.commodity && p.commodity !== cur.commodity) || (p.month != null && p.month !== cur.month)) {
      const d = defaultInput(next.commodity, next.month);
      next = { ...next, targetKt: d.targetKt, requiredGateways: [], excludedGateways: [], overrides: {} };
      const sel = get().selection;
      if (sel && (sel.kind === "route" || sel.kind === "domlink")) set({ selection: null });
    }
    set({ input: next, ...compute(next, get().dom) });
  },
  patchDom: (p) => {
    const dom = { ...get().dom, ...p };
    set({ dom, domResult: runDomestic(get().result, dom) });
  },
  toggleNews: (id) => {
    const newsOn = { ...get().newsOn, [id]: !get().newsOn[id] };
    const input = { ...get().input, news: NEWS.filter((n) => newsOn[n.id]) };
    set({ newsOn, input, ...compute(input, get().dom) });
  },
}));
(globalThis as unknown as { __gz: typeof useApp }).__gz = useApp;
