import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
    // Routed localhost fixture responses are otherwise treated as public by Chromium,
    // which blocks Vite's local development WebSocket (not used in production).
    "--disable-features=LocalNetworkAccessChecks",
  ],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  hasTouch: true,
});
page.setDefaultTimeout(90000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

// A real Lab instance is exposed only in this routed test page; production has no test hooks.
await page.route("**/__sensory-test", (route) =>
  route.fulfill({
    contentType: "text/html",
    body: `<!doctype html><html lang="ru"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/node_modules/@fontsource/barlow/latin-400.css"><link rel="stylesheet" href="/node_modules/@fontsource/barlow/latin-600.css"><link rel="stylesheet" href="/node_modules/@fontsource/barlow-condensed/latin-500.css"><link rel="stylesheet" href="/node_modules/@fontsource/barlow-condensed/latin-600.css"><link rel="stylesheet" href="/node_modules/@fontsource/ibm-plex-mono/cyrillic-400.css"><link rel="stylesheet" href="/node_modules/@fontsource/ibm-plex-mono/latin-400.css"></head><body><div id="app"></div><script type="module">import '/src/style.css';import '/src/mobile.css';import '/src/effects-ui.css';import {Lab} from '/src/game/lab.ts';window.subject = new Lab();</script></body></html>`,
  }),
);

const snapshot = () =>
  page.evaluate(() => {
    const { engine, scene } = window.subject;
    const oil = scene.model.oilSystem;
    return {
      state: structuredClone(engine.state),
      jets: oil.pistonJets.count,
      film: oil.film.count,
      fountain: oil.fountain.count,
      drops: oil.sprayDroplets.count,
      puddle: oil.puddle.visible,
    };
  });
async function shot(name) {
  await page.screenshot({
    path: `artifacts/${name}.png`,
    animations: "disabled",
  });
}
try {
  await page.goto(
    `${process.env.SENSORY_BASE_URL ?? "http://localhost:5173"}/__sensory-test`,
    {
      waitUntil: "networkidle",
    },
  );
  await page.waitForFunction(() => !!window.subject);
  await page.locator('[data-action="settings"]').click();
  await page.locator("#quality").selectOption("1");
  await page.locator('[data-action="close-modal"]').click();
  await shot("sensory-workshop");
  await page.locator('#setup-section [data-action="oil-demo"]').click();
  await page.waitForFunction(
    () =>
      window.subject.engine.state.status === "RUNNING" &&
      window.subject.scene.model.oilSystem.pistonJets.count > 0,
  );
  await page.locator("#pause").click();
  const working = await snapshot();
  assert(working.state.oilLevel > 4 && working.jets > 20 && working.film > 4);
  assert(await page.locator("#oil-overlay").isVisible());
  await shot("sensory-lubrication");
  const before = await page.evaluate(() =>
    Array.from(
      window.subject.scene.model.oilSystem.pistonJets.instanceMatrix.array,
    ),
  );
  await page.waitForTimeout(500);
  assert.deepEqual(
    await page.evaluate(() =>
      Array.from(
        window.subject.scene.model.oilSystem.pistonJets.instanceMatrix.array,
      ),
    ),
    before,
  );
  await page.locator('[data-action="exploded"]').click();
  await page.waitForFunction(
    () => window.subject.scene.model.explosionProgress > 0.95,
  );
  await shot("sensory-exploded-oil");
  await page.locator('[data-action="exploded"]').click();
  await page.waitForFunction(
    () => window.subject.scene.model.explosionProgress < 0.05,
  );
  console.log(
    "Oil demo: live jets/film, snapshot pause and exploded head verified.",
  );

  await page.locator('#setup-section [data-action="limiter-demo"]').click();
  // Let the natural experiment run on the phone's control tab. Software WebGL
  // can be slower than real time; the game deliberately skips this hidden scene.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-jump="controls-section"]').tap();
  await page.waitForFunction(
    () =>
      window.subject.engine.state.oilSpray > 0.35 &&
      window.subject.engine.state.limiterStress > 0.9,
    null,
    { timeout: 120000 },
  );
  await page.locator("#pause").click();
  await page.locator('[data-jump="scene-section"]').tap();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForFunction(
    () =>
      window.subject.scene.targetPosition === undefined &&
      window.subject.scene.model.oilSystem.fountain.count > 0,
  );
  const leaking = await snapshot();
  assert(leaking.fountain > 40 && leaking.drops > 30 && leaking.puddle);
  assert(leaking.state.oilSpilled > 0 && leaking.state.oilLevel < 4.5);
  assert.equal(leaking.state.status, "RUNNING");
  await shot("sensory-oil-fountain");
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.locator("#mobile-throttle").isVisible());
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollHeight),
    844,
  );
  await shot("sensory-mobile-fountain");
  await page.locator('[data-action="focus-mode"]').tap();
  await shot("sensory-mobile-detail");
  await page.locator('[data-action="focus-mode"]').tap();
  console.log(
    "Natural limiter experiment: breached seal, real oil loss, fountain/droplets/puddle, phone layouts verified.",
  );

  await page.locator('[data-jump="controls-section"]').tap();
  await page.evaluate(() => {
    const lab = window.subject;
    lab.testRenderCount = 0;
    const original = lab.scene.renderer.render.bind(lab.scene.renderer);
    lab.scene.renderer.render = (...args) => {
      lab.testRenderCount++;
      return original(...args);
    };
  });
  await page.waitForTimeout(500);
  assert.equal(
    await page.evaluate(() => window.subject.testRenderCount),
    0,
    "A hidden mobile scene should not render",
  );
  const hidden = await page.evaluate(() => {
    const lab = window.subject;
    lab.wHeld = true;
    lab.engine.throttle = 1;
    let muted = false;
    const original = lab.audio.update.bind(lab.audio);
    lab.audio.update = (...args) => {
      if (args[2]) muted = true;
      return original(...args);
    };
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    const result = { muted, throttle: lab.engine.throttle, held: lab.wHeld };
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    return result;
  });
  assert.deepEqual(hidden, { muted: true, throttle: 0, held: false });

  // Arrange a genuine oil-starvation failure between periodic award ticks, then
  // run one real coordinator frame atomically to exercise the immediate award path.
  const award = await page.evaluate(() => {
    const lab = window.subject;
    lab.action("preset", "NO OIL");
    lab.ui.closeModal();
    lab.menuOpen = false;
    lab.save.progress.completed = [];
    lab.save.progress.points = 0;
    lab.engine.ignition = true;
    lab.engine.throttle = 1;
    Object.assign(lab.engine.state, { status: "RUNNING", rpm: 5000, tick: 12 });
    lab.engine.state.cylinders[0].bearing = 0.119;
    lab.last = performance.now() - 9;
    lab.accumulator = 0;
    lab.frame = 3;
    lab.loop(performance.now());
    lab.menuOpen = true;
    return {
      tick: lab.engine.state.tick,
      failure: lab.engine.state.failure?.type,
      completed: [...lab.save.progress.completed],
      points: lab.save.progress.points,
    };
  });
  assert(award.tick < 60 && award.tick > 12);
  assert.equal(award.failure, "bearing");
  assert(award.completed.includes("dry"));
  assert.equal(award.points, 80);
  const replay = await page.evaluate(() => {
    const lab = window.subject;
    lab.action("replay");
    lab.replayPlaying = false;
    lab.replayPosition = 0;
    lab.menuOpen = false;
    lab.frame = 3;
    lab.loop(performance.now());
    lab.menuOpen = true;
    return {
      events: document.querySelector("#events").textContent,
      graph: document.querySelector("#graph-now").textContent,
    };
  });
  assert(
    !replay.events.includes("ЗАКЛИНИВАНИЕ"),
    "Earlier replay must not show a future failure event",
  );
  assert(!replay.events.includes("Исследование выполнено"));
  assert.equal(replay.graph, "кадр повтора");
  console.log(
    "Lifecycle/progression/replay: hidden audio mutes, held input clears, hidden GPU work stops, immediate failure reward and historical events/chart verified.",
  );
  assert.deepEqual(errors, []);
  console.log("Sensory acceptance passed with no runtime/console errors.");
} catch (error) {
  await shot("sensory-error");
  throw error;
} finally {
  await browser.close();
}
