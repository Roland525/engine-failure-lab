import { chromium } from "playwright";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
try {
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.locator("#scene canvas").waitFor();
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption("1");
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('[data-action="menu"]').click();
  await page.locator('[data-action="sandbox"]').click();
  await page.waitForTimeout(600);
  await fs.mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/workshop.png" });
  console.log("Smoke: starting engine");
  await page.locator("#starter").click();
  await page.waitForFunction(
    () => document.getElementById("status")?.textContent === "RUNNING",
  );
  await page.locator("#throttle").fill("70");
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForFunction(
    () =>
      Number(document.getElementById("rpm").textContent.replaceAll(",", "")) >
      2000,
  );
  for (const view of ["X-Ray", "Thermal", "Stress", "Fluids", "Normal"]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.waitForTimeout(150);
  }
  await page.locator('[data-camera="Internal"]').click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "artifacts/xray.png" });
  await page.locator("#pause").click();
  await page.waitForFunction(() =>
    document.getElementById("pause").textContent.includes("ПРОДОЛЖИТЬ"),
  );
  const paused = await page.locator("#rpm").textContent();
  await page.waitForTimeout(500);
  if ((await page.locator("#rpm").textContent()) !== paused)
    throw new Error("Pause does not freeze simulation");
  await page.locator("#pause").click();
  await page.locator('[data-action="menu"]').click();
  await page.locator('[data-action="settings"]').click();
  await page.locator("#volume").fill("0");
  await page.locator("#volume").dispatchEvent("change");
  await page.locator('[data-action="close-modal"]').click();
  console.log("Smoke: diagnostics and replay");
  await page.keyboard.press("F3");
  await page.locator('[data-action="force"]').click();
  await page.locator("#failure-panel").waitFor();
  await page.keyboard.press("F3");
  await page.locator('[data-action="replay"]').click();
  await page.waitForTimeout(500);
  await page.locator("#replay-scrub").fill("500");
  await page.locator("#replay-scrub").dispatchEvent("input");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/failure-replay.png" });
  await page.locator('[data-action="replay-exit"]').click();
  await page.locator('[data-action="replay"]').click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "REPLAY",
  );
  await page.locator('[data-action="failure-close"]').click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "FAILED",
    null,
    { timeout: 5000 },
  );
  await page.locator('.setup-panel [data-action="repair"]').click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "OFF",
  );
  console.log("Smoke: cold start and research");
  await page.locator("#preset").selectOption("ARCTIC START");
  await page.locator("#oilGrade").selectOption("0W-20");
  await page.locator("#starter").click();
  await page.waitForFunction(
    () => document.getElementById("status")?.textContent === "RUNNING",
  );
  await page.locator('.setup-panel [data-action="parts"]').click();
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('[data-action="challenges"]').click();
  await page.locator('[data-action="challenge"][data-value="dry"]').click();
  if ((await page.locator("#oil").inputValue()) !== "0")
    throw new Error("Challenge did not load preset");
  await page.screenshot({ path: "artifacts/challenge.png" });
  console.log("Smoke: import/export, progression, part equipment");
  await page.locator('[data-action="menu"]').click();
  await page.locator('[data-action="settings"]').click();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("engine-failure-lab.v1")),
  );
  saved.progress.points = 100;
  await page.locator("#import-file").setInputFiles({
    name: "build.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await page.waitForFunction(
    () =>
      document.getElementById("toast").textContent ===
      "Сборка и прогресс импортированы.",
  );
  const downloaded = page.waitForEvent("download");
  await page.locator('[data-action="export"]').click();
  const download = await downloaded;
  if (download.suggestedFilename() !== "engine-lab-build.json")
    throw new Error("JSON export missing");
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('.setup-panel [data-action="parts"]').click();
  await page
    .locator('[data-action="unlock"][data-value="forged-rods"]')
    .click();
  if (
    !(
      await page
        .locator('[data-action="equip"][data-value="forged-rods"]')
        .textContent()
    ).includes("УСТАНОВЛЕНО")
  )
    throw new Error("Unlocked part not equipped");
  await page.locator('[data-action="stock"][data-value="rods"]').click();
  await page.locator('[data-action="equip"][data-value="forged-rods"]').click();
  await page.locator('[data-action="close-modal"]').click();
  await page.reload({ waitUntil: "networkidle" });
  const restored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("engine-failure-lab.v1")),
  );
  if (
    restored.setup.parts.rods !== "forged-rods" ||
    !restored.progress.unlocked.includes("forged-rods")
  )
    throw new Error("Saved part did not persist");
  await page.locator('[data-action="continue"]').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "artifacts/mobile.png", fullPage: true });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Browser smoke passed: WebGL, starter, throttle, five views, camera, pause, audio settings, failure, replay, rebuild, cold start, parts, challenges, mobile. No runtime errors.",
  );
} catch (error) {
  await page.screenshot({ path: "artifacts/smoke-error.png" });
  console.log(
    await page.locator("#status").textContent(),
    await page.locator("#events").textContent(),
  );
  throw error;
} finally {
  await browser.close();
}
