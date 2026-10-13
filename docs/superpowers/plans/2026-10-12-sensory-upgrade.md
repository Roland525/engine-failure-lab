# Sensory quality implementation plan

> **For agentic workers:** Use the existing delegated subsystem ownership and the coordinator's integration checks. Tasks use checkbox tracking; this records the ongoing authorized iteration.

**Goal:** Make lubrication, limiter abuse and engine sound clear and compelling while preserving mobile play and replay.

**Architecture:** Simulation snapshots own physical oil and throttle state. Independent audio, fluid-rendering and surface modules consume it; the coordinator integrates experiments and UI.

**Tech Stack:** TypeScript, Three.js, Web Audio, Vite, Vitest, Playwright.

**Spec:** ../specs/2026-10-12-sensory-upgrade.md

## Global constraints

- No new dependencies, paid assets, backend or external runtime requests.
- Russian player copy; keep desktop and phone portrait/landscape usable.
- Version-1 setup/progression saves remain compatible.
- Effects must consume historical state for replay.
- Shared workspace ownership prevents concurrent edits to the same module.

## Review focus

- Empty oil inventory never produces oil particles, pressure or new spilled volume.
- Brief/high-rpm and conservative/low-rpm limiter use do not instantly rupture seals.
- Stop, repair, pause and rewind consistently retain or reset the correct liquid state.
- Audio mute/pause, browser capability fallback and replay do not clip or retrigger impacts.
- Extra shaders/particles and oil HUD remain legible and bounded on a phone.

## Task 1: Runtime oil causality — coordinator

Files: core/types.ts, simulation/engine.ts, data/catalog.ts, tests/oil-simulation.test.ts.
Produces numeric snapshot fields: throttle, oilLevel, oilSpilled, oilLeak,
oilLeakTime (-1 before breach), oilSpray, crankcasePressure, limiterStress.

- [x] Write and observe failure of six physical-inventory/limiter/replay tests.
- [x] Implement conservation, limiter stress, seal leakage and finite rupture bursts.
- [x] Run new tests and the existing simulation suite.
- [x] Verify the direct experiment reaches the limiter from a natural start.

## Task 2: Physical oil renderer — oil_visuals

Files: graphics/oil-system.ts, graphics/engine-model.ts, tests/oil-graphics.test.ts.
Consumes Task 1 snapshots; produces EngineModel.oilSystem and bounded reusable batches.

- [x] Test empty inventory, jets/films, spill, identical rewind and repair first.
- [x] Implement fluid paths, sump/films, external fountain/droplets and growing pools.
- [x] Preserve existing graphics tests; visually inspect normal and internal modes.

## Task 3: Engine audio — sound_upgrade

Files: audio/*, tests/audio.test.ts, audio rendering verification script.
Preserves EngineAudio.volume/unlock()/update(state, throttle, paused).

- [x] Test deterministic bounded PCM, rpm/load timbre, limiter pattern and mute/pause.
- [x] Implement the shared synthesis engine and robust browser audio graph/fallback.
- [x] Render actual OfflineAudioContext output and save audition clips with metrics.

## Task 4: Surfaces and lighting — surface_quality

Files: graphics/surface-textures.ts, geometry.ts, scene.ts, surface tests.

- [x] Test deterministic shared finish maps and geometry UV compatibility.
- [x] Add grain/brushed roughness/normal variation and balanced light/reflections.
- [x] Preserve geometry/shadow budgets and release all generated texture resources.

## Task 5: Experiments, review and acceptance — coordinator

Files: game/lab.ts, ui/layout.ts, lab-ui.ts, labels.ts, effects-ui.css, docs/artifacts.

- [x] Add direct oil/limiter experiments, actual inventory telemetry and Russian warnings.
- [x] Pass historical throttle to audio; check pause/repair and mobile panel interactions.
- [x] Independently audit the whole game and fix concrete high-impact findings.
- [x] Run full unit suite, scenario harness, build, focused browser/audio acceptance.
- [x] Inspect screenshots/metrics, record candid quality assessment and delivery evidence.

Git metadata is read-only in this workspace; changes remain directly reviewable
in source files and artifacts instead of committing them.
