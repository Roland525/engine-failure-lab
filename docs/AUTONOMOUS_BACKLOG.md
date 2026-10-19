# Autonomous backlog

Checkpoint: **19 October 2026**. Baseline: `8485d8b8192c342b292d402032e9eb0897fb7db6`
(PR29 merged). This backlog is derived from the W1–W4 read-only audits, the W5
`8485d8b` gate, the W6 DevOps report, and `docs/KNOWN_ISSUES.md`. It adds no new
gameplay systems.

## Rules

- Status is one of `READY`, `ACTIVE`, `BLOCKED`, `DONE`.
- `READY` means the task is bounded, owned, and its dependencies are satisfied;
  it does not mean a worker has started it.
- `ACTIVE` means a session is currently working it. Keep this file a checkpoint;
  the live state is `C:\Users\super\.engine-failure-lab\state\supervisor.json`.
- `BLOCKED` must name the decision, external action, or upstream task that blocks it.
- `DONE` means the bounded deliverable exists and has the stated evidence; it does
  not mean the whole project is accepted.
- Retry count is per failure category, capped at 3. A fourth attempt requires the
  coordinator/owner; see `docs/AUTONOMOUS_OPERATIONS.md`.
- Allowed paths are exclusive. A worker that needs another owner's file requests
  the change; it does not edit across the boundary.
- No task authorizes push, merge, PR, force-push, or `main` edits unless the
  coordinator/user explicitly says so.

## Current pilot set

| Pilot                                    | Why now                                                                                                              | Boundary                                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `W1-T1` — close the S85 head/cover joint | PR29 is merged; this is the highest-severity visual gap in the W1 audit and touches the just-stabilised cover region | W1 graphics only; append-only impact zones; W4 confirms zone contract |
| `W2-T1` — thermal physical limits        | W2 audit's highest-severity model defect; independent of the visual work and blocks credible overheat diagnostics    | W2 simulation only; W4 for any new spec/state field                   |
| `W3-1` — narrow/short viewport           | Highest-severity UI defect; CSS-only and disjoint from W1/W2                                                         | W3 CSS only; W5 adds viewport assertions                              |

`W4-DOC-001` (this document set) is the active docs task. The three implementation
pilots are `READY`, not `ACTIVE`, at this checkpoint. Do not run four heavy jobs at
once; the operating limit is 2–3 heavy jobs.

## Backlog

| ID               | P   | Owner            | Status  | Scope / acceptance                                                                                                                                                  | Allowed paths                                                                                                                                                        | Depends on                                              | Retry | Last outcome                                                                  |
| ---------------- | --- | ---------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----- | ----------------------------------------------------------------------------- |
| `W4-CI-001`      | P0  | W4               | DONE    | Add Node 24 pin and hosted CI for `npm ci`, typecheck, tests, harness, build; browser gates excluded; local `npm ci`, typecheck, build, harness pass                | `.github/workflows/ci.yml`, `.nvmrc`, `package.json`                                                                                                                 | —                                                       | 0/3   | Local commit `55bf4d2`; hosted CI not run, not pushed                         |
| `W4-DOC-001`     | P0  | W4               | ACTIVE  | Publish team roster, backlog, state, decisions, gates, deployment and operations docs plus state schema example                                                     | `docs/AI_TEAM.md`, `docs/AUTONOMOUS_*.md`, `docs/DECISIONS.md`, `docs/QUALITY_GATES.md`, `docs/DEPLOYMENT.md`, `docs/autonomy/**`                                    | —                                                       | 0/3   | This checkpoint; final commit in W4 report                                    |
| `W5-GATE-8485`   | P0  | W5               | DONE    | Independent full gate on frozen `8485d8b` plus URL and coil-cover smoke                                                                                             | `tests/**`, `scripts/**` (read-only execution), AO artifact                                                                                                          | —                                                       | 0/3   | `671/671` in 77 files; typecheck/harness/build pass; HTTP 200 local/public    |
| `W6-HOST-001`    | P0  | W6               | DONE    | Restore existing public host, implement/register AI-free watchdog and health check, document ops                                                                    | `ops/**`                                                                                                                                                             | —                                                       | 0/3   | Local commit `5171978`; public HTTP 200; tasks `LastTaskResult=0`; not pushed |
| `W6-GH-AUTH`     | P0  | W6/user          | BLOCKED | `gh auth status` succeeds without storing a token in the repo; authenticated push/PR path available                                                                 | no repo paths; user credential store only                                                                                                                            | interactive `gh auth login`                             | 0/3   | `gh` 2.102.0 installed; unauthenticated; external blocker                     |
| `W1-T1`          | P1  | W1               | READY   | S85 head and cam cover read as one continuous casting; no open slot over valve gear; no new intersections; append-only zones                                        | `src/graphics/s85-reference-shapes.ts`, `src/graphics/s85-engine-model.ts`, `src/graphics/s85-upper-covers.ts`, `src/graphics/engine-dressing.ts` (only if required) | W4 zone contract confirmation; W5 screenshots/gate      | 0/3   | Not started; W1 audit F1/T1                                                   |
| `W2-T1`          | P1  | W2               | READY   | Add physical temperature ceilings/boil-off/expansion so dry coolant does not integrate to four-digit °C; preserve failure thresholds and existing lower-bound tests | `src/simulation/thermal-management.ts`, `src/simulation/engine.ts`, `src/simulation/failure-pattern.ts`                                                              | W4 for optional spec/state fields; W5 tests             | 0/3   | Not started; W2 audit F1/T1                                                   |
| `W3-1`           | P1  | W3               | READY   | Engine view remains usable at 667×375, 640×360, 720×400; tools do not cover the cluster; warning/failure card stay reachable                                        | `src/compact-cockpit.css`, `src/laboratory.css`                                                                                                                      | W5 viewport assertions                                  | 0/3   | Not started; W3 audit U1/W3-1                                                 |
| `W4-SAVE-001`    | P1  | W4               | READY   | Save v1 compatibility fixtures: legacy I4, S85/Audi optional fields, invalid bounds, transactional import, unknown-key policy; engine-aware defaults/bounds         | `src/persistence/save.ts`, `src/ui/lab-ui.ts` (W3 edit), new test file via W5                                                                                        | W3 for UI max; W5 for test file                         | 0/3   | Not started; W4 audit F3/F4, W4-2/W4-3                                        |
| `W4-ZONE-001`    | P1  | W5 (contract W4) | READY   | Guard legacy `impactMesh` indices/names for I4/S85/Audi and append-only continuity across model rebuilds                                                            | new `tests/impact-zone-compat.test.ts` only                                                                                                                          | W1/W4 contract review                                   | 0/3   | Not started; W4 audit F1/W4-4                                                 |
| `W4-TUNE-001`    | P1  | W4               | READY   | Decide whether to restore engine-tune buttons or delete the dead path; require engine-aware limiter/oil/boost/parts policy before exposure                          | `src/game/lab.ts`, `src/data/tuning.ts` (W2), `src/ui/layout.ts` (W3), `src/ui/lab-ui.ts` (W3)                                                                       | W2 resolver design; W3 labels; coordinator decision     | 0/3   | Not started; W4 F6, W2 F4/F5, W3 U8                                           |
| `W2-T2`          | P1  | W2               | BLOCKED | Engine-aware tune/experiment resolver: limiter never above redline, no turbo parts on S85/Audi, oil/boost consistent with each engine                               | `src/data/tuning.ts`, `src/game/experiments.ts`                                                                                                                      | `W4-TUNE-001` decision; W4 `lab.ts` consumer; W3 labels | 0/3   | Blocked by contract decision; W2 audit T2                                     |
| `W1-T2`          | P1  | W1               | READY   | S85 valve lift/seat plane proportionate; closed face near chamber roof; full lift inside bore; stuck-valve pose consistent                                          | `src/graphics/s85-engine-model.ts`, graphics tests via W5                                                                                                            | `W1-T1` may change head height; W4/W5 verification      | 0/3   | Not started; W1 audit F2/T2                                                   |
| `W3-2`           | P1  | W3               | BLOCKED | Limiter restore uses engine default; thermal/induction labels engine-aware; spec text derived from `EngineSpec`; oil max from single source                         | `src/ui/lab-ui.ts`, `src/ui/diagnosis.ts`, `src/ui/layout.ts`, `src/ui/aux-instruments.ts`                                                                           | `W4-SAVE-001`, `W2-T2`                                  | 0/3   | Blocked by upstream contract/data tasks; W3 audit W3-2                        |
| `W2-T3`          | P2  | W2               | READY   | Discrete failure/impact/afterfire audio events survive replay rewind and fire once; pause/zero-volume/stale frames stay silent                                      | `src/audio/engine-audio.ts`, audio tests via W5                                                                                                                      | W5 replay-audio test                                    | 0/3   | Not started; W2 audit F6/T3                                                   |
| `W3-4`           | P2  | W3               | READY   | Drawer dialog semantics/focus trap/restore; live regions for warning/status; failure card announced; tabs semantically wired                                        | `src/ui/layout.ts`, `src/ui/lab-ui.ts`                                                                                                                               | W5 accessibility/browser check                          | 0/3   | Not started; W3 audit U7/W3-4                                                 |
| `W4-ASSET-001`   | P2  | W4/W1            | READY   | Use `import.meta.env.BASE_URL` for `/assets/**` textures/HDR/spec label and favicon; verify subfolder build                                                         | graphics loader modules, `index.html`                                                                                                                                | W1 for asset loading; build/subfolder check             | 0/3   | Not started; W4 audit F5/W4-7                                                 |
| `W3-3`           | P2  | W3               | READY   | Speedometer covers drivetrain top speed; boost display policy handles unbounded save values and non-turbo engines                                                   | `src/ui/cockpit-layout.ts`, `src/ui/lab-ui.ts`, `src/ui/instruments.ts`, `src/ui/aux-instruments.ts`                                                                 | W4 only if a new spec field is chosen (avoid)           | 0/3   | Not started; W3 audit U3/U6                                                   |
| `W1-T3`          | P2  | W1               | BLOCKED | Oil jets/spray follow bank axis instead of world Y; state whether spray uses world-Y or velocity alignment                                                          | `src/graphics/s85-oil-system.ts`                                                                                                                                     | W3 decision on exposing `Fluids`/`Stress` view          | 0/3   | Blocked on view decision; W1 audit F3/T3                                      |
| `W2-T4`          | P3  | W2               | READY   | One source for firing order and impact material classification; remove dead `coolantFlow` assignment; audio/damage agree on `alternator`                            | `src/audio/engine-audio.ts`, `src/simulation/engine.ts`, `src/simulation/impacts.ts`, W4 `engines.ts` decision                                                       | W4 firing-order/material contract                       | 0/3   | Not started; W2 audit F7/F8/T4                                                |
| `W2-T5`          | P3  | W2               | READY   | Engine-aware integrity list includes Audi supercharger belt; add S85 limiter/dry-coolant/restart and replay-audio coverage                                          | `src/core/engine-readings.ts`, tests via W5, harness via W4                                                                                                          | W3 labels; W4 harness; W5 tests                         | 0/3   | Not started; W2 audit F10/F11/T5                                              |
| `W1-T4`          | P3  | W1               | READY   | One writer for clutch friction disc; assert no flywheel/pressure-plate intersection across clutch 0…1                                                               | `src/graphics/gearbox.ts`, `src/graphics/s85-rear-assembly.ts`, one test via W5                                                                                      | W5 test                                                 | 0/3   | Not started; W1 audit F4/T4                                                   |
| `W1-T5`          | P4  | W1               | BLOCKED | Measure render calls/triangles before trimming; only reduce material keys if a real frame-time problem exists                                                       | `src/graphics/geometry.ts` and affected builders                                                                                                                     | W5 measured frame-time/render budget                    | 0/3   | Blocked on measurement; W1 audit F5/T5                                        |
| `W3-5`           | P3  | W3               | BLOCKED | Resolve tune surface with W4 decision; hide/retitle neutralized experiments; add DOM/action contract test                                                           | `src/ui/lab-ui.ts`, `src/ui/layout.ts`, new test via W5                                                                                                              | `W4-TUNE-001`, `W2-T2`, W5 test                         | 0/3   | Blocked by pending contract/data decisions; W3 audit U8/U9/U14                           |
| `W5-BROWSER-001` | P2  | W5               | READY   | Document canonical browser scripts/environment; label or retire legacy `npm run smoke`; add short-landscape assertions                                              | `scripts/**`; report in AO artifact                                                                                                                                  | W3-1 for viewport list                                  | 0/3   | Not started; W4 F8/F15, W3 U14                                                |
| `W6-DEPLOY-AUTO` | P2  | W6               | BLOCKED | End-to-end build promotion/rollback automation with verification and no public-port expansion                                                                       | `ops/**`, deployment runbook                                                                                                                                         | `W6-HOST-001` merged; auth/integration; approved design | 0/3   | Not implemented; do not claim it works                                        |
| `W4-DOC-002`     | P3  | W4               | READY   | Engine-addition checklist: all union/validation/factory/UI/test touch points for a new `EngineId`                                                                   | `docs/AI_TEAM.md` or a W4 note                                                                                                                                       | —                                                       | 0/3   | Not started; W4 audit F13/W4-11                                               |

## GitHub authentication blocker

`gh` 2.102.0 is installed (`winget`, user scope), but:

```text
gh auth status -> exit 1: not logged into any GitHub hosts
```

The repository is private and the worker cannot complete an interactive login. The
owner/user must run one of:

```powershell
gh auth login --hostname github.com --git-protocol https --web
# or, with an existing PAT:
gh auth login --hostname github.com --with-token
```

Do not paste a token into a task, report, doc, workflow, or commit. Do not bypass
the blocker with a force-push or a direct `main` edit. All push/PR/integration work
waits on this external action or an already-authorized credential path.

## Source audits

- W4 contracts/tooling: `C:\Users\super\.ao\data\artifacts\enginedurability-3\w4-contract-audit.md`
- W1 graphics: `C:\Users\super\.ao\data\artifacts\enginedurability-4\w1-s85-visual-audit.md`
- W2 physics/audio: `C:\Users\super\.ao\data\artifacts\enginedurability-5\w2-physics-audio-audit.md`
- W3 UI: `C:\Users\super\.ao\data\artifacts\enginedurability-6\w3-ui-audit.md`
- W5 gate: `C:\Users\super\.ao\data\artifacts\enginedurability-2\w5-main-8485d8b-report.md`
- W6 DevOps: `C:\Users\super\.ao\data\artifacts\enginedurability-7\w6-devops-report.md`

These are local AO artifacts, not repository files. Reproduce evidence from the
current code/state before relying on it for a later branch.
