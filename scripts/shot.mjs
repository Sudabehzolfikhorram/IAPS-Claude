import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:4173/";
const out = process.argv[3] ?? "/tmp/gzshots";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +(process.env.W ?? 1440), height: +(process.env.H ?? 900) }, deviceScaleFactor: 1 });
const logs = [];
p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(m.type() + ": " + m.text().slice(0, 300)); });
p.on("pageerror", (e) => logs.push("pageerror: " + e.message));
await p.goto(url, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(9000);
await p.screenshot({ path: `${out}/1-light.png` });
const steps = JSON.parse(process.argv[4] ?? "[]");
let i = 2;
for (const s of steps) {
  if (s.click) await p.locator(s.click).first().click({ timeout: 4000 }).catch((e) => logs.push("click fail " + s.click + " " + e.message.slice(0, 120)));
  if (s.eval) await p.evaluate(s.eval).catch((e) => logs.push("eval fail " + e.message.slice(0, 200)));
  if (s.mouse) await p.mouse.move(s.mouse[0], s.mouse[1]);
  if (s.mclick) await p.mouse.click(s.mclick[0], s.mclick[1]);
  if (s.fill) { await p.locator(s.fill[0]).first().fill(s.fill[1]).catch((e) => logs.push("fill fail " + e.message.slice(0, 120))); await p.keyboard.press("Enter"); }
  if (s.key) await p.keyboard.press(s.key);
  if (s.log) logs.push("LOG " + JSON.stringify(await p.evaluate(s.log).catch((e) => "ERR " + e.message)));
  await p.waitForTimeout(s.wait ?? 2500);
  if (s.shot) await p.screenshot({ path: `${out}/${i++}-${s.shot}.png` });
}
console.log(logs.slice(0, 40).join("\n"));
await b.close();
