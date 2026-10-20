# Autonomous backlog

Checkpoint: **19 October 2026** (V2 rebuild). Baseline:
`8485d8b8192c342b292d402032e9eb0897fb7db6` (PR29 merged).

This backlog is derived from the W1–W4 read-only audits, the W5 `8485d8b` gate,
the W6 DevOps report, `docs/KNOWN_ISSUES.md`, and the legacy-session checkpoint
backups. It adds no new gameplay systems.

## Dispatch gate

**The owner has issued START.** `dispatchEnabled` is now `true` in
`C:\Users\super\.engine-failure-lab\state\supervisor.json`, so `READY` tasks are
dispatchable. The supervisor automation dispatches them subject to the
concurrency limits in `docs/AUTONOMOUS_OPERATIONS.md` (2 heavy AI tasks, 1 full
test suite, 1 browser run, 1 Codex session).

Tasks previously labelled `READY_AFTER_START` are now **`READY`** — they are
eligible. Priorities and dependencies are unchanged.

See `docs/AUTONOMOUS_OPERATIONS.md` §3 for the START/STOP procedure.

> **This file is now in `main`** (PR #31 merged as `a4d0510` on 2026-10-20). The
> newest documentation delta is still branch-only; until it is merged, read it
> read-only with
> `git show codex/w4-integration-tooling-v2-20261019:docs/AUTONOMOUS_BACKLOG.md`.
> See `docs/AUTONOMOUS_STATE.md` → "Where the canonical project memory lives".

## Rules

- Status is one of `READY`, `ACTIVE`, `AWAITING_INDEPENDENT_GATE`,
  `PRESERVED_WIP`, `PRESERVED_WIP_DECIDED`, `BLOCKED`, `DONE`.
  (`READY_AFTER_START` is retired: the owner has issued START.)
- `READY` means the task is bounded, owned, and its dependencies are satisfied; it
  does not mean a worker has started it.
- `ACTIVE` means a session is currently working it.
- `AWAITING_INDEPENDENT_GATE` means the implementer has finished and the change
  is committed on its own branch, but it has **not** been independently verified
  by W5 and **not** published. A worker's own green run is not the gate.
- `PRESERVED_WIP` means unfinished work is preserved on a legacy branch or as a
  checkpoint backup, and must be recovered by the named owner before or while the
  task is redone.
- `PRESERVED_WIP_DECIDED` means the preserved work is **not** committed and **not**
  re-implemented in the current phase, and the resume approach has been recorded
  (see "Recorded decisions on preserved work"). It is the terminal state of a
  preservation decision, not an open implementation.
- `BLOCKED` must name the decision, external action, or upstream task that blocks it.
- `DONE` means the bounded deliverable exists and has the stated evidence; it does
  not mean the whole project is accepted.
- Retry count is per failure category, capped at 3. A fourth attempt requires the
  coordinator/owner; see `docs/AUTONOMOUS_OPERATIONS.md`.
- Allowed paths are exclusive. A worker that needs another owner's file requests
  the change; it does not edit across the boundary.
- No task authorizes merge, force-push, or `main` edits. Push and PR creation are
  allowed — see the publish policy below.

## Publish policy

- **Feature branches and PRs may be pushed.** A new remote branch is created
  non-destructively; an existing remote branch is never force-pushed.
- **Pre-push base rule.** A branch must **contain `origin/main`** before it is
  pushed — otherwise its diff against `main` makes every file that landed on
  `main` since the fork look like a deletion, and that diff would be reviewed
  and merged as one. Check with
  `git merge-base --is-ancestor origin/main HEAD` (exit 0 = contained).
  Authoritative text: `docs/AUTONOMOUS_OPERATIONS.md` §10.6.
- **Merging requires all three of:**
  1. green **hosted CI** on the PR head (`.github/workflows/ci.yml`),
  2. a green **local gate** reported by the responsible worker (see
     `docs/QUALITY_GATES.md`), and
  3. **preapproved scope** — an explicit coordinator/user authorization for that
     specific merge.
- **Merge-gate refinement.** For a branch that touches **no application code** —
  only `ops/**`, `docs/**` or CI YAML — **a green hosted CI run on that exact SHA
  satisfies the independent-gate requirement**. W5's explicit verdict stays
  mandatory for any branch that touches `src/**` or `tests/**`. Authoritative
  text: `docs/AUTONOMOUS_OPERATIONS.md` §10.6.
- **The CI-only exception substitutes only the independent gate. It never removes
  the diff-scope condition.** A diff that touches **deployment, tunnel, scheduling
  or credential handling** — `ops\deploy.ps1`, `ops\rollback.ps1`,
  `ops\lib-deploy.ps1`, `ops\install-tasks.ps1` — needs **green hosted CI PLUS an
  explicit deployment review PLUS a credential/dependency scan**: W5 verifies the
  deploy and rollback semantics and performs a rollback rehearsal, and the
  credential/dependency scan is run over the diff. A green CI run alone is never
  sufficient for that class of diff. Authoritative text:
  `docs/AUTONOMOUS_OPERATIONS.md` §10.6.
- A green local gate alone does not authorize a merge, and neither does a green
  hosted run alone. Browser/WebGL gates stay local and are not part of hosted CI.
- No merge is performed by the worker that opened the PR.

## Priority ladder

| P  | Meaning                                                                 |
| -- | ----------------------------------------------------------------------- |
| P0 | Blocker for any further work (auth, gates, hosting, CI visibility)      |
| P1 | Highest-severity product defects from the audits                         |
| P2 | Bounded quality/completeness items                                       |
| P3 | Polish, coverage and contract-hardening items                            |
| P4 | Deferred; only with measured evidence of a real problem                 |

## First dispatch wave

The owner issued **START** on 2026-10-20. The supervisor has dispatched the first
two tasks; both have since been implemented and are awaiting the independent
W5 gate:

| Order | Task    | Owner            | State  | What was dispatched |
| ----- | ------- | ---------------- | ------ | ------------------- |
| 1     | `W2-T1` | W2 (`enginedurability-16`) | `AWAITING_INDEPENDENT_GATE` | Thermal physical ceiling — the highest-severity model defect from the W2 audit, independent of the visual work, and it blocks credible overheat diagnostics. Implemented as `7d0184c` on `codex/w2-physics-audio-v2-20261019`; not yet published |
| 2     | `W3-U1` | W3 (`enginedurability-17`) | `AWAITING_INDEPENDENT_GATE` | Narrow/short viewport CSS — **restore-and-finish** from `checkpoint/W3-uncommitted.patch` onto `codex/w3-ui-v2-20261019`; disjoint from W1/W2 files |

**Sequencing constraints for the rest of the wave:**

- `W2-T2` is **unblocked**: the `W4-TUNE-001` decision is recorded
  (`docs/DECISIONS.md` → "W4-TUNE-001 — engine-tune decision and policy"), and it
  fixes the engine-aware policy P1–P4 that the resolver implements. `W2-T2` may
  start on that decision without further owner approval.
- `W4-2` has its **bound decision** (2026-10-20): the engine spec's `oilCapacity`
  and `redline` are the single source of truth, and a value outside the engine's
  range is normalised rather than rejected. W3 holds the two UI lines, W2 the
  simulation clamp, and W5 the test file over the fixture table in
  `docs/DECISIONS.md` → "SaveData v1 — the oil and limiter bounds". The three parts
  must ship together: the input change alone would silently reduce an existing
  save's fill with no documented contract behind it.
- `W1-T1` is dispatchable, but still needs W4 zone-contract confirmation and the
  W5 screenshot gate before its result counts.
- `W2-T6` must land on **its own branch** so it does not contaminate the
  unpublished `W2-T1` branch `codex/w2-physics-audio-v2-20261019`.
- Concurrency still applies: at most 2 heavy AI tasks, 1 full test suite, 1
  browser/WebGL acceptance run at a time. With `W2-T1` and `W3-U1` both awaiting
  the W5 gate, the heavy-AI slots are free, but the **W5 gate window and the
  browser/WebGL slot are busy** — check before starting a heavy job.
- Host RAM is under pressure. Check `state\health.json` → `checks.memory` before
  starting heavy work and defer below roughly 1500 MB free.

## Backlog

| ID               | P  | Owner            | Status             | Scope / acceptance                                                                                                                                                        | Allowed paths                                                                                                       | Depends on                                              | Retry | Last outcome                                                                 |
| ---------------- | -- | ---------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ----- | --------------------------------------------------------------------------- |
| `GH-AUTH`        | P0 | W6/user          | DONE               | `gh auth status` succeeds without storing a token in the repo; authenticated push/PR path available                                                                        | no repo paths; user credential store only                                                                           | —                                                       | 0/3   | **Cleared.** Authenticated as `Roland525`; token held in the Windows keyring; scopes `gist, read:org, repo, workflow`. The token is never printed, copied, or committed |
| `W4-CI-001`      | P0 | W4               | DONE               | Node 24 pin and hosted CI for `npm ci`, typecheck, tests, harness, build; browser gates excluded; local `npm ci`, typecheck, build, harness pass         | `.github/workflows/ci.yml`, `.nvmrc`, `package.json`                                                                | —                                                       | 0/3   | Local commit `55bf4d2`. Hosted CI **VERIFIED**: run `39330302029` green (671/671 in 77/77 files) on PR #31, and run `39331069499` green on `main` after the merge. **Merged into `main` as `a4d0510`** (owner merge, 2026-10-20). The workflow now runs the documented gate command `npm test -- --no-file-parallelism --testTimeout=30000` |
| `W4-DOC-001`     | P0 | W4               | DONE               | Publish team roster, backlog, state, decisions, gates, deployment and operations docs plus state schema example                                                            | `docs/AI_TEAM.md`, `docs/AUTONOMOUS_*.md`, `docs/DECISIONS.md`, `docs/QUALITY_GATES.md`, `docs/DEPLOYMENT.md`, `docs/autonomy/**` | —                                                       | 0/3   | Commit `849625f`; superseded in part by the V2 memory update on the same branch |
| `W5-GATE-8485`   | P0 | W5               | DONE               | Independent full gate on frozen `8485d8b` plus URL and coil-cover smoke                                                                                                     | `tests/**`, `scripts/**` (read-only execution), AO artifact                                                         | —                                                       | 0/3   | `671/671` in 77 files; typecheck/harness/build pass; HTTP 200 local/public — **VERIFIED** at `8485d8b` only |
| `W6-HOST-001`    | P0 | W6               | DONE               | Restore existing public host, implement/register AI-free watchdog and health check, document ops                                                                            | `ops/**`                                                                                                            | —                                                       | 0/3   | Local commit `5171978`; public HTTP 200; tasks `LastTaskResult=0`; not pushed |
| `W6-DEPLOY-AUTO` | P2 | W6               | BLOCKED            | End-to-end build promotion/rollback automation with verification and no public-port expansion                                                                               | `ops/**`, deployment runbook                                                                                        | approved design; publication authorization               | 0/3   | Not implemented; `ops/deploy.ps1` and `ops/rollback.ps1` exist as W6 tooling but are not wired to a verified end-to-end promotion |
| `CI-NOT-RUN`     | P0 | W4/coordinator   | DONE               | The hosted CI workflow actually runs on GitHub on a pushed branch                                                                                                            | `.github/workflows/**`                                                                                              | —                                                       | 0/3   | **Done.** PR #31 triggered the first hosted runs: run `39329041587` red (4 heavy geometry tests hit Vitest's 5000 ms default under parallel execution), run `39330302029` **green** — 671/671 tests in 77/77 files, harness 7/7, build pass — and run `39331069499` **green on `main`** after the merge |
| `W1-T1`          | P1 | W1               | READY               | S85 head and cam cover read as one continuous casting; no open slot over valve gear; no new intersections; append-only zones                              | `src/graphics/s85-reference-shapes.ts`, `src/graphics/s85-engine-model.ts`, `src/graphics/s85-upper-covers.ts`, `src/graphics/engine-dressing.ts` (only if required) | W4 zone contract confirmation; W5 screenshots/gate      | 0/3   | Formerly `BLOCKED_BY_PR29_DECISION`; that blocker is **resolved** — PR29 merged at `8485d8b` on 2026-10-19. Still depends on W4 zone-contract confirmation and the W5 screenshot gate |
| `W2-T1`          | P1 | W2               | AWAITING_INDEPENDENT_GATE | Add physical temperature ceilings/boil-off/expansion so dry coolant does not integrate to four-digit °C; preserve failure thresholds and existing lower-bound tests   | `src/simulation/thermal-management.ts`, `src/simulation/engine.ts`, `src/simulation/failure-pattern.ts`                   | W4 for optional spec/state fields; W5 tests             | 0/3   | **Implemented** as `7d0184c` on `codex/w2-physics-audio-v2-20261019` ("feat(simulation): bound the thermal channels with physical ceilings"). **Not yet published** — awaiting the independent W5 gate. No new contract field was needed: the limits are constants of the thermal model, the save format and the replay snapshots are unchanged. Evidence: `artifacts/enginedurability-16/w2-t1-thermal-ceiling-report.md` |
| `W2-T2`          | P1 | W2               | READY               | Engine-aware tune/experiment resolver: limiter never above redline, no turbo parts on S85/Audi, oil/boost consistent with each engine                               | `src/data/tuning.ts`, `src/game/experiments.ts`                                                                     | W4-TUNE-001 decision; W4 `lab.ts` consumer; W3 labels   | 0/3   | Not started; W2 audit T2. **Unblocked by the recorded `W4-TUNE-001` decision** (2026-10-20) — the policy P1–P4 is fixed, so W2 may start without further owner approval. Scope narrowed by that decision: the engine-tune path is being deleted, so the **live** half is the **experiment** patches in `src/game/experiments.ts` (`trackBuild` sets limiter 8200 and a race turbo, and only `boost`/`turboOilLeak` are neutralised for non-turbo engines) plus the resolver itself; the four I4 presets do not need per-engine variants. W4 owns the apply-point clamp in `src/game/lab.ts`; the SaveData v1 `limiter` bound must not change in this cycle |
| `W3-U1`          | P1 | W3               | ACTIVE               | Engine view remains usable at 667×375, 640×360, 720×400; tools do not cover the cluster; warning/failure card stay reachable                                           | `src/compact-cockpit.css`, `src/laboratory.css`                                                                     | W5 viewport assertions                                  | 0/3   | **Dispatched — restore-and-finish.** WIP preserved on `codex/w3-ui-20261019` (dirty worktree `enginedurability-6`; `src/compact-cockpit.css` +331/−1, `src/laboratory.css` +10/−8). Read-only patch: `checkpoint/W3-uncommitted.patch` (18 878 B). Resumed by `enginedurability-17` using **restore-and-finish** on `codex/w3-ui-v2-20261019`, with browser acceptance **only on a frozen change** and **one browser test at a time**; viewport additions to `scripts/compact-cockpit-smoke.mjs` are **W5-owned** |
| `W3-U2`          | P1 | W3               | READY               | Restoring the setup panel's limiter switch must keep the engine's own limiter instead of writing a hardcoded 7000 (S85 must return to 8250)                                  | `src/ui/lab-ui.ts`, `src/ui/diagnosis.ts`, `src/ui/layout.ts`, `src/ui/aux-instruments.ts`                               | W4 for the engine-spec source; W2 label wording         | 0/3   | Not started; W3 audit U2 |
| `W3-U3`          | P2 | W3               | DELIVERED          | Drawer dialog semantics, focus trap and restore, live regions, the announced failure card                                                                                   | `src/ui/layout.ts`, `src/ui/lab-ui.ts`                                                                               | W5 accessibility/browser check                          | 0/3   | Delivered by W3 on `codex/w3-u3-a11y-dialog-v2-20261020` (`ab84eeb`) |
| `W3-U4`          | P2 | W3               | DELIVERED          | Speedometer over the drivetrain top speed; boost display policy for unbounded save values and non-turbo engines                                                             | `src/ui/cockpit-layout.ts`, `src/ui/lab-ui.ts`, `src/ui/instruments.ts`, `src/ui/aux-instruments.ts`                       | W4 only if a new spec field is chosen (avoid)           | 0/3   | Delivered by W3 on `codex/w3-u4-speedometer-boost-v2-20261020` (`0d98aec`) |
| `W3-U5`          | P2 | W3               | SUPERSEDED_BY_W3-U9 | The first version of the experiment button label - superseded by `W3-U9`, so only one of the two may be gated                                                              | `src/ui/lab-ui.ts`                                                                                                   | —                                                       | 0/3   | `codex/w3-u5-experiment-boost-labels-v2-20261020` (`8a3ec4e`) - superseded |
| `W3-U9`          | P1 | W3 + W4          | DELIVERED          | The experiment hint and the toast read the same resolved value as the button label, so no surface promises a boost the engine cannot deliver                                | `src/ui/experiment-labels.ts` (W3), `src/game/lab.ts` (W4)                                                        | W5 for the regression test; W3 for the helper           | 0/3   | W3's helper `cac5d8b`; W4's lab.ts side `c448118` on `codex/w4-u9-hint-toast-20261020` |
| `W4-2`           | P1 | W4               | ACTIVE              | Save v1 compatibility fixtures: legacy I4, S85/Audi optional fields, invalid bounds, transactional import, unknown-key policy; engine-aware defaults/bounds                 | `src/persistence/save.ts`, `src/ui/lab-ui.ts` (W3 edit), new test file via W5                                         | W3 for UI max; W5 for test file                         | 0/3   | **Bound decision made 2026-10-20** — recorded in `docs/DECISIONS.md` → "SaveData v1 — the oil and limiter bounds". **The rule: SaveData v1 stays permissive, and no read path may silently rewrite a persisted value.** The **v1 range is the compatibility contract** — what `validateSave` accepts: oil 0..8 (I4) and 0..12 (S85, Audi), limiter 0..12000 with the 3 000 lower bound — and it never narrows, because `loadSave` answers a rejected file with a fresh save and the player's points, completed challenges and unlocked parts would be lost over one out-of-range number. The **spec capacity is the physical truth** — 4.5 / 9.3 / 8.1 L, and the engine's `redline` — enforced where the value is *used*: the simulation, and the apply point for P1. The **UI domain limit is an input limit**: the oil control's maximum is the capacity, it bounds what may be *entered*, and it must not mutate a stored value; an I4's 8 L stays 8 L and an S85's 12 L stays 12 L in the file. W4's half is on `codex/w4-save-v1-bounds-20261020`: the accepted range is unchanged and the stored value is preserved. The earlier design, which normalised the stored value on read, was rejected — it rewrites a persisted value on a read path — and is recorded in the decision note rather than removed. **The UI maximum may only be lowered together with this decision and the v1 compatibility fixtures, so the two land in the same release and never a rewritten save.** Outstanding: **W3**'s two UI lines, **W2**'s oil inventory ceiling in `src/simulation/engine.ts` (the constructor *and* the `configure` clamp), and **W5**'s test file over the fixture table in the decision note — that table is now written out case by case in the note, so the fixtures live in the repository and not only in a message, and it now also carries the **limiter-bound migration note** the W4-TUNE-001 decision requires: the SaveData v1 `limiter` bound is not changed, a file that carries a limiter above the engine's redline is accepted and keeps its stored value, and the clamping happens at the apply point. **W4's apply point is fixed** — the manual setup path in `src/game/lab.ts` now goes through `resolveTunePatch` like the tune and experiment paths, so the policy is enforced at the single apply point, and the file keeps the value the user set while the engine runs the resolved one (`codex/w4-setup-applypoint-20261020`, tip `33520c2`). Outstanding: **W3**'s UI bounds (the oil max from the capacity and the limiter max from the redline, in the same release as this decision and the fixtures), **W2**'s oil inventory ceiling in `src/simulation/engine.ts` (the constructor *and* the `configure` clamp), and **W5**'s test file. Not started on the remaining fixture scope (legacy I4 optional fields, transactional import, unknown-key policy) |
| `W1-T2`          | P2 | W1               | PRESERVED_WIP_DECIDED | S85 valve lift/seat plane proportionate; closed face near chamber roof; full lift inside bore; stuck-valve pose consistent                                               | `src/graphics/s85-engine-model.ts`, graphics tests via W5                                                           | `W1-T1` may change head height; W4/W5 verification      | 0/3   | **CONFIGURATION-phase decision recorded — see "Recorded decisions on preserved work" below.** The predecessor was **interrupted before the change was applied**, so only the untracked `scripts/s85-valvetrain-smoke.mjs` exists on legacy branch `codex/w1-s85-visual-20261019` (the tracked-file patch `checkpoint/W1-uncommitted.patch` is **0 bytes** — there were no tracked modifications). After START this is a **fresh implementation task** for `enginedurability-15` on `codex/w1-s85-visual-v2-20261019`, and any new smoke script must go through **W5 review** |
| `W2-T3`          | P2 | W2               | PRESERVED_WIP_DECIDED | Discrete failure/impact/afterfire audio events survive replay rewind and fire once; pause/zero-volume/stale frames stay silent                                                  | `src/audio/engine-audio.ts`, audio tests via W5                                                                      | W5 replay-audio test                                    | 0/3   | **CONFIGURATION-phase decision recorded — see "Recorded decisions on preserved work" below.** Work is **not** committed and **not** re-implemented during CONFIGURATION; it stays preserved on legacy branch `codex/w2-physics-audio-20261019` (dirty worktree `enginedurability-5`). Read-only patches: `checkpoint/W2-prev-replay-audio.patch` (12 616 B) and `checkpoint/W2-prev-audio-replay-test.patch` (8 948 B). After START it is resumed as a normal task by `enginedurability-16` using restore-and-finish on `codex/w2-physics-audio-v2-20261019`, with `tests/audio.test.ts` treated as a **W5-owned shared file** |
| `W3-U3`          | P2 | W3               | DELIVERED          | Drawer dialog semantics/focus trap/restore; live regions for warning/status; failure card announced; tabs semantically wired                                                 | `src/ui/layout.ts`, `src/ui/lab-ui.ts`                                                                              | W5 accessibility/browser check                          | 0/3   | **Delivered** by W3 on `codex/w3-u3-a11y-dialog-v2-20261020` (tip `ab84eeb`), brought onto the merged main so the gated SHA is the one that merges; `src/ui/**` only, no `src/game/lab.ts` |
| `W3-U4`          | P2 | W3               | DELIVERED          | Speedometer covers drivetrain top speed; boost display policy handles unbounded save values and non-turbo engines                                                          | `src/ui/cockpit-layout.ts`, `src/ui/lab-ui.ts`, `src/ui/instruments.ts`, `src/ui/aux-instruments.ts`                      | W4 only if a new spec field is chosen (avoid)           | 0/3   | **Delivered** by W3 on `codex/w3-u4-speedometer-boost-v2-20261020` (tip `0d98aec`), brought onto the merged main; `src/ui/**` only |
| `W3-U5`          | P2 | W3               | SUPERSEDED_BY_W3-U9 | The experiment buttons must not advertise a boost the engine cannot deliver - the first implementation of that, inline in `src/ui/lab-ui.ts`                      | `src/ui/lab-ui.ts`                                                                                                   | —                                                       | 0/3   | **Superseded** by `W3-U9`. W3's branch `codex/w3-u5-experiment-boost-labels-v2-20261020` (`8a3ec4e`) carried a first version of the button label; only one of the two may be gated, and it is `W3-U9` |
| `W3-U9`          | P1 | W3 + W4          | DELIVERED          | The experiment hint and the toast must read the same resolved value as the button label: the policy neutralises the boost on an engine that cannot deliver it, so no surface may promise it | `src/ui/experiment-labels.ts` (W3), `src/game/lab.ts` (W4)                                                        | W5 for the regression test; W3 for the helper           | 0/3   | **W3 delivered** the helper on `codex/w3-u9-experiment-honesty-v2-20261020` (`cac5d8b`, base `69bcba5`): `experimentHint(id, engineId)`, `experimentLabel(id, engineId)` and `effectiveExperimentBoost(id, engineId)`, every value read from `resolveExperimentPatch(id, engineId).boost`, so the UI owns no policy constant. **W4 delivered** the `src/game/lab.ts` side on `codex/w4-u9-hint-toast-20261020` (`c448118`): the hint row and the toast take one `experimentHint(value, engineId)` result, so they cannot disagree. Measured: the hint and the toast are the same string for every engine and experiment; the I4 keeps its free boost, the S85 reads `нет наддува`, the Audi `наддув до 0.8 bar`. **Open on W3** — two hint texts are still not honest: `torqueAbuse` still says `штатные зубья 320 Н·м` while P5 moves the gearbox to 650 (S85) and 550 (Audi), and `oilTurbo` is neutralised entirely on the S85 and the Audi (`turboOilLeak` 0.9 → 0) so it does nothing there, while the label and the hint still promise a turbo oil leak with smoke and oil consumption |

| `W4-TUNE-001`    | P1 | W4               | DONE               | Decide whether to restore engine-tune buttons or delete the dead path; require engine-aware limiter/oil/boost/parts policy before exposure                                     | `src/game/lab.ts`, `src/data/tuning.ts` (W2), `src/ui/layout.ts` (W3), `src/ui/lab-ui.ts` (W3)                        | W2 resolver design; W3 labels; coordinator decision     | 0/3   | **Decided 2026-10-20.** The engine-tune buttons are **not restored** and the dead path is **deleted**. Policy P1–P4 recorded in `docs/DECISIONS.md` → "W4-TUNE-001 — engine-tune decision and policy": limiter ≤ `spec.redline`; no turbo parts on the S85/Audi; boost per induction (I4 free, S85 0, Audi ≤ 0.8 bar); oil fill ≤ `spec.oilCapacity` and grade ≥ the engine's rated grade. **Authorises** W2's resolver and engine-aware experiment patches, W4's apply-point clamp in `lab.ts`, W3's labels. **Unblocks `W2-T2`** — no further owner approval needed for it. Deletion itself is a sequenced cleanup (W4 `lab.ts` → W2 `tuning.ts` → W3 `lab-ui.ts` after `W3-U2` → W5 test), not part of this row |
| `W4-ZONE-001`    | P1 | W5 (contract W4) | READY               | Guard legacy `impactMesh` indices/names for I4/S85/Audi and append-only continuity across model rebuilds                                                                   | new `tests/impact-zone-compat.test.ts` only                                                                         | W1/W4 contract review                                   | 0/3   | Not started; W4 audit F1/W4-4 |
| `W2-T6`          | P1 | W2               | READY               | Cap the transmission bearing temperature at a documented shell limit and converge on it with `approach` — the same fix shape `W2-T1` used in `src/simulation/thermal-management.ts`. No four-digit °C on a dry-gearbox run. The existing failure thresholds must stay reachable. The save format and the replay snapshots must not change.                                                                                      | `src/simulation/transmission.ts` (plus `src/core/engine-readings.ts` only if a new reading field is strictly necessary — which would then need a W4 contract note) | `W2-T1` (the thermal-ceiling commit it mirrors). **Must land on its own branch** so it does not contaminate the unpublished `W2-T1` branch `codex/w2-physics-audio-v2-20261019` | 0/3   | **Ready and dispatchable.** Raised from the W2-T1 audit: `src/simulation/transmission.ts:76-79` still has the unbounded `localHeat / 0.06` bearing equilibrium, and a measured run with `gearboxOil: 0` and a slipping clutch reaches **1269.6 °C** (`gearboxTemp` 90 °C). Evidence: `artifacts/enginedurability-16/w2-t1-thermal-ceiling-report.md`, section 7. Added to the approved backlog by W4 on 2026-10-20 so it becomes dispatchable. **Reconciled 2026-10-20:** the live supervisor state had carried a stale `P2` / `BLOCKED` entry from before this row existed; MAIN unblocked it because the `W4-TUNE-001` decision is now recorded. The authoritative status is **`READY`, P1, owner W2** |
| `W4-DOC-003`     | P1 | W4               | DONE               | Record the `W4-TUNE-001` decision (restore or delete the engine-tune buttons + the engine-aware limiter/oil/boost/parts policy) and add the `W2-T6` transmission-bearing ceiling to the approved backlog                                                                                      | `docs/DECISIONS.md`, `docs/AUTONOMOUS_BACKLOG.md`, `docs/AUTONOMOUS_STATE.md`                                    | —                                                       | 0/3   | Done. Decision: the engine-tune buttons are **not** restored and the dead path is **deleted**; policy P1–P4 recorded in `docs/DECISIONS.md`. `W2-T6` added as a `READY` P1 row owned by W2. Published together with `W4-DOC-004` on branch `codex/w4-cto-policy-20261020`; the earlier standalone branch `codex/w4-docs-v3-20261020` is superseded as the publication vehicle |
| `W4-TUNE-002`   | P1 | W4               | SUPERSEDED_BY_W4-TUNE-003 | Route every patch application in `src/game/lab.ts` through the W2 engine-aware resolver                                                                                                                              | `src/game/lab.ts`                                                                                                    | W2-T1 `1935160` (the resolver)                                                                                      | 0/3   | **Applied and published as PR #39** (branch `codex/w4-tune-applypoint-v2-20261020`, head `2c3fc7b`; hosted CI green, W5 gate queued on that SHA) — the P1–P4 apply point: the engine tune calls `resolveTunePatch` and the experiment calls `resolveExperimentPatch`, and the old inline non-turbo `{ boost, turboOilLeak }` neutralisation is gone. **Superseded in content by `W4-TUNE-003`**, whose branch carries the complete P1–P5 apply point — the two changes touch the same lines of the same file, so they belong in one PR. PR #39 can be closed in favour of the `W4-TUNE-003` branch |
| `W4-TUNE-003`   | P1 | W4               | AWAITING_INDEPENDENT_GATE | Extend the engine-aware tune policy to the gearbox: a gearbox tune may never leave an engine **below** its rated gearbox or clutch, and a legitimate upgrade above the rating still applies. The rated values are I4 320/450 N·m, S85 650/750 N·m, Audi 550/650 N·m. The rendered "stock" button used to give 320/450 to every engine, which is a live reachable downgrade                                                                                                      | `src/data/tuning.ts` (resolver extension, **W2**), `src/game/lab.ts` (apply point, W4)                                   | the W2 P5 resolver extension (**done**, `ab8a165`); W3 label wording (requested 2026-10-20); W5's resolver test     | 0/3   | **W2 done** — `engineTunePolicy` now carries `ratedGearboxRating` / `ratedClutchRating` read from `engineSetup` (single source; the rated oil grade moved there too), and `resolveTunePatch` floors the two ratings with `Math.max`, guarded by `!== undefined`, keeping the resolver pure, key-preserving and idempotent. **W4 done** — the apply point in `src/game/lab.ts` routes both tune catalogues through `resolveTunePatch`, so the gearbox tune is resolved too. Verified for all three engines: stock → I4 320/450, S85 650/750, Audi 550/650; race → 750/850 everywhere (the upgrade still applies); `torqueAbuse` → the 320 Nm gearbox lifted to the engine's rating. `npm run typecheck` exit 0, `npm run harness` 7/7. **W3 done** — the button labels and the confirmation toast are both read from the resolved patch, so the stated rating is the installed one: W3's commit `c23db4b` (merged into this branch) computes the label in the UI from `resolveTunePatch`, the same function the apply point uses, and W4's follow-up commit routes the toast through that same helper. **Open on others** — W5 owns the resolver regression test, which does not exist yet. **Wording note:** the live task description says "clamp ... to the engine rated values", but the authoritative W2-P5 task file says the tune must resolve "not below" the rating "while a legitimate upgrade above the rating still applies" — the floor, which is also what the recorded rule P5 says. The implementation follows the task file. **Branch:** `codex/w4-tune003-gearbox-routing-20261020` — **the single publication vehicle** for W2-T2 and W4-TUNE-003 (from `origin/main` `1700181`, with W2's `1935160` and `ab8a165` merged in by merge, the P1–P5 apply point, W3's labels and the confirmation fix). It supersedes PR #38 and PR #39 in content — both touch the same lines of `src/game/lab.ts` — so the supervisor closes them and publishes this branch as one PR, and W5 runs exactly one gate on its tip |
| `W4-DOC-004`     | P2 | W4               | DONE               | Document the CTO policy: the CTO role of Codex (`gpt-6.1-sol` High, on demand, never a permanent worker), the 4-per-rolling-24 h budget with the 3 + 1 split, objective stall detection with the 4-hour trigger, the strategic-audit limit of once per 24 h, the emergency recovery ladder, the safety and continuity scope, the morning-report sections, and the merge-gate refinement for ops/docs-only branches | `docs/AI_TEAM.md`, `docs/AUTONOMOUS_OPERATIONS.md`, `docs/AUTONOMOUS_STATE.md`, `docs/DECISIONS.md`, `docs/AUTONOMOUS_BACKLOG.md` | —                                                       | 0/3   | Done. Procedure in `docs/AUTONOMOUS_OPERATIONS.md` §10; the dated decision is in `docs/DECISIONS.md`; the live counter and the stall settings are in `docs/AUTONOMOUS_STATE.md`. The live `supervisor.json` already carries `budgetPerRolling24h: 4`, `strategyBudget: 3`, `emergencyReserve: 1` and the preserved invocation history — **but** its `escalationGate` string still says "2 invocations per rolling 24h" and `escalationPolicy` still repeats the old criteria; those live strings are supervisor/W6-owned |
| `W4-ASSET-001`   | P2 | W4/W1            | READY               | Use `import.meta.env.BASE_URL` for `/assets/**` textures/HDR/spec label and favicon; verify subfolder build                                                                  | graphics loader modules, `index.html`                                                                                | W1 for asset loading; build/subfolder check             | 0/3   | Not started; W4 audit F5/W4-7 |
| `W5-BROWSER-001` | P2 | W5               | READY               | Document canonical browser scripts/environment; label or retire legacy `npm run smoke`; add short-landscape assertions                                                          | `scripts/**`; report in AO artifact                                                                                 | `W3-U1` for viewport list                               | 0/3   | Not started; W4 F8/F15, W3 U14 |
| `W5-VIEWPORT-001` | P1 | W5               | ACTIVE               | Add the short-landscape viewport entries and assertions to the W5-owned cockpit smoke script: 667×375, 640×360 and 720×400, asserting that the engine view keeps a usable height (≥ 40 % of the viewport) and that no toolbar overlaps the instrument cluster                                  | `scripts/compact-cockpit-smoke.mjs` (W5-owned); report in the AO artifact                                          | `W3-U1` for the viewport list                           | 0/3   | **Active — dispatched.** The script surface is W5's, so the viewport additions that `W3-U1` needs are done here rather than on W3's branch. Browser acceptance runs **only on a frozen change**, **one browser test at a time** |
| `W4-DOC-002`     | P3 | W4               | READY               | Engine-addition checklist: all union/validation/factory/UI/test touch points for a new `EngineId`                                                                           | `docs/AI_TEAM.md` or a W4 note                                                                                       | —                                                       | 0/3   | Not started; W4 audit F13/W4-11 |
| `W1-T3`          | P3 | W1               | READY              | Oil jets/spray follow bank axis instead of world Y; state whether spray uses world-Y or velocity alignment                                                                  | `src/graphics/s85-oil-system.ts`                                                                                    | W3's view decision — **resolved** by `4c3eb06`; W1's own decision in `artifacts/enginedurability-15/w1-t3-decision.md` | 0/3   | **Unblocked 2026-10-20.** W3 delivered the `Fluids`/`Stress` view entries as `4c3eb06` on `codex/w3-view-entry-fluids-stress-v2-20261020` (one line in `src/ui/layout.ts` adding `data-view=Fluids`/`Stress` inside `#diagnostics-content`; typecheck/build 0, 78/78, markup harness 11/11), so the view dependency is closed. W1 has been dispatched; its decision is recorded in `artifacts/enginedurability-15/w1-t3-decision.md` — jets along the bank axis via `dummy.rotation.x = s85BankAngle(cylinder)`, spray along the droplet's instantaneous velocity with a `+Y` fallback at the apex, the shared dummy rotation reset explicitly in both loops, scope `src/graphics/s85-oil-system.ts` only. W1 audit F3/T3 |
| `W1-T4`          | P3 | W1               | READY               | One writer for clutch friction disc; assert no flywheel/pressure-plate intersection across clutch 0…1                                                                      | `src/graphics/gearbox.ts`, `src/graphics/s85-rear-assembly.ts`, one test via W5                                      | W5 test                                                 | 0/3   | Not started; W1 audit F4/T4 |
| `W2-T4`          | P3 | W2               | READY               | One source for firing order and impact material classification; remove dead `coolantFlow` assignment; audio/damage agree on `alternator`                                        | `src/audio/engine-audio.ts`, `src/simulation/engine.ts`, `src/simulation/impacts.ts`, W4 `engines.ts` decision           | W4 firing-order/material contract                       | 0/3   | Not started; W2 audit F7/F8/T4 |
| `W2-T5`          | P3 | W2               | READY               | Engine-aware integrity list includes Audi supercharger belt; add S85 limiter/dry-coolant/restart and replay-audio coverage                                                    | `src/core/engine-readings.ts`, tests via W5, harness via W4                                                         | W3 labels; W4 harness; W5 tests                         | 0/3   | Not started; W2 audit F10/F11/T5 |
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
| `codex/w6-devops-v3-20261020` | **The authoritative ops branch** — W6 replacement session `enginedurability-37`. Any ops, deployment, tunnel, scheduling or credential-handling work is reviewed and published from here. |
| `codex/w6-devops-v2-20261019` | **Legacy — preserved and unpublished.** It holds `5171978` (`ops/**`) but is superseded by `codex/w6-devops-v3-20261020` as the authoritative ops branch. Do not publish from it. |
| `codex/w1-s85-visual-20261019`         | untracked `scripts/s85-valvetrain-smoke.mjs` only — no tracked modifications; preserved under the `W1-T2` decision above; `checkpoint/W1-uncommitted.patch` is 0 bytes |
| `codex/w2-physics-audio-20261019`      | modified `src/audio/engine-audio.ts`, `tests/audio.test.ts`; new `tests/audio-replay.test.ts` — preserved under the `W2-T3` decision above; read-only patches `checkpoint/W2-prev-replay-audio.patch`, `checkpoint/W2-prev-audio-replay-test.patch` |
| `codex/w3-ui-20261019`                 | modified `src/compact-cockpit.css` (+331/−1), `src/laboratory.css` (+10/−8) — preserved under the `W3-U1` decision above; read-only patch `checkpoint/W3-uncommitted.patch` |

Checkpoint backups: `C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\`.

## Blockers

| ID                 | Severity | Impact                                                                                                  | Manual step                                                                 |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GH-AUTH`          | **cleared** | None — push, PR and hosted CI are now possible                                                 | none; already done by the owner                                                |
| `GLM-UNAVAILABLE`  | degraded | W5/W6 run on verified free alternatives instead of the requested GLM-5.3 Flash Free                     | none; re-check the OpenCode registry later                                 |
| `ADMIN-ATSTARTUP`  | degraded | Watchdog covers a 5-minute interval plus logon, not boot-time                                           | administrator task/service for `AtStartup`                                  |
| `REBOOT-UNTESTED`  | degraded | Full reboot recovery is not verified                                                                    | manual reboot test by the owner                                             |
| `CI-NOT-RUN`       | degraded | The hosted CI workflow has never executed on GitHub                                                    | W4 pushes the branch and opens a PR to trigger the first hosted run          |
| `MEM-PRESSURE`     | degraded | Host RAM 80–93 % used by the active AO sessions (~2.7 GB RSS); heavy work can fail or time out | keep heavy concurrency at 2; check `state\health.json` → `checks.memory` before heavy work; defer below ~1500 MB free |
| `AO-AUTOMATION-DISABLED` | resolved | The native AO supervisor automation is disabled; its run only stays alive while its session lives | none — the fallback driver `ops\supervisor-tick.ps1` + the `EngineLab-SupervisorTick` task (every 15 min, `LastTaskResult=0`) drives the cycle |

## GitHub authentication — cleared

`gh` 2.102.0 is installed (`winget`, user scope). The owner completed an
interactive login; the credential now lives in the Windows keyring:

```text
gh auth status -> exit 0
  Logged in to github.com account Roland525 (keyring)
  Token scopes: 'gist', 'read:org', 'repo', 'workflow'
```

The `repo` and `workflow` scopes are what a push of a branch containing
`.github/workflows/**` and the creation of a PR require. The token itself is
never printed, copied, pasted into a task, report, doc, workflow, or commit, and
it is not stored in the repository.

If the credential is ever lost or invalidated, the owner re-authenticates with:

```powershell
gh auth login --hostname github.com --git-protocol https --web
# or, with an existing PAT:
gh auth login --hostname github.com --with-token
```

Authentication being available does not authorize a merge on its own — see the
publish policy above.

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
