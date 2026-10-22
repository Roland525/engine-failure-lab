# AI team, sessions and ownership

Checkpoint: **19 October 2026** (V2 rebuild). This is the coordination roster for the
autonomous wave. Product truth remains in `AGENTS.md`, `docs/AI_HANDOFF.md`,
`docs/PROJECT_CONTEXT.md`, `docs/ARCHITECTURE.md`, `docs/KNOWN_ISSUES.md`, and the
code/tests; this file does not replace them.

Live runtime truth is `C:\Users\super\.engine-failure-lab\state\supervisor.json`.
This file is the durable, human-readable roster. When the two disagree, the live
state file wins and this file is corrected in the next checkpoint.

## Why the team was rebuilt

The first wave ran on `opencode/deepseek-v4.1-flash-free`. That provider's free
quota was exhausted, so the old sessions could no longer execute turns and the
wave stalled. AO **cannot** change the model of a live session (`ao session
switch-agent` refuses the same harness; `exit-agent` + `resume-agent` keeps the
original model override). The only supported remedy is a **replacement session**
with a new model.

The legacy sessions `enginedurability-2` … `enginedurability-7` are therefore
**inert** (`INERT_QUOTA_EXHAUSTED`). They must not receive tasks. Their branches
and worktrees are **preserved** — see "Preserved legacy work" below.

## Agent harness and model

| Item                            | Value                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Orchestrator                    | AO session `enginedurability-1`                                                                          |
| Worker harness                  | `opencode-v2`                                                                                            |
| Primary worker model            | `opencode/minimax-m3.1-flash-free`                                                                       |
| Fallback chain                  | `opencode/minimax-m3.1-flash-free` → `opencode/longcat-2.5-preview-free` → `opencode/nemotron-3-ultra-free` |
| CTO / strategic expert          | `opencode`-hosted workers; CTO is `gpt-6.1-sol` (effort `high`) via the Codex CLI — **on demand**, never a permanent worker |
| Model change mechanism          | Replacement session only (`ao spawn --model …`); a live session's model is immutable                    |
| Paid models                     | None used; no billing enabled, no credits purchased                                                      |
| Session isolation               | One AO session per worktree; no shared checkout edits                                                    |
| Delegation policy               | The orchestrator dispatches bounded tasks to AO worker sessions; workers do not create runtime subagents |
| Test harness                    | `npm run harness` (7 generic/I4 scenarios today; not whole-product acceptance)                           |

### Verified model availability (live probes, 19 October 2026)

| Model                              | State                                                       | Note                              |
| ---------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| `opencode/minimax-m3.1-flash-free`  | **VERIFIED** responsive, $0                                  | primary                           |
| `opencode/longcat-2.5-preview-free`| **VERIFIED** responsive, $0                                  | W5, W6 fallback                  |
| `opencode/nemotron-3-ultra-free`   | **VERIFIED** responsive, $0                                  | W6                               |
| `opencode/glm-5.3-flash-free`      | **UNAVAILABLE** — listed $0, unresponsive in two probes     | requested for W5/W6, not usable   |
| `opencode/mimo-v2.6-flash-free`     | **UNAVAILABLE** — unresponsive in probe                     | —                                 |
| `opencode/deepseek-v4.1-flash-free` | **UNAVAILABLE** — free quota exhausted                       | root cause of the previous outage |

Model names are configuration, not evidence of quality. The AO public session
metadata does not expose a worker's model; per-role attribution comes from the
supervisor's live model probes recorded in `supervisor.json`.

## CTO — Strategic Technical Architect (Codex, on demand)

`GPT-6.1-Sol High` on the Codex CLI is the **CTO / Strategic Technical Architect**
of the project.

**It is an on-demand expert, never a permanent worker.** MAIN (MiniMax) stays the
lead of daily development, and W1–W6 keep their roles. The CTO is called in; it
does not take a permanent seat in the team and it does not own a worktree.

| Item                | Value                                                        |
| ------------------- | ------------------------------------------------------------ |
| Role                | **CTO / Strategic Technical Architect**                      |
| Harness / CLI       | `codex`, `codex-cli 0.163.0` (verified locally)              |
| Model / effort      | `gpt-6.1-sol`, reasoning effort `high`                       |
| Auth                | ChatGPT account, **no API billing**                          |
| Budget              | **4 invocations per rolling 24 h in total** — up to **3** for strategy / architecture / hard problems / unblocking a stall, **1 reserved** for critical recovery |
| Concurrency         | Max **1** Codex session at a time                            |
| Counter             | One deterministic counter; the history of already-used invocations is **never reset** |
| Escalation rule     | On-demand by the supervisor's objective stall detection and by strategic-participation triggers — see `docs/AUTONOMOUS_OPERATIONS.md` §10 |

### What the CTO is for

- technical-direction control;
- architecture review;
- realism of engine physics;
- Three.js, damage systems, graphics, audio and core-mechanics review;
- analysis of hard technical decisions;
- **diagnosis of team stalls**;
- judging the quality of substantial changes;
- correcting the technical ROADMAP **inside the owner's requirements**;
- handing MAIN concrete recommendations, tasks and verifiable acceptance criteria.

**Hard limit:** the CTO must **not** change the core concept of the game without
the owner's approval.

Give the CTO only the relevant files, logs, prior attempts and acceptance criteria
— never the whole repository. It works in its own task-specific workspace and any
change it proposes must still pass the same QA gates. If it hits its own
subscription quota: stop, mark the task deferred, continue other work; never
bypass the real ChatGPT Plus limits and never switch to a paid API.

## Session roster and worktrees

Paths below are the checkouts observed at this checkpoint. Use `git worktree list`
before assigning a new directory; do not edit another session's checkout.

| Session              | Role                                  | Worktree                                                                                  | Branch                                  | HEAD at checkpoint | State                          |
| -------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------- | ------------------ | ------------------------------ |
| `enginedurability-1` | Coordinator / integration             | `C:\Users\super\.ao\data\worktrees\enginedurability\orchestrator\enginedurabi-orchestrator` | `ao/enginedurabi-orchestrator`          | `7c36bef`          | Active coordination            |
| `enginedurability-15` | W1 — Graphics & 3D                   | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-15`                   | `codex/w1-s85-visual-v2-20261019`        | `8485d8b`          | Onboarding done, idle          |
| `enginedurability-16` | W2 — Engine Physics & Audio           | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-16`                   | `codex/w2-physics-audio-v2-20261019`     | `8485d8b`          | Onboarding done, idle          |
| `enginedurability-17` | W3 — Frontend & UI                    | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-17`                   | `codex/w3-ui-v2-20261019`                | `8485d8b`          | Onboarding done, idle          |
| `enginedurability-18` | W4 — Contracts, Tooling & Integration | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-18`                   | `codex/w4-integration-tooling-v2-20261019` | `849625f`        | Onboarding done, idle          |
| `enginedurability-19` | W5 — QA & Testing                     | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-19`                   | `codex/w5-qa-v2-20261019`                | `8485d8b`          | `deferred-provider` — quota exhausted, replaced by W5R |
| `enginedurability-34` | W5R — QA & Testing (replacement)      | `C:\Users\super\.ao\data\worktrees\enginedurability\enginedurability-34`                   | `codex/w5-qa-v3-20261020`                | —                  | Working — holds the independent-gate window |
| `enginedurability-37` | W6 — DevOps & Reliability (replacement) | `C:\Users\super\.ao\data\worktrees\enginedurability\37`                   | `codex/w6-devops-v3-20261020`            | —                  | Active — **the authoritative ops branch** |

**The authoritative ops branch is `codex/w6-devops-v3-20261020`** (W6 replacement
session `enginedurability-37`). Any ops, deployment, tunnel, scheduling or
credential-handling change is reviewed and published from there. The legacy
`codex/w6-devops-v2-20261019` (session `enginedurability-20`, `5171978`) stays
**preserved and unpublished**. See `docs/AUTONOMOUS_OPERATIONS.md` §10.6 for the
merge gate that applies to that class of diff.

**The authoritative publication vehicle for the tune policy is
`codex/w4-tune003-gearbox-routing-20261020`** (W4, `enginedurability-18`). It
carries W2's resolver and the P5 extension, the P1–P5 apply point in
`src/game/lab.ts`, W3's gearbox labels and the confirmation fix, and is the single
branch the supervisor publishes. The other apply-point branches and PR #39 are
duplicates and stay local.

`enginedurability-18` (W4) carried `55bf4d2` (Node 24 pin + hosted CI) and
`849625f` (autonomy docs). **Those commits were merged into `main` as `a4d0510` on
2026-10-20** (PR #31, merged by the owner), so `.github/workflows/ci.yml`,
`.nvmrc` and the `package.json` `engines` block are on `main`, and the hosted
gate runs there. The current W4 work is the tune-policy vehicle named above.
`enginedurability-20` (W6) carries `5171978` (`ops/` watchdog, health check and
deployment tooling) and is **superseded** by the W6 replacement branch
`codex/w6-devops-v3-20261020`; it stays local and unpublished.

The human checkout is `C:\Users\super\Desktop\enginedurability` on `main`, clean.
It is the production checkout, not a feature worktree.

## Legacy (inert) sessions and preserved work

Legacy sessions `enginedurability-2` … `enginedurability-7` ran on
`opencode/deepseek-v4.1-flash-free` and **cannot execute turns**. Do not assign
them tasks, do not expect reports from them. Their **audit artifacts remain valid
and are the authoritative source for the backlog** (see "Related sources").

Their branches and worktrees are preserved, not deleted:

| Legacy branch                        | Worktree session | Preserved content                                                                              |
| ------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------- |
| `codex/w4-integration-tooling-20261019` | `enginedurability-3` | `55bf4d2` CI/Node pin + `849625f` autonomy docs (2 commits ahead of `origin/main`)         |
| `codex/w6-devops-reliability-20261019` | `enginedurability-7` | `5171978` `ops/**` watchdog, health check, deploy/rollback/daily-report tooling (1 ahead)    |
| `codex/w1-s85-visual-20261019`       | `enginedurability-4` | Untracked `scripts/s85-valvetrain-smoke.mjs`; **no tracked modifications**                   |
| `codex/w2-physics-audio-20261019`    | `enginedurability-5` | Modified `src/audio/engine-audio.ts`, `tests/audio.test.ts` (W5-owned shared file); new `tests/audio-replay.test.ts`. Preserved under the `W2-T3` decision — see `docs/AUTONOMOUS_BACKLOG.md` |
| `codex/w3-ui-20261019`               | `enginedurability-6` | Modified `src/compact-cockpit.css`, `src/laboratory.css`                                     |

Backup copies of the uncommitted pilot work live outside Git under
`C:\Users\super\.ao\data\artifacts\enginedurability-1\checkpoint\`
(`W1-uncommitted.patch` — **0 bytes, because W1 had no tracked changes**;
`W1-untracked/scripts/s85-valvetrain-smoke.mjs`; `W2-uncommitted.patch` 12 616 B;
`W2-untracked/tests/audio-replay.test.ts`; `W3-uncommitted.patch` 18 878 B;
`W6-uncommitted.patch` 27 706 B).

Do not discard, reset or clean any of these worktrees. The V2 team works on its own
branches; the legacy material is recovery input for the corresponding V2 owner.

## Ownership matrix

W4 is the single writer for shared contracts/tooling. W5 is independent; a feature
worker may add a new test file only with W5 coordination and must not edit shared
tests or gates without W5 review.

| Area                   | Owner                              | Principal owned paths                                                                                                                                                                                                                                  | Must coordinate with                                                                             |
| ---------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Integration / dispatch | Coordinator (`enginedurability-1`) | task sequencing, branch/PR integration decisions                                                                                                                                                                                                       | all owners                                                                                       |
| Graphics & 3D          | W1 (`enginedurability-15`)         | `src/graphics/**`, `public/assets/engine-surfaces/**`, graphics smoke scripts                                                                                                                                                                          | W4 for zone/ID and scene contracts; W5 for tests; W3 for view labels                             |
| Physics & Audio        | W2 (`enginedurability-16`)         | `src/simulation/**`, `src/audio/**`, `src/core/engine-readings.ts`, `src/data/tuning.ts`, `src/game/experiments.ts`                                                                                                                                    | W4 for `types.ts`, `lab.ts`, `engines.ts`, `catalog.ts`, impacts contract; W3 for labels/units   |
| Frontend & UI          | W3 (`enginedurability-17`)         | `src/ui/**`, `src/*.css`, `src/main.ts`, `index.html`                                                                                                                                                                                                  | W4 for `lab.ts` action/ID wiring and shared fields; W2 for displayed values; W1 for scene/camera |
| Contracts & tooling    | W4 (`enginedurability-18`)         | `src/core/types.ts`, `history.ts`, `math.ts`, `src/persistence/save.ts`, `src/game/lab.ts`, `src/data/engines.ts`, `src/data/catalog.ts`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `.github/workflows/**`, tooling docs | W2 for calibration, W3 for action wiring, W5 for gates, coordinator for integration              |
| QA & testing           | W5 (`enginedurability-19`)         | `tests/**`, `scripts/**`, fixtures, gates, independent review                                                                                                                                                                                          | all workers for frozen heads and evidence; W4 for contract fixtures                              |
| DevOps & reliability   | W6 (`enginedurability-20`)         | `ops/**`, deployment/recovery runbooks and tooling                                                                                                                                                                                                     | W4 for repo-wide docs/CI boundaries; coordinator for publication                                 |

`src/simulation/**` must not import Three.js, DOM, audio, or storage. Graphics, UI,
and audio consume `EngineState`; they do not own a parallel health model.

## Shared files and conflict rules

These files need one writer at a time. A worker who needs a change in another
owner's file reports the need; it does not edit the file and merge around the owner.

| Shared surface                                                                                 | Primary writer | Why it needs coordination                                                                    |
| ---------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------- |
| `src/core/types.ts`                                                                            | W4             | `Setup`, `EngineState`, `Strike`, `SaveData` are read across every area                      |
| `src/game/lab.ts`                                                                              | W4             | Coordinator wiring, replay, persistence, action names and DOM IDs                            |
| `src/persistence/save.ts`                                                                      | W4             | Save v1 schema, bounds, transactional import                                                 |
| `src/core/history.ts`, `src/core/math.ts`                                                      | W4             | Replay semantics and shared helpers                                                          |
| `src/data/engines.ts`                                                                          | W4             | Engine identity/specs consumed by simulation, audio, graphics, UI and save                   |
| `src/data/catalog.ts`                                                                          | W4             | `defaultSetup` is a save default; part IDs validate saves                                    |
| `src/data/tuning.ts`, `src/game/experiments.ts`                                                | W2             | Tune/experiment patch semantics; I4-only assumptions are a known defect                      |
| `src/simulation/impacts.ts`                                                                    | W2             | `Strike` validation and material/target contract shared with graphics/audio                  |
| `src/graphics/**`                                                                              | W1             | Zone order, local frames and rig assembly are impact-compatibility contracts                 |
| `src/ui/**`, `src/*.css`, `src/main.ts`, `index.html`                                          | W3             | DOM IDs/actions and responsive layout                                                        |
| `tests/**`, `scripts/**`                                                                       | W5             | Independent verification and browser harnesses                                               |
| `ops/**`                                                                                       | W6             | Watchdog, health checks and deployment/recovery scripts                                      |
| `.github/workflows/**`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts` | W4             | CI, Node pin and reproducibility                                                             |
| `docs/**` product/onboarding docs                                                              | W4/coordinator | Do not duplicate product sources; W6 owns `ops/README.md` and autonomous operations runbooks |

The single-writer list is also mirrored in `supervisor.json` →
`concurrency.singleWriterFiles`; keep the two in step.

## Coordination protocol

1. **Fresh base.** `git fetch origin`; work from the current clean `main`/base SHA.
   The current baseline is `8485d8b8192c342b292d402032e9eb0897fb7db6`. Do not start
   from `2da898a`, `7c36bef`, or an unmerged PR when the integrated base exists.
2. **One task per session.** Read the task and backlog entry; confirm allowed paths
   before editing. Do not take unrelated work.
3. **One writer per file.** If a task needs a file outside its allowed paths, ask
   the owner/coordinator instead of editing it.
4. **Preserve contracts.** Append impact zones only; preserve SaveData v1 and
   replay/telemetry fallbacks; keep `EngineState` as the single mechanical source.
5. **Verify before claiming done.** Run the gates proportionate to the change. W5
   independently verifies frozen heads; a worker's green run is not the final gate.
6. **Local commits only unless authorized.** No push, merge, PR, force-push, or
   `main` edit without explicit coordinator/user authorization.
7. **Report facts.** Include base/head SHA, changed paths, commands actually run,
   outcomes, and unverified limitations. Plans are not implementation.
8. **Do not edit another worktree.** Preserve all worktrees and local artifacts;
   do not "clean up" another agent's checkout.
9. **Provider-quota failures are not task failures.** Mark the task
   `DEFERRED_PROVIDER`, preserve the branch, free the slot, and use the replacement
   -session fallback. See `docs/AUTONOMOUS_OPERATIONS.md`.

## Related sources

- `AGENTS.md` — permanent project invariants and user restrictions.
- `docs/AI_HANDOFF.md` — onboarding and continuation sequence.
- `docs/AUTONOMOUS_BACKLOG.md` — prioritized executable work.
- `docs/AUTONOMOUS_STATE.md` — current checkpoint and status vocabulary.
- `docs/AUTONOMOUS_OPERATIONS.md` — supervisor cadence, dispatch gate, START/STOP.
- `docs/DECISIONS.md` — accepted decisions and blockers.
- `docs/QUALITY_GATES.md` — local/CI/browser verification protocol.
- `docs/DEPLOYMENT.md` — hosting and recovery boundaries.
- `docs/autonomy/state.example.json` — shape example for the live state file.
- Live state: `C:\Users\super\.engine-failure-lab\state\supervisor.json`.
- Supervisor runbook: `C:\Users\super\.ao\data\artifacts\enginedurability-1\supervisor-task.md`.
- **These docs are now in `main`** (PR #31 merged as `a4d0510` on 2026-10-20). The
  newest documentation delta is still branch-only; until it is merged, read it
  read-only with
  `git show codex/w4-integration-tooling-v2-20261019:docs/<file>`. See
  `docs/AUTONOMOUS_STATE.md` → "Where the canonical project memory lives".
