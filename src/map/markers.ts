/**
 * Custom map markers, drawn as SVG and rasterized for MapLibre symbols.
 * One visual language: pins for where goods start, a shield for where they enter Iran,
 * diamonds for hops, a fill gauge for provincial depots, a warning tag for faults.
 */
import type { Map as MLMap } from "maplibre-gl";

export interface MarkerPal { brand: string; sea: string; rail: string; road: string; reefer: string; transit: string; air: string; ok: string; warn: string; bad: string; ink: string; bg: string }

const W = "#ffffff";
// 24-unit glyphs, stroked in white
const G = {
  grain: `<path d="M12 21V8" stroke="${W}" stroke-width="1.8" stroke-linecap="round"/><g fill="${W}"><ellipse cx="9.6" cy="10.2" rx="1.7" ry="2.6" transform="rotate(-30 9.6 10.2)"/><ellipse cx="14.4" cy="10.2" rx="1.7" ry="2.6" transform="rotate(30 14.4 10.2)"/><ellipse cx="9.6" cy="14.2" rx="1.7" ry="2.6" transform="rotate(-30 9.6 14.2)"/><ellipse cx="14.4" cy="14.2" rx="1.7" ry="2.6" transform="rotate(30 14.4 14.2)"/><ellipse cx="12" cy="5.6" rx="1.6" ry="2.5"/></g>`,
  flag: `<path d="M7 21V4m0 1h10l-2.5 4L17 13H7" stroke="${W}" stroke-width="1.9" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
  enter: `<path d="M4 12h11m-4-4 4 4-4 4" stroke="${W}" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" stroke="${W}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  ship: `<path d="M4 15l1.5 4h13L20 15H4Zm3-1V9h10v5M12 5v4" stroke="${W}" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`,
  train: `<rect x="6" y="3.5" width="12" height="13" rx="3" stroke="${W}" stroke-width="1.8" fill="none"/><path d="M6 10h12M9 20l-1.5 1.5M15 20l1.5 1.5" stroke="${W}" stroke-width="1.8" stroke-linecap="round"/><circle cx="9.5" cy="13.3" r="1" fill="${W}"/><circle cx="14.5" cy="13.3" r="1" fill="${W}"/>`,
  truck: `<path d="M3 6h11v9H3zM14 9h4l3 3v3h-7" stroke="${W}" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="7" cy="17" r="1.8" fill="${W}"/><circle cx="17" cy="17" r="1.8" fill="${W}"/>`,
  plane: `<path d="M12 3c.8 0 1.3.7 1.3 1.6V10l7 4v2l-7-2v4l2 1.5V21L12 20l-3.3 1v-1.5l2-1.5v-4l-7 2v-2l7-4V4.6C10.7 3.7 11.2 3 12 3Z" fill="${W}"/>`,
  warehouse: `<path d="M3 10 12 4l9 6v10H3V10Z" stroke="${W}" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M7 20v-6h10v6M7 17h10" stroke="${W}" stroke-width="1.6"/>`,
  factory: `<path d="M3 20V10l5 3V10l5 3V6h4l1 14H3Z" stroke="${W}" stroke-width="1.8" fill="none" stroke-linejoin="round"/>`,
  market: `<path d="M4 9h16l-1.5-4h-13L4 9Zm0 0v1.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0V9M5.5 13v7h13v-7" stroke="${W}" stroke-width="1.7" fill="none" stroke-linejoin="round"/>`,
  bang: `<path d="M12 6.5v7" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.6" fill="${W}"/>`,
};

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const glyph = (g: string, x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s / 24})">${g}</g>`;
const shadow = `<defs><filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#0b0620" flood-opacity=".35"/></filter></defs>`;

/** Teardrop pin, tip at the bottom centre. */
const pin = (fill: string, g: string) => svg(64, 80, `${shadow}<g filter="url(#s)"><path d="M32 76C32 76 8 50 8 31a24 24 0 0 1 48 0c0 19-24 45-24 45Z" fill="${fill}" stroke="${W}" stroke-width="3.5"/></g>${glyph(g, 18, 17, 28)}`);
/** Shield for Iran's entry points. */
const shield = (fill: string, g: string, accent: string) => svg(72, 76, `${shadow}<g filter="url(#s)"><path d="M36 4 64 14v22c0 18-13 30-28 36C21 66 8 54 8 36V14L36 4Z" fill="${fill}" stroke="${W}" stroke-width="3.5"/></g><rect x="22" y="58" width="28" height="6" rx="3" fill="${accent}"/>${glyph(g, 20, 17, 32)}`);
const diamond = (fill: string, g: string) => svg(48, 48, `${shadow}<g filter="url(#s)"><rect x="9" y="9" width="30" height="30" rx="7" transform="rotate(45 24 24)" fill="${fill}" stroke="${W}" stroke-width="3"/></g>${glyph(g, 14, 14, 20)}`);
const tile = (fill: string, g: string) => svg(44, 44, `${shadow}<g filter="url(#s)"><rect x="5" y="5" width="34" height="34" rx="10" fill="${fill}" stroke="${W}" stroke-width="2.5"/></g>${glyph(g, 10, 10, 24)}`);
/** Ring gauge: the filled arc is the share of demand that arrives. */
function gauge(pct: number, color: string, bg: string) {
  const r = 22, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, pct));
  return svg(64, 64, `${shadow}<g filter="url(#s)"><circle cx="32" cy="32" r="27" fill="${bg}" stroke="${W}" stroke-width="3"/></g><circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-opacity=".22" stroke-width="7"/><circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 32 32)"/>${glyph(G.warehouse.replace(/#ffffff/g, color), 22, 21, 20)}`);
}
const fault = (fill: string) => svg(48, 48, `${shadow}<g filter="url(#s)"><path d="M24 5 44 40H4L24 5Z" fill="${fill}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/></g>${glyph(G.bang, 12, 14, 24)}`);

const MODE_GLYPH: Record<string, string> = { sea: G.ship, rail: G.train, road: G.truck, reefer: G.truck, transit: G.train, air: G.plane };

async function raster(s: string, w: number, h: number): Promise<ImageData> {
  const img = new Image(w, h);
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  await img.decode();
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** Top-down vehicles, nose pointing north; the map rotates them along the track. */
const vShadow = `<defs><filter id="v" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.8" flood-color="#06040f" flood-opacity=".45"/></filter></defs>`;
const vShip = (c: string) => svg(40, 80, `${vShadow}<g filter="url(#v)"><path d="M20 3C27 12 29 22 29 34V70q0 5-5 5H16q-5 0-5-5V34C11 22 13 12 20 3Z" fill="#f7f5ef" stroke="#1d2433" stroke-width="1.6"/></g>
  <rect x="14.5" y="24" width="11" height="7" rx="1" fill="${c}"/><rect x="14.5" y="33" width="11" height="7" rx="1" fill="#e8590c"/><rect x="14.5" y="42" width="11" height="7" rx="1" fill="${c}"/><rect x="14.5" y="51" width="11" height="7" rx="1" fill="#2b8a3e"/>
  <rect x="13.5" y="61" width="13" height="9" rx="2" fill="#1d2433"/>`);
const vTrain = (c: string) => svg(24, 80, `${vShadow}<g filter="url(#v)"><rect x="5" y="3" width="14" height="22" rx="5" fill="${c}" stroke="#fff" stroke-width="1.6"/><rect x="5" y="28" width="14" height="22" rx="2.5" fill="${c}" stroke="#fff" stroke-width="1.6"/><rect x="5" y="53" width="14" height="22" rx="2.5" fill="${c}" stroke="#fff" stroke-width="1.6"/></g><rect x="8" y="7" width="8" height="4" rx="1.5" fill="#fff" opacity=".85"/>`);
const vTruck = (c: string) => svg(24, 52, `${vShadow}<g filter="url(#v)"><rect x="5" y="3" width="14" height="11" rx="3.5" fill="#fff" stroke="${c}" stroke-width="2"/><rect x="4" y="16" width="16" height="32" rx="2.5" fill="${c}" stroke="#fff" stroke-width="1.6"/></g>`);
const vPlane = (c: string) => svg(56, 56, `${vShadow}<g filter="url(#v)" transform="translate(4 4) scale(2)">${G.plane.replace(`fill="${W}"`, `fill="${c}" stroke="#fff" stroke-width=".8"`)}</g>`);

export async function addMarkers(map: MLMap, p: MarkerPal, dark: boolean) {
  const GW = dark ? "#5b3fd6" : "#2b1b66";
  const set: [string, string, number, number][] = [
    ["m-origin", pin(p.brand, G.grain), 64, 80],
    ["m-dest", pin(p.ink, G.flag), 64, 80],
    ["m-gw-PORT", shield(GW, G.ship, p.sea), 72, 76],
    ["m-gw-RAIL", shield(GW, G.train, p.rail), 72, 76],
    ["m-gw-ROAD", shield(GW, G.truck, p.road), 72, 76],
    ["m-fault", fault(p.bad), 48, 48],
    ["m-fac-w", tile("#7a5a2e", G.warehouse), 44, 44],
    ["m-fac-p", tile("#2f7a4c", G.factory), 44, 44],
    ["m-fac-m", tile("#9a3c6e", G.market), 44, 44],
  ];
  for (const [m, col] of Object.entries({ sea: p.sea, rail: p.rail, road: p.road, reefer: p.reefer, transit: p.transit, air: p.air })) set.push([`m-hop-${m}`, diamond(col, MODE_GLYPH[m]), 48, 48]);
  set.push(["v-sea", vShip(p.sea), 40, 80], ["v-rail", vTrain(p.rail), 24, 80], ["v-transit", vTrain(p.transit), 24, 80], ["v-road", vTruck(p.road), 24, 52], ["v-reefer", vTruck(p.reefer), 24, 52], ["v-air", vPlane(p.air), 56, 56]);
  for (let b = 0; b <= 10; b++) {
    const pct = b / 10, col = pct >= 0.98 ? p.ok : pct >= 0.8 ? p.warn : p.bad;
    set.push([`m-hub-${b}`, gauge(pct, col, dark ? "#1b1830" : "#ffffff"), 64, 64]);
  }
  await Promise.all(set.map(async ([id, s, w, h]) => {
    const im = await raster(s, w, h);
    if (!(map as unknown as { style?: unknown }).style) return;
    try { if (map.hasImage(id)) map.removeImage(id); map.addImage(id, im, { pixelRatio: 2 }); } catch { /* style swapped mid-load; the overlay effect retries */ }
  }));
  try { map.triggerRepaint(); } catch { /* removed */ }
}
