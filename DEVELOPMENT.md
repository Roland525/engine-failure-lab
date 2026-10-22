# Development notes

> **Актуальные инструкции (22 октября):** [README.md](README.md), [AGENTS.md](AGENTS.md), [карта документации](docs/README.md). Проверки: `npm run verify:release`, затем `npm run smoke` с локальным dev-сервером. Старые описания smoke/challenges ниже относятся к историческому UI. Этот документ содержит исторические записи; сведения о progression/RP, старом UI и прошлых проверках могут не соответствовать текущей версии.

## Module boundaries

- `core/types.ts`: strict shared state/setup/save contracts. `math.ts`: bounded helpers. `history.ts`: detached, ten-second, 20 Hz ring history, including forced terminal snapshots.
- `simulation/engine.ts`: deterministic 120 Hz torque/inertia, ignition, cranking, limiter, thermal exchange, lubricant and component damage. No Three.js, DOM, audio or storage imports.
- `data/catalog.ts`: default setup, eight presets, viscosity coefficients, upgrade factors, failure explanations. `challenges.ts`: ten declarative predicates, rewards and live research progress.
- `graphics/engine-model.ts`: procedural engine, cylinder animation, per-zone diagnostic materials and flow paths. `workshop.ts`: static workshop/dyno. `scene.ts`: camera, lights, orbit controls, resize, smoke/debris and failure framing.
- `audio/engine-audio.ts`: deterministic stereo combustion/resonator PCM, starter, induction, turbo/lift, limiter cuts, distress and failure. A self-contained factory powers AudioWorklet and ScriptProcessor fallback. User gestures activate the graph; menu/pause/hidden document silence it. New-run reset is separate from replay rewind.
- `ui/layout.ts`: initial semantic controls. `lab-ui.ts`: HUD, bounded chart/log, dialogs, replay controls and debug display. All buttons route to real game actions.
- `game/lab.ts`: fixed-step accumulator, user commands, progression, replay, autosave and rendering. It owns live state; replay passes detached historical state to renderer/audio/UI without stepping the live engine.
- `persistence/save.ts`: version-1 schema validation, local save, JSON transfer. Validation checks setup ranges, viscosity, part/slot membership, unlocked equipment, unique known challenge/unlock IDs, volume, quality and seed.

## Simulation reasoning

RPM integrates indicated combustion torque against dyno resistance, viscous/mechanical friction and speed loss. Idle assist prevents a healthy unladen engine stalling. Starter speed is reduced by cold viscosity; −40°C / 20W-50 cannot reach firing speed, while 0W-20 can.

Boost spools with speed/throttle and turbo health. Load and boost alter available power and heat. Lean mixtures, high boost and hot heads produce knock; knock damages pistons. Oil volume, pump, grade, temperature and degradation control oil pressure and cylinder lubrication. Film loss increases bearing wear; seizure transfers overload to the rod and crank. Missing coolant/fan reduces heat rejection, overheating degrades oil and gasket/cooling health. Overspeed consumes valve health, and boost/RPM consume rod fatigue capacity. Compression loss becomes significant after substantial component damage so damage does not accidentally protect the engine indefinitely.

Failure health thresholds are calibrated to permit an experiment within minutes. Every run retains peak RPM and stress. Cylinder asymmetry derives from the saved seed. No randomness enters simulation integration; smoke/audio are cosmetic. Failure latches once and preserves its cause/cylinder/time/RPM. Event warnings are rate-limited to 15 seconds and bounded to 60 entries; graph samples cover 30 simulated seconds.

## Tests and browser checks

`tests/simulation.test.ts` checks healthy operation, oil starvation, coolant loss, unsafe RPM, high boost, cold oil, stop/coast and eventual valve failure. `tests/systems.test.ts` checks history bounds and snapshot isolation, terminal capture, save validation and nonduplicated rewards. `scripts/harness.ts` prints the seven acceptance scenarios and checks peak temperature rather than a cooled post-failure sample.

`scripts/smoke.mjs` starts a fresh Chromium context, loads the running Vite site and exercises WebGL, starter/throttle, all five diagnostic views, internal camera, pause, audio settings, failure replay, scrub, rebuild, cold start, parts/challenges and responsive layout. It rejects console/page errors. Software WebGL can run slowly, so progression uses condition polling instead of assuming a wall-clock delay corresponds to a fixed number of simulation ticks.

## Extending

Add challenge rows to `data/challenges.ts`; add a typed slot and catalog factor to introduce a new part family. Keep numerical state bounded and check normal stability after changing damage/thermal parameters. Add a failing behavioral regression before fixes. Keep render/audio effects out of simulation; new replay data belongs in EngineState so snapshots stay self-contained.

No network calls, environment secrets, analytics or services are used by the game. Fonts are bundled open-source Fontsource packages. Production splits the Three.js dependency from application code. Build and unit checks require only installed npm packages; browser smoke additionally requires Chromium.

## Original delivery

The final acceptance run passed `npm install`, typecheck, 29 unit tests, the seven-scenario harness, production build and Playwright smoke with zero console/runtime errors. The smoke additionally exercises JSON import/export, RP spending, stock/refit and reload persistence. Screenshots and the concise result record are in `artifacts/`. The dev server is left running on port 5173.

Final review regressions: duration challenges use RUNNING time rather than total elapsed experiment time; closing a replay report restores live state. Oil film requirements scale with RPM so a healthy idle does not wear bearings. OFF state generates no oil friction heat and thermal targets remain at or above ambient. Turbo heat transfer uses the temperature difference from ambient. Dedicated tests pin idle stability and OFF thermal equilibrium at −40°C, +20°C and +50°C.

## Detail and usability upgrade

`graphics/geometry.ts` shares shapes and finish materials; `graphics/detailing.ts` assembles separate castings, ignition/valvetrain, rotating internals, timing drive, turbo/accessories and cooling groups. The assembly has 527 meshes representing 787 parts and about 175k triangles; small parts share geometry and instanced batches. Only 14 engine meshes cast shadows, refreshed at 12–20 Hz. `scene.ts` adds a procedural PMREM studio environment, cylinder ray picking/focus and expanded/exploded rendering APIs. Resolution settings now change the actual drawing-buffer ratio, even on 1× displays.

The Russian interface adds three setup tabs, synchronized number/range/step controls, preset inference (including CUSTOM), parameter help, overview/cylinder tabs, focused camera, expanded scene, failure report reopening, modal keyboard handling and mobile section navigation. `ui/numeric-controls.ts` bounds and quantizes input; `ui/diagnosis.ts` derives concrete cylinder advice without changing simulation. Setup IDs, saved part/challenge IDs and version-1 saves remain compatible.

Snapshot state now includes normalized `oilFlow`, `coolantFlow`, `intakeFlow` and `fanSpeed`; the renderer never needs the current live setup to reconstruct old replay effects. Exploded transitions use render dt while mechanical positions use captured crank angle. New graphics tests verify rod-end alignment, paused/replayed assembly transforms, selection color independence, shell visibility, flow/fan behavior, geometry sharing and shadow budgets. Main pause routes to the replay transport when replay is active, and changing dyno load refreshes preset inference.

`scripts/polish-smoke.mjs` additionally exercises resolution tiers, precise input, steppers/clamping, preset restoration and CUSTOM inference, cylinder inspection, paused exploded view, expanded scene, diagnostic modes, main replay pause, report reopening, help keyboard navigation and mobile quick navigation. Software-rendered scrolling/animation checks poll actual state instead of assuming a fixed wall-clock delay.

Final visual corrections: ResizeObserver renders immediately after changing the drawing buffer, avoiding a clear frame in expanded view. Hidden telemetry charts skip drawing. Selection emission is applied only for a valid cylinder index, so unselected whole-engine materials retain their physical colors. The latter has a dedicated regression test.

## Mobile workbench

`mobile.css` adapts the existing controls at <=650px and phone landscape <=960px / <=500px high. `LabUI.showMobileSection` selects an independent panel with active/pressed navigation state; the hidden 3D host retains its dimensions. The scene cockpit mirrors the canonical throttle input and routes the same actions as the desktop driver. Failed engines offer rebuild; replay locks live starter/throttle and shares pause semantics. Cylinder focus returns to the scene, and a failure opens its report there. Portrait uses a dock below the canvas; landscape moves it beside the canvas. Dynamic viewport sizing and safe-area padding reserve space for browser chrome and device insets.

`mobile-smoke.mjs` checks touch start, throttle synchronization, setup editing, cylinder focus, 320/390/430 portrait, 844 landscape and desktop restoration. `mobile-layout-smoke.mjs` checks that notifications leave the cockpit uncovered, compact titles fit, landscape tabs span the screen and the selected display view remains correct.

## Sensory release — 2026-10-12

Snapshots now own throttle, live oil inventory/spilled volume, seal severity/birth time, fountain intensity, crankcase pressure and accumulated limiter stress. Inventory is conserved; stopped zero-RPM failures and empty oil cannot generate an oil burst. The preset LIMITER ABUSE reaches sustained high-RPM stress from a normal starter sequence. Oil changes refill inventory; rebuild clears damage/spill and explicitly resets the audio timeline.

`graphics/oil-system.ts` consumes snapshots through 15 reusable batches (11 instanced): galleries, sump, piston/cam jets, wet films, gravity returns, breather/rupture fountains, ballistic drops, splashes and a growing pool. It creates no per-frame geometry. Flow birth time prevents retroactive leaks in replay; paused effects remain identical. Head-local oil tracks exploded transforms. Valve motion now follows the four-stroke 1-3-4-2 firing order.

`graphics/surface-textures.ts` shares six deterministic 128² normal/roughness pairs, approximately 1 MiB with mipmaps. Cast, machined, steel, bronze, rubber and plastic receive distinct finishes; custom turbo geometry receives UVs. Lighting and workshop surface strength were balanced against screenshots. Shadow work is latched only when the engine pose changes: stationary views reuse the shadow map. Mobile panels and hidden documents skip rendering, while visible mobile controls keep simulation running.

`effects-ui.css` and the oil HUD expose real inventory, film, pressure and stress. Direct oil/limiter demos are available from the menu and setup. Phone leak telemetry sits below the engine, leaving the fountain visible. Warning labels are shared by HUD and events. Selected research shows prerequisites/progress; terminal rewards are evaluated immediately. Replay filters future events and chart points and supplies historical throttle to audio.

Acceptance: 71 unit tests across 11 files, seven scenario-harness cases and the production build pass. `scripts/sensory-smoke.mjs` verifies a real Lab through starter, lubrication, paused/exploded snapshots, natural limiter rupture/loss, desktop/phone fountains, hidden audio/GPU behavior, immediate RP and historical replay. Set `SENSORY_BASE_URL` to use a frozen-source Vite instance while editing documentation. The routed localhost fixture disables Chromium's LocalNetworkAccessChecks feature for Vite's development WebSocket; production has no HMR connection.

`AUDIO_ORIGIN=http://localhost:5173 node tests/audio-browser.mjs` verifies the production-minified worklet in OfflineAudioContext and a real realtime graph, including forced fallback, exact paused silence and safe unlock failure. Four stereo WAVs and measured levels are in `artifacts/audio/`. See `artifacts/quality-assessment.md` for the review's scope and limitations.
