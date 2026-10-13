import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await fs.mkdir("artifacts/realism", { recursive: true });
async function setRange(selector, value) {
  await page.locator(selector).evaluate((input, value) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, String(value));
}
async function findTarget(expected) {
  const r = await page.locator("#scene").boundingBox();
  const rows = [0.50, 0.545, 0.59, 0.635, 0.68, 0.725, 0.77, 0.25, 0.295, 0.34, 0.385, 0.43, 0.475];
  for (const y of rows) {
    for (let x = 0.15; x <= 0.85; x += 0.045) {
      const point = { x: r.x + r.width * x, y: r.y + r.height * y };
      await page.mouse.move(point.x, point.y);
      if (
        (await page.locator("#impact-target").textContent()).includes(expected)
      )
        return point;
    }
  }
  throw new Error(`No hittable ${expected} surface`);
}
async function pixelDifference(a, b, region) {
  return page.evaluate(
    async ([a, b, region]) => {
      const images = await Promise.all(
        [a, b].map(async (src) => {
          const i = new Image();
          i.src = "data:image/png;base64," + src;
          await i.decode();
          return i;
        }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = images[0].width;
      canvas.height = images[0].height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(images[0], 0, 0);
      const first = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      ctx.drawImage(images[1], 0, 0);
      const second = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let different = 0;
      for (let i = 0; i < first.length; i += 4) {
        const x = (i / 4) % canvas.width,
          y = Math.floor(i / 4 / canvas.width);
        if (Math.hypot(x - region.x, y - region.y) > 32) continue;
        if (
          Math.abs(first[i] - second[i]) +
            Math.abs(first[i + 1] - second[i + 1]) +
            Math.abs(first[i + 2] - second[i + 2]) >
          35
        )
          different++;
      }
      return different;
    },
    [a.toString("base64"), b.toString("base64"), region],
  );
}
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5173/", {
    waitUntil: "networkidle",
  });
  assert.equal(await page.locator("#load").count(), 0);
  await page.locator('[data-action="tool"][data-value="hammer"]').click();
  await setRange("#hammer-energy", 150);
  const hit = await findTarget("Блок цилиндров");
  const sceneRect = await page.locator("#scene").boundingBox();
  await page.waitForTimeout(700);
  const before = await page
    .locator("#scene")
    .screenshot({ path: "artifacts/realism/block-before.png" });
  await page.mouse.click(hit.x, hit.y);
  await page.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("удар 150 J"),
  );
  await page.waitForTimeout(100);
  await page.screenshot({ path: "artifacts/realism/hammer-swing.png" });
  await page.mouse.click(hit.x, hit.y);
  await page.waitForTimeout(800);
  const after = await page
    .locator("#scene")
    .screenshot({ path: "artifacts/realism/block-after.png" });
  const changed = await pixelDifference(before, after, {
    x: hit.x - sceneRect.x,
    y: hit.y - sceneRect.y,
  });
  assert(changed > 20, `Dent must change real rendered pixels: ${changed}`);
  await page.screenshot({ path: "artifacts/realism/hammer-desktop.png" });
  console.log(`Hammer hit real block; ${changed} changed scene pixels`);
  await page.locator('[data-action="tuning"]').click();
  await page.locator('[data-action="tune"][data-value="track"]').click();
  await page.locator('[data-action="gearbox-tune"][data-value="race"]').click();
  assert.equal(await page.locator("#gearboxRating").inputValue(), "750");
  assert.equal(await page.locator("#finalDrive").inputValue(), "3.6");
  await page.screenshot({ path: "artifacts/realism/tuning-desktop.png" });
  await page.locator('[data-action="close-modal"]').click();
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-action="tuning"]').click();
  assert.equal(await page.locator("#gearboxRating").inputValue(), "750");
  await page.locator('[data-action="close-modal"]').click();
  for (const [width, height] of [
    [390, 844],
    [320, 667],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('[data-action="tool"][data-value="hammer"]').click();
    if (width === 390) {
      const mobileHit = await findTarget("Блок цилиндров");
      await page.mouse.click(mobileHit.x, mobileHit.y);
      await page.waitForFunction(() =>
        document.querySelector("#toast").textContent.includes("удар 50 J"),
      );
    }
    const violations = await page.evaluate(() => {
      const issues = [];
      for (const el of document.querySelectorAll(
        ".tool-modes button, #hammer-settings",
      )) {
        const r = el.getBoundingClientRect();
        if (
          r.left < 0 ||
          r.right > innerWidth ||
          r.bottom >
            document.querySelector(".cockpit").getBoundingClientRect().top
        )
          issues.push("Tool outside scene");
        if (el.tagName === "BUTTON" && (r.width < 32 || r.height < 32))
          issues.push("Tool too small");
      }
      if (document.documentElement.scrollWidth > innerWidth)
        issues.push("Overflow");
      return issues;
    });
    assert.deepEqual(violations, [], `${width}x${height}`);
    await page.screenshot({ path: `artifacts/realism/tools-${width}.png` });
    await page.locator('[data-action="tool"][data-value="inspect"]').click();
  }
  assert.deepEqual(errors, []);
  console.log("Realism browser checks passed");
} finally {
  await browser.close();
}
