# Instrumented Sandbox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver a readable instrumented sandbox with electrical starting, progressive failures and loaded driving controls.
**Architecture:** Simulation owns all mechanical/electrical state. Graphics and audio consume deterministic state with backward-compatible defaults; UI translates key/pedal/lever gestures into existing engine controls.
**Tech Stack:** TypeScript, Three.js, Web Audio, Vite, Vitest.
**Spec:** ../specs/2026-10-12-instrumented-sandbox.md

## Global Constraints
Single engine, three views, free sandbox, no currency. Preserve existing snapshots/saves and recoverable failures. No external publication. No Git repository is present; edit this authorized checkout and preserve source ZIP.

## Review Focus
Battery disconnect while cranking; removal of oil while already running; loaded clutch-up shift; replay after repair; narrow/short viewport and pointer capture release.

### Task 1: Simulation and contracts
Files: src/core/types.ts, src/simulation/engine.ts, drivetrain.ts, new electrical/film modules if useful, src/data/catalog.ts, src/persistence/save.ts, tests.
Interfaces: optional Setup batteryCharge (0…100), batteryConnected, alternator, spark (0…100), coolantLeak (0…1), oilLeakRate (0…1), clutchHealth (0…1). EngineState batteryVoltage, batteryCharge, starterCurrent, starterAngle, exhaustGasTemp, clutchTemp, shiftRemaining, shiftEvent, shiftRejected; Cylinder oilFilm, bearingTemp. Defaults allow old saves. Existing gear/setGear controls remain.
- [x] Write and run failing tests for battery, oil-film run-on, metal heating, torque interruption and rejection of loaded clutch-up shifts.
- [x] Implement contracts and mechanics, finite values at −80/+120°C, charging, wear and adjustable non-catastrophic fault conditions.
- [x] Run simulation/persistence tests; report cross-subsystem contract changes.

### Task 2: Mechanical presentation
Files: src/graphics/* and graphics tests. Consume Task 1 optional fields with fallbacks.
Interfaces: LabScene.onTemperature?: callback({label:string,temperature:number,x:number,y:number}|undefined). Coordinates are viewport client coordinates.
- [x] Reproduce wrong puddle anchor, unclear bearing failure and missing hardware in focused tests.
- [x] Add battery/cables/starter rotation, scored bearing inspection, red local pulse, clearer metal/detail/rendering and correct under-engine oil anchor.
- [x] Implement raycast hover temperature by actual hit component, including exhaust metal and individual cylinders; run graphics tests.

### Task 3: Sound
Files: src/audio/*, scripts/audio-preview.mjs and audio tests. Consume optional electrical/shift fields.
- [x] Test battery-off silence, low-voltage starter and one shift transient per event (no replay duplicates).
- [x] Add restrained gear/clutch/load sounds and electric starter response; keep jammed/stopped silence and worklet/fallback parity.
- [x] Run audio tests and regenerate previews.

### Task 4: Instruments and controls
Files: src/ui/instruments.ts, layout.ts, lab-ui.ts, src/game/lab.ts, src/comfort.css, new cockpit.css, tests.
- [x] Add dashboard-value tests for lamp conditions, clipped gauge angles and OFF/ON/START spring return.
- [x] Build SVG gauges/lamps, visible key, pedals and H-pattern selector; wire existing hold/keyboard semantics, fault settings and temperature tooltip.
- [x] Browser-check start, stop, clutch/shift, warnings, hover and desktop/mobile fit.

### Task 5: Integration and delivery
- [x] Run full tests, typecheck/build, simulation harness and real browser checks.
- [x] Independent code review of all four domains, fix confirmed important findings and verify fixes.
- [x] Update README and verification evidence; rebuild local distribution ZIP and show current screenshot.

## Verification record
2026-10-12: 230 tests passed across 22 files; production build/typecheck passed; seven harness scenarios passed. Browser verified key start, battery disconnected RPM=0, loaded clutch-up rejection, clutch-down shift and RPM/load change, exact hover temperature, progressive oil starvation and natural bearing seizure, visible red bearing locator, repair restoration and starter inspection. Mobile cockpit was checked at 390x844 and 352x552 during implementation. Audio worker verified 43 audio cases and real Chrome worklet/fallback parity. Independent review identified five concrete boundary defects; all were corrected and pinned by regressions. Independent follow-up review was unavailable after account limits; root checked the fixes and full suite, without claiming a second independent approval.

## Calibration decisions
The virtual vehicle remains five forward gears plus neutral. Ambient -80 to +120 is an extreme sandbox range. Battery disconnection removes the ignition bus in this simplified model. Constant engine inertia coefficient42RPM/(Nm*s) prevents gear selection from changing unloaded acceleration. Residual-film damage timing is gameplay calibration. No new engine models or currency added.
