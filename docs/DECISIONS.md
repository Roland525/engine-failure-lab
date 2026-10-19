# Decision log

Checkpoint: **19 October 2026**. Decisions are append-only; correct one by adding a
new dated entry that supersedes it, not by silently rewriting history.

## Dated log

| Date       | Decision                                                                        | Rationale                                                                                                                                                                                                                            | Status                                             |
| ---------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| 2026-10-19 | **PR29 is merged as `8485d8b`.**                                                | The user explicitly authorized finishing PR29 so the saved implementation transfers completely. `8485d8b` is `Merge pull request #29 from Roland525/codex/s85-ignition-covers`; W5 independently verified the merged base.           | Accepted / verified                                |
| 2026-10-19 | **Project worker model is pinned to `opencode/deepseek-v4.1-flash-free`.**      | One configured model keeps the autonomous wave reproducible; per-session model changes must be recorded in AO and treated as a deviation.                                                                                            | **Superseded** by the model-architecture entry below |
| 2026-10-19 | **No new tunnel, DNS record, or hostname.**                                     | The existing Cloudflare tunnel and hostname are the public surface. Creating another exposure path would widen the security boundary and is not authorized.                                                                          | Accepted                                           |
| 2026-10-19 | **Browser, WebGL, Playwright, screenshot, and GPU-dependent gates stay local.** | GitHub-hosted runners cannot reproduce the local Chrome/WebGL environment used for visual, damage, replay, and responsive checks. W5 owns these gates.                                                                               | Accepted                                           |
| 2026-10-19 | **Hosted CI covers non-browser gates only.**                                    | CI runs install, typecheck, unit tests, harness, and build on Node 24. It does not replace local browser evidence.                                                                                                                   | Accepted / configured but not yet run on GitHub    |
| 2026-10-19 | **GitHub authentication is an external blocker.**                               | `gh` 2.102.0 is installed but not authenticated. No token exists in the repo or docs. `gh auth login` is interactive and must be performed by the user/owner.                                                                        | Blocked                                            |
| 2026-10-19 | **No force-push and no direct `main` edits.**                                   | Shared history and the production checkout must remain intact while multiple worktrees exist. Integration happens through reviewed branches/PRs only after authorization.                                                            | Accepted                                           |
| 2026-10-19 | **`supervisor.json` is the live state; repo docs are periodic checkpoints.**    | Runtime state must survive sessions and must not be rewritten into Git every cycle. Checkpoint documents summarize durable facts; they are not the live scheduler state.                                                             | Accepted / schema defined, runtime file present   |
| 2026-10-19 | **Do not claim deployment automation works yet.**                               | Hosting recovery/watchdog behavior is separately verified, but end-to-end build promotion and rollback automation are still being implemented by W6. Only observed hosting recovery may be reported as verified.                     | Accepted / limitation active                       |
| 2026-10-19 | **No new gameplay systems in this wave.**                                       | The current goal is integration, reliability, and finishing existing engine quality. Currency, career, mandatory challenges, new engines, open world, and framework rewrites remain out of scope unless the user changes priorities. | Accepted                                           |
| 2026-10-19 | **Worker model architecture: MiniMax primary with a verified free fallback chain.** | The `opencode/deepseek-v4.1-flash-free` free quota was exhausted, which silently froze the whole first wave. The new architecture pins `opencode/minimax-m3.1-flash-free` as primary and allows `opencode/longcat-2.5-preview-free` then `opencode/nemotron-3-ultra-free` as fallbacks, all three verified responsive and free by live probe. No paid model, no billing, no purchased credits. | Accepted / active (supersedes the deepseek pin)   |
| 2026-10-19 | **`opencode/glm-5.3-flash-free` was not used.**                                | It is listed as free but did not respond in two live probes, so it cannot be relied on for a worker that must execute turns. W5 and W6 therefore run on the nearest verified free alternatives (LongCat / Nemotron), and the substitution is recorded rather than hidden. | Accepted / degraded                               |
| 2026-10-19 | **A model change requires a replacement session.**                             | AO cannot change the model of a live session: `ao session switch-agent` refuses the same harness, and `exit-agent` + `resume-agent` keeps the original model override. The only supported remedy is `ao spawn --model …` with the same branch and worktree; the old session is terminated only after the replacement is verified. | Accepted                                          |
| 2026-10-19 | **Codex is an exceptional expert with a hard budget, not a quota bypass.**       | Codex runs `gpt-6.1-sol` at effort `high` via `codex-cli 0.163.0` with ChatGPT auth and no API billing. Budget is **2 invocations per rolling 24 h**, max 1 concurrent session. Escalation is allowed only after 3 failed free-model attempts, for a genuinely hard architectural/simulation/Three.js problem, or an unexplained serious regression — never to bypass a free-provider quota. | Accepted / budget-bounded                        |
| 2026-10-19 | **Legacy sessions `enginedurability-2` … `enginedurability-7` are retired as inert.** | Their free quota is exhausted, so they cannot execute turns. They must not receive tasks and no report should be expected from them. Their branches, worktrees, checkpoint backups and audit artifacts are **preserved**: the audit artifacts remain the authoritative source for the backlog. | Accepted / INERT_QUOTA_EXHAUSTED                 |
| 2026-10-19 | **Dispatch is gated by `dispatchEnabled`; the owner owns the START/STOP flag.** | Autonomous feature development stays off until the product owner sends START. The supervisor automation is enabled on a 20-minute RRULE but runs **monitoring-only** while the flag is `false`. STOP lets running tasks finish and checkpoint, discards nothing, and leaves production hosting, the watchdog and the health checks running without restarting the tunnel. | Accepted / flag currently `false`                 |
| 2026-10-19 | **Concurrency is capped at 2 heavy AI tasks, 1 full suite, 1 browser run, 1 Codex session.** | Heavy geometry/test work in parallel causes false timeouts and unreliable screenshots. One capacity slot stays free for W5's independent gate on a frozen head. Shared contract files keep a single writer. | Accepted                                          |

## Carried forward (unchanged)

These decisions were recorded earlier on 19 October 2026 and remain in force; they
are not restated here to keep one authoritative row per topic:

- **No new tunnel, DNS record, or hostname** — the existing Cloudflare tunnel and
  hostname are the only public surface.
- **CI local/browser split** — hosted CI covers non-browser gates only; browser,
  WebGL, Playwright, screenshot and GPU gates stay local and are owned by W5.
- **GitHub authentication is an external blocker** — `gh` 2.102.0 is installed and
  unauthenticated; no push, PR or merge until the owner runs `gh auth login`.
- **No force-push, no direct `main` edits, no new gameplay systems** — unchanged.

## Status vocabulary

- **Accepted** — decision is in force.
- **Accepted / configured but not tested** — implementation exists but the hosted or
  end-to-end path has not been exercised.
- **Accepted / verified** — an independent execution or inspection confirmed it.
- **Blocked** — progress requires a manual/external action.
- **Superseded** — replaced by a later dated entry.
