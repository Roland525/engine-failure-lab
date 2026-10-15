import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const dir = "artifacts/s85-exhaust";
await fs.mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  await route.fulfill({ response, body: (await response.text()).replace("new Lab();", "globalThis.auditLab = new Lab();") });
});
const read = () => page.evaluate(() => ({
  engine: auditLab.engine.setup.engineId ?? "i4-turbo",
  cylinders: auditLab.engine.state.cylinders.length,
  status: auditLab.engine.state.status,
  renderedPistons: auditLab.scene.model.pistons.length,
  renderedValves: auditLab.scene.model.valves.length,
  boost: auditLab.engine.state.boost,
  frames: auditLab.history.frames.length,
  parts: auditLab.engine.state.parts,
  memory: auditLab.scene.renderer.info.memory,
}));
try {
  // Check the initialized game directly; network-idle bookkeeping can remain
  // pending even after every observed request has finished in this WebGL app.
  await page.goto(process.env.DASHBOARD_URL || "http://127.0.0.1:5174/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!globalThis.auditLab?.scene?.model);
  await page.screenshot({ path: `${dir}/after-i4-desktop.png` });
  await page.locator("#engine-choice").selectOption("bmw-s85");
  await page.waitForFunction(() => auditLab.engine.state.cylinders.length === 10);
  assert.equal((await read()).engine, "bmw-s85");
  assert.equal((await read()).renderedPistons, 10);
  assert.equal((await read()).renderedValves, 40);
  assert.equal(await page.locator("[data-cylinder]").count(), 10);
  assert.equal(await page.locator("#part-turbo").isVisible(), false);
  await page.screenshot({ path: `${dir}/after-v10-desktop.png` });
  const starter = page.locator("#starter");
  const box = await starter.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => auditLab.engine.state.status === "RUNNING", { timeout: 20000 });
  await page.mouse.up();
  await page.locator("#throttle").fill("38");
  await page.locator("#throttle").dispatchEvent("input");
  await page.waitForFunction(() => auditLab.engine.state.rpm > 2000);
  assert.equal((await read()).boost, 0);
  await page.locator('button[data-action="tuning"]:visible').first().click();
  for (const [slot, id] of [["pistons", "forged-pistons"], ["rods", "billet-rods"], ["springs", "titanium-springs"], ["radiator", "triple-core-radiator"]]) {
    await page.locator(`#part-${slot}`).selectOption(id);
    assert.equal((await read()).parts[slot], id);
  }
  const notes = await page.locator(".part-note:visible").evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent, width: node.getBoundingClientRect().width, scroll: node.scrollWidth })));
  assert(notes.every((note) => note.text && note.scroll <= note.width + 1), "Component descriptions must wrap inside drawer");
  await page.screenshot({ path: `${dir}/after-component-tuning.png` });
  await page.locator('[data-action="inspect-parts"]').click();
  await page.screenshot({ path: `${dir}/after-v10-internals.png` });
  // A real experiment reset must retain the chosen architecture, not restore I4.
  await page.evaluate(() => auditLab.action("experiment", "healthy"));
  assert.equal((await read()).cylinders, 10);
  assert.equal((await read()).boost, 0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!globalThis.auditLab?.scene?.model);
  assert.equal((await read()).engine, "bmw-s85");
  assert.equal((await read()).cylinders, 10);
  for (const engine of ["i4-turbo", "bmw-s85", "i4-turbo", "bmw-s85"]) {
    await page.locator("#engine-choice").selectOption(engine);
    await page.waitForFunction((id) => auditLab.engine.setup.engineId === id, engine);
    assert.equal((await read()).status, "OFF");
  }
  for (const [width, height] of [[390, 844], [320, 667], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const bounds = await page.locator("#engine-choice").boundingBox();
    assert(bounds.x >= 0 && bounds.x + bounds.width <= width, "Engine selector must fit mobile viewport");
    assert(await page.locator("#starter").isVisible());
    assert(await page.locator("#gas-hold").isVisible());
    await page.screenshot({ path: `${dir}/after-v10-${width}x${height}.png` });
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: "PASS", ...await read(), browserErrors: errors }, null, 2));
} finally {
  await browser.close();
}
