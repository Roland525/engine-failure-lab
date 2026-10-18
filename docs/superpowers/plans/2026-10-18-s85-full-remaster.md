# S85 full remaster implementation plan

> **For agentic workers:** Use superpowers:executing-plans. The user selected autonomous execution by the current agent.

**Goal:** Reconstruct recognizable S85 exterior geometry and prepare truthful, simulation-driven recorded audio support without breaking the working laboratory.

**Architecture:** Keep S85EngineModel, AudioTimeline and EngineState authoritative. Replace authored exterior shapes at their existing origins; put recording-resource validation, blending and playback in separate audio modules. Do not acquire or substitute unauthorized samples.

**Tech Stack:** TypeScript, Three.js, Web Audio, Vite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-10-18-s85-full-remaster-design.md`, approved by the user on 18 October 2026 with autonomous execution.

**Continuation status:** PR22 delivered the collector/material and recording-player
work, PR23 the headers/fasteners, and PR24 the stationary shaft passage. The
current rear casting/diaphragm-clutch continuation is tracked in
`2026-10-18-s85-rear-assembly.md`. The original checklist below remains the full
acceptance scope, rather than evidence that every line is now complete. Rear
bank faces and exhaust/catalyst likeness remain open. The user explicitly chose
continued authored development without acquired sources on18 October; do not
stop geometry work awaiting a purchase. Real recorded audio is still absent.

## Global constraints

- Preserve SaveData v1, replay, actual damage and operating-state animation.
- Preserve the first 935 impact identifiers and mesh-local origins; append additions.
- S85: naturally aspirated, 4.999 litres, ten cylinders, 90-degree banks, 8250 rpm limiter.
- No public deployment, asset purchases or unlicensed audio/mesh redistribution.
- Full acceptance remains pending while authentic licensed sound is unavailable.

## Review focus

- New collector shape must seat every old retaining clip and emblem, not just fit its bounding box.
- Front castings must clear the actual moving cam/chain envelopes through 720 degrees.
- Audio async loading or engine swaps must never leave a previous engine audible.
- Pause, repair and rewind must suppress stale startup/afterfire/impact events.
- A missing, malformed or unlicensed recording bank must never activate real-recording playback.

## Task 1: Rebuild collector silhouette and manufacturing response

Files: `src/graphics/s85-reference-shapes.ts`, `s85-machined-detail.ts`, `engine-surfaces.ts`, `tests/s85-remaster.test.ts`, `scripts/s85-remaster-smoke.mjs`.

- [ ] Record matched full-scene and isolated front/rear/top/left/right baseline views.
- [ ] Add geometry regression for broad upper face and rounded perimeter shoulders; verify the old loaf-like geometry fails.
- [ ] Replace collector surface with explicit sections, retaining local origin and shared mounting perimeter; refit surface-mounted hardware as needed.
- [ ] Give S85 moulded polymer and casting appropriate roughness instead of chrome-like highlights; retain licensed fine normal maps.
- [ ] Run focused geometry/attachment tests and compare screenshots against P0015808.

## Task 2: Correct castings, port routes and assembly defects

Files: `s85-reference-shapes.ts`, `s85-engine-model.ts`, `s85-upper-covers.ts`, `engine-dressing.ts`, focused geometry tests.

- [ ] Inspect all sides and identify concrete discrepancies; add failing clearance/attachment tests for each corrected defect.
- [ ] Rebuild timing/head/case outlines where supported by factory references, preserving internal clearances and damage identity.
- [ ] Check all intake and exhaust routes, accessory shafts, belt seating, clamps, brackets and hose/loom endpoints. Remove unsupported decoration or attach it plausibly.
- [ ] Exercise rotating components across 720 degrees and verify Normal/X-Ray/damage/rewind/repair/model swapping.

## Task 3: Add licensed-recording resource and mixing path

Files: new `src/audio/s85-recordings.ts`, `s85-recording-player.ts`, existing `engine-audio.ts`, new `tests/s85-recordings.test.ts`, source/licence documentation.

Interfaces: a validated recording manifest with identity/licence/configuration, asset paths, role, anchor RPM, load and loop points in seconds; pure blend calculation from AudioFrame; player lifecycle owned by EngineAudio. No save fields.

- [ ] Add failing tests for missing rights, incomplete roles, invalid anchors/loops and continuous neighboring-anchor blending.
- [ ] Implement manifest validation and equal-power RPM/load/overrun mixing; restrict pitch transposition to neighboring anchors.
- [ ] Add Web Audio loading/playback with startup event handling and silent pause/stop/engine-swap/reset lifecycle. Do not enable a bank when any required resource is missing.
- [ ] Preserve damage information and I4/Audi behavior. Test original generated fixtures only as software fixtures, never game S85 audio.
- [ ] Document the empty approved bank and the still-unmet requirement for authentic recordings; do not describe the old synth as replaced.

## Task 4: Verification and private integration

- [ ] Run `npm test`, `npm run typecheck`, `npm run harness`, `npm run build` on the changed tree.
- [ ] Capture final front/rear/top/left/right, three-quarter, mobile and damage/rewind screenshots and inspect them.
- [ ] Verify real UI start, throttle, release, limiter, gears, view switches and repair; record console/resource results.
- [ ] Review changes and update AI_CONTEXT with limitations and evidence. Commit and create a private-repository PR; integrate verified work per project instructions. Report the actual integration state.
