import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
await fs.mkdir("artifacts/assembly", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.route("**/src/main.ts*", async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    body: (await response.text()).replace(
      "new Lab();",
      "globalThis.auditLab = new Lab();",
    ),
  });
});
try {
  await page.goto(process.env.DASHBOARD_URL ?? "http://127.0.0.1:5180/", {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => {
    const l = auditLab;
    l.paused = false;
    l.engine.repair();
    const s = l.scene;
    s.targetPosition = s.targetLook = undefined;
    s.camera.position.set(0.2, 1.0, 3.6);
    s.controls.target.set(0.2, 0.88, 0.55);
    s.controls.update();
  });
  await page.locator('[data-action="tool"][data-value="hammer"]').click();
  await page.locator("#hammer-energy").evaluate((input) => {
    input.value = "150";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const scene = await page.locator("#scene").boundingBox();
  let point;
  for (const y of [0.5, 0.55, 0.6, 0.45, 0.65]) {
    for (const x of [0.5, 0.45, 0.55, 0.4, 0.6]) {
      const p = { x: scene.x + scene.width * x, y: scene.y + scene.height * y };
      await page.mouse.move(p.x, p.y);
      if (
        (await page.locator("#impact-target").textContent()).includes("Картер")
      ) {
        point = p;
        break;
      }
    }
    if (point) break;
  }
  assert(point, "Visible sump must be hittable");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/assembly/sump-before.png" });
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(800);
  await page.screenshot({ path: "artifacts/assembly/sump-after.png" });
  const wound = await page.evaluate(() => {
    auditLab.paused = true;
    const hit = auditLab.engine.state.impacts.at(-1),
      mesh = auditLab.scene.model.zones[hit.mesh].mesh;
    return {
      target: hit.target,
      material: hit.material,
      depth: hit.depth,
      vertices: mesh.geometry.getAttribute("position").count,
    };
  });
  assert.equal(wound.target, "oil");
  assert(wound.depth > 0.05);
  assert(wound.vertices > 100);
  await page.evaluate(() => {
    const l = auditLab;
    l.engine.repair();
    l.scene.targetPosition = l.scene.targetLook = undefined;
    l.scene.camera.position.set(-2.3, 2.55, 2.15);
    l.scene.controls.target.set(-1.91, 1.95, 0);
    l.scene.controls.update();
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/assembly/belt-a.png" });
  const before = await page.evaluate(() =>
    Array.from(
      auditLab.scene.model.belts[0].mesh.geometry.getAttribute("position")
        .array,
    ),
  );
  await page.evaluate(() => {
    const l = auditLab;
    l.engine.state.angle = 0.8;
    l.scene.update(l.engine.state, 1 / 60);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: "artifacts/assembly/belt-b.png" });
  const after = await page.evaluate(() =>
    Array.from(
      auditLab.scene.model.belts[0].mesh.geometry.getAttribute("position")
        .array,
    ),
  );
  assert.notDeepEqual(after, before);
  assert.deepEqual(errors, []);
  await fs.writeFile(
    "artifacts/assembly/verification.json",
    JSON.stringify({ wound, beltMoving: true, errors }, null, 2),
  );
  console.log("Actual sump hammer hit and moving belt browser checks passed");
} finally {
  await browser.close();
}
