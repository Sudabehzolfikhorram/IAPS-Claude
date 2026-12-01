import arabic from "@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2?url";
import latin from "@fontsource-variable/vazirmatn/files/vazirmatn-latin-wght-normal.woff2?url";

/** MapLibre draws glyphs locally when the style has no glyph server, using `text-font` as the CSS family (World Monitor r22). */
export const MAP_FONT = { regular: ["Vazirmatn Medium"], strong: ["Vazirmatn Bold"] };
let loading: Promise<void> | null = null;
export function loadMapFonts() {
  loading ??= Promise.race([
    Promise.allSettled(
      [["Vazirmatn Medium", "500"], ["Vazirmatn Bold", "700"]].flatMap(([fam, w]) =>
        ([[arabic, "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200F, U+FB50-FDFF, U+FE70-FEFF, U+06F0-06F9"], [latin, "U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122"]] as const).map(async ([u, range]) => { const f = new FontFace(fam, `url(${u})`, { weight: w, unicodeRange: range }); await f.load(); document.fonts.add(f); })),
    ).then(() => undefined),
    new Promise<void>((r) => setTimeout(r, 3000)),
  ]);
  return loading;
}
