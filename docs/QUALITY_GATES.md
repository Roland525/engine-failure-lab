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
| Unit/model/geometry suite (developer run) | `npm test`                      | each worker         | The default parallel run; Vitest's own 5000 ms timeout applies  |
| Unit/model/geometry suite (release-candidate gate) | `npm run test:gate`   | W5 / release gate   | The same suite, sequential, with the hosted CI timeout margin     |
| Scenario harness          | `npm run harness`                           | W5 independent gate | The 7 generic/I4 scenarios pass; **not** S85/Audi acceptance     |
| Production bundle         | `npm run build`                             | each worker / W5    | Typecheck plus Vite production build succeeds                    |
| Hosted CI (branch-local) | `.github/workflows/ci.yml`                  | W4 / coordinator    | Non-browser gates on GitHub-hosted Ubuntu with Node 24 — **file exists only on the W4 branch, not on `origin/main`** |
| Browser/WebGL/visual      | relevant `scripts/*-smoke.mjs`              | W5                  | Real rendered behavior, only when the script matches the feature |
| Authentic S85 audio       | human listening + rights-cleared recordings | user/owner          | Acceptance of sound identity; not covered by PCM tests           |

`npm test` normally uses `--maxWorkers=4`; the release-candidate gate uses
`--no-file-parallelism` to reduce timing pressure on heavy geometry tests.

## The three test commands, and why they differ

| Purpose | Command | Timeout | Why |
| -------- | ------- | ------- | --- |
| Ordinary developer run | `npm test` | Vitest's own default, **5000 ms** | Unchanged on purpose. A developer running the suite locally gets the repository's default behaviour, and a genuinely slow test still fails here as it always did. |
| **Release-candidate check** | `npm run test:gate` — `vitest run --no-file-parallelism --testTimeout=30000` | **30 000 ms**, sequential | The gate the release decision is made on. Deterministic, and the same margin the hosted CI already uses. |
| Hosted CI | `npm test -- --no-file-parallelism --testTimeout=30000` in `.github/workflows/ci.yml` | **30 000 ms**, sequential | The runners are slower per core than a developer workstation, so the same margin is needed there. Already in force. |

### The measurement behind the gate script

W5's independent gate on 20 October 2026 ran the sequential suite **three times**
on the same head and measured a real flake:

| Run | Result |
| --- | ------ |
| 1 | **1 of 671 tests lost** to Vitest's **default 5000 ms timeout** — a timeout, never an assertion failure |
| 2 | 77/77 files, **671/671**, ~300 s |
| 3 | 77/77 files, **671/671**, ~300 s |

Earlier measurements on this host put the slowest geometry tests at **4511 ms and
4363 ms — 87 % and 90 % of the 5000 ms default** — and up to **6522 ms** under
load.

So the local release-candidate check was **stricter than the hosted CI** and
**flaky on correct tests**: a passing geometry test could time out on a busy
machine and lose the release gate for no real reason, while a green retry could
mask a genuine regression. `npm run test:gate` gives the local gate the same
explicit, sequential, 30 000 ms margin the hosted CI already uses.

**This changes no assertion.** The 5000 ms figure was Vitest's own default, never
a limit the repository chose; no test file, assertion, fixture or `expect` is
touched, and no test is skipped. `npm test` is left exactly as it was.

### The release-candidate check, as one command

```sh
npm run verify:release
```

which runs `typecheck` → `test:gate` → `harness` → `build` in order and stops at
the first failure. It is the unambiguous, reproducible form of the gate sequence
below; the individual steps remain available separately.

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

### Hosted CI result

GitHub Actions executed for this repository for the first time on 2026-10-20,
via PR #31:

| Run                                       | Head       | Conclusion | Detail |
| ----------------------------------------- | ---------- | ---------- | ------ |
| `39329041587` | `fb9033d` | **failure** | `npm test` run in parallel: 4 heavy geometry tests hit Vitest's 5000 ms default timeout — 3 files failed / 74 passed, 4 tests failed / 667 passed. No assertion failed. |
| `39330302029` | `a8a7d3e` | **success** | `npm ci`, `npm run typecheck`, `npm test -- --no-file-parallelism --testTimeout=30000` → **671/671 tests in 77/77 files** (269.67 s), `npm run harness` → 7/7, `npm run build` → pass |

Run URL: <https://github.com/Roland525/engine-failure-lab/actions/runs/39330302029>

This confirms the hosted gate reproduces the same **671/671** result that W5
verified locally on `8485d8b`, on the code path that changed no application
code.

No gate has been re-run on any V2 branch: every V2 branch except W4's and W6's is
still at `8485d8b` with no product change.

## Local full-gate protocol

1. Confirm the worktree is clean and on the intended branch.
2. Record the base SHA and the task/branch scope.
3. `npm ci` from the committed lockfile. Do not use `npm install` to drift versions.
4. `npm run typecheck`.
5. `npm run test:gate` for the independent gate and for the **release-candidate
   check**. A worker may run a focused test first, but must not claim the full gate
   from it.
6. `npm run harness`.
7. `npm run build`.
8. Record exact commands, exit codes, durations, and failures. Do not omit a failed
   exploratory check that affects the conclusion.

Steps 4–7 are exactly `npm run verify:release`, so the release-candidate check is
one reproducible command.

The full suite may be run by a worker for a high-risk change when the task permits
it. If it is not run, say so; do not imply it passed.

## Test integrity rules

- **Never weaken tests, worker counts or assertions to get green.**
  Fix the cause or report the blocker. If a test is genuinely obsolete, change it
  only with W5 review and a documented reason.
- **Never rewrite persisted data on a read path.** A saved value is what the
  player set, and loading a save must not change it. A bound that is out of date
  is a **contract** problem, not something to paper over by clamping the value
  while reading: the accepted range of a save format is its compatibility
  contract, the physical truth belongs to the model, and an input limit belongs
  to the control. Clamping a stored value on read destroys the player's record
  silently — and a rejected save is worse still, because `loadSave` answers a
  rejected file with a fresh save and the points, completed challenges and
  unlocked parts go with it. The rule in full, with the oil and limiter cases
  worked out, is in `docs/DECISIONS.md` → "SaveData v1 — the oil and limiter
  bounds".
- **The one timeout change is explicit and scoped.** `npm run test:gate` raises
  the *harness* timeout for the release-candidate run from Vitest's own 5000 ms
  default to 30 000 ms, matching the hosted CI. The repository never chose the
  5000 ms figure, and the slowest geometry tests were measured at 4511/4363 ms
  (87–90 % of it) and up to 6522 ms under load, so the default was a source of
  flakes on correct tests. `npm test` keeps the 5000 ms default, so a genuinely
  slow test still fails locally exactly as before, and **no test file, assertion
  or expectation is changed**.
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

On `main` (since PR #31 merged as `a4d0510` on 2026-10-20),
`.github/workflows/ci.yml` runs on `push` and `pull_request` to `main`:

```text
checkout -> setup-node (.nvmrc) -> npm ci -> typecheck -> test -> harness -> build
```

- Node is pinned by `.nvmrc` to `24.15.0`; `package.json` declares
  `>=24.15.0 <25`. Both came from commit `55bf4d2` and are **now on `main`**.
- The workflow used standard GitHub actions, `contents: read`, and no secrets.
- **Action versions.** `actions/checkout@v5` and `actions/setup-node@v5` are used
  deliberately. Their `v4` predecessors still declare the `node20` runtime, which
  the runners now force to node24 and report as a deprecation warning on every
  run; `v5` is the minimal major that ships the `node24` runtime natively
  (verified in each action's `action.yml`).
- Browser, WebGL, Playwright, screenshot, and GPU checks are intentionally absent.
- The workflow ran on GitHub for the first time on 2026-10-20 — **PR #31**:
  - Run `39329041587` (head `fb9033d`) — **red**. `npm test` in parallel execution
    pushed 4 heavy geometry tests past Vitest's default timeout: 3 files failed /
    74 passed, 4 tests failed / 667 passed. Every failure was
    `Test timed out in 5000ms` during S85 model construction; no assertion
    failed, so none was ever evaluated.
  - Run `39330302029` (head `a8a7d3e`) — **green**. `npm ci`, `npm run typecheck`,
    `npm test -- --no-file-parallelism --testTimeout=30000` (**671/671 tests in
    77/77 files**, 269.67 s), `npm run harness` (7/7) and `npm run build` all
    passed. Run URL:
    <https://github.com/Roland525/engine-failure-lab/actions/runs/39330302029>
  - Run `39331069499` (push to `main` at `a4d0510`) — **green**.
- **The GitHub authentication blocker is cleared.** `gh` 2.102.0 is installed and
  `gh auth status` exits 0 — account `Roland525`, token in the Windows keyring,
  scopes `gist, read:org, repo, workflow`. The branch can be pushed, the workflow
  file can reach GitHub, and the hosted gate can execute.
- Hosted CI is a non-browser gate only; it never authorizes a merge or replaces W5.

### Hosted CI test invocation

The workflow runs the unit suite as:

```sh
npm test -- --no-file-parallelism --testTimeout=30000
```

This is the project's own gate invocation (the same `--no-file-parallelism` used
by W5) plus an explicit timeout for the hosted runner. Why both parts are needed:

| Symptom | Cause | Fix |
| ------- | ----- | --- |
| Heavy geometry files time out when run in parallel | Vitest's default `maxWorkers=4` makes several geometry files contend for CPU; the slowest tests are pushed past their timeout **before their assertions are evaluated** | `--no-file-parallelism` — the documented gate command |
| The same tests still exceed the timeout on the 2-core hosted runner | The tests are already close to the limit on a fast machine | `--testTimeout=30000` |

Measured on the reference workstation (22 logical cores, host under load), the
slowest tests in `tests/s85-coil-covers.test.ts` take **4511 ms** and **4363 ms**
— **87 % and 90 % of Vitest's 5000 ms default** — and the rest of that file sits
at 2.2–2.8 s. Under parallel contention the same tests were observed at 6522 ms
and failed on a timeout.

**Scope of the change.** `5000 ms` is Vitest's built-in default; the repository
never chose it and still has no `vitest.config`. No test, assertion or fixture is
changed, skipped or relaxed — the identical suite that W5 independently verified
at **671/671 in 77 files** on `8485d8b` must still pass here, and it does. The
timeout only accommodates a slower CPU; it cannot make a wrong build pass.

The **local** gate keeps Vitest's default 5000 ms limit, so a genuinely slow
test still fails locally exactly as before. The accommodation applies to the
hosted runner only.


## Evidence labels

Use the labels from `docs/PROJECT_CONTEXT.md` and `docs/AUTONOMOUS_STATE.md`:

- **Verified repository fact** — inspected code/config/Git.
- **Observed execution** — command/browser run at a stated commit.
- **Historical record** — older documentation/retained summary.
- **Planned/unknown** — not implemented or not measured.

A worker report that says "done" without a base SHA, changed paths, and commands is
a status update, not verification.
