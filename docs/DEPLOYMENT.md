# Deployment, hosting and recovery

Checkpoint: **19 October 2026**. This document records the existing hosting stack
and the current limits. It does not authorize publication or a tunnel change.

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

## Current verified state

- W5 verified `http://127.0.0.1:4173/` and `https://engine.webproject.id.lv/` both
  returned HTTP 200 with `<title>ENGINE FAILURE LAB</title>` on the `8485d8b` build.
- The public asset hash matched the local build, so the tunnel was serving the
  fresh bundle rather than a stale one.
- W6 restored a missing origin/tunnel and recorded HTTP 200 again. Its health state
  at `2026-10-19T16:42:43Z` reports `overall: ok`.
- These checks were read-only HTTP/health checks. They are not proof that deployment
  automation exists.

## Deterministic watchdog and scheduled tasks (W6)

Runtime state is outside Git:

```text
%USERPROFILE%\.engine-failure-lab\
├── state\
│   ├── health.json
│   └── watchdog.json
├── logs\
│   ├── health.jsonl
│   ├── watchdog.jsonl
│   └── recovery-*.out/.err
└── watchdog.lock
```

| Task                    | Cadence                    | Action                 |
| ----------------------- | -------------------------- | ---------------------- |
| `EngineLab-Watchdog`    | every 5 minutes + at logon | `ops/watchdog.ps1`     |
| `EngineLab-HealthCheck` | every 15 minutes           | `ops/health-check.ps1` |

The watchdog takes a single-instance lock, requires a fresh health snapshot, and
performs bounded recovery of the local origin/tunnel using
`scripts/start-public.ps1`. It has a circuit breaker (3 consecutive failures or
3 recoveries/hour → 30-minute quarantine) and never kills a foreign listener.
`ops/README.md` in the W6 branch is the detailed operational reference; do not
duplicate it here.

**Current limitation:** the tasks currently point at the W6 branch worktree
(`C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-7\ops`).
After `ops/**` is merged to `main`, re-run `ops/install-tasks.ps1` from the primary
checkout so the tasks reference tracked files.

**AtStartup is not covered.** Registering a startup trigger requires administrator
elevation; the current user-level tasks use interval + logon triggers. Boot without
a user logon is not verified.

## Deployment process (current, manual)

1. Start from the intended clean commit on `main` (currently `8485d8b`).
2. Run the quality gates in `docs/QUALITY_GATES.md`; W5 independently verifies the
   frozen head.
3. `npm run build` into ignored `dist/`.
4. Only when publication is authorized, start/restore the existing origin/tunnel
   with `scripts/start-public.ps1`; do not run it merely to "check" a code change.
5. Verify `http://127.0.0.1:4173/` and the public URL return HTTP 200 with the
   expected title and fresh asset hash.

## Rollback (manual, not automated)

There is no verified one-command promotion/rollback system. A safe rollback is:

1. Check out/rebuild the last known-good commit; do not rewrite `main`.
2. Run the full gate on that commit.
3. Restart the origin/tunnel with the existing script.
4. Verify status/title/asset hash.

Do not claim rollback automation until W6 implements and verifies it end-to-end.

## Current limitations

- **Deployment automation is still being implemented by W6.** The watchdog restores
  hosting; it is not a build promotion or release system. Do not claim automated
  deployment, blue/green, canary, or one-command rollback.
- The W6 commit is local (`5171978`) and not pushed/merged as of this checkpoint.
- The W6 scheduled tasks point at the W6 worktree until `ops/**` reaches `main`.
- Hosted CI is not wired to deployment.
- No new tunnel, DNS record, hostname, or public port is authorized.

## Security boundary

- **Only the game site is public.** The local origin is on `127.0.0.1`; the existing
  tunnel exposes the game hostname only.
- **Never expose port 3001/3011 or AO APIs.** Port 3001 is the AO daemon; a
  pre-existing `cloudflared` quick tunnel for the AO daemon on 3011 is unrelated to
  the game and must not be repurposed or broadened.
- **No secrets in Git or docs.** Use the credentials path; never print, paste, or
  commit the credential file, tokens, pairing codes, or `.data`.
- **No process killing.** Foreign listeners are reported, not terminated.
- **No elevation.** Current-user, limited tasks; admin-only startup work is left to
  the user/owner.
