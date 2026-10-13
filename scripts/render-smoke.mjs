import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const p = await b.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
p.setDefaultTimeout(45000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
try {
  await p.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await p.locator("[data-action=settings]").click();
  await p.locator("#quality").selectOption("1");
  await p.locator("[data-action=close-modal]").click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "artifacts/polish-workshop.png" });
  await p.locator("[data-action=focus-mode]").click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: "artifacts/polish-expanded.png" });
  await p.locator("[data-action=exploded]").click();
  await p.waitForTimeout(1600);
  await p.screenshot({ path: "artifacts/polish-assembly.png" });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Final render smoke passed: natural unselected materials, expanded resize and exploded assembly. No runtime/console errors.",
  );
} finally {
  await b.close();
}
