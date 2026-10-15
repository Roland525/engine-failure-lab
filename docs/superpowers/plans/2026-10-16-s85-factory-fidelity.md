# S85 factory-reference fidelity implementation plan

> **For agentic workers:** Use superpowers:executing-plans or scoped parallel workers for independent geometry/audio work. User has authorized autonomous implementation; no approval menus.

**Goal:** Correct measurable S85 differences and substantiate visual/acoustic comparisons before implementing the requested Audi A7 compressor engine.

**Architecture:** Continue the existing S85 rig, real simulation and serialized audio factory. Introduce shared graphics dimensions in model units derived from published millimetres. Keep two separately reviewable stages; Audi implementation begins after the S85 checklist is closed.

**Tech stack:** TypeScript, Three.js, Web Audio, Vite, Vitest, Playwright; no new dependencies.

**Spec:** Current user request, AGENTS.md and docs/engine-reference-audit.md.

## Constraints

- Base `16cb90d`, integration branch `codex/visual-s85-reference-fidelity`, existing checkout engine-hammer-pipework.
- Existing separate worker checkouts; no Desktop task directories or shared checkout edits.
- Keep actual health, oil film, captured damage, replay and SaveData v1. No independent visual health.
- S85 remains a procedural reconstruction, not an asserted identical factory CAD/acoustic recording. List unverified outer dimensions and recording conditions explicitly.
- Preserve free sandbox, five-speed test-stand gearbox and existing I4 behavior.

## Tasks

- [x] Geometry: add pure mm-derived layout constants; pin bore 92, stroke 75.2, pitch 98, rod 140.7 and piston compression height 27.4 mm to real mesh/animation measurements.
  - Files: graphics/s85-engine-model.ts, s85-reference-shapes.ts, new layout helper; S85 damage/oil/detail/tuning references as needed.
  - First reproduce wrong pitch/rod proportions in a focused test. Correct centres, rod eyes, crank journals, cam/valve rows, castings, fluid and damage locations together. Do not nonuniformly scale circular bores.
  - Keep rod-eye/journal and piston-pin errors below existing 1e-6 tolerance throughout 720 degrees; update old hardcoded eye coordinates to the measured new length.
  - Use integrated Alusil bore surfaces rather than implying replaceable liners. Keep rig arrays compatible with diagnostics.
  - Inspect actual factory top/front/stripped-engine/head/exhaust photos. Refine cast profiles and attachment detail where visibly inaccurate, without inventing unverified features.
- [x] Audio: compare existing PCM with bounded segments of official 2004 BMW recordings; document timing/RPM uncertainty. Fix only reproducible artifacts or a substantiated large mismatch. Preserve I4 PCM, worklet parity, coast/damage/pause behavior.
- [x] Root: record reference verification matrix and actual factory torque/power/limiter evidence; distinguish published anchors from calibrated interpolation.
- [x] Integrate geometry/audio commits; run complete tests, typecheck, harness and build once on the combined tree. Investigate any regression without weakening assertions.
- [x] Browser: matched before/after desktop, close-up, cutaway and phone captures; test real input, both banks, hammer/rupture/fluids and repeated model changes. Review source and images before PR/merge.
- [ ] Publish code through a PR into main, update the clean local checkout. No public deployment/tunnel restart.
- [ ] Only then write/execute the Audi EA837 implementation plan from the verified Audi sources.

## Review focus

- Rod length changes can strand tuning caps, oil jets, natural rupture origins and failure debris at old coordinates.
- Changed pitch must not turn bores/pistons into ellipses or invalidate cylinder picking/bank numbering.
- Correct castings must keep minimum material around bores and exhaust/header/gearbox/stand clearances.
- Rewind, repair, selected-cylinder inspection and exploded view must restore the same measured rig.
- Spectral similarity at unknown microphone/RPM/load is not proof of an identical BMW sound.
