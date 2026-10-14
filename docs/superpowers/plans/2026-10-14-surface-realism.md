# Surface Realism Implementation Plan

> Agentic workers: execute the independent damage/geometry tasks in isolated
> worktrees using superpowers:dispatching-parallel-agents; the primary integrates,
> implements the cockpit and performs whole-branch review and verification.

**Goal:** visible, local material-specific damage and more convincing I4 shapes,
then a compact cockpit that gives the motor more screen space.

**Architecture:** replace private surface representations using existing recorded
Impact/EngineState contracts. Independent geometry and damage changes meet at
unchanged AssemblyBuilder/Zone APIs. Preserve all gameplay actions.

**Stack:** TypeScript, Three.js, DOM/CSS, Vite; no new dependencies.

**Spec:** ../specs/2026-10-14-surface-realism-design.md

## Global constraints

- Base 569bdfe0563fc5ef13a1818311215e0c0b5d2d28; isolated task branches only.
- No EngineState/Setup/SaveData or UI-action changes without primary agreement.
- Stable zones, assembled endpoints and rod wall z=0.7 remain compatible.
- Use existing damage state; no separate mesh-health system.
- No approval pauses unless explicitly requested by the user.

## Review focus

- Repeated hits at adjacent spots must not pull opposite faces into the wound.
- Rounded casting/UV seams must not become faceted or lose hard-edge boundaries.
- Damage, authored failure, repair and rewind must compose without resource growth.
- New shapes must not obstruct hoses, belts, rod rupture or diagnostic cutaway.
- A small/short viewport must retain usable start, shift, pedals and drawer scroll.

## Task 1: damage surface representation

Files: src/graphics/impact-{tessellation,profile,damage}.ts; new private surface
helpers; tests/surface-damage.test.ts. Own these files exclusively.
Interface: ImpactDamage's constructor/update/restoreSources remain unchanged;
consume existing Impact fields and emit owned mesh geometry/scars.

- [ ] Reproduce smooth-normal loss, shallow false fracture and connected locality
  with regression tests; observe failures before changing implementation.
- [ ] Implement bounded local subdivision, coherent normals and volumetric wounds.
- [ ] Verify repeated hits, distant faces, shared primitives, existing authored
  rupture, deterministic rewind/repair and disposal. Never weaken old assertions.
- [ ] Typecheck, targeted tests, actual game screenshots; commit the task branch.

## Task 2: major engine forms and materials

Files: mechanical-detail.ts and new private shaping helpers; surface-textures.ts,
geometry.ts material parameters if necessary; src/graphics/scene.ts lighting only.
Do not edit damage helpers, UI, scene-renderer or shared core/game files.
Interface: unchanged AssemblyBuilder/Zone API and existing moving groups.

- [ ] Capture the intake and main accessories before changes in a separate preview.
- [ ] Replace the simple plenum silhouette and refine readable housing forms;
  keep endpoints and zone order, shaping existing meshes where possible.
- [ ] Correct oversized grain and material response; inspect real screenshots.
- [ ] Run connection/visual/assembly regressions, typecheck and build; commit.

## Task 3: integration and graphic inspection

- [ ] Review both commits; cherry-pick into codex/surface-realism.
- [ ] Inspect fixed-camera healthy and damaged geometry in actual Chrome; repair
  any clipping, false normals, disconnected details or wound/flow mismatch.
- [ ] Record geometry/render work and deterministic repair/rewind behavior.

## Task 4: compact cockpit

Files: src/ui/cockpit-layout.ts, src/ui/layout.ts, laboratory.css and necessary
private cockpit styling; existing actions/IDs stay intact.

- [ ] Measure current scene/deck bounds at 1440x900, 1366x768 and phone widths.
- [ ] Compact auxiliary gauges and deck to reach scene height >=630 at 1440x900.
- [ ] Verify two dials, ignition hold, H-drag, gas/brake, warnings, precise gas,
  diagnostics, conditions, tuning, pause and repair. Check short/mobile layouts.

## Task 5: finish

- [ ] Whole-branch independent review; fix supported defects.
- [ ] npm test; npm run typecheck; npm run harness; npm run build. Diagnose failures.
- [ ] Browser graphics/dashboard/drivetrain/damage-audio regressions and screenshots.
- [ ] Update docs/AI_CONTEXT.md with limitations, contract changes and evidence.
- [ ] Push task branch, integrate clean root, install tested dist assets then HTML.
- [ ] Verify public build and actual public controls/damage/audio; report release.

## Execution record

- Planning commit: 23efae2. Active integration branch: codex/surface-realism.
- Damage implementer: codex/damage-surfaces in managed surface-damage worktree;
  geometry implementer: codex/engine-forms in managed engine-shapes worktree.
- Ruling: include the adjacent rendered-fluid bug in the damage pass. A block
  breach previously suppressed oil when coolant was empty, despite recorded
  oil leakage. Fix uses existing state and no new contract. Commit35c6475;
  two regressions observed red, then16 fluid/remaster tests and typecheck passed.
- Cockpit browser baseline: 1440x900 scene554px (61.6%), deck236px. New scene
  >=70% assertion observed red with no control errors. Seven before captures
  recorded; 320x667 scene36.4%. No UI implementation until graphics integration.
- Before graphic captures are available in artifacts/visual-fidelity/before
  and artifacts/remaster/before. Agents capture their own matched previews.
- Existing public HTTP/tunnel processes had stopped between sessions. The
  tracked scripts/start-public.ps1 restored existing verified build availability
  without editing credentials or changing the repository's visibility.
