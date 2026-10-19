# Autonomous operations protocol

Checkpoint: **19 October 2026**. This document defines the target operating protocol
for the autonomous wave. The supervisor loop and `supervisor.json` are **NOT
IMPLEMENTED** at this checkpoint; the W6 watchdog/health tasks are implemented and
verified separately. Do not describe a proposed control as an active control.

## 1. Two independent loops

| Loop                | Cadence    | Implemented?                | Purpose                                                            |
| ------------------- | ---------- | --------------------------- | ------------------------------------------------------------------ |
| AI supervisor       | 20 minutes | **No**                      | Dispatch bounded work, reconcile state, enforce retries and report |
| W6 AI-free watchdog | 5 minutes  | **Yes**, current-user tasks | Restore the local origin/existing tunnel if hosting is down        |
| W6 health check     | 15 minutes | **Yes**, current-user task  | Read-only health snapshot, no model calls                          |

The two loops must not depend on each other. A failed AI session must not stop the
hosting watchdog, and the watchdog must not dispatch engineering work.

## 2. Supervisor cadence and state

- Wake every **20 minutes** and on explicit coordinator start.
- Read the live state from
  `C:\Users\super\.engine-failure-lab\state\supervisor.json` (schema:
  `docs/autonomy/state.example.json`). If the file is absent, create it from the
  schema; do not infer state from chat history alone.
- Take a single-instance lock (`state/supervisor.lock`) before dispatch. A second
  invocation logs `skipped-locked` and exits; it must not dispatch.
- Write state atomically (temporary file + rename). Keep timestamps in UTC.
- Reconcile Git before dispatch: expected base SHA, owner worktree branch, and clean
  status. A mismatch marks the task `BLOCKED`, not "probably fine".
- Keep the repository docs (`docs/AUTONOMOUS_STATE.md`,
  `docs/AUTONOMOUS_BACKLOG.md`) as periodic checkpoints. Do not rewrite them every
  cycle.

### Idempotency key

A task dispatch is keyed by:

```text
task ID + owner session + branch + base SHA
```

Do not dispatch the same key twice while it is `ACTIVE`. A retry after a failure
increments the counter and records the failure category; it is not a new task.
Do not create a second worktree for the same task.

## 3. Dispatch rules

Dispatch only when all are true:

1. Task status is `READY`.
2. Owner is an existing AO session with an identified worktree and branch.
3. Base SHA equals the current integration base (`8485d8b` at this checkpoint).
4. Dependencies in the backlog are `DONE` or explicitly waived by the coordinator.
5. The task's allowed paths do not overlap an `ACTIVE` task's paths, unless the
   same owner holds both.
6. Resource budget allows another heavy job.

One worker gets one bounded task. Do not use runtime subagents to parallelise inside
a worker; spawn another AO session through the orchestrator instead.

`BLOCKED` tasks are not dispatched. `DONE` tasks are not re-dispatched merely because
a later cycle ran.

## 4. Retry, stall and circuit-breaker policy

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

## 5. Resource limits

- Maximum **2–3 heavy jobs** concurrently across the project. Heavy jobs include:
  `npm ci`, full `npm test`, sequential `npm test -- --no-file-parallelism`,
  production builds, heavy geometry tests, and browser/WebGL/screenshot captures.
- Do not run browser/WebGL captures concurrently with the sequential full suite.
  Contention creates false timeouts and unreliable screenshots.
- Documentation-only work may run alongside one heavy job.
- Keep one capacity slot available for W5's independent gate when a candidate is
  frozen.
- Clean up only processes/containers started by the same session; do not kill
  another worker's process or a foreign listener.

## 6. Reporting

### Per-cycle

Write the live state: timestamp, base SHA, session statuses, active/blocked tasks,
last checkpoint, deployment state, recovery counters and next wake time. No narrative
duplication.

### Morning report

The first supervisor cycle after **08:00 local** should summarize:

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

## 7. W6 watchdog (AI-free)

The implemented W6 loop is intentionally small and deterministic:

- **Watchdog:** every 5 minutes and at logon. Single-instance lock; requires a fresh
  `health.json`; runs `scripts/start-public.ps1` only when the origin/tunnel is down;
  rechecks; circuit-breaks after 3 failures/recoveries; never kills a foreign
  listener.
- **Health check:** every 15 minutes. Read-only checks for AO daemon readiness,
  local origin, public URL, engine tunnel, disk, memory, build presence and last
  checkpoint.
- **State/logs:** `%USERPROFILE%\.engine-failure-lab\{state,logs}`; no model calls,
  no secrets, no new tunnel/hostname/DNS, only the game site public.

See the W6 branch `ops/README.md` for exact task names, parameters and manual
commands. After `ops/**` reaches `main`, reinstall the tasks from the primary
checkout so they do not point at the W6 worktree.

## 8. Escalation and manual steps

Stop automation and ask the user/owner for:

1. **GitHub authentication** — `gh auth login --hostname github.com --git-protocol https --web`
   (or an existing PAT via `--with-token`). Never commit or paste the token. This
   blocks push/PR/integration.
2. **Administrator elevation** for an `AtStartup` scheduled task or service. The
   current user-level watchdog cannot cover a reboot with no interactive logon.
3. **Reboot verification** — not tested. Do not claim boot recovery until observed.
4. **Deployment automation** — still being implemented by W6. Do not claim a
   one-command release/rollback exists.
5. **Merge/publication authorization** — no push, merge, PR, tunnel/DNS change, or
   public deployment without explicit authorization.
6. **Any secret/credential** — never print or commit it; use the approved credential
   store/path.

## 9. Emergency stop

- To pause AI dispatch, set the live supervisor state to paused (or create a
  `state/STOP` marker if the supervisor supports it) and stop dispatching. This does
  **not** stop the independent W6 hosting watchdog.
- To disable hosting recovery, use the documented `Disable-ScheduledTask` commands
  in `ops/README.md`; do not kill processes blindly.
- Preserve worktrees and local artifacts during any stop. Do not reset or clean
  another session's checkout.
