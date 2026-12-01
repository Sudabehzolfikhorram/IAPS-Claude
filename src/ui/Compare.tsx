import { useEffect, useRef, useState } from "react";
import type { Map as MLMap } from "maplibre-gl";
import { MapStage } from "../map/MapStage";
import { useApp } from "../state";

/** Before/after swipe: the recorded plan on the left, the scenario underneath on the right; cameras stay locked. */
export function CompareOverlay() {
  const [x, setX] = useState(0.5);
  const dragging = useRef(false);
  const base = useRef<MLMap | null>(null);
  const set = useApp((s) => s.set);
  useEffect(() => {
    const g = window as unknown as { __gzMap?: Record<string, MLMap> };
    const main = g.__gzMap?.main;
    if (!main) return;
    const sync = () => { const b = base.current; if (b) b.jumpTo({ center: main.getCenter(), zoom: main.getZoom(), bearing: main.getBearing(), pitch: main.getPitch() }); };
    main.on("move", sync);
    const t = setInterval(sync, 300);
    return () => { main.off("move", sync); clearInterval(t); };
  }, []);
  useEffect(() => {
    const move = (e: PointerEvent) => { if (dragging.current) setX(Math.min(0.95, Math.max(0.05, e.clientX / window.innerWidth))); };
    const up = () => (dragging.current = false);
    addEventListener("pointermove", move); addEventListener("pointerup", up);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
  }, []);
  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-[1]" style={{ clipPath: `inset(0 ${(1 - x) * 100}% 0 0)` }}>
        <MapStage variant="baseline" onMap={(m) => { base.current = m; m.on("load", () => { const g = (window as unknown as { __gzMap: Record<string, MLMap> }).__gzMap.main; m.jumpTo({ center: g.getCenter(), zoom: g.getZoom() }); }); }} />
      </div>
      <div className="swipe-handle no-print" style={{ left: `${x * 100}%` }}>
        <button aria-label="جابه‌جایی مرز مقایسه" onPointerDown={() => (dragging.current = true)}
          onKeyDown={(e) => { if (e.key === "ArrowLeft") setX((v) => Math.max(0.05, v - 0.03)); if (e.key === "ArrowRight") setX((v) => Math.min(0.95, v + 0.03)); }}
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full bg-brand px-3 py-2 text-[11.5px] font-bold text-brand-ink shadow-lg">
          ‹ برنامه | سناریو ›
        </button>
        <span className="island absolute top-24 -translate-x-[calc(100%+12px)] whitespace-nowrap px-3 py-1.5 text-[12px] font-bold" style={{ ["--radius" as string]: "999px" }}>برنامه ثبت‌شده IAPS</span>
        <span className="island absolute top-24 translate-x-3 whitespace-nowrap px-3 py-1.5 text-[12px] font-bold" style={{ ["--radius" as string]: "999px" }}>سناریوی شما</span>
      </div>
      <button className="btn btn-primary no-print absolute left-1/2 bottom-[96px] z-20 -translate-x-1/2" onClick={() => set({ compare: false })}>پایان مقایسه</button>
    </>
  );
}
