# Release playability implementation plan

Goal: turn the disconnected demonstration into a coherent, inspectable drivetrain sandbox matching the user's release request.
Architecture: simulation owns fault severity and drivetrain; graphics consumes recorded state; audio follows real rotation and cylinder combustion; coordinator/UI expose compact manual controls and experiments.
Spec: ../specs/2026-10-12-release-playability-design.md

- [x] Simulation agent: TDD low-oil/thermal response, retained restartable faults, seizure, five gears/clutch/brake/inertia and shaft phase. Own simulation/types/tests/harness.
- [x] Graphics agent: remove flow ribbons/dots; visible gearbox and physical valve damage, retained multi-fault state and live rotating damaged engine, dual thermal ranges. Own graphics/graphics tests.
- [x] Audio agent: redesign combustion/start/damaged operation, stopped/seized exact silence and event integrity, PCM previews. Own audio/audio tests/preview script.
- [x] Parent: compact gear/clutch/brake/speed controls, restart/report/history lifecycle, experiment presets and live distress indicators, keyboard/release integrity tests.
- [x] Integrate: fresh suite/build, targeted fixes, real minified AudioWorklet verification, meaningful simulation scenarios.
- [x] Browser: visible drivetrain/thermal/valve-restart/prepared experiences; desktop/mobile fit and diagnostics. Save screenshots and PCM previews.
- [x] Independent review, production bundle, documentation and verified final result.

Verification (12 October 2026): 178 tests in 18 files; TypeScript and production build pass; seven harness scenarios pass. Browser verified native starter/gear/clutch/brake, cold retries (20W-50 at -40C started on fifth five-second attempt in this run), natural overspeed valve damage and retained three-cylinder restart, 1L progressive wear/seizure and blocked restart, no-coolant heating to 226C, both thermal scales, seek/return and mobile layouts. Viewports: 1280x720, 390x844, 352x552, 844x390; graph visible without panel scrolling on shortest tested portrait. Eight actual compiled AudioWorklet cases match fallback exactly and stopped tails are silent.
Independent review fixes: failure replay overwritten by rolling history; historical throttle and earlier cylinder diagnosis; gasket double attenuation; neutral gear phase discontinuities. Added regression coverage. Warning/replay controls no longer cover mechanical state.
Deliverable: artifacts/engine-lab-release-2026-10-12.zip, 34 entries, index at archive root with relative assets and third-party licenses; every archived file SHA-256 matches dist/. Evidence: artifacts/release-verification.json and release-*.png/audio-browser.txt. Audio is procedural and previews are available for listening; no subjective listening claim or hosted publication claim.
