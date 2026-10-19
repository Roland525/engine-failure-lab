# OpenCode onboarding and safe continuation

Prepared19October2026 from repository inspection and available Codex context. **Start here.** The most recent user request is safe documentation/migration, not further implementation or merge authorization.

## Read in this order

1. `AGENTS.md`: permanent project invariants and latest no-merge migration rule.
2. `PROGRESS.md`: exact main/open-feature distinction and executed checks.
3. `PROJECT_CONTEXT.md`, `USER_FEEDBACK.md`: intended product and rejected approaches.
4. `ARCHITECTURE.md`, `KNOWN_ISSUES.md`, `ROADMAP.md`.
5. `AI_CONTEXT.md`: preserved detailed chronological journal. Its lower old sections contain obsolete facts/test totals; do not blindly replay them.
6. `docs/superpowers/specs/2026-10-18-s85-full-remaster-design.md`, `docs/s85-remaster-acceptance.md`, relevant `docs/s85-*.md` and code/tests. PR29's cover report/plan are on its branch, absent from main-based docs branch until integrated.

## First Git actions

Run read-only inspection before choosing a checkout:

```sh
git fetch origin
git status --short
git branch --show-current
git worktree list
git log -6 --oneline
git log --oneline origin/main..origin/codex/s85-ignition-covers
git diff --stat origin/main...origin/codex/s85-ignition-covers
```

Expected migration baseline: main2da898a; feature7a39a5b; PR29 open. Verify again rather than assume it remains so. Handoff branch is `docs/codex-handoff`. User said not to change main or merge automatically during migration. Review/merge decisions are for the next continuation/user policy, not a task to finish by guessing.

Working copies live in the existing project's dedicated worktree area outside the desktop. Use `git worktree list` to resolve local paths; do not hardcode the previous user's machine paths into portable scripts. Do not use an occupied checkout or clean up other agents' folders. New feature branches normally use `codex/*`; `docs/codex-handoff` is the user-requested exception. No reset/force-push.

## Install and run locally

Use Node24 (observed24.18.0) and npm with the committed lockfile. Fresh clone/worktree:

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5195
```

Open the printed localhost address; default Vite port without the argument is5173. Check for an existing server/port before starting another. WebGL2/hardware acceleration and user gesture for Web Audio are required. No backend/API key is needed. Production `npm run build` creates ignored `dist/` with relative Vite base; use a local HTTP server for testing. Do not launch public-tunnel scripts.

Required substantial-code checks:

```sh
npm test -- --no-file-parallelism
npm run typecheck
npm run harness
npm run build
```

`npm test` normally uses Vitest with maxWorkers4; sequential-file option helps heavy geometry runs. Harness has7generic/I4 scenarios, so it is not complete S85/Audi validation by itself. Full7a39a5b suite observed671/671; main PR28 earlier659/659. Tests are not rerun solely to create this documentation.

## Browser verification

Recent graphics scripts use Playwright and installed Chrome; older ones may need `CHROMIUM_PATH`. Read each script's environment defaults; they are not uniform. Examples in PowerShell after a live localhost server:

```powershell
$env:DASHBOARD_URL='http://127.0.0.1:5195/'
$env:CAPTURE_DIR='artifacts/opencode-baseline'
node scripts/s85-remaster-smoke.mjs
node scripts/s85-operation-smoke.mjs
node scripts/s85-graphics-smoke.mjs
node scripts/s85-exhaust-motion-smoke.mjs
# Only after checking out/integrating PR29:
node scripts/s85-coil-cover-smoke.mjs
```

`CAPTURE_DIR` is supported by the general remaster capture, not every script. Operation/graphics/cover scripts may write fixed ignored directories. Audio scripts include `tests/audio-browser.mjs`, `tests/audio-s85-browser.mjs`, `tests/audio-audi-browser.mjs`, `tests/s85-recordings-browser.mjs`; inspect their `AUDIO_ORIGIN`/browser setup before execution. Some route a temporary compiled fixture rather than loading the app. Use synthetic test tones only as software tests, never as claimed S85 source recordings.

The old `npm run smoke` is not a reliable modern acceptance shortcut: Linux Chromium default/old menu selectors. Existing recent scripts inject `globalThis.auditLab` through a test-time response rewrite of `src/main.ts`; production does not expose that debug API. Mouse damage tests need real visible interior surface points (not boundary vertices), a running/unpaused non-replay state, and applied Worker deformation before assertions.

For visuals inspect screenshots, not merely existence/page-error counters. Capture complete scene and labelled isolation, all sides, full-cycle moving connections, normal/X-Ray/thermal/exploded, actual damage/replay/repair, engine swaps and390px UI. A wall behind a camera or hidden part is not inspection evidence. Source edits/HMR during a smoke invalidate a frozen-candidate result.

## Multi-agent working agreement

The user intends multiple OpenCode agents to continue. Suggested split: coordinator/contracts/integration, engine/mechanical/visual assembly, audio/source provenance, independent review/QA. These are proposed roles, not missing required people. Use separate worktrees/disjoint file ownership; share base/head SHA, evidence and explicit integration status. Shared types, `lab.ts`, rig builders and common CSS require coordination. Review exact changed code plus acceptance evidence; an agent's success statement is not proof of whole-project completion.

Do not resurrect the older “wait for internal-development agent” workflow; the user removed that dependency. A coordinator can own all areas when no other agent is active. Never send external messages on the user's behalf without explicit authorization.

## Local-only knowledge and access limits

Available: source/configuration/docs/plans, Git history/worktree inventories, this visible conversation and retained session summaries, observed local checks listed in `PROGRESS.md`. Not available: every earlier raw chat, all other threads' private transcripts, inaccessible stale-worktree contents, licensed source files, human acoustic acceptance or current public-site state. This handoff does not claim those were reviewed.

The original `s85-full-remaster` worktree holds ignored `artifacts/s85-*` screenshots, research photographs, PCM examples, compatibility snapshots and independent audits. Fresh clone will not contain them. Ask for a deliberate local artifact transfer if needed, or reproduce baseline captures; do not commit copyrighted research archives, credentials, helper authentication code, `.data` or pairing codes. Preserve that worktree rather than deleting it as cleanup. Temporary previous task ledgers may remain; they are not application dependencies.

## First useful continuation task

Review the two unmerged branches and original acceptance report, then choose a concrete remaining S85 discrepancy with before evidence. PR29 already contains the black coil covers/filter fix—do not rebuild it. Keep real-audio absence explicit; continue independent geometry work without repeated purchase/approval requests. Report commit, scope, executed checks, screenshots and actual integration status after each bounded stage. The full remaster remains open.
