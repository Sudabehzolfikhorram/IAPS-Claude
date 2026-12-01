import { commodityFa, gateways } from "../data/model";
import { periodLabel } from "../engine/calendar";
import { useApp } from "../state";

function download(name: string, data: string | Blob, type = "text/plain") {
  const blob = typeof data === "string" ? new Blob(["﻿" + data], { type }) : data;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const q = (v: unknown) => { const s = String(v ?? ""); const safe = /^[=+\-@]/.test(s) ? "'" + s : s; return `"${safe.replace(/"/g, '""')}"`; };
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

export function exportCsv() {
  const { res, plan } = useApp.getState();
  const head = ["کالا", "بازه", "بندر بارگیری", "مبدأ ورود", "سهم سناریو (هزار تن)", "برنامه (هزار تن)", "ظرفیت فرضی (هزار تن)", "بهای تمام‌شده $/t", "زمان (روز)", "ریسک", "امتیاز سناریو", "دلیل کنار رفتن"];
  const rows = plan.commodities.flatMap((c) => {
    const r = res.per[c]?.result;
    if (!r) return [];
    const alloc = Object.fromEntries(r.allocations.map((a) => [a.id, a.kt]));
    return r.candidates.map((x) => [commodityFa[c], periodLabel(plan.period), x.route.loadingFa, gateways[x.route.gateway].fa, (alloc[x.route.id] ?? 0).toFixed(2), x.planKt.toFixed(2), x.capKt.toFixed(2), x.landed.toFixed(2), x.eta.toFixed(1), x.risk.toFixed(3), x.score.toFixed(1), x.excluded ?? ""]);
  });
  download(`gozargah-${stamp()}.csv`, [head, ...rows].map((r) => r.map(q).join(",")).join("\n"), "text/csv");
}
export function exportJson() {
  const { plan } = useApp.getState();
  download(`gozargah-scenario-${stamp()}.json`, JSON.stringify({ schema: "gozargah.plan/2", savedAt: new Date().toISOString(), plan }, null, 2), "application/json");
}
export function exportPng() {
  const map = (window as unknown as { __gzMap?: Record<string, { getCanvas: () => HTMLCanvasElement }> }).__gzMap?.main;
  if (!map) return;
  map.getCanvas().toBlob((b) => b && download(`gozargah-map-${stamp()}.png`, b));
}
