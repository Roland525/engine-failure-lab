# ENGINE FAILURE LAB — project context

Handoff snapshot: **19 October 2026**. Delivery follow-up: the user explicitly authorized completing/merging PR29 after documentation PR30 landed. This revision includes both code and context; original open-PR/no-merge statements below are historical where superseded by that instruction. Evidence labels used throughout this package:

- **Verified repository fact:** inspected code, configuration or Git state.
- **Observed execution:** commands/browser checks executed in the available Codex session; tied to the stated commit.
- **Historical record:** existing documentation or retained conversation summary; useful context, not a fresh reproduction.
- **Planned/unknown:** work not implemented or evidence not available.

## Product and original idea

A browser-based 3D engine test laboratory. The player starts an engine, applies throttle and drivetrain load, changes environmental/mechanical conditions, observes lubrication, temperatures, wear and failure chains, inspects internals, rewinds a failure, repairs and repeats. The workshop is stationary; displayed speed belongs to a virtual vehicle coupled to the laboratory drivetrain.

The original documented delivery was a generic turbo inline-four with a deterministic120Hz model, Three.js workshop, failure replay, setup and parts. Early plans included research points/challenges. Later user instructions superseded those progression systems: immediate free sandbox, all parts free, no mandatory mode chooser, currency, career or paid upgrades. Legacy challenge/progress fields remain for save compatibility; their presence in source is not a request to restore gated gameplay.

## Desired finished experience

The central quality goal is **engine presence and feel**: convincing shapes/materials, audible RPM and load, believable connected mechanisms, clear local damage and consequences, and a compact readable cockpit. Continue the existing game rather than rewrite it or expand into open-world driving. Existing systems must feel finished before adding unrelated engines or large gameplay systems.

Three engines currently exist:

| Engine | Verified profile | Scope caveat |
| --- | --- | --- |
| Turbo Inline-4 | Generic2.0L, four cylinders, turbo,7000RPM profile,280Nm/150kW peaks | Calibrated laboratory model, not a named production engine |
| BMW S85B50 | 4.999L,90° V10, naturally aspirated,8250RPM,520Nm at6100,373kW at7750;9.3L configured oil | Factory data informs parts of the rig; exterior surfaces and many dynamics remain authored approximations |
| Audi EA837 | Early A7 C7 mechanical-supercharger3.0TFSI,2.995L90° V6,440Nm/220kW,8.1L configured oil |7000RPM is a lab limiter, not a verified production ECU cutoff; not a later turbo EA839 |

All share a five-speed test-cell gearbox. Do not represent it as BMW E60 SMG or a production Audi transmission. I4 extreme boost is an unrestricted experiment input with bounded computational handling; S85 remains naturally aspirated.

## Current S85 full-remaster requirement

The user explicitly rejected the previous visual quality and sound. They request a mechanically recognizable S85 from real photographs: both banks, aluminium cam covers, black coil covers, twin intake collectors, ten throttles, real accessory arrangement, block and exhaust, plausible bolts/brackets/hoses/wiring/clamps; no floating parts, unintended intersections, pipes through solids, or invented forced induction. Materials must distinguish aluminium, steel, rubber, plastic and paint, with believable roughness, reflections, shadows and contact shading. Inspect front/rear/top/both sides and moving states in the running game.

Sound acceptance requires actual rights-cleared S85 recordings where possible, separate startup/idle/low/mid/high/deceleration roles, RPM/load transitions, throttle response/decay and limiter near8250RPM. A single pitch-shifted synthetic sample, a V8/turbo substitute or unauthorized game audio is unacceptable. No appropriate bank has been loaded. Infrastructure alone is not sound completion.

Simulation, damage, interactive controls, saves and replays must survive the reconstruction. A purchased scan is an option if authored geometry cannot meet the target, not a mandatory gate after the user's later instruction to continue without unavailable assets. Do not call a fictional approximate V10 an accurate S85.

## Implemented product behavior

- Hold START/S, ignition ON/OFF, throttle pedal/W and desktop precision slider, brake/B, pause, speed controls and orbit/zoom inspection.
- Draggable N/1–5 H-pattern lever with automatic clutch and keyboard alternatives. No separate clutch pedal requested. RPM/speed/gear coupling, shift interruption, slip/heat, independent gear damage and gearbox service.
- Conditions dialog and free experiment presets: ambient−80…+120°C, oil grade/fill/pump, coolant/fan/thermostat, AFR/timing/overrun, battery/alternator/spark, intake restriction and drivetrain faults.
- State-driven torque, manifold pressure/throttle lag, idle control, cranking, fuel cut/limiter/overrun, thermal reservoirs, electrical currents/charge, lubrication/film, wear and failures.
- Local hammer strikes5–200J, per-part deformation/cracks, functional consequences on supported components, oil/coolant leaks/puddles, smoke/afterfire and rewindable effects.64 recorded impacts maximum per rebuilt run.
- Normal/Thermal/X-Ray primary views, additional diagnostic views, exploded inspection, cylinder diagnostics, damage-focus inset, instruments/logs/charts, responsive desktop/mobile controls.
- Free tuning/build presets, imported/exported validated JSON setup, local autosave, recent-state failure replay. Saves are builds/settings/seed, not a serialized running engine.

## Important decisions and reasons

1. **Single simulation authority.** Renderer/audio/UI consume the selected live or historical state. A second visual health model would disagree with mechanical consequences and replay.
2. **Residual film differs from pressure.** Loss of oil flow does not instantly seize a rotating engine. Film depletion, heating, wear and mechanical failure form the chain.
3. **Failure-specific restart policy.** Damaged valve/gasket/turbo can allow running/restart; catastrophic mechanisms may block the shaft. Failure labels alone must not force zero RPM. `failure-pattern.ts` is authoritative.
4. **Replay captures mechanics.** Shaft phases, failure seeds/angles, exhaust events and impacts are snapshot data; rendering must not generate a different failure on each frame or scrub.
5. **Compatibility over cosmetic refactoring.** Keep SaveData v1, optional defaults and impact-zone identity. Append zones; preserve local frames where possible. Explicit geometry/pose exceptions require evidence and documentation.
6. **Measured data versus calibration.** S85 bore92mm/stroke75.2mm/pitch98mm/rod140.7mm guide kinematics. ECU maps, squish, material tolerances, all exterior dimensions, fracture timing and OEM sound identity are not established.
7. **Local bundled assets.** Existing ambientCG surfaces and Poly Haven studio HDR are CC0 and credited under `public/assets/`; no runtime asset CDN/backend is required. Source photographs were research, not shipped game assets.
8. **Quality evidence is visual and functional.** Tests can preserve a wrong shape. Actual screenshots and independent geometry review repeatedly found missed faults despite earlier green suites.
9. **Private development.** Existing tunnel instructions are historical operation notes, not continuing permission to publish. No public deployment/visibility changes in migration.

## Historical sequence and evidence index

| Period / merged stage | What changed | Source to consult |
| --- | --- | --- |
| Original Oct11–12 | I4 laboratory, replay/save, later clutch-free drivetrain, thermal/electrical controls | `docs/superpowers/specs/2026-10-11-engine-lab-design.md`, `docs/2026-10-12-*.md`, historical `DEVELOPMENT.md` |
| Oct13–15 / PR2–9 | Local surface damage, response/audio feedback, transmission coupling,14 failure mechanisms, simple conditions, alternator audit, routed pipework/exhaust | `docs/AI_CONTEXT.md`, `docs/FAULT_AUDIT.md`, source/tests |
| PR10–19 | S85 profile/reference layout, measured kinematics/cam drive; Audi EA837; PBR/detailing, closed crankcase, accessory belts, intake/coil wiring | `docs/engine-reference-audit.md`, `docs/s85-casting-fidelity.md`, `docs/s85-accessory-detail.md`, `docs/s85-intake-detail.md` |
| Later identity/surface passes | S85 procedural revoice/close camera; corrected Audi roof ribs and shared materials | `docs/s85-identity-remaster.md`, `docs/engine-surface-quality.md` |
| PR22 | S85 collector/block forms and ten throttle linkages; real-recording manifest/player infrastructure | `docs/s85-full-remaster.md` and approved Oct18 spec |
| PR23–28 | Return headers, bored rear adapter, rear assembly/clutch, bank reliefs, near-engine catalysts/probes and moving exhaust/bellows | Individual `docs/s85-exhaust-reconstruction.md`, `s85-rear-assembly.md`, `s85-bank-rear.md`, `s85-close-catalysts.md`, `s85-exhaust-motion.md` |
| PR29 delivery | Black hollow coil covers, concealed loom, moved/hollow supported bench filters and rounded ducts | Implementation7a39a5b plus integration notes; `docs/s85-ignition-covers.md` |

`docs/s85-remaster-acceptance.md` tracks the original acceptance criteria. Its older acquisition language is qualified by later user instructions; do not treat it as mandatory purchase approval. Older test totals are historical, not current.

## Provenance and information limits

This handoff uses the repository inventory, critical source/configuration reads, Git history/worktree status, existing reports/plans, visible user messages and retained Codex session summaries/tool evidence. It is **not** an exhaustive line-by-line code audit or a review of every past chat. Earlier raw conversation turns and other tasks' complete transcripts were not retrieved. User intent inferred from old `AI_CONTEXT.md` is identified as historical record; direct approvals available here include autonomous S85 reconstruction/spec execution, no existing licensed recordings, declined vendor email, and continued work without problematic assets.

The latest user request is to finish PR29 integration so the saved project transfers completely. It supersedes the original no-merge migration restriction specifically for this PR. Preserve useful old records; do not silently promote them to verified current facts. Unknowns are listed in `KNOWN_ISSUES.md` and `AI_HANDOFF.md`. Complete transfer does not mean original full-remaster visual/audio acceptance has been proved.
