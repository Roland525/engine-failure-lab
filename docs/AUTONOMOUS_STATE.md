# Autonomous state checkpoint

Checkpoint: **19 October 2026**. This is a periodic, human-readable checkpoint, not
the live scheduler state. The live state belongs at:

```text
C:\Users\super\.engine-failure-lab\state\supervisor.json
```

At this checkpoint `supervisor.json` **did not exist**; the state directory contained
only W6's `health.json` and `watchdog.json`. The schema is defined in
`docs/autonomy/state.example.json`; the supervisor/20-minute loop is **NOT
IMPLEMENTED** yet. Do not treat this document as a live task queue.

## Git state

| Item                           | Value                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Repository                     | `https://github.com/Roland525/engine-failure-lab.git` (private)                                            |
| `origin/main`                  | `8485d8b8192c342b292d402032e9eb0897fb7db6` — merge of PR29                                                 |
| Human checkout                 | `C:\Users\super\Desktop\enginedurability`, branch `main`, clean                                            |
| Integration base for this wave | `8485d8b`                                                                                                  |
| PR29                           | **Merged**; `8485d8b` is `Merge pull request #29 from Roland525/codex/s85-ignition-covers`                 |
| PR30                           | Merged earlier at `7c36bef`; included in `8485d8b` history                                                 |
| Open PRs from this wave        | None                                                                                                       |
| Local commits not pushed       | W4 `55bf4d2` (CI/Node pin) plus the W4 docs commit described in its report; W6 `5171978` (`ops/` watchdog) |
| Force-push / main rewrite      | None; prohibited                                                                                           |

The W4 worktree is on `codex/w4-integration-tooling-20261019` at `55bf4d2` before
the docs commit. W6 is on `codex/w6-devops-reliability-20261019` at `5171978`. Both
worktrees were clean at the checkpoint.

## Sessions

| Session              | Role                                | Branch                                  | State                                                     |
| -------------------- | ----------------------------------- | --------------------------------------- | --------------------------------------------------------- |
| `enginedurability-1` | Coordinator / integration           | `ao/enginedurabi-orchestrator`          | Active coordination; worktree at `7c36bef`, behind `main` |
| `enginedurability-2` | W5 QA & Testing                     | `codex/w5-qa-canary-20261019`           | Idle; gate complete                                       |
| `enginedurability-3` | W4 Contracts, Tooling & Integration | `codex/w4-integration-tooling-20261019` | Active: autonomy docs; CI commit `55bf4d2`                |
| `enginedurability-4` | W1 Graphics & 3D                    | `codex/w1-s85-visual-20261019`          | Idle after audit; READY for S85 visual task               |
| `enginedurability-5` | W2 Physics & Audio                  | `codex/w2-physics-audio-20261019`       | Idle after audit; READY for thermal/audio task            |
| `enginedurability-6` | W3 Frontend & UI                    | `codex/w3-ui-20261019`                  | Idle after audit; READY for viewport/accessibility task   |
| `enginedurability-7` | W6 DevOps & Reliability             | `codex/w6-devops-reliability-20261019`  | Idle; local commit `5171978`; GH auth blocked             |

## Status vocabulary

Use these labels consistently. They are not interchangeable.

| Label                       | Meaning                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `COMPLETED`                 | The bounded deliverable exists at the stated commit/path.                                                   |
| `VERIFIED`                  | An independent execution or inspection confirmed the claimed behavior; the scope and commit must be stated. |
| `CONFIGURED BUT NOT TESTED` | The configuration/file exists, but the relevant runtime/hosted path has not been exercised.                 |
| `BLOCKED`                   | Progress requires an external action, decision, credential, or upstream task.                               |
| `NOT IMPLEMENTED`           | The capability does not exist; no claim is made.                                                            |

## Capability state at `8485d8b`

| Capability                           | State                                                  | Evidence / limit                                                                                                   |
| ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| PR29 integration                     | `COMPLETED` / `VERIFIED`                               | `8485d8b`; W5 ancestry and gate report                                                                             |
| Main branch cleanliness              | `VERIFIED`                                             | Human checkout clean at `8485d8b`                                                                                  |
| Full test suite                      | `VERIFIED`                                             | W5: **671/671** tests, 77 files, sequential at `8485d8b`                                                           |
| Typecheck                            | `VERIFIED`                                             | W5: exit 0 at `8485d8b`                                                                                            |
| Harness                              | `VERIFIED` (limited)                                   | W5: 7/7 generic/I4 scenarios; not S85/Audi acceptance                                                              |
| Production build                     | `VERIFIED`                                             | W5/W6: Vite build pass; existing >500 kB chunk warning                                                             |
| Public game URL                      | `VERIFIED`                                             | `https://engine.webproject.id.lv/` HTTP 200, title match; W5 at ~16:24 UTC, W6 health `overall: ok` at `16:42:43Z` |
| Local production origin              | `VERIFIED`                                             | `http://127.0.0.1:4173/` HTTP 200, title match at checkpoint                                                       |
| Node 24 pin                          | `VERIFIED` locally / `CONFIGURED BUT NOT TESTED` in CI | `.nvmrc` 24.15.0; `npm ci` passed locally; hosted CI not run                                                       |
| Hosted CI workflow                   | `CONFIGURED BUT NOT TESTED`                            | `.github/workflows/ci.yml` commit `55bf4d2`; not pushed, no GitHub run                                             |
| Browser/WebGL smoke                  | `VERIFIED` for PR29 cover scope                        | W5 coil-cover smoke exit 0, real Chrome/WebGL; not whole-product acceptance                                        |
| W6 watchdog/health tasks             | `VERIFIED` current-user behavior                       | Tasks `LastTaskResult=0`; recovery tested twice; state `overall: ok`                                               |
| Reboot / AtStartup coverage          | `NOT IMPLEMENTED` / `BLOCKED`                          | No admin startup trigger; reboot not tested                                                                        |
| Deployment automation                | `NOT IMPLEMENTED`                                      | W6 watchdog recovers hosting; no build promotion/rollback automation claimed                                       |
| Supervisor 20-minute loop            | `NOT IMPLEMENTED`                                      | No supervisor process or `supervisor.json` observed                                                                |
| Durable supervisor state             | `NOT IMPLEMENTED`                                      | Schema example only; live file absent at checkpoint                                                                |
| GitHub authentication                | `BLOCKED`                                              | `gh` installed, `gh auth status` exit 1; interactive login required                                                |
| Push / PR for local commits          | `BLOCKED`                                              | W4 and W6 commits are local; no push/PR authorized/authenticated                                                   |
| S85 whole-engine remaster acceptance | `NOT IMPLEMENTED` / open                               | PR29 is one bounded stage; W1 audit found head/cover and valve-train gaps                                          |
| Authentic S85 audio                  | `NOT IMPLEMENTED`                                      | `approvedS85Recordings` is `undefined`; current sound is procedural                                                |
| Whole-model clearance                | `NOT IMPLEMENTED` / unproven                           | Bounded tests exist; no proof for every mesh under all damage/animation states                                     |
| Target-hardware FPS                  | `NOT IMPLEMENTED` / not measured                       | Render counts are not frame-time acceptance                                                                        |

## Known documentation drift

The older handoff docs were written before this wave's CI/tooling and independent
gate. Do not treat these statements as current:

- `docs/AI_HANDOFF.md` records Node `24.18.0` and earlier baselines. The repository
  now pins `.nvmrc` to `24.15.0`; the verified integration base is `8485d8b`.
- `docs/PROGRESS.md` still describes PR29 integration as something to confirm from
  Git and lists `671/671` at `7a39a5b`. PR29 is merged at `8485d8b`, and W5 verified
  `671/671` on that exact merge base.
- `docs/ARCHITECTURE.md` says there is no repository engines pin or CI definition.
  W4 added `.nvmrc`, `package.json` `engines`, and `.github/workflows/ci.yml`.
- `docs/KNOWN_ISSUES.md` says public tunnel health/production contents were not
  verified. W5 and W6 did verify HTTP 200/title/fresh assets; deployment automation
  and reboot recovery remain unverified.

These are follow-up documentation corrections. This task did not edit those older
sources; the current checkpoint is this file.

## Pending work / publication

- **No PR is open from this wave.** W4's CI/docs commits and W6's `5171978` are local.
- **No push has been performed.** The GH auth blocker is external; a credential may
  exist outside the documented `gh` path, but it was not inspected or used.
- PR29 is merged; do not reopen, reimplement, or cherry-pick its cover/filter work.
- The current production site serves the `8485d8b` build. That is a hosting fact,
  not authorization for future publication.

## State-update protocol

1. **Live state is `supervisor.json`.** Every supervisor cycle writes/updates the
   durable state under `%USERPROFILE%\.engine-failure-lab\state\`. Do not rewrite
   repository docs every 20 minutes.
2. **Repo docs are checkpoints.** Update `docs/AUTONOMOUS_STATE.md` at meaningful
   milestones (task completion, base change, blocker change, deployment change), not
   on every cycle.
3. **Facts carry timestamps and a base SHA.** State entries must say what was
   executed, on which commit, and whether it was an independent verification.
4. **Never promote a plan to a result.** Use `CONFIGURED BUT NOT TESTED` or
   `NOT IMPLEMENTED` until evidence exists.
5. **No secrets.** State/logs may contain host/user names, paths, PIDs and timestamps;
   never tokens, credentials, pairing codes, `.data`, or tunnel config contents.
6. **Atomic writes.** The supervisor should write a temporary file and rename it, so
   a crash cannot leave a partial JSON state. A single-instance lock prevents two
   supervisors from dispatching the same task.
7. **Recovery counters are bounded.** Preserve `consecutiveFailures`, quarantine,
   per-category retry counts and last recovery outcome; do not reset them merely
   because a new report was written.
8. **Reconcile with Git.** Before dispatch, verify the base SHA and that the owner's
   worktree is clean. If they disagree, mark the task `BLOCKED`, do not guess.

The schema example is `docs/autonomy/state.example.json`. It is a shape example,
not a live state file and not a claim that the supervisor exists.
