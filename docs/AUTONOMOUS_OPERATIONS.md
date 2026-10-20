# Autonomous operations protocol

Checkpoint: **19 October 2026** (V2 rebuild). This document is the authoritative
procedure for the supervisor and the worker team. The current factual state is in
`docs/AUTONOMOUS_STATE.md`; the live runtime state is
`C:\Users\super\.engine-failure-lab\state\supervisor.json`.

Two things are **not** implemented and must never be described as active: the
supervisor's dispatch loop is gated off by default (`dispatchEnabled: false`),
and the W6 watchdog/health tasks are the only automated control that runs today.

## 1. Two independent loops

| Loop                | Cadence    | Implemented?                | Purpose                                                            |
| ------------------- | ---------- | --------------------------- | ------------------------------------------------------------------ |
| AI supervisor       | 20 minutes | **Configured; monitoring-only** | Dispatch bounded work, reconcile state, enforce retries and report |
| W6 AI-free watchdog | 5 minutes  | **Yes**, current-user tasks | Restore the local origin/existing tunnel if hosting is down        |
| W6 health check     | 15 minutes | **Yes**, current-user task  | Read-only health snapshot, no model calls                          |
| W6 daily report     | 08:00      | **Yes**, current-user task  | Compact daily roll-up                                              |

The two loops must not depend on each other. A failed AI session must not stop the
hosting watchdog, and the watchdog must not dispatch engineering work.

The AI supervisor is an AO automation
(`automation-d0240aad-79ab-4287-ae66-85b58409636e`, RRULE
`FREQ=MINUTELY;INTERVAL=20`, timezone `Europe/Moscow`, harness `opencode-v2`) that
executes the runbook at
`C:\Users\super\.ao\data\artifacts\enginedurability-1\supervisor-task.md`.

## 2. Dispatch gate (highest priority)

Every supervisor cycle begins by reading
`C:\Users\super\.engine-failure-lab\state\supervisor.json` and looking at
`dispatchEnabled`.

- `dispatchEnabled: false` → **monitoring-only run**. Do NOT dispatch any
  development task, do NOT start any new worker, do NOT modify branches. Collect
  facts, update state, write a checkpoint, exit.
- `dispatchEnabled: true` → normal reconciliation run as described below.

The product owner flips this flag with a **START** command. Until then the backlog
must not execute.

## 3. START / STOP

### START

1. Set `dispatchEnabled: true` in
   `C:\Users\super\.engine-failure-lab\state\supervisor.json`. Write
   `supervisor.json.tmp` first, then replace the file (atomic rename) so a crash
   cannot leave a partial state.
2. Confirm the automation is enabled:
   `ao automation get automation-d0240aad-79ab-4287-ae66-85b58409636e` →
   `Enabled: true`.
3. Let the supervisor pick up `READY_AFTER_START` items from
   `docs/AUTONOMOUS_BACKLOG.md`, subject to the concurrency limits in §7.

Monitoring may be enabled **before** START: the automation is already enabled and
runs every 20 minutes, but while `dispatchEnabled` is `false` it only collects
facts, updates state, writes a checkpoint and exits.

### STOP

1. Set `dispatchEnabled: false` in the same file (same atomic write).
2. Running tasks finish and checkpoint. **Nothing is discarded** — branches,
   worktrees and preserved pilot work remain in place.
3. Production hosting, the deterministic watchdog and the health checks keep
   running.
4. **The tunnel is not restarted** for a STOP.
5. The supervisor automation keeps running in monitoring-only mode.

Only the product owner (or the coordinator acting on an explicit owner instruction)
may flip the flag.

## 4. Single-run lock

`C:\Users\super\.engine-failure-lab\state\supervisor.lock`. If the lock file exists
and is younger than **15 minutes**, exit immediately with `skipped-locked`. The
lock is released when the run finishes. The lock file is separate from the W6
`watchdog.lock` in `%USERPROFILE%\.engine-failure-lab\`.

## 5. Idempotent dispatch

A task dispatch is keyed by:

```text
task ID + owner session + branch + base SHA
```

- Do not dispatch the same key twice while it is `ACTIVE`.
- A retry after a failure increments the counter and records the failure category;
  it is not a new task.
- Do not create a second worktree for the same task.
- Never assign a task that already has an active owner.
- Never treat an idle worker as busy, and never treat a quiet worker as stalled
  without evidence.

## 6. Reconciliation steps (only when `dispatchEnabled: true`)

1. Acquire the lock or exit `skipped-locked`.
2. Snapshot facts: `ao status`; `ao session ls --all --project enginedurability --json`;
   git `fetch --prune`, `status`, `rev-parse HEAD` vs `origin/main`; W6 state files
   (`health.json`, `watchdog.json`, `deploy.json`); one lightweight HTTP check of the
   public URL; `gh auth status`.
3. Rebuild task states from real evidence: session activity, branch commits, worker
   report artifacts under `C:\Users\super\.ao\data\artifacts\enginedurability-*\`.
4. Detect stalls conservatively (process/session error state, or no activity well
   beyond a known long operation). Never stop a worker for being quiet.
5. Dispatch at most **2** ready tasks, only if no active owner, dependencies
   satisfied, a suitable owner exists and the concurrency limits allow it. Use
   `ao send --session <id> --steer --message ...` with: task id, scope, acceptance
   criteria, allowed paths, dependency, required report artifact.
6. On failing checks: send the exact failure to the responsible worker; allow at
   most **3** automatic attempts per failure category; then mark `BLOCKED`, preserve
   the work, free the slot, continue other tasks.
7. Update state atomically: write `supervisor.json.tmp` then replace
   `supervisor.json`; append a JSON line to `logs\supervisor.jsonl`.
8. Report only meaningful changes via `ao report --done`; a no-op run must exit
   quickly and silently.

## 7. Concurrency and resource limits

- Max **2** simultaneous heavy AI development tasks.
- Max **1** full repository test suite at a time (`npm test -- --no-file-parallelism`).
- Max **1** browser/WebGL visual acceptance test at a time.
- Max **1** active Codex session.
- Never two writers on the same shared contract file (`src/core/types.ts`,
  `src/game/lab.ts`, `src/persistence/save.ts`, `src/data/engines.ts`,
  `src/data/catalog.ts`).
- Never run the full test suite and a browser/WebGL acceptance test in the same run.
- Watch free disk and RAM; report thresholds instead of deleting worktrees.
- Clean up only processes/containers started by the same session; do not kill
  another worker's process or a foreign listener.

## 8. Retry, stall and circuit-breaker policy

### Retry limits

- Maximum **3 attempts per failure category** (for example: install, typecheck,
  unit test, browser, build, infrastructure).
- A failure in one category does not reset another category's counter.
- After the third failure, mark the task `BLOCKED`, preserve the worktree and logs,
  and escalate with the exact failing command and error. Do not weaken tests,
  timeouts, or assertions to force a fourth attempt.
- Authentication/credential failures are not retried automatically; mark
  `BLOCKED` immediately.

### Stalled-worker checks

> This is the **checkpoint-silence** rule and is not the same thing as **stall
> detection**. A worker that says nothing for two cycles may simply be inside a
> long test. Objective stall detection — no *substantial progress* for more than
> 4 hours — is in §10.3, with its own procedure and its own budget.

- A worker is expected to produce a checkpoint at least once per 20-minute cycle.
- No checkpoint for **40 minutes** (two cycles) → `STALLED`; the coordinator asks
  the worker for status and checks that the session/worktree still exists.
- No checkpoint for **60 minutes** → mark the task `BLOCKED`, stop dispatching that
  task key, and preserve the worktree. Do not kill processes or discard changes
  automatically.
- The coordinator must distinguish "slow heavy test" from "stalled": a full
  sequential suite can exceed a cycle. Record the command and duration before
  declaring a stall.

### Circuit breakers

- **3 consecutive failed supervisor cycles** → pause new dispatch for 30 minutes.
- **3 retries in one failure category** → task `BLOCKED`; no automatic fourth try.
- **W6 watchdog:** 3 consecutive unhealthy runs or 3 recoveries per hour → its own
  30-minute quarantine. This is independent of the AI supervisor.
- Health `overall: down` or a foreign listener on 4173 → do not start more heavy
  jobs; report and let the operator/W6 watchdog resolve it.
- A dirty/unknown worktree or an unexpected base-SHA change → stop dispatch and
  reconcile before continuing.

## 8a. The release-candidate check, and a flaky timeout

**When the release-candidate check runs.** After a batch of merges and **before**
the deploy, on the candidate commit — never on a moving branch. It is one
reproducible command:

```sh
npm run verify:release
```

which runs `typecheck` → `test:gate` → `harness` → `build` in order and stops at
the first failure. `test:gate` is `vitest run --no-file-parallelism
--testTimeout=30000` — sequential, with the same timeout margin the hosted CI
already uses. The full reasoning and the measurements are in
`docs/QUALITY_GATES.md` → "The three test commands, and why they differ".

**A flaky timeout is retried once, and if it recurs it is a real defect to
investigate — not something to ignore.**

- **Retry once.** A timeout in `test:gate` on a test that passed moments before
  is retried **once**, with the run's command, duration and the failing test
  name recorded. A timeout that clears on the retry is a flake and is reported
  as one.
- **If it recurs, investigate it as a real defect.** A timeout that appears
  again is a signal, not noise: find the test that is slow, measure it, and
  decide whether the test is too slow by design (and fix the test or the code,
  never by widening the timeout again) or whether the run is contended. Escalate
  it as a defect with the two runs' evidence.
- **Never let a green retry stand in for a red gate.** A retried timeout does not
  make the release candidate verified on its own; the retry result is recorded
  alongside the first failure, and the underlying cause is tracked to a decision.
- **Distinguish the two kinds of failure.** A **timeout** is a harness limit and
  may be a flake. An **assertion failure** is a real defect and is never retried
  into green — it is fixed or the change is rejected.

## 9. Provider-quota handling and model fallback

When a turn fails with a quota or rate-limit error:

1. Read the actual error and any `Retry-After`.
2. Classify it as account-level quota vs model-specific.
3. Do **not** treat it as a task failure and do **not** burn retries on it: mark the
   task `DEFERRED_PROVIDER`, preserve the branch and worktree, free the slot.
4. Do not retry immediately; retry later through the scheduler after the documented
   cooldown.
5. If a verified fallback model is available, prepare a **replacement session** for
   that role and continue the task there.
6. Never switch to a paid model, never enable billing, never buy credits.
7. Never escalate to Codex merely because a free provider is throttled.

### Replacement-session procedure (the only supported model switch)

AO cannot change the model of a running session: `ao session switch-agent` refuses
the same harness, and `exit-agent` + `resume-agent` keeps the original model
override. To move a worker to a fallback model:

1. Pick the next model in the verified fallback chain
   (`minimax-m3.1-flash-free` → `longcat-2.5-preview-free` →
   `nemotron-3.ultra-free`).
2. Spawn the replacement with that model explicitly:
   `ao spawn --harness opencode-v2 --model <model> …`.
3. Give the replacement the **same branch and worktree** the old session used, so
   the preserved work stays reachable.
4. Verify the replacement responds and reports its actual model before terminating
   the old session.
5. Terminate the old session only after the replacement is verified.
6. Update the team roster (`docs/AI_TEAM.md`) and the live state
   (`supervisor.json` → `team[]`, `models`).

Verified free models (live probes, 19 October 2026): `minimax-m3.1-flash-free`,
`longcat-2.5-preview-free`, `nemotron-3-ultra-free`. Unavailable:
`glm-5.3-flash-free` (two probes, no response), `mimo-v2.6-flash-free` (probe, no
response), `deepseek-v4.1-flash-free` (free quota exhausted).

## 10. The CTO, the Codex budget, stall detection and recovery

Owner decision, 2026-10-20. This section is the authoritative procedure; the
roster view is in `docs/AI_TEAM.md` and the current numbers in
`docs/AUTONOMOUS_STATE.md`.

### 10.1 The CTO role

`GPT-6.1-Sol High` on the Codex CLI is the **CTO / Strategic Technical
Architect**.

**It is an on-demand expert, never a permanent worker.** MAIN (MiniMax) stays the
lead of daily development, W1–W6 keep their roles. The CTO is called in for:

- technical-direction control;
- architecture review;
- realism of engine physics;
- Three.js, damage systems, graphics, audio and core-mechanics review;
- analysis of hard technical decisions;
- **diagnosis of team stalls**;
- judging the quality of substantial changes;
- correcting the technical ROADMAP **inside the owner's requirements**;
- handing MAIN concrete recommendations, tasks and verifiable acceptance criteria.

**The CTO must not change the core concept of the game without the owner's
approval.** It never becomes a permanent worker and never owns a worktree.

### 10.2 Budget — 4 invocations per rolling 24 h, split 3 + 1

| Item | Rule |
| ---- | ---- |
| Total | **Max 4 invocations per rolling 24 h, in total.** |
| Strategy slice | Up to **3** of the 4 for strategy, architecture, hard problems, and unblocking a stall. |
| Recovery reserve | **1 invocation is reserved** for critical recovery. It is not available for strategy work while it is still needed. |
| Concurrency | Max **1** Codex session at a time. |
| Counter | **One deterministic counter.** The history of already-used invocations is **never reset** — a used invocation stays used for its full rolling 24 h, and a restart of the supervisor does not clear it. |
| Limits | Never bypass the real ChatGPT Plus limits. Never a paid API. Never reset the invocation history. |

The reserved recovery invocation is spent only under §10.5. Using it for routine
strategy work is a policy violation, not a budget overrun.

### 10.3 Stall detection — objective, 4 hours

**Stall detection is the supervisor's job, and it must be objective.**

**What counts as real progress:**

- fixing confirmed game defects;
- real improvements to physics / graphics / audio / mechanics;
- completing functionality that matches the requirements;
- removing visual defects;
- passing meaningful acceptance criteria.

**What is *not* evidence of progress:** commit counts, message counts, new test
counts, and hours worked. None of them is a measure of the product.

**Trigger.** If an active task shows **no substantial progress for more than 4
hours**, the supervisor runs this procedure:

1. **(a)** Check whether objectively long useful work is running — a full
   sequential suite, a geometry rebuild, a browser capture, a heavy model run.
   Record the command and its duration before calling anything a stall.
2. **(b)** Check the results and any repeated failed attempts.
3. **(c)** Establish the concrete cause.
4. **(d)** Try the available ordinary remedies — the documented fallbacks, the
   replacement-session procedure (§9), a smaller scope, a different owner.
5. **(e)** If it persists, call Sol **within the budget** (§10.2), handing it the
   task goal, the affected files, the attempt history, the errors and the
   constraints.
6. **(f)** Get a concrete plan back.
7. **(g)** Distribute the necessary tasks across W1–W6.
8. **(h)** Verify that the plan produced real improvements — by the objective
   definition above.

**No-repeat rule.** Do not call Sol again on the same problem until the team has
tried its advice and **new substantial data** exists. A second call on the same
problem without new evidence burns the budget and changes nothing.

**One stuck task must not stop independent tasks.** The stall procedure is
parallel to the rest of the wave, never a reason to pause the other workers.

### 10.4 Strategic participation and the audit limit

Call the CTO before:

- significant architectural changes;
- complex physics or damage-system changes;
- repeated regressions;
- development drifting from the owner's requirements;
- the team ceasing to achieve real progress;
- enough substantial changes having accumulated for an independent technical
  assessment.

**A planned strategic audit: at most once per 24 h, and only with a substantive
reason.** "Substantive" means a concrete trigger from the list above — not a
scheduled opinion request.

**Exception:** if there is no progress and the team is genuinely stuck, Sol
performs a **stall diagnosis** (§10.3) instead of a routine audit. **Do not wait
a whole day when the team is clearly thrashing.** The stall diagnosis is not a
strategic audit and does not consume the once-per-24 h audit allowance; it draws
on the strategy slice of the budget.

### 10.5 Emergency recovery ladder

When a failure threatens autonomy:

1. **Identify the cause.**
2. **Use the existing machinery first** — the watchdog, the supervisor, W6.
3. **After three meaningful attempts** that fail, and if the problem still
   threatens autonomy, **hand the task to Sol High within the overall budget** —
   that is what the reserved recovery invocation (§10.2) is for.
4. **Verify the fix and resume normal work.**
5. **If unresolved:** preserve the state, mark the task **`BLOCKED`**, and
   continue the independent tasks.
6. **If a model reached its limit:** use a verified free fallback, or wait for
   access to return. Never switch to a paid model.
7. **Never build infinite repair or restart loops.**

**Special attention to `ops\supervisor-tick.ps1`, Windows Task Scheduler and the
watchdog.** The independent scheduler must be able to continue the work after the
MAIN AI session ends or crashes. **Do not rely on a live MAIN session alone.**

### 10.6 Merge gate and the pre-push base rule

**Merge gate — refinement for ops/docs-only branches.**

For a branch that touches **no application code** — only `ops/**`, `docs/**` or
CI YAML — **a green hosted CI run on that exact SHA satisfies the independent-gate
requirement.**

**W5's explicit verdict stays mandatory for any branch that touches `src/**` or
`tests/**`.**

This unblocks ops-only and documentation-only work, which otherwise has no
product behaviour for a browser/WebGL gate to judge. The other two merge
conditions are unchanged: preapproved scope, and never merging with failing
mandatory checks.

**The CI-only exception substitutes only the independent gate. It never removes
the diff-scope condition.**

The exception is a *substitute for one gate*, never a waiver of the scope rules.
The review depth is proportional to the diff:

- a diff that touches only `docs/**` needs green hosted CI and preapproved scope;
- a diff that touches `src/**` or `tests/**` additionally needs W5's explicit
  verdict, always;
- a diff that touches **deployment, tunnel, scheduling or credential handling** —
  `ops\deploy.ps1`, `ops\rollback.ps1`, `ops\lib-deploy.ps1`,
  `ops\install-tasks.ps1` — needs **all three** of:

  1. **green hosted CI** on that exact SHA;
  2. **an explicit deployment review** — W5 verifies the deploy and rollback
     semantics and performs a **rollback rehearsal**;
  3. **a credential/dependency scan** run over the diff.

A green CI run alone is **never** sufficient for that class of diff, and the
CI-only exception does not apply to it.

**Authoritative ops branch.** The ops work is owned by the W6 replacement
session **`enginedurability-37`** on **`codex/w6-devops-v3-20261020`**. Any ops,
deployment, tunnel, scheduling or credential-handling change is reviewed and
published from that branch. The legacy **`codex/w6-devops-v2-20261020`** stays
**preserved and unpublished** — it holds `5171978` (`ops/**`) but is superseded;
do not publish from it.

**Authoritative publication vehicle for the tune policy.**
`codex/w4-tune003-gearbox-routing-20261020` (W4) is the single branch for
W2-T2 and W4-TUNE-003: it carries the resolver `1935160`, the P5 extension
`ab8a165`, the P1–P5 apply point in `src/game/lab.ts`, W3's gearbox labels and
the confirmation fix, and it is the one PR the supervisor publishes. The other
apply-point branches and PR #39 are duplicates of it and stay local.

**Pre-push base rule.** A branch must **contain `origin/main`** before it is
pushed.

A branch that does not contain `origin/main` produces a diff against `main` in
which every file that landed on `main` since the branch forked looks like a
**deletion**. That diff is not a real change, and it would be reviewed and
merged as one — deleting files that are already on `main`.

Before pushing:

```powershell
git fetch origin --prune
git merge-base --is-ancestor origin/main HEAD   # exit 0 = the branch contains origin/main
```

If the check fails, bring `origin/main` into the branch first — with a
fast-forward or a merge, never a rebase of published history and never a
force-push — and re-run the check. Only then push.

### 10.7 Safety and continuity scope

**Safety — every autonomous operation is restricted to ENGINE FAILURE LAB.**

- Do not touch other local projects, repositories or the owner's GitHub
  organizations.
- Keep using feature branches, PRs and CI.
- Never merge with failing mandatory checks.
- Never publish unverified changes.
- Use the existing rollback procedure if an update breaks the site.
- Do not delete backups, unfinished work or Git branches for cleanup.
- Do not change Windows system settings, other projects, or GitHub credentials
  unnecessarily.

**Continuity — the wave must not stop because one agent broke.**

- Never stop W1–W6 because of one broken agent.
- Keep dispatching ready backlog items.
- Respect the concurrency limits (§7).
- Prevent duplicate tasks (idempotent dispatch, §5).
- Preserve intermediate results.
- Judge finished work by concrete quality criteria, not by activity counts.
- When a task is blocked, move free capacity to other useful work.
- **Do not substitute development for endless test and report writing.**

## 11. Reporting

### Per-cycle

Write the live state: timestamp, base SHA, session statuses, active/blocked tasks,
last checkpoint, deployment state, recovery counters and next wake time. No
narrative duplication.

### Morning report

The first supervisor cycle after **08:00 local** must contain these sections,
**separately**:

1. **Real game progress** — confirmed defects fixed, real improvements to
   physics / graphics / audio / mechanics, functionality completed against the
   requirements, visual defects removed, and meaningful acceptance criteria
   passed. Judged by the objective definition in §10.3 — **not** by commit,
   message, test counts or hours worked.
2. **CTO / Sol decisions** — what the CTO was asked, what it decided or
   recommended, and what MAIN did with it.
3. **Codex invocations used** — the count used in the rolling 24 h window and the
   **remaining budget**, shown against the 4 total and the 3 + 1 split
   (§10.2).
4. **Detected stalls** — every task that triggered the objective stall test, the
   cause established, the remedy tried, and whether the CTO was called.
5. **Recovered failures** — what broke, how it was recovered, by which step of
   the emergency ladder (§10.5), and anything still `BLOCKED`.

It also carries the operational context:

- current base SHA and whether `main` is clean;
- active/idle/stalled sessions;
- tasks completed/verified since the previous morning;
- blocked tasks and exact external action needed;
- last W5 gate result and its commit;
- hosting/public URL status and whether it was independently checked;
- next 2–3 dispatch candidates.

### Daily report

Every 24 hours, produce a compact roll-up: `DONE`/`VERIFIED`, `BLOCKED`, retry
counts, base drift, resource/quarantine events, deployment status and risks. Facts
must carry a timestamp and base SHA. Do not repeat raw logs; link to the artifact.
The W6 `EngineLab-DailyReport` task writes to
`%USERPROFILE%\.engine-failure-lab\reports\`.

## 12. W6 watchdog (AI-free)

The implemented W6 loop is intentionally small and deterministic:

- **Watchdog:** every 5 minutes and at logon. Single-instance lock; requires a fresh
  `health.json`; runs `scripts/start-public.ps1` only when the origin/tunnel is down;
  rechecks; circuit-breaks after 3 failures/recoveries; never kills a foreign
  listener.
- **Health check:** every 15 minutes. Read-only checks for AO daemon readiness,
  local origin, public URL, engine tunnel, disk, memory, build presence and last
  checkpoint.
- **Daily report:** 08:00.
- **State/logs:** `%USERPROFILE%\.engine-failure-lab\{state,logs}`; no model calls,
  no secrets, no new tunnel/hostname/DNS, only the game site public.

See `docs/DEPLOYMENT.md` for the exact task names, parameters and manual commands.

## 13. Escalation and manual steps

Stop automation and ask the user/owner for:

1. **GitHub authentication** — `gh auth login --hostname github.com --git-protocol https --web`
   (or an existing PAT via `--with-token`). Never commit or paste the token. This
   blocks push/PR/integration.
2. **Administrator elevation** for an `AtStartup` scheduled task or service. The
   current user-level watchdog cannot cover a reboot with no interactive logon.
3. **Reboot verification** — not tested. Do not claim boot recovery until observed.
4. **Deployment automation** — tooling exists; end-to-end promotion is not a
   verified one-command release/rollback system yet.
5. **Merge/publication authorization** — no push, merge, PR, tunnel/DNS change, or
   public deployment without explicit authorization.
6. **Any secret/credential** — never print or commit it; use the approved credential
   store/path.

## 14. Emergency stop

> This is the **operator stop** — pausing dispatch. Recovering *from* a failure is
> the emergency recovery ladder in §10.5.

- To pause AI dispatch, set `dispatchEnabled: false` in the live state (or create a
  `state\STOP` marker if the supervisor supports it) and stop dispatching. This does
  **not** stop the independent W6 hosting watchdog.
- To disable hosting recovery, use the documented `Disable-ScheduledTask` commands
  in `ops/README.md`; do not kill processes blindly.
- Preserve worktrees and local artifacts during any stop. Do not reset or clean
  another session's checkout.

## 15. Hard rules

1. Never modify `main`, push, merge, or open a PR while `gh auth status` fails.
2. Never kill, restart or duplicate a healthy worker.
3. Never assign a task that already has an active owner (idempotent dispatch).
4. Never treat an idle worker as busy, and never treat a quiet worker as stalled
   without evidence.
5. Never print secrets, tokens, tunnel credentials, AO private endpoints, or ports
   3001/3011.
6. Never create a new tunnel or change DNS/hostname.
7. Never run the full test suite and a browser/WebGL acceptance test in the same
   run.
8. Honour the single-run lock (§4).
9. Never promote a plan to a result — use `CONFIGURED BUT NOT TESTED` or
   `NOT IMPLEMENTED` until evidence exists.
