# S85 exhaust motion and bench junction

> **For agentic workers:** Use superpowers:executing-plans inline.

**Goal:** Keep the hot exhaust connected while the engine vibrates and replace the coincident bench collector exits with a real two-inlet junction.

**Architecture:** Preserve existing zone identities and rest frames. Animate root-level collector mesh matrices with the powertrain, keeping damage in their original local coordinates. Add a hollow bench collector and a short transform-driven bellows to the fixed silencer inlet. The bench parts are not factory S85 exhaust parts.

**Tech stack:** Three.js, TypeScript, Vitest, Playwright.

**Spec:** `../specs/2026-10-18-s85-full-remaster-design.md`.

## Constraints and review focus

- Preserve all1036 IDs, names, parents, rest positions/quaternions; append additions only.
- No simulation/audio/save/replay/dependency/media changes.
- Dented moving collectors and scars must continue moving, and rewind must restore them.
- Both branch paths must remain open, avoid each other and the gearbox, and join separate physical inlets.
- The flexible connection must meet both the moving outlet and fixed silencer at idle/redline/stop.
- Use actual runtime screenshots and operating controls; do not infer visual quality from tests alone.

## Task1 — exhaust continuity

- [x] Reproduce base defect: runtime redline joint gap up to.00924 model units; screenshot also shows coincident outlet collars.
- [x] Add failing actual-model regressions for moving catalyst joints, separate bench inlets, open collector and bellows endpoints.
- [x] Implement moving rigid hot-side meshes, hollow two-inlet bench merge and flexible fixture link; preserve wound coordinates.
- [x] Exercise720° at idle/redline and after damage/rewind, inspect both sides/top/rear and close joint captures.
- [x] Run focused/full tests, typecheck, harness, build, compatibility and operational smoke.
- [x] Independent whole-branch review, resolve reproduced findings: topology196bad→0 and17/17focused; all659full tests pass.
- [ ] Commit/PR/integrate verified stage; authoritative status is Git/GitHub.

Ruling: Include the bench merge in the motion fix. The base has two collector tails and four collars at one identical endpoint, so merely animating them would retain the visible overlap. Authored bench routing is explicitly separate from factory-reference geometry; cost if wrong is revised fixture packaging, without changing simulation contracts.
