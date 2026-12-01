import fs from "fs";
import pip from "../node_modules/@turf/boolean-point-in-polygon/dist/esm/index.js";
const src = JSON.parse(fs.readFileSync(process.argv[2] ?? "cities.json","utf8"));
const iran = JSON.parse(fs.readFileSync("src/data/iran.json","utf8"));
const out = [];
for (const c of src) {
  const k = c.coordinates; if (!k || !["high","medium"].includes(k.confidence)) continue;
  const pt = { type:"Feature", geometry:{ type:"Point", coordinates:[k.lng,k.lat] }, properties:{} };
  const p = iran.provinces.features.find(f => pip.default ? pip.default(pt,f) : pip(pt,f));
  if (!p) continue;
  out.push([c.fa, p.properties.id, +k.lng.toFixed(3), +k.lat.toFixed(3), c.isCapital ? 1 : 0]);
}
iran.cities = out;
fs.writeFileSync("src/data/iran.json", JSON.stringify(iran));
console.log(out.length, out.filter(x=>x[4]).length);
