# Deployment, hosting and recovery

Checkpoint: **19 October 2026** (V2 rebuild). This document records the existing
hosting stack and the current limits. It does not authorize publication or a
tunnel change.

## Current hosting

| Item                    | Value                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| Public site             | `https://engine.webproject.id.lv/`                                                                           |
| Local production origin | `http://127.0.0.1:4173/`                                                                                     |
| Server                  | `http-server` serving the built `dist/` directory; `-c-1`, no directory listing, dotfiles disabled           |
| Tunnel                  | Existing Cloudflare Tunnel configured in `C:\Users\super\.cloudflared\engine-lab.yml`                        |
| Tunnel ID               | `33dd3150-6097-4c70-94d2-47d08d686391` (already referenced by `scripts/start-public.ps1`)                    |
| Production checkout     | `C:\Users\super\Desktop\enginedurability` on `main`                                                          |
| Start/restore script    | `scripts/start-public.ps1`                                                                                   |
| Credentials             | Path only: `%USERPROFILE%\.cloudflared\engine-lab.yml`. **Never read, print, copy, or commit its contents.** |

`scripts/start-public.ps1` requires an existing `dist/index.html`. It serves that
build on `127.0.0.1:4173`; if the engine tunnel process is missing, it starts the
**existing** config/tunnel. It does not create a hostname or DNS record.

## Current deployed state

| Item              | Value                                                                              | Label       |
| ----------------- | ---------------------------------------------------------------------------------- | ----------- |
| Deployed commit   | `8485d8b8192c342b292d402032e9eb0897fb7db6` (PR29 merge)                             | `VERIFIED`  |
| Deployed at       | `2026-10-19T16:53:25Z`                                                             | `VERIFIED`  |
| Release path      | `C:\Users\super\.engine-failure-lab\releases\20261019T165311Z-8485d8b`              | `VERIFIED`  |
| Public response   | HTTP 200, `<title>ENGINE FAILURE LAB</title>`                                       | `VERIFIED`  |
| Local origin      | HTTP 200, expected title                                                            | `VERIFIED`  |
| Duplicate engine tunnels | `0`                                                                            | `VERIFIED`  |
| Source of truth   | `C:\Users\super\.engine-failure-lab\state\deploy.json`                              | —           |

The deployed build is the `8485d8b` tree, served from the production checkout's
`dist\index.html` (written `2026-10-19T16:53:22Z`). This is a hosting fact, not
authorization for future publication.

### Deploy / rollback record

`state\deploy.json` history, in order:

| Time (UTC)        | Action              | Commit    | Result                                   |
| ----------------- | ------------------- | --------- | ---------------------------------------- |
| `16:49:16`        | dry-run             | —         | no state change                          |
| `16:49:17`        | rollback refused    | —         | refused (nothing to roll back to)        |
| `16:50:47`        | deploy              | `5171978` | deployed                                 |
| `16:51:05`        | rollback            | —         | rolled back to the `8485d8b` baseline    |
| `16:51:53`        | deploy              | `8485d8b` | deployed                                 |
| `16:53:00`        | deploy              | `8485d8b` | **recorded as `broken`** (reused the previous release path) |
| `16:53:25`        | deploy              | `8485d8b` | deployed — current release               |

A deploy → rollback → deploy cycle is therefore **VERIFIED**. One intermediate
entry is recorded as `broken` and was superseded 25 seconds later by a successful
deploy; the public site has served HTTP 200 since.

## Deterministic watchdog and scheduled tasks (W6)

Runtime state and scripts live outside Git:

```text
C:\Users\super\.engine-failure-lab\
├── ops\                  runtime copies of the ops scripts (not tracked in Git)
├── state\
│   ├── deploy.json
│   ├── health.json
│   ├── supervisor.json
│   └── watchdog.json
├── logs\
│   ├── deploy.jsonl
│   ├── health.jsonl
│   ├── watchdog.jsonl
│   └── recovery-*.out/.err.log
├── releases\             timestamped release directories
├── reports\              daily report output
└── watchdog.lock
```

| Task                    | Cadence                    | State     | Last result |
| ----------------------- | -------------------------- | --------- | ----------- |
| `EngineLab-Watchdog`    | every 5 minutes + at logon | `Ready`   | `0`         |
| `EngineLab-HealthCheck` | every 15 minutes           | `Ready`   | `0`         |
| `EngineLab-DailyReport` | 08:00 daily                | `Ready`   | `0`         |

The tasks run current-user, limited privilege, `MultipleInstances=IgnoreNew`,
`ExecutionTimeLimit=10 min`, `StartWhenAvailable`, and run on battery.

The watchdog takes a single-instance lock, requires a fresh `health.json`, and
performs bounded recovery of the local origin/tunnel. Its circuit breaker is
3 consecutive failures or 3 recoveries per hour → 30-minute quarantine. It never
kills a foreign listener.

Recovery is **VERIFIED**: `state\watchdog.json` records 3 recoveries, each with
`verifiedHealthy: true` — `16:29:03Z` and `16:35:47Z` (`origin-down`) and
`19:33:46Z` (`origin-and-tunnel-down`). `consecutiveFailures` is `0` and
`quarantineUntilUtc` is `null`. The 3-failure / 3-per-hour threshold path itself
has never been triggered, so the circuit breaker is `CONFIGURED BUT NOT TESTED`.

### ops/ script provenance — drift risk

| File                 | In Git (`5171978`) | Runtime copy | Note                                        |
| -------------------- | ------------------ | ------------ | ------------------------------------------- |
| `ops/README.md`      | yes                | yes          | —                                           |
| `ops/watchdog.ps1`   | yes                | yes          | runtime copy differs in size from the tracked source |
| `ops/health-check.ps1` | yes             | yes          | runtime copy differs in size from the tracked source |
| `ops/install-tasks.ps1` | yes            | yes          | —                                           |
| `ops/deploy.ps1`     | **no**             | yes          | uncommitted in the legacy W6 worktree only   |
| `ops/rollback.ps1`   | **no**             | yes          | uncommitted in the legacy W6 worktree only   |
| `ops/lib-deploy.ps1` | **no**             | yes          | uncommitted in the legacy W6 worktree only   |
| `ops/daily-report.ps1` | **no**           | yes          | uncommitted in the legacy W6 worktree only   |

The scheduled tasks execute the **runtime copies** under
`C:\Users\super\.engine-failure-lab\ops`, not the tracked sources in a worktree.
The runtime copies of `watchdog.ps1` and `health-check.ps1` are **not byte-identical**
to the versions in `5171978`, and four operational scripts are not in Git at all.
W6 owns re-syncing and committing `ops/**`; until then the tracked tree is not the
authoritative source of what actually runs. Treat this as a known gap, not as a
verified deployment pipeline.

**AtStartup is not covered.** Registering a startup trigger requires administrator
elevation; the current user-level tasks use interval + logon triggers. Boot without
a user logon is not verified.

## Deployment process (current, manual)

1. Start from the intended clean commit on `main` (currently `8485d8b`).
2. Run the quality gates in `docs/QUALITY_GATES.md`; W5 independently verifies the
   frozen head.
3. `npm run build` into ignored `dist/`.
4. Only when publication is authorized, promote the build with
   `ops\deploy.ps1` (which records the release path and commit in
   `state\deploy.json`); do not run deployment scripts merely to "check" a code
   change.
5. Verify `http://127.0.0.1:4173/` and the public URL return HTTP 200 with the
   expected title and fresh asset hash.

## Rollback

`ops\rollback.ps1` restores the previous release directory and records the action
in `state\deploy.json`. The cycle was exercised successfully on 19 October 2026
(see the history table). Manual rollback is therefore **VERIFIED** for the
exercised case.

Do not claim a one-command *automatic* promotion or rollback system: promotion is
triggered by an operator, and the scripts are not yet committed.

## Current limitations

- **No automatic promotion.** Nothing triggers a deploy on merge or on a schedule;
  an operator runs it.
- Four operational scripts (`deploy.ps1`, `rollback.ps1`, `lib-deploy.ps1`,
  `daily-report.ps1`) are **not in Git**, and the two runtime copies that differ
  from their tracked sources are a drift risk.
- `ops/**` has not reached `main`; it lives on W6's branches (`5171978`).
- The public site serves `8485d8b`; that is a hosting fact, not authorization.
- Hosted CI is not wired to deployment.
- No new tunnel, DNS record, hostname, or public port is authorized.

## Security boundary

- **Only the game site is public.** The local origin is on `127.0.0.1`; the existing
  tunnel exposes the game hostname only.
- **Never expose port 3001/3011 or AO APIs.** Port 3001 is the AO daemon; a
  pre-existing `cloudflared` quick tunnel for the AO daemon on 3011 is unrelated to
  the game and must not be repurposed or broadened. The health check reports it as
  an extra `cloudflared` process and never terminates it.
- **No secrets in Git or docs.** Use the credentials path; never print, paste, or
  commit the credential file, tokens, pairing codes, or `.data`.
- **No process killing.** Foreign listeners are reported, not terminated.
- **No elevation.** Current-user, limited tasks; admin-only startup work is left to
  the user/owner.
