# Autonomous state checkpoint

Checkpoint: **19 October 2026** (V2 rebuild). This is a periodic, human-readable
checkpoint, not the live scheduler state.

**Live state file:**

```text
C:\Users\super\.engine-failure-lab\state\supervisor.json
```

The live state is authoritative. This document summarizes it. When they disagree,
the live file wins and this checkpoint is corrected on the next update.

**Live state observed at this checkpoint** (`supervisor.json`, `updatedAtUtc`
`2026-10-19T21:19:44Z`):

| Field                     | Value                                     |
| ------------------------- | ----------------------------------------- |
| `schemaVersion`           | `1`                                       |
| `phase`                   | `ACTIVE`                                  |
| **`dispatchEnabled`**     | **`true`**                                |
| `dispatchGateNote`        | START received 2026-10-20. Supervisor may dispatch ready backlog items. Publishing still requires per-task local gate evidence; no merge of unverified changes. |

## Dispatch gate — START / STOP

The product owner owns this flag. Workers and the supervisor must not flip it.

**Current state: `dispatchEnabled: true` — the owner issued START on 2026-10-20.**
`READY` backlog items are dispatchable, subject to the concurrency limits in
`docs/AUTONOMOUS_OPERATIONS.md` §7.

The full START/STOP procedure is owned by `docs/AUTONOMOUS_OPERATIONS.md` §3. In
short: START sets `dispatchEnabled: true` (atomic write to `supervisor.json`) and
confirms the automation is enabled; STOP sets it back to `false`, lets running
tasks finish and checkpoint, discards nothing, and leaves production hosting, the
watchdog and the health checks running without restarting the tunnel.

**START does not authorize a merge.** The live gate note is explicit:
publishing requires per-task local gate evidence, and no merge of unverified
changes. See the publish policy in `docs/AUTONOMOUS_BACKLOG.md`.

## Git state

| Item                           | Value                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Repository                     | `https://github.com/Roland525/engine-failure-lab.git` (private)                                            |
| `origin/main`                  | `a4d05105ed03ef0db72dbfdaf91deb5c548d7d20` — merge of PR #31 (W4 CI + project memory), 2026-10-20          |
| Previous base                  | `8485d8b8192c342b292d402032e9eb0897fb7db6` — merge of PR29                                                |
| Human checkout                 | `C:\Users\super\Desktop\enginedurability`, branch `main` — needs a refresh to `a4d0510`                   |
| Integration base for this wave | `a4d0510`                                                                                                  |
| PR29                           | **Merged**; `8485d8b` is `Merge pull request #29 from Roland525/codex/s85-ignition-covers`                     |
| PR30                           | Merged earlier at `7c36bef`; included in `8485d8b` history                                                  |
| PR31                           | **Merged** by the owner (`Roland525`) at `2026-10-19T21:54:12Z` as `a4d0510`; hosted CI green on the merge     |
| Open PRs from this wave        | None                                                                                                       |
| Local commits not pushed       | W6 `5171978` (on `codex/w6-devops-v2-20261019`)                                                              |
| Branch-only, post-merge        | W4 `5ae66a5` (docs delta) on `codex/w4-integration-tooling-v2-20261019` — needs a follow-up PR                |
| Force-push / main rewrite      | None; prohibited                                                                                           |

### Branch inventory (V2 team)

| Branch                                  | Session              | Tip       | Commits ahead of `origin/main` |
| --------------------------------------- | -------------------- | --------- | ------------------------------ |
| `codex/w1-s85-visual-v2-20261019`       | `enginedurability-15` | `8485d8b` | 0                            |
| `codex/w2-physics-audio-v2-20261019`    | `enginedurability-16` | `8485d8b` | 0                            |
| `codex/w3-ui-v2-20261019`               | `enginedurability-17` | `8485d8b` | 0                            |
| `codex/w4-integration-tooling-v2-20261019` | `enginedurability-18` | `5ae66a5` | 1                            |
| `codex/w5-qa-v2-20261019`               | `enginedurability-19` | `8485d8b` | 0                            |
| `codex/w6-devops-v2-20261019`           | `enginedurability-20` | `5171978` | 1                            |

### Legacy branches (preserved, not deleted)

`codex/w1-s85-visual-20261019`, `codex/w2-physics-audio-20261019`,
`codex/w3-ui-20261019`, `codex/w4-integration-tooling-20261019`,
`codex/w6-devops-reliability-20261019`. Their content and the unfinished pilot
work are indexed in `docs/AUTONOMOUS_BACKLOG.md` → "Preserved-branch index".

## Where the canonical project memory lives

The canonical project memory — this document, `docs/AUTONOMOUS_BACKLOG.md`,
`docs/AUTONOMOUS_OPERATIONS.md`, `docs/AUTONOMOUS_BACKLOG.md`'s task decisions,
`docs/AI_TEAM.md`, `docs/DECISIONS.md`, `docs/QUALITY_GATES.md` and
`docs/DEPLOYMENT.md` — is **now in `main`**.

PR #31 (`chore: Node 24 pin, hosted CI gate and autonomous team memory`) was
merged by the owner as `a4d0510` on 2026-10-20, so the memory is readable
directly from `main` at `a4d0510` and from every later commit.

Only the newest documentation delta is still branch-only: commit `5ae66a5`
("docs: record the first hosted CI runs and PR #31") sits on
`codex/w4-integration-tooling-v2-20261019` and is **not** in `main` yet. Until it
is merged, read it read-only with:

```powershell
git show codex/w4-integration-tooling-v2-20261019:docs/AUTONOMOUS_STATE.md
git show codex/w4-integration-tooling-v2-20261019:docs/AUTONOMOUS_BACKLOG.md
git show codex/w4-integration-tooling-v2-20261019:docs/AI_TEAM.md
git show codex/w4-integration-tooling-v2-20261019:docs/DECISIONS.md
git show codex/w4-integration-tooling-v2-20261019:docs/QUALITY_GATES.md
git show codex/w4-integration-tooling-v2-20261019:docs/DEPLOYMENT.md
```

Replace the branch name with the current HEAD SHA if the branch moves. Reading
these files this way is **read-only**: it never touches another worktree and
never modifies the W4 branch.

Do not treat a worker's own checkout copy as authoritative — it may be older
than `main`. The live runtime state remains
`C:\Users\super\.engine-failure-lab\state\supervisor.json`.

## Sessions

| Session              | Role                                | Model                                  | State                                        |
| -------------------- | ----------------------------------- | -------------------------------------- | -------------------------------------------- |
| `enginedurability-1` | Coordinator / integration           | `opencode/minimax-m3.1-flash-free`     | Active coordination                          |
| `enginedurability-15` | W1 Graphics & 3D                   | `opencode/minimax-m3.1-flash-free`     | Idle                                         |
| `enginedurability-16` | W2 Engine Physics & Audio           | `opencode/minimax-m3.1-flash-free`     | **Working — `W2-T1` dispatched**             |
| `enginedurability-17` | W3 Frontend & UI                    | `opencode/minimax-m3.1-flash-free`     | **Working — `W3-U1` dispatched**             |
| `enginedurability-18` | W4 Contracts, Tooling & Integration | `opencode/minimax-m3.1-flash-free`     | Working — CI/docs publication                |
| `enginedurability-19` | W5 QA & Testing                     | `opencode/longcat-2.5-preview-free`    | Idle                                         |
| `enginedurability-20` | W6 DevOps & Reliability             | `opencode/nemotron-3-ultra-free`        | Working                                       |
| `enginedurability-28` | Supervisor cycle                    | `opencode/minimax-m3.1-flash-free`     | Active — branch `codex/supervisor-cycle-20261020` |

Task dispatch state at this checkpoint (live file
`supervisor.json` → `tasks`, `updatedAtUtc 2026-10-19T22:51:55Z`):

| Task      | Status                 | Task      | Status                 |
| --------- | ---------------------- | --------- | ---------------------- |
| `W2-T1`   | `AWAITING_INDEPENDENT_GATE` | `W2-T2`   | `READY` — unblocked by the recorded `W4-TUNE-001` decision |
| `W3-U1`   | `AWAITING_INDEPENDENT_GATE` | `W3-U2`   | `AWAITING_INDEPENDENT_GATE` |
| `W1-T1`   | `READY`                | `W4-2`    | `READY`                |
| `W1-T2`   | `PRESERVED_WIP_DECIDED`| `W2-T3`   | `PRESERVED_WIP_DECIDED`|
| `W2-T6`   | `READY` — added to the approved backlog 2026-10-20 | `W5-VIEWPORT-001` | `ACTIVE` |

`W2-T6` (transmission bearing temperature ceiling) is now in
`docs/AUTONOMOUS_BACKLOG.md` as a `READY` P1 row owned by W2, so it can be
dispatched and merged. `W4-TUNE-001` is `DONE`: the engine-tune decision and the
engine-aware policy P1–P4 are recorded in `docs/DECISIONS.md` → "W4-TUNE-001 —
engine-tune decision and policy".

The W5 gate window belongs to W5R (`enginedurability-34`) this cycle; W5
(`enginedurability-19`) is `deferred-provider`.

Legacy sessions `enginedurability-2` … `enginedurability-7` ran on
`opencode/deepseek-v4.1-flash-free` whose free quota is exhausted. They are
**inert** (`INERT_QUOTA_EXHAUSTED`): they cannot execute turns and must not be
assigned tasks. Their branches, worktrees and audit artifacts are preserved and
remain the authoritative source for the backlog.

### Recorded decision — `W2-T3` preserved work (20 October 2026)

The interrupted `W2-T3` (replay-aware discrete audio) work-in-progress is **not
committed** and **not re-implemented** during the CONFIGURATION phase. It remains
preserved on legacy branch `codex/w2-physics-audio-20261019` in the dirty
worktree `enginedurability-5`, with read-only patch copies at
`C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\W2-prev-replay-audio.patch`
and `…\W2-prev-audio-replay-test.patch`. After START it is resumed as a normal
task by W2 (`enginedurability-16`) using restore-and-finish on
`codex/w2-physics-audio-v2-20261019`, with `tests/audio.test.ts` treated as a
**W5-owned shared file**.

Full decision text, file list and verification: `docs/AUTONOMOUS_BACKLOG.md` →
"Recorded decisions on preserved work".

### Recorded decision — `W3-U1` preserved work (20 October 2026)

The interrupted `W3-U1` (narrow/short viewport CSS) work-in-progress is **not
committed** and **not re-implemented** during the CONFIGURATION phase. It remains
preserved on legacy branch `codex/w3-ui-20261019` in the dirty worktree
`enginedurability-6` (`src/compact-cockpit.css` +331/−1, `src/laboratory.css`
+10/−8; total +341/−9), with a read-only patch at
`C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\W3-uncommitted.patch`
(18 878 B). After START it is resumed as a normal task by W3
(`enginedurability-17`) using restore-and-finish on
`codex/w3-ui-v2-20261019`, with browser acceptance **only on a frozen change**
and **one browser test at a time**; viewport additions to
`scripts/compact-cockpit-smoke.mjs` are **W5-owned**.

Full decision text: `docs/AUTONOMOUS_BACKLOG.md` → "Recorded decisions on
preserved work".

### Recorded decision — `W1-T2` preserved work (20 October 2026)

The `W1-T2` (S85 valve-train proportions) predecessor was **interrupted before
the change was applied**: legacy branch `codex/w1-s85-visual-20261019` has **no
tracked modifications**, only the untracked `scripts/s85-valvetrain-smoke.mjs`
in the dirty worktree `enginedurability-4`. During CONFIGURATION nothing is
committed and nothing is re-implemented. After START it is a **fresh
implementation task** for W1 (`enginedurability-15`) on
`codex/w1-s85-visual-v2-20261019`, and any new smoke script must go through
**W5 review**.

Full decision text: `docs/AUTONOMOUS_BACKLOG.md` → "Recorded decisions on
preserved work".

## Scheduler

| Item         | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Automation   | `automation-d0240aad-79ab-4287-ae66-85b58409636e` — "Autonomy Supervisor" |
| Schedule     | `FREQ=MINUTELY;INTERVAL=20`, timezone `Europe/Moscow`                    |
| Harness      | `opencode-v2`, model `opencode/minimax-m3.1-flash-free`                   |
| Enabled      | **No** — the native AO automation is disabled (`ao automation get` → `Enabled: false`). A run stays alive only while its session lives |
| Runs so far  | **3 completed scheduled cycles** (22:48, 23:08, 23:28 local, 2026-10-19), sessions `enginedurability-21/22/23`, no errors. A further cycle ran manually in session `enginedurability-28` (branch `codex/supervisor-cycle-20261020`) |
| Fallback driver | `ops\supervisor-tick.ps1` + the `EngineLab-SupervisorTick` scheduled task (every 15 min, `LastTaskResult=0`) — the documented fallback while the native automation is disabled |
| Runbook      | `C:\Users\super\.ao\data\artifacts\enginedurability-1\supervisor-task.md` |
| Lock file    | `C:\Users\super\.engine-failure-lab\state\supervisor.lock`                |

## Status vocabulary

Use these labels consistently. They are not interchangeable.

| Label                       | Meaning                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `COMPLETED`                 | The bounded deliverable exists at the stated commit/path.                                                   |
| `VERIFIED`                  | An independent execution or inspection confirmed the claimed behavior; the scope and commit must be stated. |
| `CONFIGURED BUT NOT TESTED` | The configuration/file exists, but the relevant runtime/hosted path has not been exercised. (`CONFIGURED BUT UNTESTED` is accepted as a synonym.) |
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
| Public game URL                      | `VERIFIED`                                             | `https://engine.webproject.id.lv/` HTTP 200, title match; `health.json` `overall: ok`                              |
| Local production origin              | `VERIFIED`                                             | `http://127.0.0.1:4173/` HTTP 200, title match at checkpoint                                                       |
| Deployed commit                      | `VERIFIED`                                             | `8485d8b` deployed `2026-10-19T16:53:25Z`; release `…\releases\20261019T165311Z-8485d8b`                          |
| Deploy / rollback                    | `VERIFIED`                                             | `deploy.json` history: deploy `5171978` → rollback → deploy `8485d8b`                                             |
| Watchdog / health tasks              | `VERIFIED`                                             | `EngineLab-Watchdog` 5 min, `EngineLab-HealthCheck` 15 min, `EngineLab-DailyReport` 08:00 — all `LastTaskResult=0` |
| Watchdog recovery                    | `VERIFIED`                                             | `watchdog.json` recovery history: 3 recoveries, each `verifiedHealthy: true`; last `2026-10-19T19:33:46Z` (`origin-and-tunnel-down`) |
| Watchdog circuit breaker             | `CONFIGURED BUT NOT TESTED`                            | `consecutiveFailures: 0`, `quarantineUntilUtc: null`; the 3-failure/3-per-hour threshold path is configured but never triggered |
| Node 24 pin (now on `main`)             | `VERIFIED` locally / `VERIFIED` in CI                 | `.nvmrc` `24.15.0` and `package.json` `engines` `>=24.15.0 <25` came from commit `55bf4d2`; **merged into `main` as `a4d0510` on 2026-10-20**; `npm ci` passed locally and on the hosted runner |
| Hosted CI workflow (now on `main`)      | `VERIFIED`                                             | `.github/workflows/ci.yml` commit `55bf4d2` — **merged into `main` as `a4d0510` on 2026-10-20**. Hosted runs: `39329041587` red (4 heavy geometry tests hit Vitest's 5000 ms default under parallel execution), `39330302029` **green** — 671/671 tests in 77/77 files, harness 7/7, build pass — and `39331069499` green on `main` after the merge |
| Browser/WebGL smoke                  | `VERIFIED` for PR29 cover scope                        | W5 coil-cover smoke exit 0, real Chrome/WebGL; not whole-product acceptance                                        |
| Supervisor automation                | `VERIFIED` as scheduled                                | Automation enabled, RRULE 20 min, `Europe/Moscow`; **3 completed cycles** (22:48/23:08/23:28 local) plus a manual cycle in session `enginedurability-28`. The native automation is now **disabled**; the `EngineLab-SupervisorTick` fallback task runs every 15 min (`LastTaskResult=0`) |
| Supervisor live state file           | `VERIFIED`                                             | `state\supervisor.json` exists, schemaVersion 1, updated `2026-10-19T19:40:00Z`                                    |
| Durable supervisor state             | `VERIFIED`                                             | Live file present; `docs/autonomy/state.example.json` is the shape reference only                                  |
| GitHub authentication                | `VERIFIED`                                             | `gh` 2.102.0; `gh auth status` exit 0, account `Roland525`, token in the Windows keyring, scopes `gist, read:org, repo, workflow`. The token is never printed or committed |
| Push / PR for local commits          | `VERIFIED` (available)                                  | Authenticated push path works. A branch and its first PR were published; **nothing has been merged** |
| Reboot / AtStartup coverage          | `NOT IMPLEMENTED` / `BLOCKED`                          | No admin startup trigger; reboot not tested                                                                        |
| Deployment automation (promotion)    | `NOT IMPLEMENTED`                                      | `ops/deploy.ps1` / `ops/rollback.ps1` exist as tooling; no verified end-to-end promotion pipeline                 |
| S85 whole-engine remaster acceptance | `NOT IMPLEMENTED` / open                               | PR29 is one bounded stage; W1 audit found head/cover and valve-train gaps                                          |
| Authentic S85 audio                  | `NOT IMPLEMENTED`                                      | `approvedS85Recordings` is `undefined`; current sound is procedural                                                |
| Whole-model clearance                | `NOT IMPLEMENTED` / unproven                           | Bounded tests exist; no proof for every mesh under all damage/animation states                                     |
| Target-hardware FPS                  | `NOT IMPLEMENTED` / not measured                       | Render counts are not frame-time acceptance                                                                        |

## Branch-local files that are NOT on `origin/main`

> **Resolved 2026-10-20.** The files listed below were branch-local while the
> integration base was `8485d8b`. PR #31 was merged by the owner as **`a4d0510`**,
> so `.github/workflows/ci.yml`, `.nvmrc` and the `package.json` `engines` block
> **are now on `main`**. The section is kept as the audit trail of how the branch
> was verified before publication.

The following existed **only** on the W4 branch
`codex/w4-integration-tooling-v2-20261019` (and its legacy predecessor
`codex/w4-integration-tooling-20261019`), in commit `55bf4d2`. They were
**absent from `origin/main` (`8485d8b`)** and must never be reported as present
on `main`.

| File / field                       | Introduced by | On `origin/main` (`8485d8b`)? | Label at the time | Now on `main`? |
| ---------------------------------- | ------------- | ---------------------------- | ----------------- | -------------- |
| `.github/workflows/ci.yml`         | `55bf4d2`     | **No** — no `.github/` directory exists there at all | `CONFIGURED BUT NOT TESTED` | **Yes** (`a4d0510`) |
| `.nvmrc`                           | `55bf4d2`     | **No** — path does not exist in the tree | `CONFIGURED BUT NOT TESTED` | **Yes** (`a4d0510`) |
| `package.json` → `engines`         | `55bf4d2`     | **No** — `git show origin/main:package.json` has no `engines` field | `CONFIGURED BUT NOT TESTED` | **Yes** (`a4d0510`) |
| `docs/AI_TEAM.md`, `docs/AUTONOMOUS_*.md`, `docs/DECISIONS.md`, `docs/QUALITY_GATES.md`, `docs/DEPLOYMENT.md`, `docs/autonomy/**` | `849625f` | **No** | checkpoint documents, branch-local until merged | **Yes** (`a4d0510`) |

Verified on 19 October 2026:

```text
git ls-tree --name-only origin/main          -> no .github, no .nvmrc
git ls-tree -r --name-only origin/main -- .github/   -> empty
git cat-file -e origin/main:.nvmrc          -> "exists on disk, but not in 'origin/main'"
git show origin/main:package.json | grep engines    -> no match
git merge-base --is-ancestor 55bf4d2 origin/main     -> exit 1 (not an ancestor)
git branch -a --contains 55bf4d2             -> only the two W4 branches
```

Consequences to keep explicit:

- The hosted CI gate **does not exist on `main`**. It can only ever be a
  branch-local capability until the branch is merged.
  → **Resolved 2026-10-20:** PR #31 merged as `a4d0510`; the gate is now on
  `main` and has run green there (`39331069499`).
- On `main` the Node 24 requirement is **not enforced by the manifest** — `npm ci`
  there is not constrained by `engines`. The requirement remains real (Vitest 5
  needs Node 22.12+/24.x; Vite 7 needs 20.19+ or 22.12+), but on `main` it is
  convention rather than configuration.
  → **Resolved 2026-10-20:** `main` now carries `.nvmrc` and the `engines` block
  from `a4d0510`.
- **The GitHub authentication blocker is cleared.** `gh` 2.102.0 is installed and
  `gh auth status` exits 0 — account `Roland525`, token in the Windows keyring,
  scopes `gist, read:org, repo, workflow`. The branch can be pushed, the workflow
  file can reach GitHub, and the hosted gate can execute. The token is never
  printed, pasted into a document, or committed.
- The W6 `ops/**` commit is still local only; it is a separate branch and needs
  its own review.

## Concurrency limits in force

| Limit                          | Value |
| ------------------------------ | ----- |
| Heavy AI development tasks     | 2     |
| Full repository test suites    | 1     |
| Browser/WebGL acceptance runs  | 1     |
| Active Codex sessions          | 1     |
| Single-writer shared files     | `src/core/types.ts`, `src/game/lab.ts`, `src/persistence/save.ts`, `src/data/engines.ts`, `src/data/catalog.ts` |

## Models

| Item                | Value                                                                 |
| ------------------- | --------------------------------------------------------------------- |
| Primary             | `opencode/minimax-m3.1-flash-free`                                    |
| Fallback chain      | `minimax-m3.1-flash-free` → `longcat-2.5-preview-free` → `nemotron-3-ultra-free` |
| Verified free       | `minimax-m3.1-flash-free`, `longcat-2.5-preview-free`, `nemotron-3-ultra-free` |
| Unavailable         | `glm-5.3-flash-free` (two probes, no response), `mimo-v2.6-flash-free` (probe, no response), `deepseek-v4.1-flash-free` (quota exhausted) |
| Paid models used    | None                                                                  |
| Switching constraint | AO cannot change a live session's model. A model change requires a **replacement session**; the old session is terminated only after the replacement is verified. |

Codex expert: `gpt-6.1-sol`, effort `high`, `codex-cli 0.163.0`, ChatGPT auth with no
API billing. **The CTO is an on-demand expert, never a permanent worker** — see
the section below and `docs/AUTONOMOUS_OPERATIONS.md` §10.

## CTO budget, stall detection and the emergency path

Owner decision, 2026-10-20. Procedure: `docs/AUTONOMOUS_OPERATIONS.md` §10.

| Setting | Value |
| ------- | ----- |
| CTO identity | `GPT-6.1-Sol High` on the Codex CLI — **CTO / Strategic Technical Architect**, on demand only |
| Total budget | **4 invocations per rolling 24 h** |
| Strategy slice | up to **3** — strategy, architecture, hard problems, unblocking a stall |
| Recovery reserve | **1 reserved** for critical recovery; not available for strategy work |
| Concurrency | max **1** Codex session at a time |
| Counter | one deterministic counter; **the history of already-used invocations is never reset**, including across a supervisor restart |
| Real limits | never bypass the real ChatGPT Plus limits, never a paid API |

**Counter state at this checkpoint.** The live state file already carries the new
budget: `codex.budgetPerRolling24h: 4`, `codex.strategyBudget: 3`,
`codex.emergencyReserve: 1`, and the `codex.role` string naming the CTO. The
invocation history is preserved — `codex.usedInCurrent24h: 1` with the original
`codex.lastInvocations[]` entry from the configuration-era probe, not reset.

**Two strings inside the live file are still stale and are owned by the
supervisor/W6, not by this document:** `codex.escalationGate` still says
"hard-limited to 2 invocations per rolling 24h", and `codex.escalationPolicy`
still repeats the earlier escalation criteria. `codex.escalationMechanism` also
records that `ops\codex-escalate.ps1` is being extended by W6 with
`-Mode strategy|emergency`, `-StatusOnly`, the per-mode budgets and refusal
codes. The live file wins on any disagreement; the authoritative wording of the
policy is `docs/AUTONOMOUS_OPERATIONS.md` §10.

### Stall-detection settings

| Setting | Value |
| ------- | ----- |
| Trigger | an active task shows **no substantial progress for more than 4 hours** |
| Objective progress | fixing confirmed game defects; real improvements to physics/graphics/audio/mechanics; completing functionality that matches the requirements; removing visual defects; passing meaningful acceptance criteria |
| **Not** evidence of progress | commit counts, message counts, new test counts, hours worked |
| Procedure | (a) is objectively long useful work running → (b) results and repeated failed attempts → (c) concrete cause → (d) ordinary remedies → (e) call Sol within budget with goal, files, attempt history, errors, constraints → (f) get a concrete plan → (g) distribute tasks across W1–W6 → (h) verify real improvements |
| No-repeat rule | no second call on the same problem until the team has tried the advice and **new substantial data** exists |
| Independence | one stuck task must not stop independent tasks |

### Strategic-participation limit

A planned strategic audit: **at most once per 24 h**, and only with a
substantive reason (a significant architectural change, complex physics/damage
work, repeated regressions, drift from the owner's requirements, the team ceasing
to make real progress, or enough accumulated substantial change for an
independent assessment).

**Exception:** a genuine stall gets a **stall diagnosis** instead of waiting for
the next audit slot — the team must not thrash for a day because the audit
window has not opened.

### Emergency path

cause → existing watchdog / supervisor / W6 → after **three meaningful failed
attempts**, hand to Sol High within the overall budget → verify the fix and
resume → if unresolved, preserve state, mark the task **`BLOCKED`** and continue
independent tasks → if a model hit its limit, use a verified free fallback or
wait for access to return → **never infinite repair/restart loops**.

`ops\supervisor-tick.ps1`, the Windows Task Scheduler and the watchdog must be
able to continue the work **after the MAIN AI session ends or crashes**; a live
MAIN session alone is not an acceptable dependency.

## Known documentation drift

The older handoff docs were written before this wave's CI/tooling and independent
gate. Do not treat these statements as current:

- `docs/AI_HANDOFF.md` records Node `24.18.0` and earlier baselines. The W4 branch
  pins `.nvmrc` to `24.15.0`; the verified integration base is `8485d8b`.
- `docs/PROGRESS.md` still describes PR29 integration as something to confirm from
  Git and lists `671/671` at `7a39a5b`. PR29 is merged at `8485d8b`, and W5 verified
  `671/671` on that exact merge base.
- `docs/ARCHITECTURE.md` says there is no repository engines pin or CI definition.
  That statement is **still true on `origin/main` (`8485d8b`)**. W4 added
  `.nvmrc`, `package.json` `engines`, and `.github/workflows/ci.yml` on its
  **branch only** (commit `55bf4d2`), and they are not on `main` — see
  "Branch-local files that are NOT on `origin/main`" above.
- `docs/KNOWN_ISSUES.md` says public tunnel health/production contents were not
  verified. W5 and W6 did verify HTTP 200/title/fresh assets; deployment automation
  and reboot recovery remain unverified.

These are follow-up documentation corrections. The current checkpoint is this file.

### Drift inside the live state file

`supervisor.json` → `watchdog` records `recoveriesVerified: 2` and
`lastRecoveryUtc: 2026-10-19T16:35:47Z`. The live W6 state file
`state\watchdog.json` (updated `2026-10-19T19:34:07Z`) records **3** recoveries,
the last at `2026-10-19T19:33:46Z` with reason `origin-and-tunnel-down`, each with
`verifiedHealthy: true`. The live W6 file is the more recent and more specific
record; the supervisor checkpoint has not yet been reconciled to it. No conflict of
substance — both agree the watchdog is healthy and `consecutiveFailures` is 0.

## Pending work / publication

- **PR #31 is MERGED.** <https://github.com/Roland525/engine-failure-lab/pull/31>
  — `chore: Node 24 pin, hosted CI gate and autonomous team memory`,
  `codex/w4-integration-tooling-v2-20261019` → `main`, merged by the owner
  (`Roland525`) at `2026-10-19T21:54:12Z` as merge commit **`a4d0510`**.
  The worker that opened the PR did **not** merge it; the merge was performed
  externally with owner authorization.
- **`main` is now `a4d0510`** and carries the hosted CI workflow, the Node 24 pin
  and the project memory. The post-merge `push` run `39331069499` on `main` is
  **green**.
- Hosted CI history: `39329041587` red (first run, parallel-execution timeouts),
  `39330302029` green on head `a8a7d3e` (671/671 tests in 77/77 files), and
  `39331069499` green on `main` after the merge.
- The newest documentation delta (`5ae66a5`, "docs: record the first hosted CI
  runs and PR #31") is still **branch-only** and needs a follow-up PR.
- W6's `5171978` (`ops/**`) is still local only — a separate branch with its own
  review.
- PR29 is merged; do not reopen, reimplement, or cherry-pick its cover/filter work.
- The current production site serves the `8485d8b` build. That is a hosting fact,
  not authorization for further publication.
- `dispatchEnabled` is `true` (START received 2026-10-20): `READY` backlog items
  are dispatchable under the concurrency limits.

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
not the live state file.
