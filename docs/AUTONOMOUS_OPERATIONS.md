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

## 10. Codex escalation policy (exceptional expert only)

Escalate to Codex only when: three meaningful free-model attempts failed, or an
architectural/simulation/Three.js problem is genuinely hard, or a serious
regression is unexplained. **Codex is not a way to bypass a free-provider quota.**

- Budget: **max 2 invocations per rolling 24 h** (track `codex.used24h` and
  `codex.lastInvocations[]`).
- Concurrency: **max 1** Codex session at a time.
- Model/effort: `gpt-6.1-sol`, reasoning effort `high`; CLI `codex-cli 0.163.0`;
  ChatGPT account auth, **no API billing**.
- Give Codex only the relevant files, logs, prior attempts and acceptance criteria —
  never the whole repository.
- Prefer diagnosis / focused plan; implementation only if the free worker still
  cannot finish.
- Codex works in its own task-specific workspace and must pass the same QA gates.
- If Codex hits its subscription quota: stop, mark the task deferred, continue other
  work. Never bypass the quota.

## 11. Reporting

### Per-cycle

Write the live state: timestamp, base SHA, session statuses, active/blocked tasks,
last checkpoint, deployment state, recovery counters and next wake time. No
narrative duplication.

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
