# ops/ — hosting reliability (W6)

Deterministic, AI-free operations for the ENGINE FAILURE LAB public game. These
scripts keep the **existing** hosting stack alive: the local production origin
on `http://127.0.0.1:4173/` and the existing Cloudflare tunnel
`https://engine.webproject.id.lv/`.

They are versioned in Git (`ops/`). All runtime state and logs live **outside**
Git under `%USERPROFILE%\.engine-failure-lab\`.

## Files

| File | Purpose |
| --- | --- |
| `ops/health-check.ps1` | Read-only deterministic checks; writes JSON state. Exits `0` ok, `1` degraded, `2` down. |
| `ops/watchdog.ps1` | Single-instance, bounded recovery with a circuit breaker. Exits `0` healthy or recovered, `2` unhealthy/quarantined. |
| `ops/deploy.ps1` | Controlled production deploy: build → validate → archive → switch → watch the origin → verify → auto-restore on failure. |
| `ops/rollback.ps1` | Restore the last known-good release and verify it. Refuses when nothing verified exists. |
| `ops/daily-report.ps1` | Deterministic daily infrastructure report (Markdown + JSON) under `reports\`. |
| `ops/lib-deploy.ps1` | Shared deploy/rollback helpers (validation, directory switch, release marker, origin probe, state). Dot-sourced by both. |
| `ops/lib-reliability.ps1` | Shared writer for the durable reliability log (`logs\reliability.jsonl`). Dot-sourced by the tick, the deploy and the watchdog. |
| `ops/install-tasks.ps1` | Registers/removes the current-user Scheduled Tasks. No elevation. |
| `ops/cleanup-sessions.ps1` | Reclaims terminated AO sessions' worktrees (dry-run supported). Skips dirty worktrees, preserves branches. Logs to `logs\cleanup.jsonl`. |
| `ops/supervisor-tick.ps1` | Supervisor reconciliation tick (every 15 min). Runs health check; spawns AI tick only when dispatchEnabled=true, health degraded, or -ForceAiTick. Terminates and reclaims its own tick session. No model call when idle. Logs to `logs\supervisor-tick.jsonl`. |
| `ops/codex-escalate.ps1` | Deterministic gate for the Codex **CTO / Strategic Technical Architect** session. Enforces the CTO budget (4 invocations per rolling 24 h = 3 strategy + 1 emergency reserve) and concurrency (max 1). Spawns a Codex session only when the gates pass. Read-only usage query with `-StatusOnly`. Logs to `logs\codex-escalations.jsonl`. |
| `ops/stall-check.ps1` | Deterministic, AI-free stall detector. For every ACTIVE task it reports the hours since the last **substantive artefact** (a new commit on the owner's branch, a new/updated worker report artifact, or a changed acceptance-relevant file in the owner's worktree) and flags `STALLED` past `-StallHours` (default 4). Read-only against the repository; writes only `state\stall-check.json` and `logs\stall-check.jsonl`. |
| `ops/verify-deploy.ps1` | Isolated verification harness for `ops\deploy.ps1`: its own port, release/staging directories and state directory, no tunnel. Modes `normal`, `forced-kill` (the incident, reproduced safely) and `negative` (an invalid staged release). It fails when the live origin or the public URL is not 200. |
| `ops/README.md` | This document. |

Supporting (unchanged) production script: `scripts/start-public.ps1` — serves
`dist/` on port 4173 and starts the existing tunnel **only if** the tunnel
process is missing. The watchdog reuses it and never reimplements tunnel setup.

## Runtime state and logs (outside Git)

```
%USERPROFILE%\.engine-failure-lab\
├── state\
│   ├── health.json          latest health snapshot (machine readable, schema 1)
│   ├── watchdog.json        watchdog state: failures, quarantine, recovery history
│   ├── deploy.json          deployment state: deployed/previous commit, release paths
│   ├── live-backups\        parked live releases of the deploy (outside the repository)
│   ├── supervisor-tick.json supervisor tick state
│   ├── supervisor.json      supervisor state (includes the codex CTO budget)
│   ├── stall-check.json     last stall check (per ACTIVE task, STALLED flags)
│   ├── codex-escalate.json  outcome of the last Codex escalation attempt
│   ├── codex-last-result.md last Codex escalation artifact
│   └── supervisor-tick.lock single-instance lock of the supervisor tick
├── logs\
│   ├── health.jsonl         one JSON line per health run
│   ├── watchdog.jsonl       one JSON line per watchdog event
│   ├── deploy.jsonl         one JSON line per deploy/rollback event
│   ├── cleanup.jsonl        one JSON line per session cleanup run
│   ├── supervisor-tick.jsonl one JSON line per supervisor tick
│   ├── codex-escalations.jsonl one JSON line per Codex escalation
│   ├── stall-check.jsonl    one JSON line per stall check
│   ├── reliability.jsonl    recovered failures (incident / cause / recovery / verification)
│   └── recovery-*.out/.err  raw output of the last recovery attempts
├── releases\                archived releases (durable copies, rollback source)
│   ├── <stamp>-<sha>\       a release built and deployed by ops\deploy.ps1
│   ├── <stamp>-baseline-*\   the live dist captured before the first deploy
│   └── <stamp>-rolledback-from-*\  content replaced by a rollback
├── reports\
│   ├── daily-<yyyy-MM-dd>.md / .json
│   └── latest.md / latest.json
├── build\                   temporary detached worktrees used to build a -Ref
├── watchdog.lock            single-instance lock file
└── state\deploy.lock        single-instance lock of the deploy
```

`state\health.json` keys: `schema`, `source`, `timestampUtc`, `host`, `user`,
`overall` (`ok` / `degraded` / `down`), `failing[]`, `durationMs`, `checks`
(`aoDaemon`, `localOrigin`, `publicSite`, `tunnel`, `disk`, `memory`, `build`,
`lastCheckpoint`), `repoRoot`.

`state\watchdog.json` keys: `consecutiveFailures`, `quarantineUntilUtc`,
`lastHealthyUtc`, `lastRecoveryUtc`, `lastRecoveryOutcome`, `recoveryHistory[]`.

`state\deploy.json` keys: `schema`, `source`, `timestampUtc`, `deployedCommit`,
`releasePath`, `liveBackupPath` (the parked live release under
`state\live-backups\`), `previousCommit`, `previousReleasePath`, `status`,
`lastAttempt`, `lastError`
(`deployed` / `deployed_pending_origin` / `deploy_failed` / `broken` / `rolled-back` / `rollback-failed-restored`).

## What the watchdog does per run

1. Takes the single-instance lock (a concurrent run logs `skipped-locked` and exits).
2. Runs `ops/health-check.ps1` and requires a *fresh* `health.json`.
3. If the local origin **or** the existing tunnel is down, runs
   `scripts/start-public.ps1` once and re-verifies.
4. Circuit breaker (both are configurable):
   - `-FailureThreshold 3` consecutive unhealthy runs → quarantine `-QuarantineMinutes 30`.
   - `-MaxRecoveriesPerHour 3` → quarantine.
5. Appends every attempt, outcome and recovery log path to `logs\watchdog.jsonl`.

It never kills a process. If port 4173 is held by a foreign application
(it page check fails but a listener exists) it logs
`non-recoverable-foreign-listener`, quarantines, and leaves the process alone.

### Watchdog rule for a deploy that leaves the origin down

When the local origin is down **and the last deploy is recent** (within
`-DeployRecoveryWindowMinutes`, default 30), the outage is treated as
deploy-induced:

* the recovery is attempted **in the same cycle** — the watchdog does not wait
  for the next 5-minute cycle;
* the failure does **not** count towards the consecutive-failure breaker (a
  deploy is not a failing host), but the hourly recovery cap still applies;
* the recovery reason becomes `deploy-origin-down` instead of `origin-down`;
* after the recovery the watchdog checks that the **deployed release** is live
  again (the release marker of the deployed release must be served) and writes
  the recovery to `logs\reliability.jsonl`, so it appears in the next daily
  report as a recovered failure.

The deploy itself already restarts the origin when it notices the death
during its settle window. This rule is the second line of defence for an
origin that dies *after* the deploy run has finished.

## Scheduled tasks

Registered by `ops/install-tasks.ps1` in the current user's task folder:

| Task | Triggers | Action |
| --- | --- | --- |
| `EngineLab-Watchdog` | every 5 min, at logon | `ops/watchdog.ps1` |
| `EngineLab-HealthCheck` | every 15 min | `ops/health-check.ps1` |
| `EngineLab-DailyReport` | daily at 08:00 | `ops/daily-report.ps1` |
| `EngineLab-SessionCleanup` | daily at 03:30, every 60 min | `ops/cleanup-sessions.ps1` |
| `EngineLab-SupervisorTick` | every 15 min, at logon | `ops/supervisor-tick.ps1` |
| `EngineLab-StallCheck` | every 60 min, at logon | `ops/stall-check.ps1` |

Principal: current user (`super`), `RunLevel Limited`, `LogonType Interactive`.
Behaviour: `MultipleInstances=IgnoreNew`, `ExecutionTimeLimit=10 min`,
`StartWhenAvailable`, runs on battery.

> **AtStartup trigger requires elevation.** Windows denies non-admin
> registration of a startup trigger, so `install-tasks.ps1` skips it and prints
> a note. Boot coverage is the 5-minute interval plus the logon trigger. If the
> machine boots and nobody logs in, no user-level watchdog can run without an
> administrator-created task or a service — that step is left to the user.

### Register / verify / remove

```powershell
# register (defaults resolve the repo and ops dirs automatically)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\install-tasks.ps1

# preview only
powershell -NoProfile -ExecutionPolicy Bypass -File ops\install-tasks.ps1 -DryRun

# verify
Get-ScheduledTask -TaskName 'EngineLab-*' | Format-Table TaskName, State
Get-ScheduledTaskInfo -TaskName 'EngineLab-Watchdog' | Format-List LastRunTime, LastTaskResult, NextRunTime

# run once by hand
Start-ScheduledTask -TaskName 'EngineLab-Watchdog'

# disable (keeps the definition) / re-enable
Disable-ScheduledTask -TaskName 'EngineLab-Watchdog','EngineLab-HealthCheck'
Enable-ScheduledTask  -TaskName 'EngineLab-Watchdog','EngineLab-HealthCheck'

# remove
Get-ScheduledTask -TaskName 'EngineLab-Watchdog','EngineLab-HealthCheck','EngineLab-DailyReport' | Unregister-ScheduledTask -Confirm:$false
# or
powershell -NoProfile -ExecutionPolicy Bypass -File ops\install-tasks.ps1 -Uninstall
```

`LastTaskResult` values seen in practice: `0` = script exited 0; `1` = health
check degraded or daily report has blockers; `2` = watchdog down/quarantined.
`267011` before the first run means "task has not run yet".

## Deployment, rollback and daily report

`state\deploy.json` → `status` describes the **active release**, and the last
attempt is recorded **separately** in `lastAttempt` / `lastError`:
| Field | Meaning |
| --- | --- |
| `status` | `deployed` — the active release is live and verified (local **and** public answer 200 with the expected title); `deployed_pending_origin` — a release was switched in but the verification has not passed yet; `deploy_failed` — the active release really is broken (the origin does not serve it) |
| `lastAttempt` | the last attempt as a record: `atUtc`, `action`, `mode` (`production`/`verification`), `targetCommit`, `outcome`, `exitCode`, `error`, and the active commit/release/backup it left behind |
| `lastError` | the error of the last failed attempt (`null` after a successful one) |

So a refused or failed attempt never makes the active release look broken: the status stays
`deployed` (the working release is still live) and the failure shows up in `lastAttempt.outcome`
(`refused-invalid-release`, `refused-origin-down`, `failed`, `restored-after-failure`, `broken`,
`refused-live-target`) and in `lastError`.

The history (`state\deploy.json` → `history[]`, the last 50 entries) is **migrated in the script**:
the entries that were written before this split put `deploy_failed` into the history although the
active release stayed live, and a stale failure must not read as a broken deployment. The
migration rewrites those entries to the status of the active release and moves the failure into
`lastOutcome` / `lastError`, with the reason taken from `logs\deploy.jsonl`.

### Verifying a deploy — never against the live site

> **The public game is not a test bed.** An earlier verification run of this script killed the
> live origin on port 4173 right after the release switch; the public URL answered 502 Bad
> Gateway for about 20 seconds (and for about 45 seconds in an earlier run) until the deploy's own
> self-heal brought the origin back. The incident is recorded in `logs\reliability.jsonl` as
> `deploy-verification-took-the-live-origin-down`.

All deploy verification therefore runs against an **isolated origin**, through
`ops\verify-deploy.ps1`:

```powershell
# a plain deploy against an isolated origin (port 4273, own dirs, own state, no tunnel)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode normal

# the incident itself: the isolated origin is killed right after the release switch
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode forced-kill

# the negative case: the staged release has no index.html, the deploy must refuse
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode negative

# a transient npm cache error: the first install fails, the deploy must retry and succeed
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode install-flaky

# every install fails: the deploy must refuse with the npm output visible
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode install-broken

# with the deterministic release-candidate gate before the deploy
powershell -NoProfile -ExecutionPolicy Bypass -File ops\verify-deploy.ps1 -Mode normal -RunGate
```

The harness gives the isolated origin its own port (4273), its own live and staging directories,
its own state/log/release/backup directories and **no tunnel at all**; the deploy runs with
`-SkipPublicCheck` so it never probes the live public URL. The harness probes the live origin and
the public URL before and after every run and **fails the verification if either of them is not
HTTP 200**.

The deploy itself enforces this: a run with `-Verification` is **refused** (exit `3`, nothing
built, nothing switched, `deploy.json` not touched) when it would target

* the live origin port (`4173`),
* the live release path (`<repo>\dist`, or the release the live state points at), or
* the live state directory.

Only the final, verified script may be exercised against the live runtime, and then only as a
single controlled smoke that leaves local and public at 200 with the watchdog armed.

### Deploy

```powershell
# deploy the current checkout HEAD
powershell -NoProfile -ExecutionPolicy Bypass -File ops\deploy.ps1

# deploy a specific commit/ref (built in a temporary detached worktree)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\deploy.ps1 -Ref 8485d8b

# look before you leap - against an ISOLATED origin (a dry run or a
# verification run must never target the live runtime, see below)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\deploy.ps1 -DryRun `
  -LocalPort 4273 -LivePath C:\temp\verify\dist -StagePath C:\temp\verify\dist.next `
  -StateDir C:\temp\verify\state
```

> **A dry run or a verification run that targets the live runtime is refused** (exit `3`, nothing
> built, nothing switched, `deploy.json` not touched). The script detects that the run would use
> the live origin port (`4173`), the live release path or the live state directory, and says so.
> Only a real, intended deployment may touch the live runtime.

> **Pre-existing `dist.live-backup-*` directories in the checkout are reported, never removed.**
> A deploy may only ever remove the exact backup path it created in the current run — and it does
> not even do that: the parked backups are kept under `<StateDir>\state\live-backups\`. Every run
> lists the foreign backups it found in the repository root (`foreign-live-backups` in
> `logs\deploy.jsonl`) and leaves them alone.

> The live release is parked **outside the repository**, under
> `<StateDir>\state\live-backups\dist-live-backup-<stamp>`. A deploy therefore
> never leaves an untracked directory in the checkout, and the parked backup is
> kept: it is the ready-to-restore previous release and
> `state\deploy.json` → `liveBackupPath` points at it. The durable copies live
> under `<StateDir>\releases\`.
>
> **The deploy removes no backup at all** — not even the one it parked itself.
> That is stronger than "remove only the backup this run created", it satisfies
> MAIN's order that the live backup *stays*, and it means a backup this deploy
> did not create can never be deleted by it. Nothing inside the repository
> working tree is ever removed either: the cleanup only touches the staging
> directory of this run and the legacy `dist.failed-<stamp>` park. A
> `dist.live-backup-*` directory in the checkout (for example the protected one
> of an earlier run) is never matched by any pattern in these scripts.

What it does, in order:

1. Refuses to run unless the tracked working tree is clean. It never resets,
   forces, checks out or rewrites `main`; a `-Ref` other than HEAD is built in a
   throwaway detached worktree under `build\`, which is removed afterwards.
2. Takes the **deploy lock** (`state\deploy.lock`, an exclusive file handle).
   A second deploy that runs at the same time is refused with exit `3`: two
   interleaved directory switches are exactly what takes the origin down.
3. `npm ci`, `npm exec -- tsc --noEmit`, then `vite build --outDir <repo>\dist.next`.
   The live `dist/` keeps serving during the whole build. Every step runs
   detached with **its output captured** (`logs\build-<step>-<stamp>.out.log` /
   `.err.log`), so a failure carries the real reason — the npm stderr tail —
   and not only an exit code. The tail ends up in `logs\deploy.jsonl` and in the
   failed attempt in `state\deploy.json`.
   * **The install is retried once** after a short backoff: several workers run
     `npm ci` in the same checkout at the same time, and a transient npm cache
     or registry error must not abort a release.
   * **The install uses an isolated npm cache** (`<StateDir>\state\npm-cache`,
     `-NpmCacheDir`) instead of the shared one every worker in every worktree
     writes to, and it is serialized by an install lock
     (`<StateDir>\state\install.lock`).
4. Validates the staged release: `index.html` exists, carries
   `<title>ENGINE FAILURE LAB</title>`, every `./...` asset it references exists,
   and the release has more than a trivial number of files.
5. Archives the incoming release and the currently live release under
   `releases\`, then switches by renaming sibling directories on one volume
   (`dist` → `<StateDir>\state\live-backups\dist-live-backup-<stamp>`,
   `dist.next` → `dist`). The tunnel is **not** restarted: an ordinary asset
   deployment never touches it.
6. **Watches the origin for a settle window** (`-SettleSeconds`, default 12 s,
   probed every `-OriginProbeIntervalSec` seconds). Every probe must see the
   origin still **listening** on the port and still serving the **new**
   `index.html` — the new release is identified by its asset references (the
   release marker), because the title is identical in every build. If a probe
   fails, the origin died with the switch: it is restarted through the
   existing `scripts\start-public.ps1` path and verified again.
7. Verifies `http://127.0.0.1:4173/` and the public URL (HTTP 200 + title).
   **The status only becomes `deployed` when both answer 200 with the expected
   title** — a deploy never reports success while the local origin is down.
   On failure it puts the parked previous release back automatically, restarts a
   dead origin and records `deploy_failed`.
8. Writes `state\deploy.json` (deployed commit, previous commit, release paths,
   timestamps, status) and appends to `logs\deploy.jsonl`. A recovery during
   the deploy is also written to `logs\reliability.jsonl`, so it shows up in
   the next daily report as a recovered failure.

`state\deploy.json` → `status` tells the truth at every moment:

| Status | Meaning |
| --- | --- |
| `deployed` | local **and** public answered 200 with the expected title; the release is live |
| `deployed_pending_origin` | the release is switched in, but the origin/public verification has not passed yet. It is written right after the switch, so a deploy that dies half-way cannot leave a false `deployed` behind |
| `deploy_failed` | the active release really is broken — the origin does not serve it (the rollback could not restore a working release) |

A failed *attempt* never sets `deploy_failed`: the active release keeps its `deployed` status and
the failure is recorded in `lastAttempt` / `lastError` (see below).

Exit codes: `0` deployed, `3` refused before switching (dirty tree, bad ref,
invalid staged release, origin down, another deploy holds the lock), `4`
verification failed after the switch (previous release restored). Temporary
directories (`dist.next`, `build\release-*`, `dist.failed-*`) are cleaned up even on failure;
the parked live backups under `state\live-backups\` are **kept** (see above), and a
`dist.live-backup-*` directory left in the checkout by an older run is never touched.

Notes:
- A build is required, so run deploys from a shell where `node`/`npm` are on
  PATH (the AO worker shell qualifies; the Scheduled Tasks above do not run
  deploys).
- Deployment is entirely local and needs no GitHub authentication.
- The origin is restarted through a tiny wrapper script that runs in its own
  console. The server it starts lives for hours, and an inherited standard
  handle would keep the **caller's** output pipe open forever — the caller's
  shell would never see the end of the deploy output.

> **Incident 2026-10-19T23:28:43Z (recovered).** The supervisor deployed
> `0bbe24d`; the script reported `local=200 public=200`, but the local origin
> on port 4173 died right after the release switch, so the public URL returned
> **502 Bad Gateway** until the `EngineLab-Watchdog` task recovered it at
> 23:32:48Z. Two causes were in play: the deploy verified the origin with a
> single probe one second after the switch (far too early — the origin was
> still up at that moment), and a deploy that kills the origin was only
> noticed by the watchdog on its next 5-minute cycle. The fix is the settle
> window with the restart in steps 6–8 above, plus the watchdog rule
> [below](#watchdog-rule-for-a-deploy-that-leaves-the-origin-down). The
> recovery is recorded in `logs\reliability.jsonl` and appears in the daily
> report as a **recovered failure**.

### Deployment review (D1b) — required before this branch may be merged

The ops branch touches **deployment tooling** (`ops/deploy.ps1`, `ops/rollback.ps1`,
`ops/lib-deploy.ps1`, `ops/install-tasks.ps1`, `ops/watchdog.ps1`), so the **CI-only
exception never applies to it**: a green hosted CI run does not substitute for the
independent deployment review. Before the branch is merged, the reviewer (W5) has to:

1. **Run the CI** for the exact head that will be merged — green, nothing skipped.
2. **Verify the deploy/rollback semantics**:
   * `ops\deploy.ps1 -DryRun` prints the plan and changes nothing;
   * a real deploy of `main` leaves local **and** public at HTTP 200 with the
     expected title, and `state\deploy.json` ends at `status = deployed`;
   * the release switch never leaves an untracked directory in the checkout (the
     live backup is parked under `<StateDir>\state\live-backups\`);
   * `ops\rollback.ps1 -DryRun` refuses politely when there is nothing to roll
     back to, and a rollback puts the previous release back and verifies it.
3. **Rehearse a rollback** on the live site: deploy `main`, roll back with
   `ops\rollback.ps1`, check local + public 200 with the previous release, then
   deploy forward again and check the same. The rehearsal must leave
   `state\deploy.json` consistent with what is actually served.
4. **Scan the whole diff for credentials and dependency changes** — no secret,
   token, credential, key file, lockfile, package manifest, Dockerfile or CI
   workflow may appear in the diff, and no script may read or print the tunnel
   credential (only its path and the tunnel id are used).

The branch must contain `origin/main` before it is pushed (the 5b pre-push base
rule). The diff of this branch against `main` is `ops/**` only.


```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ops\rollback.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File ops\rollback.ps1 -DryRun
```

- Uses `state\deploy.json`. If `previousReleasePath` is missing or fails
  validation it **refuses** (exit `3`) instead of guessing.
- Archives the content it is rolling back from (`releases\<stamp>-rolledback-from-*`)
  so it can be deployed again, stages a copy of the previous release, validates
  it, switches, and verifies local + public HTTP 200 + title.
- On success the state is swapped: `releasePath` becomes the restored release and
  `previousReleasePath` becomes the rolled-back-from release, so a later
  `deploy.ps1` moves forward again. Status becomes `rolled-back`.
- If verification after the switch fails, the pre-rollback content is put back
  and the status becomes `rollback-failed-restored` (exit `5`).

### Daily report

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ops\daily-report.ps1
# optional: -NoRefresh (reuse state\health.json), -NoSessions
```

Writes `reports\daily-<yyyy-MM-dd>.md` and `.json`, plus `latest.md`/`latest.json`,
containing: overall status, local/public HTTP status, AO daemon readiness, AO
sessions summary (`ao session ls --json`), deployed commit + release path,
recovery count (total and last 24 h), quarantine state, disk and memory, and a
blockers list. Exit `1` when blockers exist, `0` otherwise. No AI calls.

The report also carries five separate sections:

| Section | Source |
| --- | --- |
| **Real game progress** | every finished task in `state\supervisor.json` — what changed in the game, not counters |
| **CTO decisions** | every Codex/CTO invocation: task id, mode (`strategy`/`emergency`), question, decision |
| **Codex invocations used** | total / strategy / emergency plus the remaining budget, recomputed from the same deterministic counter as `ops\codex-escalate.ps1` |
| **Detected stalls** | `state\stall-check.json`: task id, hours, cause, resolution |
| **Recovered failures** | `logs\reliability.jsonl`, `state\supervisor.json#incidents` and the watchdog recovery history: incident, cause, recovery action, verification |

### Session cleanup

```powershell
# preview only
powershell -NoProfile -ExecutionPolicy Bypass -File ops\cleanup-sessions.ps1 -DryRun

# run actual cleanup (reclaims terminated sessions' worktrees)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\cleanup-sessions.ps1

# with options
powershell -NoProfile -ExecutionPolicy Bypass -File ops\cleanup-sessions.ps1 -MaxRuns 3 -KeepNewest 5
```

What it does:
1. Calls `ao session cleanup -p enginedurability` (with `--dry-run` or `-y`).
2. AO daemon only reclaims **terminated** sessions — active sessions are never touched.
3. Worktrees with uncommitted changes are skipped by the daemon automatically.
4. Branch refs (`git branch`) are never deleted by AO cleanup.
5. Logs every run to `logs\cleanup.jsonl` with timestamp, exit code, cleaned/skipped sessions.
6. Supports `-DryRun` for preview, `-MaxRuns` for multiple cycles, `-KeepNewest` logged as a note (AO CLI does not support it directly).

Exit codes: `0` completed (cleaned or nothing to do), `1` AO CLI not found or unexpected error.

### Supervisor tick

```powershell
# preview only (idle path, no AI)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\supervisor-tick.ps1 -DryRun

# run actual idle tick (healthy + dispatchEnabled=false → no AI)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\supervisor-tick.ps1

# force AI tick (for testing or when dispatchEnabled=true)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\supervisor-tick.ps1 -ForceAiTick
```

**Spawn prompt**: The AI tick is spawned with a prompt that includes the runbook, the dispatch gate, and the GitHub auth status per runbook sections 1.9 and 5b: "Per runbook sections 1.9 and 5b: pushing feature branches and opening PRs IS allowed; merging is allowed ONLY under the 5b merge gate (green hosted CI for that head, W5 green independent gate for the same SHA, approved backlog scope, no dependency/deployment/secret changes); never force-push, never edit main directly."

What it does:
1. Acquires single-instance lock (`state\supervisor-tick.lock`) — see
   [Lock semantics](#lock-semantics-of-the-supervisor-tick) below.
2. Runs `ops/health-check.ps1` (deterministic, no AI session).
3. Reads dispatch gate from `state\supervisor.json` (`dispatchEnabled`).
4. **Idle path** (healthy + `dispatchEnabled=false`): writes no-op checkpoint to `state\supervisor-tick.json`, exits 0. **No AI session spawned.**
5. **AI tick path** (if `ForceAiTick`, health degraded, or `dispatchEnabled=true`):
   - Spawns one `opencode-v2` / `minimax-m3.1-flash-free` session with the runbook prompt.
   - Polls session (max 12 min) reading status from `.session.status` (not root), with **120 s startup grace period**; unknown/empty status is treated as non-terminal while in grace or if last known was `working`.
   - Never terminates a session whose status could not be read; after grace period with unreadable status, logs `unknown-after-grace` and leaves session running (reclaimed later by `EngineLab-SessionCleanup`).
   - Only terminates on positively reported terminal/idle state (`idle`, `terminated`, `completed`, `failed`, `error`, `crashed`).
   - Reclaims workspace (`ao session cleanup -p enginedurability -y`).
   - Never overlaps with another live `codex/supervisor-tick-*` session (skips with `skipped-busy`).
6. Atomically writes `state\supervisor-tick.json` (temp file + `[IO.File]::Replace` with real backup path, retry/backoff on contention, JSON validation before replace).
7. Logs every run to `logs\supervisor-tick.jsonl`; writes `state\supervisor-tick.json` (lastRunUtc, sessionId, durationSec, outcome, dispatchEnabled, healthOverall, aiSpawned).

Exit codes: `0` completed, `1` AO CLI missing / spawn failed / error, `2` lock conflict.

### Lock semantics of the supervisor tick

The lock file `state\supervisor-tick.lock` is a small JSON object:

```json
{ "startedUtc": "...", "acquiredUtc": "...", "lastHeartbeatUtc": "...", "pid": 1234, "sessionId": "enginedurability-38" }
```

* `acquiredUtc` — when this run took the lock.
* `startedUtc` / `lastHeartbeatUtc` — refreshed on every poll, so a healthy
  long-running cycle is never mistaken for an abandoned lock.
* `pid` — the tick driver process that owns the lock.
* `sessionId` — the AO tick session this run spawned (set after the spawn).

Three takeover paths, in this order:

1. **Dead-owner fast path.** If the lock names a `pid` that is no longer alive
   (`Get-Process -Id <pid>` returns nothing) **and** the owning AO session is
   gone (absent, terminated, or already in a terminal status such as `idle`),
   the lock is taken over **immediately**, whatever its age. The lock must be
   at least 2 minutes old before the dead-pid signal is trusted, so a recycled
   pid cannot be mistaken for the real owner. The log line is
   `Stale lock found (owner process dead), taking over` with the pid and the
   age, and a recovered-failure entry is appended to `logs\reliability.jsonl`.
2. **Stale window.** If no heartbeat was seen for `-StaleLockMinutes`
   (default **10**) minutes, the lock is stale and is taken over. The window is
   longer than a normal cycle but short enough that a lost cycle is not lost
   twice.
3. **Live lock.** Otherwise the lock is held: the run logs
   `Lock held by another run, skipping`, writes `outcome = skipped-locked` and
   exits 0. Genuinely concurrent runs are never displaced.

Two more rules keep the lock honest:

* **Heartbeat.** While the tick waits for its session, it rewrites
  `startedUtc`/`lastHeartbeatUtc` on every poll (and stops as soon as the
  lock is no longer owned by this process).
* **Release before the kill.** The driver releases the lock *before* it
  terminates its own tick session: that kill tears down the driver's process
  tree, so the `finally` block may never run. Without this rule a killed run
  leaves an orphaned lock behind.

> **Incident 2026-10-19/20 (recovered).** A tick run took the lock at
> 22:42:20Z and completed its work, but its owner process died with the tick
> session it was terminating, so the lock was never released. Four scheduled
> runs (22:57Z and later) logged `Lock held by another run, skipping` and the
> autonomous loop stayed idle for roughly 30 minutes while the schedule kept
> firing correctly. The 25-minute stale window delayed the takeover by two
> cycles. The fix is the three takeover paths above plus the heartbeat and the
> release-before-kill rule; the stale window was shortened from 25 to 10
> minutes. The recovery is recorded in `logs\reliability.jsonl` and shows up in
> the next daily report as a **recovered failure**.

### Codex CTO budget (4 per rolling 24 h = 3 strategy + 1 emergency)

The GPT-6.1-Sol Codex session is the **CTO / Strategic Technical Architect**: an
on-demand expert for strategy, architecture, hard problems and stall
diagnosis — never a permanent worker. `ops\codex-escalate.ps1` is the only
allowed path to spawn it, and it is fully deterministic.

Budget (one counter, one rolling 24 h window, computed from the preserved
history in `state\supervisor.json` → `codex.lastInvocations[]`):

| Bucket | Limit | Purpose |
| --- | --- | --- |
| total | 4 | every invocation, both modes |
| strategy | 3 | strategy, architecture, hard problems, unblocking a stall |
| emergency | 1 | reserved for critical recovery |

* Maximum **1** concurrent Codex session.
* The history is **appended to, never rewritten**: every existing entry stays
  untouched, and `codex.usedInCurrent24h` is recomputed from that history, so
  the counter survives restarts and script upgrades and is never reset to 0.
  Entries written before the mode split existed carry no `mode` and count as
  `strategy`.
* The installed Codex CLI config pins `gpt-6.1-sol` with effort `high` and
  authenticates with the existing ChatGPT account. **No API key, no paid API,
  no billing.** The spawn never passes `--model`.
* ChatGPT Plus limits are not bypassed. The history of already-used invocations
  is never reset.

```powershell
# read-only usage query - spends nothing
powershell -NoProfile -ExecutionPolicy Bypass -File ops\codex-escalate.ps1 -StatusOnly

# preview only (no Codex session spawned)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\codex-escalate.ps1 -TaskId "TASK-123" -Reason "..." -Context "..." -Mode strategy -DryRun
```

What it does:
1. Acquires single-instance lock (`state\codex-escalate.lock`, stale takeover after 25 min). Exit 5 if locked.
2. **Budget gate**: counts the preserved invocation history in the rolling
   window (default 24 h). The total limit is checked first, then the limit of
   the requested mode. A refusal logs and reports exactly which limit was hit:
   `refused-budget-total`, `refused-budget-strategy` or
   `refused-budget-emergency` — all exit **2**. Does not spawn.
3. **Concurrency gate**: `ao session ls --all --project enginedurability --json`; if any session with harness `codex` is `working` → **refuse**, log `refused-concurrent`, exit 3. Does not spawn.
4. **Escalation enabled check**: if `codex.escalationEnabled` is false → exit 4.
5. **Dry-run**: prints the decision with the remaining budget, spawns nothing, exits 0.
6. **Spawn** (only when both gates pass and not `-DryRun`):
   `ao spawn --project enginedurability --kind worker --harness codex --effort high --name "Codex Expert <TaskId>" --branch codex/codex-<taskid-lowercase>-<UTCstamp> --prompt "<context + question + acceptance criteria + constraints>"`
   - Does **not** pass `--model`: installed Codex CLI config already pins `gpt-6.1-sol` with `model_reasoning_effort = high`, authenticated with existing ChatGPT account (no API billing).
7. **Wait** for session to leave `working` (poll `ao session get <id> --json`, max 20 min), collect newest artifact (`*.md` in artifact dir) into `state\codex-last-result.md`, terminate session (`ao session kill <id>`), reclaim workspace (`ao session cleanup -p enginedurability -y`).
8. **Record** the invocation in `state\supervisor.json` → `codex.lastInvocations[]`
   (append `{atUtc, taskId, mode, sessionId, reason, model, effort, outcome,
   artifactPath}`), recompute `codex.usedInCurrent24h` from the preserved
   history, write atomically (temp file + replace, previous copy kept as
   `supervisor.json.bak`). Append a line to `logs\codex-escalations.jsonl` with
   `mode`, `taskId`, `reason`, `model` and `effort`. The outcome of the last
   attempt is also written to `state\codex-escalate.json`.

Exit codes: `0` invoked (or dry-run), `1` error, `2` refused-budget (total /
strategy / emergency), `3` refused-concurrent, `4` refused-disabled, `5` lock conflict.

**Policy on refusal**: When the gate refuses (budget or concurrency), the supervisor must mark the task `DEFERRED_CODEX_QUOTA`, preserve the branch/worktree, free the slot, and continue other work. Never burn retries on quota errors.

#### Emergency path

```
cause
  -> watchdog -> supervisor -> W6
       -> after 3 meaningful W6 attempts and a threat to autonomy:
          one Codex **emergency** invocation (the reserved 1)
       -> verify and resume
       -> if unsolved: preserve the state, mark BLOCKED, continue independent tasks
       -> if the model is limited: a verified free fallback, or wait
```

The emergency reserve is spent **only** on that path. It is never used to
re-ask a strategy question the team has not tried yet, and a second Codex call
on the same problem is forbidden until the team has tried the advice and new
substantial data exists.

### Stall check

```powershell
# default threshold: 4 hours without a substantive artefact
powershell -NoProfile -ExecutionPolicy Bypass -File ops\stall-check.ps1

# custom threshold, machine-readable output
powershell -NoProfile -ExecutionPolicy Bypass -File ops\stall-check.ps1 -StallHours 6 -Json
```

What it does:
1. Reads `state\supervisor.json` and selects every task whose status is
   `ACTIVE`.
2. For each of them it collects **durable evidence only**:
   * the commits on the owner's branch (`git log`, read-only),
   * the worker report artifacts of the owner's AO session
     (`~\.ao\data\artifacts\<session>\*.md`),
   * the changed **acceptance-relevant** files in the owner's worktree
     (`git status --porcelain`, filtered to `src`, `tests`, `scripts`, `docs`,
     `ops`, `public`).
3. Reports the task id, owner, branch, the age since the task became ACTIVE,
   the hours since the **last substantive artefact**, a `STALLED` flag when that
   age exceeds `-StallHours`, and a compact "what changed" list (commit SHAs +
   artifact names) so the supervisor can judge whether the work is objectively
   long-running and useful or stuck.
4. Writes `state\stall-check.json` and appends `logs\stall-check.jsonl`.

Commits, messages, test counts and hours worked are **not** progress by
themselves and are never used as a progress signal.

The script is read-only against the repository (git runs with
`--no-optional-locks` and only for `log`/`status`), writes exactly two files
and never calls an AI model. A stall never stops the other tasks: the
supervisor records it, keeps the slot free and continues the independent work.

### Manual operations

```powershell
# what is deployed right now
Get-Content "$env:USERPROFILE\.engine-failure-lab\state\deploy.json" -Raw

# deploy logs
Get-Content "$env:USERPROFILE\.engine-failure-lab\logs\deploy.jsonl" -Tail 20

# archived releases
Get-ChildItem "$env:USERPROFILE\.engine-failure-lab\releases"

# prune old archived releases (keep the ones named in deploy.json)
#   the current and previous release paths must be kept for rollback
```

## Manual operations

```powershell
# one health snapshot, human readable summary on stdout
powershell -NoProfile -ExecutionPolicy Bypass -File ops\health-check.ps1

# dry-run the watchdog (checks + state, never starts anything)
powershell -NoProfile -ExecutionPolicy Bypass -File ops\watchdog.ps1 -DryRun

# clear a quarantine (after fixing the cause)
$p = "$env:USERPROFILE\.engine-failure-lab\state\watchdog.json"
(Get-Content $p -Raw | ConvertFrom-Json) | ForEach-Object { $_.quarantineUntilUtc = $null; $_.consecutiveFailures = 0; $_ } |
    ConvertTo-Json -Depth 6 | Set-Content $p

# restore hosting by hand (reuses the existing tunnel; does not create one)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start-public.ps1
```

Useful parameters:

- `-StateDir <path>` — relocate runtime state (default `%USERPROFILE%\.engine-failure-lab`).
- `-StateDir <path>`, `-RepoRoot <path>`, `-Ref <ref>`, `-PublicUrl`,
  `-LocalPort`, `-HttpTimeoutSec`, `-PublicVerifyAttempts`, `-SettleSeconds`,
  `-OriginProbeIntervalSec`, `-OriginRestartAttempts`, `-OriginRestartTimeoutSec`,
  `-ReliabilityLogPath`, `-DeployLockPath`, `-LiveBackupRoot`, `-LivePath`,
  `-StagePath`, `-OriginStartScript`, `-SkipPublicCheck`, `-Verification`,
  `-NpmCacheDir`, `-NpmCliPath`, `-SkipInstall`, `-DryRun` (`deploy.ps1`).
- `-RepoRoot <path>` — production checkout (default `$env:ENGINE_LAB_REPO`, then
  `C:\Users\super\Desktop\enginedurability`, then the parent of `ops/`).
- `-PublicUrl`, `-LocalPort`, `-DaemonPort`, `-TunnelId`, `-HttpTimeoutSec`
  (`health-check.ps1`).
- `-FailureThreshold`, `-QuarantineMinutes`, `-MaxRecoveriesPerHour`,
  `-RecoveryTimeoutSec`, `-DeployRecoveryWindowMinutes`, `-DryRun`
  (`watchdog.ps1`).
- `-WatchdogIntervalMinutes`, `-HealthCheckIntervalMinutes`, `-SkipHealthCheck`,
  `-SkipDailyReport`, `-DailyReportTime`, `-TaskPrefix`, `-Uninstall`, `-DryRun`
  (`install-tasks.ps1`).
- `-DryRun`, `-MaxRuns`, `-KeepNewest`, `-ProjectId` (`cleanup-sessions.ps1`).
- `-ForceAiTick`, `-StateDir`, `-ProjectId`, `-RunbookPath`, `-LockPath`, `-StateFile`, `-LogPath`, `-ReliabilityLogPath`, `-MaxWaitSeconds`, `-StaleLockMinutes` (default 10), `-RepoRoot` (`supervisor-tick.ps1`).
- `-TaskId`, `-Reason`, `-Context`, `-Mode strategy|emergency`, `-BudgetHours`, `-StateDir`, `-RepoRoot`, `-DryRun`, `-StatusOnly`, `-MaxInvocations` (default 4), `-MaxStrategyInvocations` (default 3), `-MaxEmergencyInvocations` (default 1), `-MaxConcurrent`, `-LockPath`, `-SupervisorStateFile`, `-LogPath`, `-ResultFile`, `-StateFile`, `-MaxWaitSeconds`, `-StaleLockMinutes` (`codex-escalate.ps1`).
- `-StateDir`, `-RepoRoot`, `-ProjectId`, `-ArtifactsRoot`, `-WorktreesRoot`, `-StallHours` (default 4), `-MaxCommits`, `-AcceptancePaths`, `-SupervisorStateFile`, `-OutputPath`, `-LogPath`, `-Json` (`stall-check.ps1`).
- `-BudgetHours`, `-CodexTotalLimit` (4), `-CodexStrategyLimit` (3), `-CodexEmergencyLimit` (1) (`daily-report.ps1`).

## Security boundaries

- **Only the game site is public.** The scripts never open ports, never start a
  tunnel, never create a hostname or DNS record, and never expose the AO daemon,
  AI APIs, file managers or any other local port.
- **No credential handling.** No script reads or prints the cloudflared
  credential file or any token; only the config *path* and tunnel *id* (already
  committed in `scripts/start-public.ps1`) are used.
- **No model calls.** All checks are local, deterministic and cheap; no AI
  runtime is invoked.
- **Deploy needs no GitHub credentials.** `ops/deploy.ps1` builds from the local
  checkout (or a local ref) and never talks to a Git host; `gh` authentication is
  irrelevant to it.
- **Deploys never touch the tunnel.** `ops/deploy.ps1` and `ops/rollback.ps1`
  only switch the local `dist/` directory; the existing tunnel process is left
  running and is never created, restarted or reconfigured.
- **Least privilege.** Tasks run as the current user with `RunLevel Limited`. No
  administrator elevation, no service installation, no machine-wide changes.
- **No process killing.** Foreign port owners are reported, never terminated.
- Host and user names appear in local state/logs only; nothing is uploaded.

## Known gaps / follow-ups

- The scheduled tasks are registered against the **stable runtime copy**
  (`%USERPROFILE%\.engine-failure-lab\ops\`), not against a branch worktree.
  That copy is refreshed from the tracked `ops/` directory whenever the branch
  is published; **after the branch reaches `main`, re-run
  `ops/install-tasks.ps1` from the primary checkout**
  (`C:\Users\super\Desktop\enginedurability`) so the tasks reference the
  tracked copy instead of the runtime copy.
- `AtStartup` coverage needs an administrator-created task or service (see above).
- `EngineLab-SessionCleanup` is registered against the stable path but should be
  re-registered after the branch reaches `main` (same as other tasks).
- `EngineLab-SupervisorTick` is registered against the stable path but should be
  re-registered after the branch reaches `main` (same as other tasks).
- `EngineLab-StallCheck` is registered against the stable path but should be
  re-registered after the branch reaches `main` (same as other tasks).
- The dead-owner fast path of the supervisor tick trusts a dead `pid` only when
  the lock is at least 2 minutes old and the owning AO session is gone. A tick
  session that stays `working` after its driver died (a zombie session) is not
  taken over by the fast path; it is stopped by `EngineLab-SessionCleanup` or by
  the next scheduled run once the 10-minute stale window has passed.
- The native AO automation (`automation-d0240aad-...`) is **disabled** because its
  runs stay `running` until the session terminates, causing the next run to stay
  `pending` indefinitely. The Windows Task Scheduler driver (`supervisor-tick.ps1`)
  replaces it with a reliable local implementation using supported AO CLI commands.
- Deployment state tracking is release-directory based, not a calibrated
  content digest; validation is structural (title + referenced assets + file
  count). Adding a manifest/hash of `dist/` would make "known-good" provable
  rather than observed.
- `npm ci` is part of every deploy unless `-SkipInstall` is passed; it needs the
  local npm cache or registry access.
- The very first deploy has no recorded previous commit (the live `dist/` was
  not built by this pipeline), so `previousCommit` is `unknown` until the second
  deploy. The captured baseline is still a valid rollback target.
- The switch renames directories next to the live one; a request that lands in
  the few-millisecond window between the two renames can 404. Measured behaviour
  on this machine is fine (the running `http-server` holds no directory handle),
  but a reverse-proxy or versioned-path layout would remove the window entirely.
- The ordering of the W6 work is unchanged for the game itself: this directory
  adds no gameplay code and does not touch `src/**`.
- Observation, not started or changed by these scripts: a pre-existing
  `cloudflared` quick tunnel started by the AO daemon exposes
  `http://127.0.0.1:3011` (the AO daemon's own UI port). It is unrelated to the
  game tunnel and is left untouched here; its removal is an AO/operator decision.