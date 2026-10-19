# Autonomous backlog

Checkpoint: **19 October 2026** (V2 rebuild). Baseline:
`8485d8b8192c342b292d402032e9eb0897fb7db6` (PR29 merged).

This backlog is derived from the W1–W4 read-only audits, the W5 `8485d8b` gate,
the W6 DevOps report, `docs/KNOWN_ISSUES.md`, and the legacy-session checkpoint
backups. It adds no new gameplay systems.

## Dispatch gate

**`dispatchEnabled` is currently `false`** in
`C:\Users\super\.engine-failure-lab\state\supervisor.json`. Nothing in this backlog
executes until the product owner sends **START**. The supervisor automation may run
in monitoring-only mode meanwhile. See `docs/AUTONOMOUS_OPERATIONS.md`.

> **This file is not yet in `main`.** The canonical project memory currently lives
> in the W4 branch `codex/w4-integration-tooling-v2-20261019` at its HEAD. Until it
> is merged, read it read-only with
> `git show codex/w4-integration-tooling-v2-20261019:docs/AUTONOMOUS_BACKLOG.md`.
> See `docs/AUTONOMOUS_STATE.md` → "Where the canonical project memory lives".

## Rules

- Status is one of `READY`, `READY_AFTER_START`, `ACTIVE`, `PRESERVED_WIP`,
  `BLOCKED`, `DONE`.
- `READY` / `READY_AFTER_START` means the task is bounded, owned, and its
  dependencies are satisfied; it does not mean a worker has started it.
  `READY_AFTER_START` additionally waits for the owner's START command.
- `ACTIVE` means a session is currently working it.
- `PRESERVED_WIP` means unfinished work is preserved on a legacy branch or as a
  checkpoint backup, and must be recovered by the named owner before or while the
  task is redone.
- `BLOCKED` must name the decision, external action, or upstream task that blocks it.
- `DONE` means the bounded deliverable exists and has the stated evidence; it does
  not mean the whole project is accepted.
- Retry count is per failure category, capped at 3. A fourth attempt requires the
  coordinator/owner; see `docs/AUTONOMOUS_OPERATIONS.md`.
- Allowed paths are exclusive. A worker that needs another owner's file requests
  the change; it does not edit across the boundary.
- No task authorizes push, merge, PR, force-push, or `main` edits unless the
  coordinator/user explicitly says so.

## Priority ladder

| P  | Meaning                                                                 |
| -- | ----------------------------------------------------------------------- |
| P0 | Blocker for any further work (auth, gates, hosting, CI visibility)      |
| P1 | Highest-severity product defects from the audits                         |
| P2 | Bounded quality/completeness items                                       |
| P3 | Polish, coverage and contract-hardening items                            |
| P4 | Deferred; only with measured evidence of a real problem                 |

## Backlog

| ID               | P  | Owner            | Status             | Scope / acceptance                                                                                                                                                        | Allowed paths                                                                                                       | Depends on                                              | Retry | Last outcome                                                                 |
| ---------------- | -- | ---------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----- | --------------------------------------------------------------------------- |
| `GH-AUTH`        | P0 | W6/user          | BLOCKED            | `gh auth status` succeeds without storing a token in the repo; authenticated push/PR path available                                                                        | no repo paths; user credential store only                                                                           | interactive `gh auth login`                             | 0/3   | `gh` 2.102.0 installed and on PATH; `gh auth status` exit 1; external blocker |
| `W4-CI-001`      | P0 | W4               | DONE               | Node 24 pin and hosted CI for `npm ci`, typecheck, tests, harness, build; browser gates excluded; local `npm ci`, typecheck, build, harness pass         | `.github/workflows/ci.yml`, `.nvmrc`, `package.json`                                                                | —                                                       | 0/3   | Local commit `55bf4d2` — **branch-local, these files are absent from `origin/main` (`8485d8b`)**; hosted CI **CONFIGURED BUT NOT TESTED** — never ran on GitHub, branch unpushed, and the `gh` auth blocker prevents the first hosted run |
| `W4-DOC-001`     | P0 | W4               | DONE               | Publish team roster, backlog, state, decisions, gates, deployment and operations docs plus state schema example                                                            | `docs/AI_TEAM.md`, `docs/AUTONOMOUS_*.md`, `docs/DECISIONS.md`, `docs/QUALITY_GATES.md`, `docs/DEPLOYMENT.md`, `docs/autonomy/**` | —                                                       | 0/3   | Commit `849625f`; superseded in part by the V2 memory update on the same branch |
| `W5-GATE-8485`   | P0 | W5               | DONE               | Independent full gate on frozen `8485d8b` plus URL and coil-cover smoke                                                                                                     | `tests/**`, `scripts/**` (read-only execution), AO artifact                                                         | —                                                       | 0/3   | `671/671` in 77 files; typecheck/harness/build pass; HTTP 200 local/public — **VERIFIED** at `8485d8b` only |
| `W6-HOST-001`    | P0 | W6               | DONE               | Restore existing public host, implement/register AI-free watchdog and health check, document ops                                                                            | `ops/**`                                                                                                            | —                                                       | 0/3   | Local commit `5171978`; public HTTP 200; tasks `LastTaskResult=0`; not pushed |
| `W6-DEPLOY-AUTO` | P2 | W6               | BLOCKED            | End-to-end build promotion/rollback automation with verification and no public-port expansion                                                                               | `ops/**`, deployment runbook                                                                                        | approved design; publication authorization               | 0/3   | Not implemented; `ops/deploy.ps1` and `ops/rollback.ps1` exist as W6 tooling but are not wired to a verified end-to-end promotion |
| `CI-NOT-RUN`     | P0 | W4/coordinator   | BLOCKED            | The hosted CI workflow actually runs on GitHub on a pushed branch                                                                                                            | `.github/workflows/**` (read only until `GH-AUTH` clears)                                                           | `GH-AUTH`                                              | 0/3   | Workflow exists only as an unpushed local commit |
| `W1-T1`          | P1 | W1               | BLOCKED            | S85 head and cam cover read as one continuous casting; no open slot over valve gear; no new intersections; append-only zones                              | `src/graphics/s85-reference-shapes.ts`, `src/graphics/s85-engine-model.ts`, `src/graphics/s85-upper-covers.ts`, `src/graphics/engine-dressing.ts` (only if required) | W4 zone contract confirmation; W5 screenshots/gate      | 0/3   | Status recorded as `BLOCKED_BY_PR29_DECISION` in the live state. **Note:** `supervisor.json` also records PR29 as `MERGED` at `8485d8b`, so the blocking decision appears already satisfied and needs coordinator re-triage before dispatch |
| `W2-T1`          | P1 | W2               | READY_AFTER_START  | Add physical temperature ceilings/boil-off/expansion so dry coolant does not integrate to four-digit °C; preserve failure thresholds and existing lower-bound tests   | `src/simulation/thermal-management.ts`, `src/simulation/engine.ts`, `src/simulation/failure-pattern.ts`                   | W4 for optional spec/state fields; W5 tests             | 0/3   | Not started; W2 audit F1/T1 |
| `W2-T2`          | P1 | W2               | READY_AFTER_START  | Engine-aware tune/experiment resolver: limiter never above redline, no turbo parts on S85/Audi, oil/boost consistent with each engine                               | `src/data/tuning.ts`, `src/game/experiments.ts`                                                                     | W4-TUNE-001 decision; W4 `lab.ts` consumer; W3 labels   | 0/3   | Not started; W2 audit T2 |
| `W3-U1`          | P1 | W3               | PRESERVED_WIP      | Engine view remains usable at 667×375, 640×360, 720×400; tools do not cover the cluster; warning/failure card stay reachable                                           | `src/compact-cockpit.css`, `src/laboratory.css`                                                                     | W5 viewport assertions                                  | 0/3   | **CONFIGURATION-phase decision recorded — see "Recorded decisions on preserved work" below.** Work is **not** committed and **not** re-implemented during CONFIGURATION; it stays preserved on legacy branch `codex/w3-ui-20261019` (dirty worktree `enginedurability-6`; `src/compact-cockpit.css` +331/−1, `src/laboratory.css` +10/−8). Read-only patch: `checkpoint/W3-uncommitted.patch` (18 878 B). After START it is resumed as a normal task by `enginedurability-17` using **restore-and-finish** on `codex/w3-ui-v2-20261019`, with browser acceptance **only on a frozen change** and **one browser test at a time**; viewport additions to `scripts/compact-cockpit-smoke.mjs` are **W5-owned** |
| `W3-U2`          | P1 | W3               | READY_AFTER_START  | Restoring the setup panel's limiter switch must keep the engine's own limiter instead of writing a hardcoded 7000 (S85 must return to 8250)                                  | `src/ui/lab-ui.ts`, `src/ui/diagnosis.ts`, `src/ui/layout.ts`, `src/ui/aux-instruments.ts`                               | W4 for the engine-spec source; W2 label wording         | 0/3   | Not started; W3 audit U2 |
| `W4-2`           | P1 | W4               | READY_AFTER_START  | Save v1 compatibility fixtures: legacy I4, S85/Audi optional fields, invalid bounds, transactional import, unknown-key policy; engine-aware defaults/bounds                 | `src/persistence/save.ts`, `src/ui/lab-ui.ts` (W3 edit), new test file via W5                                         | W3 for UI max; W5 for test file                         | 0/3   | Not started; W4 audit F3/F4, W4-2/W4-3 |
| `W1-T2`          | P2 | W1               | READY_AFTER_START  | S85 valve lift/seat plane proportionate; closed face near chamber roof; full lift inside bore; stuck-valve pose consistent                                                 | `src/graphics/s85-engine-model.ts`, graphics tests via W5                                                           | `W1-T1` may change head height; W4/W5 verification      | 0/3   | **CONFIGURATION-phase decision recorded — see "Recorded decisions on preserved work" below.** The predecessor was **interrupted before the change was applied**, so only the untracked `scripts/s85-valvetrain-smoke.mjs` exists on legacy branch `codex/w1-s85-visual-20261019` (the tracked-file patch `checkpoint/W1-uncommitted.patch` is **0 bytes** — there were no tracked modifications). After START this is a **fresh implementation task** for `enginedurability-15` on `codex/w1-s85-visual-v2-20261019`, and any new smoke script must go through **W5 review** |
| `W2-T3`          | P2 | W2               | PRESERVED_WIP      | Discrete failure/impact/afterfire audio events survive replay rewind and fire once; pause/zero-volume/stale frames stay silent                                                  | `src/audio/engine-audio.ts`, audio tests via W5                                                                      | W5 replay-audio test                                    | 0/3   | **CONFIGURATION-phase decision recorded — see "Recorded decisions on preserved work" below.** Work is **not** committed and **not** re-implemented during CONFIGURATION; it stays preserved on legacy branch `codex/w2-physics-audio-20261019` (dirty worktree `enginedurability-5`). Read-only patches: `checkpoint/W2-prev-replay-audio.patch` (12 616 B) and `checkpoint/W2-prev-audio-replay-test.patch` (8 948 B). After START it is resumed as a normal task by `enginedurability-16` using restore-and-finish on `codex/w2-physics-audio-v2-20261019`, with `tests/audio.test.ts` treated as a **W5-owned shared file** |
| `W3-U3`          | P2 | W3               | READY_AFTER_START  | Drawer dialog semantics/focus trap/restore; live regions for warning/status; failure card announced; tabs semantically wired                                                 | `src/ui/layout.ts`, `src/ui/lab-ui.ts`                                                                              | W5 accessibility/browser check                          | 0/3   | Not started; W3 audit U7/W3-4 |
| `W3-U4`          | P2 | W3               | READY_AFTER_START  | Speedometer covers drivetrain top speed; boost display policy handles unbounded save values and non-turbo engines                                                          | `src/ui/cockpit-layout.ts`, `src/ui/lab-ui.ts`, `src/ui/instruments.ts`, `src/ui/aux-instruments.ts`                      | W4 only if a new spec field is chosen (avoid)           | 0/3   | Not started; W3 audit U3/U6 |
| `W4-TUNE-001`    | P1 | W4               | READY_AFTER_START  | Decide whether to restore engine-tune buttons or delete the dead path; require engine-aware limiter/oil/boost/parts policy before exposure                                     | `src/game/lab.ts`, `src/data/tuning.ts` (W2), `src/ui/layout.ts` (W3), `src/ui/lab-ui.ts` (W3)                        | W2 resolver design; W3 labels; coordinator decision     | 0/3   | Not started; W4 F6, W2 F4/F5, W3 U8 |
| `W4-ZONE-001`    | P1 | W5 (contract W4) | READY_AFTER_START  | Guard legacy `impactMesh` indices/names for I4/S85/Audi and append-only continuity across model rebuilds                                                                   | new `tests/impact-zone-compat.test.ts` only                                                                         | W1/W4 contract review                                   | 0/3   | Not started; W4 audit F1/W4-4 |
| `W4-ASSET-001`   | P2 | W4/W1            | READY_AFTER_START  | Use `import.meta.env.BASE_URL` for `/assets/**` textures/HDR/spec label and favicon; verify subfolder build                                                                  | graphics loader modules, `index.html`                                                                                | W1 for asset loading; build/subfolder check             | 0/3   | Not started; W4 audit F5/W4-7 |
| `W5-BROWSER-001` | P2 | W5               | READY_AFTER_START  | Document canonical browser scripts/environment; label or retire legacy `npm run smoke`; add short-landscape assertions                                                          | `scripts/**`; report in AO artifact                                                                                 | `W3-U1` for viewport list                               | 0/3   | Not started; W4 F8/F15, W3 U14 |
| `W4-DOC-002`     | P3 | W4               | READY_AFTER_START  | Engine-addition checklist: all union/validation/factory/UI/test touch points for a new `EngineId`                                                                           | `docs/AI_TEAM.md` or a W4 note                                                                                       | —                                                       | 0/3   | Not started; W4 audit F13/W4-11 |
| `W1-T3`          | P3 | W1               | BLOCKED            | Oil jets/spray follow bank axis instead of world Y; state whether spray uses world-Y or velocity alignment                                                                  | `src/graphics/s85-oil-system.ts`                                                                                    | W3 decision on exposing `Fluids`/`Stress` view           | 0/3   | Blocked on view decision; W1 audit F3/T3 |
| `W1-T4`          | P3 | W1               | READY_AFTER_START  | One writer for clutch friction disc; assert no flywheel/pressure-plate intersection across clutch 0…1                                                                      | `src/graphics/gearbox.ts`, `src/graphics/s85-rear-assembly.ts`, one test via W5                                      | W5 test                                                 | 0/3   | Not started; W1 audit F4/T4 |
| `W2-T4`          | P3 | W2               | READY_AFTER_START  | One source for firing order and impact material classification; remove dead `coolantFlow` assignment; audio/damage agree on `alternator`                                        | `src/audio/engine-audio.ts`, `src/simulation/engine.ts`, `src/simulation/impacts.ts`, W4 `engines.ts` decision           | W4 firing-order/material contract                       | 0/3   | Not started; W2 audit F7/F8/T4 |
| `W2-T5`          | P3 | W2               | READY_AFTER_START  | Engine-aware integrity list includes Audi supercharger belt; add S85 limiter/dry-coolant/restart and replay-audio coverage                                                    | `src/core/engine-readings.ts`, tests via W5, harness via W4                                                         | W3 labels; W4 harness; W5 tests                         | 0/3   | Not started; W2 audit F10/F11/T5 |
| `W1-T5`          | P4 | W1               | BLOCKED            | Measure render calls/triangles before trimming; only reduce material keys if a real frame-time problem exists                                                                  | `src/graphics/geometry.ts` and affected builders                                                                    | W5 measured frame-time/render budget                    | 0/3   | Blocked on measurement; W1 audit F5/T5 |

## Recorded decisions on preserved work

### `W2-T3` — replay-aware discrete audio
**Decision (recorded 20 October 2026).** During the CONFIGURATION phase the interrupted
`W2-T3` work-in-progress is **not committed** and **not re-implemented**.

- The work **remains preserved** on legacy branch `codex/w2-physics-audio-20261019`,
  in the dirty worktree `enginedurability-5`
  (`M src/audio/engine-audio.ts`, `M tests/audio.test.ts`,
  `?? tests/audio-replay.test.ts`).
- Read-only patch copies live outside Git at
  `C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\`:
  - `W2-prev-replay-audio.patch` (12 616 B) — the tracked modifications to
    `src/audio/engine-audio.ts` **and** `tests/audio.test.ts`. Byte-identical to
    the older `W2-uncommitted.patch`.
  - `W2-prev-audio-replay-test.patch` (8 948 B) — the new untracked file
    `tests/audio-replay.test.ts`.
  - The raw copy of the new test file is also kept at
    `checkpoint/W2-untracked/tests/audio-replay.test.ts` (8 271 B).
- **After START**, `W2-T3` is resumed as a normal task by W2
  (`enginedurability-16`) using **restore-and-finish** on
  `codex/w2-physics-audio-v2-20261019` (currently at `8485d8b`, 0 commits ahead of
  `origin/main`). The legacy branch and dirty worktree are read-only inputs; the
  new work lands on the V2 branch.
- **`tests/audio.test.ts` is a W5-owned shared file.** W2 restores the W2-owned
  `src/audio/engine-audio.ts` change itself, but any modification to
  `tests/audio.test.ts` must be coordinated with W5 (see the ownership matrix in
  `docs/AI_TEAM.md`). The new file `tests/audio-replay.test.ts` is a new test file
  and follows the same W5 coordination rule.
- Restored code is **unverified work**: it still has to pass the full gate before
  any claim is made about it.

### `W3-U1` — narrow/short viewport CSS

**Decision (recorded 20 October 2026).** During the CONFIGURATION phase the
interrupted `W3-U1` work-in-progress is **not committed** and **not
re-implemented**.

- The work **remains preserved** on legacy branch `codex/w3-ui-20261019`, in the
  dirty worktree `enginedurability-6`:
  - `src/compact-cockpit.css` — **+331 / −1** (332 changed lines)
  - `src/laboratory.css` — **+10 / −8** (18 changed lines)
  - Total for the pair: **+341 / −9**
- A read-only patch copy lives outside Git at
  `C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\W3-uncommitted.patch`
  (18 878 B). It is a copy for inspection only; the dirty legacy worktree
  remains the authoritative source of the change.
- **After START**, `W3-U1` is resumed as a normal task by W3
  (`enginedurability-17`) using **restore-and-finish** on
  `codex/w3-ui-v2-20261019` (currently at `8485d8b`, 0 commits ahead of
  `origin/main`). The legacy branch and dirty worktree are read-only inputs; the
  new work lands on the V2 branch.
- **Browser acceptance rules for this task:**
  - Browser acceptance runs **only on a frozen change** — the working tree must
    be committed and clean before a capture, otherwise the result is invalid.
  - **One browser test at a time.** Do not run a browser/WebGL acceptance
    concurrently with the full sequential test suite or with another browser
    capture; contention produces false timeouts and misleading screenshots.
- **`scripts/compact-cockpit-smoke.mjs` is W5-owned.** The viewport additions
  needed for this task (667×375, 640×360, 720×400 entries and their
  assertions) go into that script, which is W5's surface under the ownership
  matrix in `docs/AI_TEAM.md`. W3 coordinates with W5 rather than editing
  `scripts/**` directly.
- Restored CSS is **unverified work**: it still has to pass the full gate and a
  real browser check before any claim is made about it.

### `W1-T2` — S85 valve-train proportions

**Decision (recorded 20 October 2026).** During the CONFIGURATION phase the
interrupted `W1-T2` work-in-progress is **not committed** and **not
re-implemented**.

- The predecessor was **interrupted before the change was applied**. The legacy
  branch `codex/w1-s85-visual-20261019` therefore contains **no tracked
  modifications** — the only artifact is the untracked
  `scripts/s85-valvetrain-smoke.mjs` in the dirty worktree `enginedurability-4`
  (copied read-only to `checkpoint/W1-untracked/scripts/s85-valvetrain-smoke.mjs`,
  8 991 B). The tracked-file patch `checkpoint/W1-uncommitted.patch` is
  **0 bytes**, precisely because nothing was applied.
- **After START**, `W1-T2` is a **fresh implementation task** for W1
  (`enginedurability-15`) on `codex/w1-s85-visual-v2-20261019` (currently at
  `8485d8b`, 0 commits ahead of `origin/main`). There is no partial
  implementation to restore — the preserved smoke script is a starting input
  for the new work, not WIP to finish.
- **Any new smoke script must go through W5 review.** The existing
  `scripts/s85-valvetrain-smoke.mjs` sits in the W5-owned `scripts/**` tree;
  editing or extending it requires W5 coordination under the ownership matrix in
  `docs/AI_TEAM.md`.
- Dependency unchanged: `W1-T1` may change the head height first, so W4/W5
  verification ordering still applies.

## Preserved-branch index

| Branch                                  | Preserved content                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `codex/w4-integration-tooling-20261019` | `55bf4d2` CI/Node pin, `849625f` autonomy docs                                                   |
| `codex/w6-devops-reliability-20261019` | `5171978` `ops/**`; plus uncommitted `ops/README.md`, `ops/install-tasks.ps1`, `ops/daily-report.ps1`, `ops/deploy.ps1`, `ops/lib-deploy.ps1`, `ops/rollback.ps1` |
| `codex/w1-s85-visual-20261019`         | untracked `scripts/s85-valvetrain-smoke.mjs` only — no tracked modifications; preserved under the `W1-T2` decision above; `checkpoint/W1-uncommitted.patch` is 0 bytes |
| `codex/w2-physics-audio-20261019`      | modified `src/audio/engine-audio.ts`, `tests/audio.test.ts`; new `tests/audio-replay.test.ts` — preserved under the `W2-T3` decision above; read-only patches `checkpoint/W2-prev-replay-audio.patch`, `checkpoint/W2-prev-audio-replay-test.patch` |
| `codex/w3-ui-20261019`                 | modified `src/compact-cockpit.css` (+331/−1), `src/laboratory.css` (+10/−8) — preserved under the `W3-U1` decision above; read-only patch `checkpoint/W3-uncommitted.patch` |

Checkpoint backups: `C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\`.

## Blockers

| ID                 | Severity | Impact                                                                                                  | Manual step                                                                 |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GH-AUTH`          | blocker  | No push, no PR, no merge; hosted CI never ran                                                            | `gh auth login --hostname github.com --git-protocol https --web`            |
| `GLM-UNAVAILABLE`  | degraded | W5/W6 run on verified free alternatives instead of the requested GLM-5.3 Flash Free                     | none; re-check the OpenCode registry later                                 |
| `ADMIN-ATSTARTUP`  | degraded | Watchdog covers a 5-minute interval plus logon, not boot-time                                           | administrator task/service for `AtStartup`                                  |
| `REBOOT-UNTESTED`  | degraded | Full reboot recovery is not verified                                                                    | manual reboot test by the owner                                             |
| `CI-NOT-RUN`       | degraded | The hosted CI workflow exists only as an unpushed local commit                                          | push after `gh auth`                                                        |

## GitHub authentication blocker

`gh` 2.102.0 is installed (`winget`, user scope) and on PATH, but:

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

These are local AO artifacts, not repository files. The legacy sessions that wrote
them are inert, but their findings remain valid. Reproduce evidence from the
current code/state before relying on it for a later branch.
