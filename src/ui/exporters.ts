import { commodityFa, gateways, months } from "../data/model";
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
  const { result: r, input } = useApp.getState();
  const head = ["کالا", "ماه", "بندر بارگیری", "مبدأ ورود", "سهم سناریو (هزار تن)", "برنامه (هزار تن)", "ظرفیت فرضی (هزار تن)", "بهای تمام‌شده $/t", "زمان (روز)", "ریسک", "امتیاز سناریو", "دلیل کنار رفتن"];
  const alloc = Object.fromEntries(r.allocations.map((a) => [a.id, a.kt]));
  const rows = r.candidates.map((c) => [commodityFa[input.commodity], months[input.month], c.route.loadingFa, gateways[c.route.gateway].fa, (alloc[c.route.id] ?? 0).toFixed(2), c.planKt.toFixed(2), c.capKt.toFixed(2), c.landed.toFixed(2), c.eta.toFixed(1), c.risk.toFixed(3), c.score.toFixed(1), c.excluded ?? ""]);
  download(`gozargah-${input.commodity}-${stamp()}.csv`, [head, ...rows].map((r) => r.map(q).join(",")).join("\n"), "text/csv");
}
export function exportJson() {
  const { input, dom } = useApp.getState();
  download(`gozargah-scenario-${stamp()}.json`, JSON.stringify({ schema: "gozargah.scenario/1", savedAt: new Date().toISOString(), input: { ...input, news: input.news.map((n) => n.id) }, domestic: dom }, null, 2), "application/json");
}
export function exportPng() {
  const map = (window as unknown as { __gzMap?: Record<string, { getCanvas: () => HTMLCanvasElement }> }).__gzMap?.main;
  if (!map) return;
  map.getCanvas().toBlob((b) => b && download(`gozargah-map-${stamp()}.png`, b));
}
