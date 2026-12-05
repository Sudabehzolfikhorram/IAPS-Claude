import { create } from "zustand";
import type { Feature, Polygon } from "geojson";
import { commodityList, type DMode } from "./data/model";
import { monthPeriod, type Period } from "./engine/calendar";
import { defaultPlan, describeChanges, runPlan, type PlanInput, type PlanResult, type Totals } from "./engine/plan";

export type Theme = "light" | "dark";
export type Page = "global" | "domestic";
export type Basemap = "oceanix" | "command" | "relief" | "map" | "bluemarble" | "night" | "modis";
export type Projection = "earth" | "atlas" | "globe" | "flat" | "tilt";
export type ColorBy = "mode" | "risk" | "scenario" | "commodity";
export type PanelId = "issues" | "scenario" | "routes" | "events" | "layers" | "saved";
export type Selection =
  | { kind: "route"; id: string; leg?: number }
  | { kind: "sample"; id: string }
  | { kind: "country"; iso: string; name?: string }
  | { kind: "province"; id: string }
  | { kind: "gateway"; id: string }
  | { kind: "hub"; id: string }
  | { kind: "domlink"; id: string }
  | { kind: "facility"; id: string; name: string; type: string; city: string }
  | null;

export interface Layers { routes: boolean; samples: boolean; daynight: boolean; supply: boolean; cities: boolean; facilities: boolean; faults: boolean }
export interface Saved { id: string; name: string; at: number; plan: PlanInput; totals: Totals; note: string }
export interface ChangeNote { id: number; lines: string[]; before: Totals; after: Totals; beforePlan: PlanInput }
export interface CompareState { label: string; res: PlanResult }

interface State {
  theme: Theme;
  page: Page;
  basemap: Basemap;
  projection: Projection;
  colorBy: ColorBy;
  labels: boolean;
  animate: boolean;
  follow: boolean;
  followHop: number;
  layers: Layers;
  modeFilter: Record<DMode, boolean>;
  selection: Selection;
  history: Selection[];
  area: Feature<Polygon> | null;
  drawing: null | "polygon" | "rectangle" | "circle";
  panel: PanelId | null;
  assistant: boolean;
  full: boolean; // full-screen view of the picked flow
  focusC: string | null; // one commodity in focus when several are selected
  plan: PlanInput;
  res: PlanResult;
  committed: PlanInput;
  committedRes: PlanResult;
  change: ChangeNote | null;
  compare: CompareState | null;
  saved: Saved[];
  mainId: string | null;
  set: (p: Partial<State>) => void;
  setPlan: (p: Partial<PlanInput>) => void;
  select: (s: Selection) => void;
  back: () => void;
  commit: () => void;
  saveScenario: (name: string) => void;
  loadSaved: (id: string) => void;
  removeSaved: (id: string) => void;
  setMain: (id: string | null) => void;
  compareWith: (target: "before" | "plan" | string) => void;
}

const initialTheme: Theme = (localStorage.getItem("gz-theme") as Theme) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
// Every commodity is in view at first; the user narrows the set from the top bar.
const plan0 = defaultPlan(monthPeriod(4), commodityList.map((c) => c.code));
const res0 = runPlan(plan0);

function loadSaved(): Saved[] {
  try { return JSON.parse(localStorage.getItem("gz-saved") ?? "[]") as Saved[]; } catch { return []; }
}
const persist = (saved: Saved[], mainId: string | null) => { try { localStorage.setItem("gz-saved", JSON.stringify(saved)); localStorage.setItem("gz-main", mainId ?? ""); } catch { /* storage full or blocked */ } };

/** The recorded IAPS plan for the same commodities and period: no events, no edits. */
export function planOf(p: PlanInput): PlanInput {
  return { ...defaultPlan(p.period, p.commodities), newsLevel: {}, consolidate: false };
}

let changeSeq = 0;

export const useApp = create<State>((set, get) => ({
  theme: initialTheme,
  page: "global",
  basemap: "oceanix",
  projection: "earth",
  colorBy: "mode",
  labels: true,
  animate: true,
  follow: false,
  followHop: 0,
  layers: { routes: true, samples: true, daynight: true, supply: false, cities: true, facilities: true, faults: true },
  modeFilter: { sea: true, rail: true, road: true, reefer: true, transit: true, air: true },
  selection: null,
  history: [],
  area: null,
  drawing: null,
  panel: null,
  assistant: false,
  full: false,
  focusC: null,
  plan: plan0,
  res: res0,
  committed: plan0,
  committedRes: res0,
  change: null,
  compare: null,
  saved: loadSaved(),
  mainId: localStorage.getItem("gz-main") || null,
  set: (p) => set(p),
  setPlan: (p) => {
    const cur = get().plan;
    const next: PlanInput = { ...cur, ...p };
    if (p.commodities || p.period) {
      // Gateway preferences and route edits belong to one commodity set; drop the ones that no longer apply.
      const sel = get().selection;
      if (sel && (sel.kind === "route" || sel.kind === "domlink")) set({ selection: null, follow: false });
      if (p.commodities && get().focusC && !p.commodities.includes(get().focusC!)) set({ focusC: null });
    }
    set({ plan: next, res: runPlan(next) });
  },
  select: (s) => {
    const cur = get().selection;
    if (JSON.stringify(cur) === JSON.stringify(s)) return;
    set({ selection: s, history: cur ? [...get().history.slice(-19), cur] : get().history, follow: false, followHop: 0, ...(s ? {} : { full: false }) });
  },
  back: () => {
    const h = [...get().history];
    const prev = h.pop() ?? null;
    set({ selection: prev, history: h, follow: false, followHop: 0 });
  },
  commit: () => {
    const { committed, plan, committedRes, res } = get();
    if (committed === plan) return;
    const lines = describeChanges(committed, plan);
    // A new commodity set or period is a new question, not an edit: nothing comparable to summarize.
    if (committed.commodities.join() !== plan.commodities.join() || committed.period.from !== plan.period.from || committed.period.to !== plan.period.to) {
      set({ committed: plan, committedRes: res, change: null });
      return;
    }
    set({ committed: plan, committedRes: res, change: lines.length ? { id: ++changeSeq, lines, before: committedRes.totals, after: res.totals, beforePlan: committed } : get().change });
  },
  saveScenario: (name) => {
    const { plan, res, saved, mainId } = get();
    const s: Saved = { id: `s${Date.now().toString(36)}`, name, at: Date.now(), plan, totals: res.totals, note: describeChanges(planOf(plan), plan).slice(0, 3).join("؛ ") };
    const next = [s, ...saved].slice(0, 12);
    const m = mainId ?? s.id;
    persist(next, m);
    set({ saved: next, mainId: m });
  },
  loadSaved: (id) => {
    const s = get().saved.find((x) => x.id === id);
    if (!s) return;
    get().setPlan(s.plan);
  },
  removeSaved: (id) => {
    const saved = get().saved.filter((x) => x.id !== id);
    const mainId = get().mainId === id ? null : get().mainId;
    persist(saved, mainId);
    set({ saved, mainId });
  },
  setMain: (id) => { persist(get().saved, id); set({ mainId: id }); },
  compareWith: (target) => {
    const st = get();
    if (target === "before") {
      const before = st.change?.beforePlan ?? st.committed;
      set({ compare: { label: "پیش از تغییر", res: runPlan(before, { alternatives: false }) } });
    } else if (target === "plan") {
      set({ compare: { label: "برنامه‌ی IAPS", res: runPlan(planOf(st.plan), { alternatives: false }) } });
    } else {
      const s = st.saved.find((x) => x.id === target);
      if (s) set({ compare: { label: s.name, res: runPlan(s.plan, { alternatives: false }) } });
    }
  },
}));
(globalThis as unknown as { __gz: typeof useApp }).__gz = useApp;

export type { Period };

