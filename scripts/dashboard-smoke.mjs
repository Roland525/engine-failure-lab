import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const baseline = process.argv.includes("--baseline");
const showcase = process.argv.includes("--showcase");
const failureOnly = process.argv.includes("--failure-only");
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
await fs.mkdir("artifacts/dashboard", { recursive: true });
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption(showcase ? "1.5" : ".75");
  await page.locator('[data-action="close-modal"]').click();
  if (!baseline && !showcase && !failureOnly) {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('[data-action="conditions"]').click();
    await page.locator("#conditions-experiments > summary").click();
    await page.locator("#experiments-gearbox > summary").click();
    await page
      .locator('[data-action="experiment"][data-value="gearboxBroken"]')
      .click();
    await page.locator('[data-action="close-modal"]').click();
    await page.waitForFunction(() =>
      document
        .querySelector(".transmission-status")
        .classList.contains("damaged"),
    );
    assert(
      await page
        .locator('#transmission-status [data-action="repair-gearbox"]')
        .isVisible(),
      "damaged gearbox must remain repairable in landscape",
    );
    await page
      .locator('#transmission-status [data-action="repair-gearbox"]')
      .click();
    await page.waitForFunction(
      () =>
        !document
          .querySelector(".transmission-status")
          .classList.contains("damaged"),
    );
  }
  for (const [name, width, height] of [
    ["desktop", 1440, 900],
    ["laptop", 1024, 768],
    ["tablet", 768, 1024],
    ["wide-tablet", 820, 1180],
    ["phone", 390, 844],
    ["small-phone", 320, 667],
    ["landscape", 844, 390],
  ]) {
    if (failureOnly) continue;
    if (showcase && !["desktop", "phone"].includes(name)) continue;
    console.log(`Checking ${name}: ${width}x${height}`);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `artifacts/dashboard/${baseline ? "before" : showcase ? "showcase" : "after"}-${name}.png`,
    });
    if (baseline || showcase) continue;
    const violations = await page.evaluate(() => {
      const problems = [];
      const main = [
        "#starter",
        "#stop",
        "#gas-hold",
        "#brake-hold",
        "#pause",
        ".viewbar",
        ".cockpit-actions",
      ];
      for (const selector of main) {
        const element = document.querySelector(selector);
        const r = element.getBoundingClientRect();
        if (r.width < 32 || r.height < 32)
          problems.push(
            `${selector}: target too small (${r.width}x${r.height})`,
          );
        if (
          r.left < -1 ||
          r.right > innerWidth + 1 ||
          r.top < 0 ||
          r.bottom > innerHeight + 1
        )
          problems.push(`${selector}: outside screen`);
      }
      for (const button of document.querySelectorAll(
        ".gear-gate, .gear-neutral",
      )) {
        const r = button.getBoundingClientRect();
        if (r.width < 28 || r.height < 28)
          problems.push("gear: target too small");
      }
      if (document.documentElement.scrollWidth > innerWidth)
        problems.push("horizontal overflow");
      const panel = document.querySelector(".cockpit").getBoundingClientRect();
      const scene = document.querySelector("#scene").getBoundingClientRect();
      if (scene.height < 100 || scene.bottom > panel.top + 1)
        problems.push("scene obscured by dashboard");
      return problems;
    });
    assert.deepEqual(violations, [], `${name}: ${violations.join(", ")}`);
    const canvasPng = await page.locator("#scene canvas").screenshot();
    const colorCount = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      ).data;
      const colors = new Set();
      for (let i = 0; i < pixels.length; i += 64)
        colors.add(
          `${pixels[i] >> 4},${pixels[i + 1] >> 4},${pixels[i + 2] >> 4}`,
        );
      return colors.size;
    }, canvasPng.toString("base64"));
    assert(
      colorCount > 30,
      `${name}: 3D canvas is blank or lacks rendered geometry`,
    );
  }
  if (!baseline && !showcase) {
    if (!failureOnly) {
      console.log("Checking start, gas, gears, views and panels");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator("#starter").hover();
      await page.mouse.down();
      await page.waitForFunction(
        () =>
          document.querySelector("#status").textContent ===
          "Двигатель работает",
      );
      await page.mouse.up();
      await page.keyboard.down("w");
      await page.waitForFunction(
        () =>
          Number(
            document.querySelector("#rpm").textContent.replace(/\D/g, ""),
          ) > 2500,
      );
      await page.keyboard.up("w");
      await page.locator('[data-action="gear"][data-value="1"]').click();
      await page.waitForFunction(
        () => document.querySelector("#gear").value === "1",
      );
      for (const view of ["Thermal", "X-Ray", "Normal"]) {
        await page.locator(`[data-view="${view}"]`).click();
        assert.equal(
          await page
            .locator(`[data-view="${view}"]`)
            .getAttribute("aria-pressed"),
          "true",
        );
      }
      await page.locator('[data-action="diagnostics"]').click();
      assert(await page.locator("#diagnostics-content").isVisible());
      await page.locator('[data-action="close-modal"]').click();
      await page.locator('[data-action="conditions"]').click();
      if (!(await page.locator("#conditions-fluids").evaluate((el) => el.open)))
        await page.locator("#conditions-fluids > summary").click();
      await page.locator("#ambient").fill("-40");
      await page.locator("#ambient").press("Tab");
      assert.equal(await page.locator("#ambient").inputValue(), "-40");
      await page.locator("#ambient").fill("20");
      await page.locator("#ambient").press("Tab");
      await page.locator('[data-action="close-modal"]').click();
      await page.locator("#pause").click();
      await page.waitForFunction(
        () =>
          document.querySelector("#pause").getAttribute("aria-label") ===
          "Продолжить",
      );
      await page.locator("#pause").click();
      await page.locator("#stop").click();
      await page.waitForFunction(
        () =>
          document.querySelector("#status").textContent === "Готов к запуску",
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.cockpit-actions [data-action="repair"]').click();
      await page.locator("#starter").hover();
      await page.mouse.down();
      await page.waitForFunction(
        () =>
          document.querySelector("#status").textContent ===
          "Двигатель работает",
      );
      await page.mouse.up();
      await page.locator("#stop").click();
    }
    console.log("Checking natural failure, replay and repair");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-action="conditions"]').click();
    await page.locator("#conditions-experiments > summary").click();
    await page.locator("#experiments-stress > summary").click();
    await page
      .locator('[data-action="experiment"][data-value="boost"]')
      .click();
    await page.locator('[data-action="close-modal"]').click();
    await page.locator("#starter").hover();
    await page.mouse.down();
    await page.waitForFunction(
      () =>
        document.querySelector("#status").textContent === "Двигатель работает",
    );
    await page.mouse.up();
    await page.locator("#throttle").fill("100");
    await page
      .locator("#failure-panel")
      .waitFor({ state: "visible", timeout: 120000 });
    await page.locator("#pause").click();
    await page.waitForFunction(
      () =>
        document.querySelector("#pause").getAttribute("aria-label") ===
        "Продолжить",
    );
    for (const [name, width, height] of [
      ["desktop", 1440, 900],
      ["phone", 390, 844],
      ["small-phone", 320, 667],
      ["landscape", 844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      if (width <= 700)
        assert(
          !(await page.locator(".damage-camera").isVisible()),
          "report and damage inset must not overlap on a phone",
        );
      const repair = page.locator('#failure-panel [data-action="repair"]');
      await repair.scrollIntoViewIfNeeded();
      assert(await repair.isVisible());
      const rect = await repair.boundingBox();
      assert(
        rect.y >= 0 && rect.y + rect.height <= height + 1,
        `${name}: failure repair is outside screen`,
      );
      await page.screenshot({
        path: `artifacts/dashboard/failure-${name}.png`,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#failure-panel [data-action="replay"]').click();
    await page.waitForFunction(
      () => document.querySelector("#status").textContent === "Повтор поломки",
    );
    assert(await page.locator("#starter").isDisabled());
    assert(await page.locator("#throttle").isDisabled());
    await page.locator('[data-action="replay-exit"]').click();
    await page.locator('.cockpit-actions [data-action="repair"]').click();
    await page.waitForFunction(
      () => document.querySelector("#status").textContent === "Готов к запуску",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Dashboard smoke passed: seven viewports, rendered canvas, reachable controls, gearbox-only repair, start/gas/gears/views/conditions/diagnostics/pause/stop, natural failure/replay/repair; no runtime errors.",
    );
  } else
    console.log(
      showcase
        ? "High-quality screenshots saved."
        : "Baseline screenshots saved for five viewports.",
    );
} catch (error) {
  await page
    .screenshot({ path: "artifacts/dashboard/smoke-error.png" })
    .catch(() => {});
  console.error(
    await page
      .locator("body")
      .innerText()
      .catch(() => "Page unavailable"),
  );
  throw error;
} finally {
  await browser.close();
}
