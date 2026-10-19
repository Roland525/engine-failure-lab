# Quality gates and verification protocol

Checkpoint: **19 October 2026** (V2 rebuild). Baseline:
`8485d8b8192c342b292d402032e9eb0897fb7db6` (PR29 merged).

This document defines what must be run and what each result proves. It does not
claim that a gate ran on a branch unless that branch's report records it.

Team and ownership live in `docs/AI_TEAM.md`; the current facts live in
`docs/AUTONOMOUS_STATE.md`.

## Gate matrix

| Gate                      | Command                                     | Owner               | What it proves                                                   |
| ------------------------- | ------------------------------------------- | ------------------- | ---------------------------------------------------------------- |
| Reproducible install      | `npm ci`                                    | each worker / W5    | Lockfile installs without dependency drift                       |
| Type safety               | `npm run typecheck`                         | each worker         | Strict TypeScript and imports compile                            |
| Unit/model/geometry suite | `npm test -- --no-file-parallelism`         | W5 independent gate | All Vitest files pass sequentially on a frozen head              |
| Scenario harness          | `npm run harness`                           | W5 independent gate | The 7 generic/I4 scenarios pass; **not** S85/Audi acceptance     |
| Production bundle         | `npm run build`                             | each worker / W5    | Typecheck plus Vite production build succeeds                    |
| Hosted CI (branch-local) | `.github/workflows/ci.yml`                  | W4 / coordinator    | Non-browser gates on GitHub-hosted Ubuntu with Node 24 — **file exists only on the W4 branch, not on `origin/main`** |
| Browser/WebGL/visual      | relevant `scripts/*-smoke.mjs`              | W5                  | Real rendered behavior, only when the script matches the feature |
| Authentic S85 audio       | human listening + rights-cleared recordings | user/owner          | Acceptance of sound identity; not covered by PCM tests           |

`npm test` normally uses `--maxWorkers=4`; W5's independent gate uses
`--no-file-parallelism` to reduce timing pressure on heavy geometry tests.

## Concurrency limits for gates

Only one of these may run at a time, project-wide:

| Resource                                | Limit |
| --------------------------------------- | ----- |
| Full repository test suite              | 1     |
| Browser/WebGL visual acceptance run     | 1     |
| Heavy AI development tasks              | 2     |
| Active Codex sessions                   | 1     |

A full sequential suite and a browser capture must never run concurrently —
contention produces false timeouts and misleading screenshots. Documentation-only
work may run alongside one heavy job.

## Current verified result

W5 independently ran the full gate on `8485d8b`:

| Gate                                      | Result                                        |
| ----------------------------------------- | --------------------------------------------- |
| `npm ci`                                  | Pass — 51 packages, 0 vulnerabilities         |
| `npm run typecheck`                       | Pass                                          |
| `npm test -- --no-file-parallelism`       | **671/671 tests in 77 files**, exit 0         |
| `npm run harness`                         | **7/7 scenarios**, exit 0                     |
| `npm run build`                           | Pass; pre-existing >500 kB chunk warning      |
| Local `http://127.0.0.1:4173/`            | HTTP 200, expected title                      |
| Public `https://engine.webproject.id.lv/` | HTTP 200, expected title and fresh asset hash |

Evidence: `C:\Users\super\.ao\data\artifacts\enginedurability-2\w5-main-8485d8b-report.md`
(AO artifact, outside Git). This result belongs to `8485d8b`; do not transfer it
to a later branch.

No gate has been re-run on any V2 branch: every V2 branch except W4's and W6's is
still at `8485d8b` with no product change.

## Local full-gate protocol

1. Confirm the worktree is clean and on the intended branch.
2. Record the base SHA and the task/branch scope.
3. `npm ci` from the committed lockfile. Do not use `npm install` to drift versions.
4. `npm run typecheck`.
5. `npm test -- --no-file-parallelism` for the independent gate. A worker may run a
   focused test first, but must not claim the full gate from it.
6. `npm run harness`.
7. `npm run build`.
8. Record exact commands, exit codes, durations, and failures. Do not omit a failed
   exploratory check that affects the conclusion.

The full suite may be run by a worker for a high-risk change when the task permits
it. If it is not run, say so; do not imply it passed.

## Test integrity rules

- **Never weaken tests, timeouts, worker counts or assertions to get green.**
  Fix the cause or report the blocker. If a test is genuinely obsolete, change it
  only with W5 review and a documented reason.
- A failure in one category must not reset another category's retry counter; see
  `docs/AUTONOMOUS_OPERATIONS.md` §8.
- A passing suite does not prove visual likeness, authentic audio, target-hardware
  FPS, or whole-model clearance. Those require separate evidence.
- Keep test additions in new files unless W5 explicitly assigns a shared test file.
- Do not run browser captures concurrently with a heavy sequential suite.
- A provider-quota or rate-limit error is **not** a test failure: mark the task
  `DEFERRED_PROVIDER` and use the replacement-session fallback instead of burning
  retries.

## Browser / WebGL / screenshot rules

- Use a real running app with a real WebGL2 context and the current build; a static
  HTML fixture or synthetic CSS page is not acceptance evidence.
- Read each script's environment defaults. Recent scripts commonly use
  `channel: "chrome"`; older scripts may use `CHROMIUM_PATH` or obsolete selectors.
  `npm run smoke` is historical and is not the modern acceptance gate.
- Capture before and after at matched camera, viewport, quality, and state.
- Inspect the actual images, not only file existence or page-error counters.
- For damage: inspect the actual struck surface, deformation/rewind, leaks, and
  replay. A wall behind the camera or a hidden part is not evidence.
- For UI: verify desktop and phone widths, including short landscape. Controls must
  remain usable and must not cover the engine view or instrument cluster.
- Source edits or HMR during a capture invalidate the frozen-head result.
- Browser acceptance runs **only on a frozen change**: commit the change and
  confirm the worktree is clean before capturing.
- **One browser test at a time.** Never run a browser/WebGL acceptance test
  concurrently with another browser capture or with the full sequential suite.

## Recovering preserved pilot work

Three V2 owners inherit unfinished work from the inert legacy sessions. Before
redoing a preserved task, the owner recovers the saved material:

| Task  | Owner | Preserved material                                                                              |
| ----- | ----- | ---------------------------------------------------------------------------------------------- |
| `W1-T2` | W1 (`enginedurability-15`) | **fresh implementation task** after START on `codex/w1-s85-visual-v2-20261019` — the predecessor was interrupted before applying anything, so the legacy branch `codex/w1-s85-visual-20261019` has only the untracked `scripts/s85-valvetrain-smoke.mjs` (tracked-file patch is 0 bytes). Any new smoke script goes through **W5 review** |
| `W2-T3` | W2 (`enginedurability-16`) | restore-and-finish on `codex/w2-physics-audio-v2-20261019` after START, from legacy `codex/w2-physics-audio-20261019`; patches `checkpoint/W2-prev-replay-audio.patch` (12 616 B, tracked changes to `src/audio/engine-audio.ts` **and** `tests/audio.test.ts`) and `checkpoint/W2-prev-audio-replay-test.patch` (8 948 B, new `tests/audio-replay.test.ts`). `tests/audio.test.ts` is a **W5-owned shared file** — coordinate before editing it |
| `W3-U1` | W3 (`enginedurability-17`) | restore-and-finish on `codex/w3-ui-v2-20261019` after START, from legacy `codex/w3-ui-20261019`; `src/compact-cockpit.css` +331/−1, `src/laboratory.css` +10/−8; patch `checkpoint/W3-uncommitted.patch` (18 878 B). Browser acceptance **only on a frozen change**, **one browser test at a time**; viewport additions to `scripts/compact-cockpit-smoke.mjs` are **W5-owned** |

Backups: `C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\`.
Recovered code still has to pass the full gate — a recovered patch is unverified
work, not a passing result.

## Hosted CI scope

> **Branch-local — not present on `main`.**
> `.github/workflows/ci.yml`, `.nvmrc` and the `package.json` `engines` block exist
> **only** on the W4 branches, in commit `55bf4d2`. They are **not** on `origin/main`
> (`8485d8b`) and must never be described as if they were. Verified on 19 October
> 2026: `git ls-tree origin/main` shows no `.github/` directory and no `.nvmrc`,
> and `git show origin/main:package.json` contains no `engines` field.
> `git merge-base --is-ancestor 55bf4d2 origin/main` exits non-zero; the only
> branches containing `55bf4d2` are `codex/w4-integration-tooling-20261019` and
> `codex/w4-integration-tooling-v2-20261019`.
> Consequence: on `main` the Node 24 requirement is **not enforced by the
> manifest** — `npm ci` there is not constrained by `engines`. The requirement is
> still real (Vitest 5 needs Node 22.12+/24.x, Vite 7 needs 20.19+ or 22.12+),
> but on `main` it is convention, not configuration.

On the W4 branch, `.github/workflows/ci.yml` runs on `push` and `pull_request` to
`main`:

```text
checkout -> setup-node (.nvmrc) -> npm ci -> typecheck -> test -> harness -> build
```

- Node is pinned by `.nvmrc` to `24.15.0`; `package.json` declares
  `>=24.15.0 <25`. **Both are branch-local additions from `55bf4d2`.**
- The workflow uses standard GitHub actions, `contents: read`, and no secrets.
- Browser, WebGL, Playwright, screenshot, and GPU checks are intentionally absent.
- The workflow is **CONFIGURED BUT NOT TESTED** on GitHub. It exists only as an
  unpushed local commit (`55bf4d2`); it has never run on a GitHub runner, and it
  cannot until the GitHub authentication blocker is cleared.
- **The GitHub authentication blocker prevents the first hosted run.** `gh` 2.102.0
  is installed and on PATH, but `gh auth status` exits 1 ("not logged into any
  GitHub hosts"). Until the owner runs
  `gh auth login --hostname github.com --git-protocol https --web`, the branch
  cannot be pushed, no workflow file can reach GitHub, and the hosted CI gate
  cannot execute even once. Its first run must be observed after the push.
- Hosted CI is a non-browser gate only; it never authorizes a merge or replaces W5.

## Evidence labels

Use the labels from `docs/PROJECT_CONTEXT.md` and `docs/AUTONOMOUS_STATE.md`:

- **Verified repository fact** — inspected code/config/Git.
- **Observed execution** — command/browser run at a stated commit.
- **Historical record** — older documentation/retained summary.
- **Planned/unknown** — not implemented or not measured.

A worker report that says "done" without a base SHA, changed paths, and commands is
a status update, not verification.
