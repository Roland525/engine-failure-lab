# Quality gates and verification protocol

Checkpoint: **19 October 2026**. Baseline: `8485d8b8192c342b292d402032e9eb0897fb7db6`
(PR29 merged). This document defines what must be run and what each result proves.
It does not claim that a gate ran on a branch unless the branch's report records it.

## Gate matrix

| Gate                      | Command                                     | Owner               | What it proves                                                   |
| ------------------------- | ------------------------------------------- | ------------------- | ---------------------------------------------------------------- |
| Reproducible install      | `npm ci`                                    | each worker / W5    | Lockfile installs without dependency drift                       |
| Type safety               | `npm run typecheck`                         | each worker         | Strict TypeScript and imports compile                            |
| Unit/model/geometry suite | `npm test -- --no-file-parallelism`         | W5 independent gate | All Vitest files pass sequentially on a frozen head              |
| Scenario harness          | `npm run harness`                           | W5 independent gate | The 7 generic/I4 scenarios pass; **not** S85/Audi acceptance     |
| Production bundle         | `npm run build`                             | each worker / W5    | Typecheck plus Vite production build succeeds                    |
| Hosted CI                 | `.github/workflows/ci.yml`                  | W4 / coordinator    | Non-browser gates on GitHub-hosted Ubuntu with Node 24           |
| Browser/WebGL/visual      | relevant `scripts/*-smoke.mjs`              | W5                  | Real rendered behavior, only when the script matches the feature |
| Authentic S85 audio       | human listening + rights-cleared recordings | user/owner          | Acceptance of sound identity; not covered by PCM tests           |

`npm test` normally uses `--maxWorkers=4`; W5's independent gate uses
`--no-file-parallelism` to reduce timing pressure on heavy geometry tests.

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
(AO artifact, outside Git). This result belongs to `8485d8b`; do not transfer it to
a later branch.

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

- Do not weaken an assertion, timeout, worker count, or skip a test to get green.
- Fix the cause or report the blocker. If a test is genuinely obsolete, change it
  only with W5 review and a documented reason.
- A passing suite does not prove visual likeness, authentic audio, target-hardware
  FPS, or whole-model clearance. Those require separate evidence.
- Keep test additions in new files unless W5 explicitly assigns a shared test file.
- Do not run browser captures concurrently with a heavy sequential suite; resource
  contention produces false timeouts and misleading screenshots.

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

## Hosted CI scope

`.github/workflows/ci.yml` runs on `push` and `pull_request` to `main`:

```text
checkout -> setup-node (.nvmrc) -> npm ci -> typecheck -> test -> harness -> build
```

- Node is pinned by `.nvmrc` to `24.15.0`; `package.json` declares
  `>=24.15.0 <25`.
- The workflow uses standard GitHub actions, `contents: read`, and no secrets.
- Browser, WebGL, Playwright, screenshot, and GPU checks are intentionally absent.
- The workflow is **CONFIGURED BUT NOT TESTED** on GitHub as of this checkpoint.
  Its first hosted run must be observed after the branch is pushed.
- Hosted CI is a non-browser gate only; it never authorizes a merge or replaces W5.

## Evidence labels

Use the labels from `docs/PROJECT_CONTEXT.md`:

- **Verified repository fact** — inspected code/config/Git.
- **Observed execution** — command/browser run at a stated commit.
- **Historical record** — older documentation/retained summary.
- **Planned/unknown** — not implemented or not measured.

A worker report that says "done" without a base SHA, changed paths, and commands is
a status update, not verification.
