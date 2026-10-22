# Актуализация архитектуры — 22 октября 2026

Основная архитектура ниже сохранена. После передачи добавлены engine-aware tune resolver, отдельная политика явных failure experiments и audio replay baselines; это адаптация существующих слоёв, без нового backend/формата сохранений. Текущий цикл проверки — `npm run verify:release`; UI дополнительно проверяет `npm run smoke` при работающем локальном dev-сервере. Старые документы команды перенесены в archive и не являются runtime-зависимостью.

Датированные сведения о PR29/30 и старом отсутствии CI ниже относятся к прежней передаче: обе PR уже интегрированы, Node/CI теперь закреплены. Точная конфигурация — package.json, package-lock.json, .nvmrc и .github/workflows/ci.yml.

---
# Current architecture

Snapshot19October2026, delivery combines PR30 documentation and PR29 code after explicit user authorization. Original baseline main2da898a is historical; PR29 additions are identified below. This is a static browser application, with no application backend, database service, account system or required runtime API key.

## Stack and dependency baseline

Strict TypeScript, ES2022/ESNext modules, Vite, Three.js, native DOM/CSS, Web Audio, Web Workers, localStorage; Fontsource fonts and Lucide icons bundled. No React/Vue framework. `package-lock.json` is authoritative for reproducible installs.

| Package | Locked version inspected | Purpose |
| --- | --- | --- |
| three / @types/three |0.180.0 /0.180.0 | WebGL2 scene, geometry, materials, controls and postprocessing |
| vite |7.3.7 | Development/HMR and static production bundling |
| typescript |5.9.3 | Strict typechecking, no emitted TS compiler output |
| vitest |5.0.3 | Unit/model/geometry regression runner |
| playwright |1.64.0 | Standalone browser smoke/capture scripts |
| tsx |4.23.15 | TypeScript scenario scripts |
| prettier |3.9.10 | Formatting |
| esbuild |0.28.2, transitive | Bundling test modules, used directly by some browser scripts |
| lucide |1.56.0 | UI icons; register icons used in new markup |

Package manifest uses compatible ranges; locked versions can be newer than those ranges' lower bounds. Do not infer installed versions from README alone. Observed host Node24.18.0/npm11.16.0. Vitest5 requires Node22.12+/24.x/or newer supported major; Vite7 requires20.19+ or22.12+. Prefer current supported Node24 matching the observed environment. Current update22October: package.json pins Node >=24.15.0 <25; .nvmrc pins24.15.0. GitHub Actions installs that runtime and runs npm run verify:release. No container runtime is required.

## Runtime data flow

```text
main.ts -> Lab coordinator -> validated Setup + seed -> Engine.step(1/120)
                            -> EngineState + LabEvents
                            -> History (detached snapshots)
selected live/replay state -> LabScene / engine rig / damage / fluids
                          -> AudioTimeline / EngineAudio
                          -> LabUI / instruments / diagnostics
Lab build/settings/seed <-> persistence/save.ts <-> localStorage / JSON
```

`src/main.ts` imports fonts/styles and creates `Lab`, with a WebGL initialization error notice. `src/game/lab.ts` owns input, model, scene, UI, audio, RAF, pause/menu/replay, failure slow motion and persistence. It accumulates time at120Hz, caps a single real frame delta at0.1s, records normal history at20Hz, chooses a detached replay snapshot without stepping the live engine, and passes historical throttle to audio. Hidden documents mute and skip active loop work; held controls are released on lost focus/visibility. Autosave interval is five seconds of coordinator time.

## Modules and ownership

| Area | Principal files | Responsibilities/invariants |
| --- | --- | --- |
| Contracts | `src/core/types.ts`, `engine-readings.ts`, `math.ts` | Setup, EngineState, Cylinder, TransmissionState, Failure/FailurePattern, Strike/Impact, SaveData; shared warnings/readings and bounded math |
| Profiles/configuration | `src/data/engines.ts`, `catalog.ts`, `tuning.ts` | Engine identity/specs/firing schedules, calibrated defaults, parts/oil factors and tuning patches |
| Experiment presets | `src/game/experiments.ts` | Free conditions/fault experiments; not a separate simulation engine |
| Mechanical integration | `src/simulation/engine.ts` | Cranking/combustion/torque/RPM, health/wear, lubrication, failure events, repair/configuration |
| Air/thermal/electrical | `air-management.ts`, `thermal-management.ts`, `electrical.ts`, `supercharger.ts` | Throttle/MAP/idle/overrun; thermostat/thermal exchange; battery/current/starter/alternator; Audi belt-driven rotor/bypass |
| Drivetrain | `drivetrain.ts`, `transmission.ts`, `drive-coupling.ts` | Five gears, automatic clutch, wheel coupling/rev-match, tooth/synchronizer/bearing/oil damage; coupling telemetry shared with UI |
| Failure and exhaust | `failure-pattern.ts`, `impacts.ts`, `exhaust.ts` | Stable seeded failure mechanisms, functional local strikes, mass/flow/composition and discrete afterfire |
| Scene | `src/graphics/scene.ts`, `scene-renderer.ts`, `workshop.ts`, `damage-camera.ts` | Rig selection, camera/OrbitControls/picking, lighting/postprocess/shadow scheduling, workshop and diagnostic inset |
| Engine rigs | `engine-model.ts`, `s85-engine-model.ts`, `audi-engine-model.ts` | I4/S85/EA837 meshes and animations from real EngineState; shared gearbox/electrical/fluid support |
| Geometry/materials | `geometry.ts`, `detailing.ts`, `manufactured-castings.ts`, `housing-forms.ts`, `surface-textures.ts`, `surface-uv.ts` | Cached construction, diagnostic zones, physical UVs, mesh standard PBR responses; engine-specific detail modules |
| Surface impacts | `impact-damage.ts`, `impact-worker.ts`, `impact-profile.ts`, `impact-surface.ts`, `impact-tessellation.ts` | Clone/deform actual selected mesh surfaces in Worker, scars/cracks, dispose/restore when rewinding |
| Other damage/effects | `damage.ts`, `casting-fracture.ts`, `bearing-wear.ts`, `transmission-damage.ts`, `s85-damage.ts`, `impact-leaks.ts`, `impact-feedback.ts`, `exhaust-plume.ts` | Failure-specific geometry, oil/coolant sources, hammer/debris/smoke/afterfire from state/time |
| Audio | `src/audio/engine-audio.ts` | AudioFrame/AudioTimeline, self-contained PCM synthesis factory, EngineSynth, AudioWorklet with ScriptProcessor fallback, unlock/mute/reset |
| S85 recordings | `s85-recordings.ts`, `s85-recording-player.ts` | Optional validated bank, RPM/load/deceleration mix, atomic decoding/lifecycle/startup/output bounding; **no approved source bank configured** |
| UI | `src/ui/lab-ui.ts`, `layout.ts`, `cockpit-layout.ts`, `shifter.ts`, `hold-controls.ts`, `numeric-controls.ts`, `instruments.ts`, `aux-instruments.ts`, `diagnosis.ts` | Action routing, responsive cockpit/dialogs, safe held input, H-gate, real readings/needle inertia, explanations |
| Storage/replay | `src/persistence/save.ts`, `src/core/history.ts` | Version1 setup validation/localStorage/JSON, detached recent EngineState history |

Simulation does not import Three.js, DOM, audio or storage. Keep that boundary. `Lab` is already large; extracting a cohesive responsibility is possible, but do not rewrite it as part of visual work or change old contracts incidentally.

## Rendering and S85 layout

`AssemblyBuilder` caches geometry/materials and registers numeric zones with diagnostic/cylinder/shell/detail metadata. A picked surface becomes a Strike in local coordinates; simulation records the impact; graphics reproduces deformation and leaks from recorded data. Appending/reordering zones or changing parents/origins changes the meaning of historical local strikes. Instanced hardware and merged details reduce draw costs, but not every decorative part has an individual functional failure.

Engine-specific geometry is authored in code rather than an imported complete CAD mesh. S85 modules include layout/reference shapes, aluminium upper covers and block, throttle linkage, accessory drive, intake details, machined hardware, oil system, rear assembly/bank reliefs, primary manifolds, close catalysts and moving exhaust. S85 bore pitch/rod/stroke and alternating90°/54° firing gaps are sourced constraints. Rear fixtures, common gearbox, silencer and some intake packaging are laboratory equipment.

`S85ExhaustMotion` preserves historical root frames while applying powertrain matrices to hot connections and a deformable-endpoint bellows to a stationary silencer. Do not reparent casually or overwrite impact buffers on each update. Run a full720° cycle and vibration states for connection changes.

Normal view at quality>=1 uses a lazy EffectComposer with RenderPass, contact-shadow/GTAO-derived pass and OutputPass. Diagnostic/low-quality views bypass that extra geometry pass and preserve diagnostic colors. Shadow maps update when pose/visibility/damage requires it. Pixel ratio is clamped0.5–2. Cached GPU resources need correct disposal across swaps, rewind and resize. Counts include extra render passes; triangles/draw calls are not FPS benchmarks.

Materials use bundled ambientCG WebP derivatives:1024px normals and512px color/roughness, authored response ranges; local1K Poly Haven HDR plus procedural fallback. Credits are in `public/assets/engine-surfaces/CREDITS.md` and `public/assets/lighting/CREDITS.md`. No complete third-party engine model or real S85 recordings ship in main.

## Persistence, units and compatibility

- localStorage key `engine-failure-lab.v1`; SaveData `version:1`, setup, legacy progress, settings and seed. Validated import is transactional; invalid input is rejected/fresh fallback on load. Normal saves do not persist the entire running experiment.
- `Setup.engineId?` absent means legacy I4. `getEngineSpec` falls back for unknown runtime identity; save validation rejects unknown supplied identities.
- `History`: default ten seconds at20Hz, `structuredClone` per sample, forced terminal snapshots. `Lab` creates a separate12-second failure history with a short post-failure tail. Scrubbing selects snapshots, not numerical reverse integration.
- RPM=rev/min; shaft phases=radians; `crankCycles?` counts completed720° cycles (legacy0). Throttle/health/film/fractions generally0…1 where declared; batteryCharge/coolant fill percentages, oil litres, temperatures°C, electrical currentsA, torqueNm, powerkW. Never infer a field's units from its name alone: consult its declaration/producer.
- `Setup.load` remains legacy schema/model input; coordinator resets it to0. Normal game load comes from rolling resistance/aero/brakes/inertia, not an independent visible dyno slider.
- `Cylinder.oilFilm?` and local bearing temperature are distinct from instantaneous oil pressure. Optional telemetry fields permit old frames; do not invent current values for absent historical readings.
- Audi supercharger RPM/angle/bypass default0/0/1 on missing/non-Audi frames. S85 actual boost is0.
- Recording loop points=seconds, anchors=RPM, load normalized, gain linear; decoded buffers/playheads runtime-only. Optional AudioFrame recorded tone default0 is not save data. Rights booleans validate manifest shape, not legal proof.

## PR29 additions included in this delivery

Commit7a39a5b adds `s85-coil-covers.ts`, `s85-filter-housing.ts`, focused mesh-crossing tests and cover smoke; adjusts S85-only dressing/routes and Vite artifact watching. Two black hollow five-lobed shells and two bench filter cradles append after main's1037 zones (1041 total). All prior IDs/names/parents/quaternions remain; filter roots431/467 deliberately move from[-1.7,2.08,±1.61] to[-2.3,2.08,±2.11], all1035 other positions stay exact. Socket surfaces are baked inside old frames. No state/schema/audio/dependency change. See that branch's report before integrating.
