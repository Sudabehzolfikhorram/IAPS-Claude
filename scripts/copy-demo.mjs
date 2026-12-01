import { copyFileSync, statSync } from "node:fs";
copyFileSync("demo-build/index.html", "Gozargah-Demo.html");
console.log(`Gozargah-Demo.html ${(statSync("Gozargah-Demo.html").size / 1e6).toFixed(2)} MB`);
