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
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
page.setDefaultTimeout(45000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const shot = async (name) => {
  await page.screenshot({ path: `artifacts/polish-${name}.png` });
  console.log("Captured " + name);
};
try {
  await page.goto("http://localhost:5173", { waitUntil: "networkidle" });
  await page.locator("#scene canvas").waitFor();
  await fs.mkdir("artifacts", { recursive: true });
  await shot("menu");
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption("2");
  const canvas = page.locator("#scene canvas");
  await page.waitForFunction(() => {
    const c = document.querySelector("#scene canvas");
    return c.width === c.clientWidth * 2;
  });
  await page.locator("#quality").selectOption("1");
  await page.locator('[data-action="close-modal"]').click();
  await page.locator('[data-action="menu"]').click();
  await page.locator('[data-action="sandbox"]').click();
  await page.waitForTimeout(800);
  await shot("workshop");
  console.log("Precision controls");
  await page.locator("#num-boost").fill("1.3");
  await page.locator("#num-boost").press("Tab");
  if ((await page.locator("#boost").inputValue()) !== "1.3")
    throw new Error("Number input did not update boost");
  await page.locator('[data-step="boost"][data-delta="1"]').click();
  if ((await page.locator("#boost").inputValue()) !== "1.4")
    throw new Error("Fine step did not update boost");
  await page.locator('[data-setup="lubrication"]').click();
  await page.locator("#num-oil").fill("9");
  await page.locator("#num-oil").press("Tab");
  if ((await page.locator("#oil").inputValue()) !== "8")
    throw new Error("Input did not clamp");
  await page.locator('[data-action="reload-preset"]').click();
  await page.locator("#num-load").fill("50");
  await page.locator("#num-load").press("Tab");
  if ((await page.locator("#preset").inputValue()) !== "CUSTOM")
    throw new Error("Load changes did not update preset label");
  await page.locator('[data-action="reload-preset"]').click();

  if (
    (await page.locator("#boost").inputValue()) !== ".6" &&
    (await page.locator("#boost").inputValue()) !== "0.6"
  )
    throw new Error("Preset restore failed");
  await page.locator("#starter").click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "RUNNING",
  );
  await page.locator("#num-throttle").fill("60");
  await page.locator("#num-throttle").press("Tab");
  await page.waitForFunction(
    () =>
      Number(document.getElementById("rpm").textContent.replaceAll(",", "")) >
      2000,
  );
  console.log("Started and throttle verified");
  await page.locator("#pause").click();
  await page.waitForFunction(() =>
    document.getElementById("pause").textContent.includes("ПРОДОЛЖИТЬ"),
  );
  const rpm = await page.locator("#rpm").textContent();
  await page.waitForTimeout(400);
  if ((await page.locator("#rpm").textContent()) !== rpm)
    throw new Error("Pause failed");
  await page.locator('[data-telemetry="cylinder"]').click();
  await page.locator('[data-cylinder="2"]').click();
  await page.locator('[data-action="focus-cylinder"]').click();
  await page.waitForTimeout(1300);
  if (
    !(await page.locator("#cylinder-readout").textContent()).includes(
      "ЦИЛИНДР 3",
    )
  )
    throw new Error("Inspector selection failed");
  await shot("internal");
  await page.locator('[data-action="exploded"]').click();
  await page.waitForTimeout(1500);
  await shot("exploded");
  await page.locator('[data-action="focus-mode"]').click();
  await page.waitForTimeout(700);
  if (await page.locator(".setup-panel").isVisible())
    throw new Error("Focus view did not hide panels");
  await shot("expanded");
  await page.locator('[data-action="focus-mode"]').click();
  await page.locator('[data-action="exploded"]').click();
  for (const view of ["Thermal", "Stress", "Fluids", "Normal"]) {
    await page.locator(`[data-view="${view}"]`).click();
    await page.waitForTimeout(200);
    if (view === "Thermal") await shot("thermal");
  }
  await page.locator('[data-camera="Overview"]').click();
  await page.locator("#pause").click();
  await page.keyboard.press("F3");
  await page.locator('[data-action="force"]').click();
  await page.locator("#failure-panel").waitFor();
  await page.keyboard.press("F3");
  await page.locator('[data-action="replay"]').click();
  await page.locator("#replay-speed").selectOption(".1");
  await page.locator("#pause").click();
  await page.waitForFunction(() =>
    document.getElementById("pause").textContent.includes("ПРОДОЛЖИТЬ"),
  );
  const position = await page.locator("#replay-scrub").inputValue();
  await page.waitForTimeout(700);
  if ((await page.locator("#replay-scrub").inputValue()) !== position)
    throw new Error("Main pause did not pause replay");

  await page.locator("#replay-scrub").fill("500");
  await page.locator("#replay-scrub").dispatchEvent("input");
  await shot("replay");
  await page.locator('[data-action="failure-close"]').click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "FAILED",
  );
  await page.locator('[data-action="report"]').click();
  await page.locator("#failure-panel").waitFor();
  await page.locator('#failure-panel [data-action="repair"]').click();
  await page.waitForFunction(
    () => document.getElementById("status").textContent === "OFF",
  );
  await page.locator('[data-action="help"]').click();
  await page.locator("#modal-content").waitFor();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Escape");
  await page.locator("#modal").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.locator('[data-jump="controls-section"]').click();
  await page.waitForFunction(() => {
    const rect = document
      .getElementById("controls-section")
      .getBoundingClientRect();
    return rect.top >= -2 && rect.bottom <= innerHeight - 54;
  });
  await page.screenshot({
    path: "artifacts/polish-mobile.png",
    fullPage: true,
  });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Quality/usability smoke passed: precise settings, step/clamp, restore preset, start/throttle, pause, cylinder diagnostics/focus, exploded paused view, expanded scene, modes, report/replay/reopen, help keyboard focus and mobile navigation. No console/runtime errors.",
  );
} catch (error) {
  await page.screenshot({ path: "artifacts/polish-error.png" });
  console.log(await page.locator("#events").textContent());
  throw error;
} finally {
  await browser.close();
}
