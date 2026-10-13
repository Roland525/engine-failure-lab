# Comfort and Visible Damage Implementation Plan

> Execute in this session. Use executing-plans and independent parallel agents for the two isolated simulation/graphics domains.

**Goal:** A direct, comfortable test stand with detailed, visibly deformed failures.
**Architecture:** Preserve EngineState → graphics/audio/UI and Lab coordination. Replace the cumbersome UI presentation; add cold-start state in the simulation and authored mesh damage in the renderer.
**Tech Stack:** TypeScript, Vite, Three.js, WebAudio, Vitest.
**Spec:** ../specs/2026-10-12-comfort-and-damage-design.md

## Global Constraints
- One existing engine; no gearbox in this iteration.
- No opening menu, RP/prices/achievements or separate oil demonstration.
- Three visible views only; no scrolling main screen.
- All damage restores on repair and historical pre-failure replay.
- Local procedural assets; bounded effects and rendering work.

## Review Focus
- W works after sliders and releases on blur; text editing does not trigger shortcuts.
- Compact report does not cover visible failure animation.
- Thick oil at −40°C eventually starts through retries, but cold/warm cases remain distinct.
- Existing saves with locked parts do not block free equipment choices.
- Portrait and short landscape retain visible engine controls and accessible setup.

### Task 1 — Cold-start accumulation (independent simulation agent)
Files: src/simulation/engine.ts, src/core/types.ts, tests/cold-start.test.ts and affected existing simulation tests.
Interface: preserve Engine methods; add EngineState.startAttempts and EngineState.startWarmth for UI feedback. Starter falling/rising edges delimit attempts; warmth survives short pauses and is reset by repair/ambient conditioning.
- [x] Write failing retry/cooling/repair tests; observe failure.
- [x] Implement deterministic retained warmth and sustainable cold idle.
- [x] Run affected and full tests; report scenario timing.

### Task 2 — Mesh damage and close-up detail (independent graphics agent)
Files: src/graphics/{engine-model,scene,detailing,geometry}.ts; new focused damage module; tests/damage.test.ts and affected graphics tests.
Interface: EngineModel.update(EngineState,dt) derives deformation from failure timestamp/type/cylinder; scene focuses failure automatically. Preserve LabScene public signatures and legacy views internally for compatibility.
- [x] Write failing damage-specificity, animation, restore and pre-failure replay tests.
- [x] Implement authored deformations and near-camera detail with bounded effects.
- [x] Check mesh/draw-call cost and existing graphics suite.

### Task 3 — Direct comfortable UI and free setup (parent)
Files: src/ui/{layout,lab-ui}.ts, src/{style,mobile,effects-ui}.css, src/game/lab.ts, tests/{coordinator,usability}.test.ts.
- [x] Pin no-economy/free-parts and three-view/direct entry behavior.
- [x] Replace UI with compact readings, control deck and condition/diagnostic drawers.
- [x] Remove coordinator menu entry/rewards/unlock restrictions; keep import/settings/help/replay as optional tools.
- [x] Cold-start feedback and unobstructed failure report.

### Task 4 — Integration and visual verification (parent)
- [x] Review agent changes; npm test, typecheck/build, scenario harness.
- [x] Browser: first entry, start/W/stop, ambient −40 retries, setup free parts, three views, specific failure/replay/repair, desktop/portrait layout.
- [x] Improve failures/detail based on close-up visual evidence, then repeat only affected checks.
- [x] Update README and save representative screenshots; keep local server available.

## Verified result and final user steering
- User requested manual starter control during implementation: holding the button (mouse/touch) or S cranks without a five-second cutoff; release/blur/hidden stop it, retained warmth survives. Focused regression observed red then green.
- Browser: thick 20W-50 at −40°C, four 8-second manual attempts with inspection pauses started at785RPM; first8-second mouse hold retained31% warmth. Warm S start and W release verified.
- Desktop1280×720, portrait390×844 and352×552, landscape844×390: controls fit without main-page scrolling.
- Natural bearing and rod failures inspected in browser; replay rewind/crossing, report reopening and repair verified. Opaque oil films and failed spray hidden specifically during X-Ray inspection to leave actual geometry legible.
- Fresh full suite105tests, productionbuild and7scenario harness passed. Authored deformation/fragment paths, no collision/finite-element physics.

## Continued quality pass after manual starter
- [x] Starter compression loading/engagement click, muffler rolloff, six failure timbres and immediate-seizure audible tail. PCM regression, muted/paused behavior, 44.1/48/96kHz checked.
- [x] Large hold-gas control, independent W/pointer/button sources, own pointer IDs for two-finger starter+gas, compact retained-heat hints.
- [x] Rod collateral damage: local liner dent/gouges, actual cast wall aperture and jagged rim, interrupted ribs and one retained wall fragment.
- [x] Reviewer regression fixes: OFF/time0 replay does not reset audio events; pre-impact rewind restores liner opacity as well as geometry.
- [x] Internal view hides external leak spray throughout the experiment/replay, leaving the mechanism visible.
- Browser minified AudioWorklet produced exactly matching PCM for running/starter/bearing/turbo against reference, with bounded peaks; generated preview WAVs in artifacts.
- Final verification after review fixes: 128 tests across15files passed; productionbuild passed; all7simulation scenarios passed. Desktop1280×720,390×844,352×552,844×390 inspected; natural3bar rod failure, rewind/end/repair and mouse gas release verified in browser. Browser error/warning log empty. New screenshots: comfort-casting-failure.png, comfort-mobile-gas.png, comfort-final-gas.png. Global W auto-repeat cannot re-arm gas after stop/repair/blur (actual constructor handler regression).
