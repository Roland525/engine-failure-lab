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
| 2026-10-19 | **Codex is an exceptional expert with a hard budget, not a quota bypass.**       | Codex runs `gpt-6.1-sol` at effort `high` via `codex-cli 0.163.0` with ChatGPT auth and no API billing. Budget is **2 invocations per rolling 24 h**, max 1 concurrent session. Escalation is allowed only after 3 failed free-model attempts, for a genuinely hard architectural/simulation/Three.js problem, or an unexplained serious regression — never to bypass a free-provider quota. | **Superseded** by the 2026-10-20 CTO / budget entry |
| 2026-10-20 | **`gpt-6.1-sol` High is the CTO / Strategic Technical Architect — on demand, never a permanent worker; the budget is 4 invocations per rolling 24 h split 3 + 1.** | The owner set the CTO role: MAIN (MiniMax) stays the lead of daily development and W1–W6 keep their roles. Sol is invoked for technical-direction control, architecture review, realism of engine physics, Three.js / damage / graphics / audio / core-mechanics review, analysis of hard technical decisions, **diagnosis of team stalls**, judging the quality of substantial changes, correcting the technical ROADMAP inside the owner's requirements, and handing MAIN concrete recommendations, tasks and verifiable acceptance criteria. It **must not change the core concept of the game without the owner's approval**. Budget: **4 invocations per rolling 24 h in total** — up to **3** for strategy / architecture / hard problems / unblocking a stall, **1 reserved** for critical recovery; max **1** concurrent session; one deterministic counter whose history of already-used invocations is **never reset**; never bypass the real ChatGPT Plus limits, never a paid API. Stall detection is the supervisor's job and must be **objective**: real progress is fixing confirmed defects, real improvements to physics/graphics/audio/mechanics, completing functionality that matches the requirements, removing visual defects and passing meaningful acceptance criteria — commit counts, message counts, new test counts and hours worked are **not** evidence. If an active task shows no substantial progress for more than **4 hours**, the supervisor must check for objectively long useful work, check results and repeated failures, establish the concrete cause, try the ordinary remedies, then call Sol within the budget with goal/files/attempt history/errors/constraints, obtain a concrete plan, distribute tasks across W1–W6, and verify the plan produced real improvements — and **must not call Sol again on the same problem until the advice has been tried and new substantial data exists**. One stuck task must not stop independent tasks. A planned strategic audit is **at most once per 24 h** and only with a substantive reason; a genuine stall gets a **stall diagnosis** instead of waiting a day. Emergency recovery: cause → existing watchdog/supervisor/W6 → after three meaningful attempts hand to Sol High within the budget → verify and resume → if unresolved preserve state, mark `BLOCKED`, continue independent tasks → if a model hit its limit use a verified free fallback or wait for access to return → **never infinite repair/restart loops**; `ops\supervisor-tick.ps1`, Task Scheduler and the watchdog must keep the work running **after the MAIN session ends or crashes**. Safety scope: every autonomous operation stays inside ENGINE FAILURE LAB — no other local projects, repositories or GitHub organizations, keep feature branches / PRs / CI, never merge with failing mandatory checks, never publish unverified changes, use the existing rollback if an update breaks the site, never delete backups / unfinished work / branches for cleanup, never change Windows system settings or GitHub credentials unnecessarily. Continuity: never stop W1–W6 because one agent broke, keep dispatching ready backlog items, respect the concurrency limits, prevent duplicate tasks, preserve intermediate results, judge finished work by concrete quality criteria, move free capacity when a task is blocked, and **do not substitute development for endless test and report writing**. Merge-gate refinement: for a branch touching **no application code** (only `ops/**`, `docs/**`, CI YAML) a **green hosted CI run on that exact SHA satisfies the independent-gate requirement**; W5's explicit verdict stays mandatory for any branch touching `src/**` or `tests/**`. | Accepted / supersedes the 2026-10-19 Codex budget entry |
| 2026-10-19 | **Legacy sessions `enginedurability-2` … `enginedurability-7` are retired as inert.** | Their free quota is exhausted, so they cannot execute turns. They must not receive tasks and no report should be expected from them. Their branches, worktrees, checkpoint backups and audit artifacts are **preserved**: the audit artifacts remain the authoritative source for the backlog. | Accepted / INERT_QUOTA_EXHAUSTED                 |
| 2026-10-19 | **Dispatch is gated by `dispatchEnabled`; the owner owns the START/STOP flag.** | Autonomous feature development stays off until the product owner sends START. The supervisor automation is enabled on a 20-minute RRULE but runs **monitoring-only** while the flag is `false`. STOP lets running tasks finish and checkpoint, discards nothing, and leaves production hosting, the watchdog and the health checks running without restarting the tunnel. | Accepted / flag currently `false`                 |
| 2026-10-19 | **Concurrency is capped at 2 heavy AI tasks, 1 full suite, 1 browser run, 1 Codex session.** | Heavy geometry/test work in parallel causes false timeouts and unreliable screenshots. One capacity slot stays free for W5's independent gate on a frozen head. Shared contract files keep a single writer. | Accepted                                          |
| 2026-10-20 | **The owner issued START; `dispatchEnabled` is `true`.** | The live supervisor state moved to `phase: ACTIVE`, `dispatchEnabled: true`, with the gate note "START received 2026-10-20. Supervisor may dispatch ready backlog items. Publishing still requires per-task local gate evidence; no merge of unverified changes." The first wave dispatched `W2-T1` and `W3-U1`. START authorises *dispatch*, not merging. | Accepted / active                                 |
| 2026-10-20 | **`gearboxTunes` joins the P1–P4 tune policy (new rule P5) and gets its own tracked row `W4-TUNE-003` (P1, owner W4).** | The gearbox presets are the same defect class as the engine-tune buttons — I4-blind presets applied to every engine — and the same fix mechanism, the per-engine resolver. Unlike the engine-tune path it is a **live reachable downgrade**: the `stock` button is rendered and gives 320/450 N·m to every engine, while the S85's factory is 650/750 and the Audi's 550/650. **P5 — a gearbox tune may never leave an engine below its rated gearbox or clutch** (I4 320/450, S85 650/750, Audi 550/650, read from `engineSetup`), and a legitimate upgrade above the rating still applies — the rule is a floor, not a pin. Implemented by W2 as `ab8a165`; the apply point in `src/game/lab.ts` routes both tune catalogues through the resolver. W3 owns the button labels, W5 owns the resolver test. | Accepted |
| 2026-10-20 | **The CI-only exception substitutes only the independent gate; it never removes the diff-scope condition.** | For a branch that touches no application code, a green hosted CI run on that exact SHA may stand in for the independent gate — but the diff-scope condition still applies in full, and the review depth is proportional to the diff. A diff that touches **deployment, tunnel, scheduling or credential handling** — `ops\deploy.ps1`, `ops\rollback.ps1`, `ops\lib-deploy.ps1`, `ops\install-tasks.ps1` — needs **green hosted CI PLUS an explicit deployment review PLUS a credential/dependency scan**: W5 verifies the deploy and rollback semantics and performs a rollback rehearsal, and the credential/dependency scan is run over the diff. A green CI run alone is never sufficient for that class of diff. The authoritative ops branch is now the W6 replacement session `enginedurability-37` on `codex/w6-devops-v3-20261020`; the legacy `codex/w6-devops-v2-20261020` stays **preserved and unpublished**. | Accepted |
| 2026-10-20 | **One publication vehicle for the tune policy: `codex/w4-tune003-gearbox-routing-20261020`.** | W2-T2 and W4-TUNE-003 are one change to one file, so they ship as one branch: it carries the resolver `1935160`, the P5 extension `ab8a165`, the P1–P5 apply point in `src/game/lab.ts`, W3's gearbox labels `c23db4b` and the confirmation fix that makes the toast state the installed rating rather than the preset's raw number. The other apply-point branches and PR #39 are duplicates and are **not** published; PR #38 and PR #39 are closed by the supervisor because their content is already inside the vehicle. The supervisor publishes this branch as the single PR and W5 runs **exactly one** gate on its tip. The clamp stays at the apply point: SaveData v1, the replay snapshot format and the `EngineState` field set are unchanged, and no save bound is touched. | Accepted |
| 2026-10-20 | **Push and PR creation are allowed; merging needs three independent green lights.** | GitHub authentication now works (`Roland525`, scopes `repo, workflow`, token in the Windows keyring — never printed or committed), so the auth blocker is cleared. Publishing policy: feature branches and PRs may be pushed (new remote branches only, never a force-push); **merging requires green hosted CI + a green local gate reported by the responsible worker + preapproved scope**. A green local gate alone does not authorise a merge, and neither does a green hosted run alone. The worker that opens a PR does not merge it. | Accepted                                          |
| 2026-10-20 | **The engine-tune buttons are not restored; the dead engine-tune path is deleted, and any future tune surface must satisfy an engine-aware policy (P1–P4).** | There is no engine-tune button to restore — `src/ui/layout.ts` renders only `gearbox-tune`, and no `data-action="tune"` markup exists in `src/**`, so `src/ui/lab-ui.ts:249-252` styles a selector that matches nothing and `src/game/lab.ts:248-253` handles an action no control can emit. The four `src/data/tuning.ts` presets are I4-blind and wrong for two of three engines, the same blind patch is live today through `src/game/experiments.ts`, and `src/persistence/save.ts` does not constrain the limiter to the engine's redline. Full evidence, the P1–P4 policy, and exactly what W2-T2 and W3 may implement: see "W4-TUNE-001 — engine-tune decision and policy" below. | Accepted / W4 contract decision — `W2-T2` unblocked |
| 2026-10-20 | **SaveData v1: the oil fill and the limiter are bounded by the engine, and a value outside that bound is normalised, never rejected.** | The policy above (P1: the limiter may not exceed the engine's redline) needs a SaveData v1 consequence, and the same question was open for the oil fill. There were **four** hardcoded 8/12 litre bounds in the tree — the oil input in `src/ui/lab-ui.ts`, the static markup in `src/ui/layout.ts`, the save contract in `src/persistence/save.ts` and the simulation clamp in `src/simulation/engine.ts` — while the engine specs publish the real capacities (4.5 L / 9.3 L / 8.1 L) and the model's own defaults and normalisation already use them. `loadSave` answers a rejected file with a fresh save, so narrowing the accepted band would destroy the player's points, completed challenges and unlocked parts over a single out-of-range number. The accepted band therefore stays exactly as it was and the **stored** value is normalised to the engine's own bound. The full table, the migration note and the fixture set are in "SaveData v1 — the oil and limiter bounds" below. | **Superseded** by the entry below — normalising the stored value rewrites a persisted value on a read path |
| 2026-10-20 | **SaveData v1 stays permissive: the v1 range is the compatibility contract, the spec capacity is the physical truth, and the UI domain limit is an input limit that must not mutate a stored value.** | Coordinator decision, 2026-10-20, superseding the entry above. Three distinct things were being conflated: the **v1 accepted range** (oil 0..8 and 0..12, limiter 0..12000) is the compatibility contract and never narrows, because `loadSave` answers a rejected file with a fresh save and the player's points, completed challenges and unlocked parts would be lost over one out-of-range number; the **spec capacity** (4.5 / 9.3 / 8.1 L) and the engine's `redline` are the physical truth, enforced where the value is *used* — the simulation and the apply point; and the **UI domain limit** is an input limit that bounds what may be entered and must never rewrite what is stored. An existing save therefore keeps loading **with its stored value** — an I4's 8 L stays 8 L, an S85's 12 L stays 12 L — and no read path silently rewrites a persisted value. The earlier design, which normalised the stored value on read, was rejected for exactly that reason and is recorded in the note rather than removed. The UI maximum may only be lowered together with this decision and the v1 compatibility fixtures, so the two land in the same release. | Accepted / W4 contract decision — `W4-2` unblocked |

## W4-TUNE-001 — engine-tune decision and policy

Recorded 2026-10-20 by W4 (`enginedurability-18`) on `codex/w4-docs-v3-20261020`.
This subsection is the authoritative text of the dated log entry above.

### Decision

**The engine-tune buttons are not restored. The dead engine-tune path is deleted.**
Any future tune surface is admissible only under the engine-aware policy below.

### Evidence, from the code as it stands on `ce55fec`

1. **There is no engine-tune button to restore.** `src/ui/layout.ts` renders only
   `gearbox-tune` buttons (from `gearboxTunes`). A search of `src/**` finds **no**
   `data-action="tune"` markup — the shipped button at
   `data-action="tuning"` ("Выбрать детали двигателя") is a different action that
   opens the parts drawer. So `src/ui/lab-ui.ts:249-252` styles a selector that
   matches nothing, and `src/game/lab.ts:248-253` handles a `"tune"` action that no
   control can emit.
2. **The presets are I4-blind and wrong for two of three engines.**
   `src/data/tuning.ts` defines `road` (boost 0.6, limiter 7000, oilGrade 5W-30),
   `sport` (1.0, 7200, 5W-40), `track` (1.5, 8200, 5W-40, `parts.turbo: race-turbo`)
   and `drag` (2.4, 9500, 10W-40, `parts.turbo: race-turbo`). Against
   `src/data/engines.ts`:
   - S85 — redline **8250**, `induction: "natural"`, oilCapacity 9.3 L, factory
     grade 10W-60: `drag` sets limiter **9500, above redline**; all four presets
     set a **non-zero boost on a naturally aspirated engine**; `track` and `drag`
     install a **turbo part on an engine that has no turbo**; every preset
     overrides the rated 10W-60 fill with 5W-30 / 5W-40 / 10W-40.
   - Audi EA837 — redline **7000** (laboratory limiter), `induction: "supercharger"`,
     fixed 0.8 bar supercharger ceiling: `sport` 7200, `track` 8200 and `drag`
     9500 are **all above redline**; boosts 1.0 / 1.5 / 2.4 **exceed the 0.8 bar
     ceiling**; `track` and `drag` install a turbo part on a supercharged engine.
3. **The same blind patch is live today, through the experiments.**
   `src/game/experiments.ts` sets `limiter: 8200` and `parts.turbo: "race-turbo"`
   in `trackBuild`, and `src/game/lab.ts:343-353` neutralises only `boost` and
   `turboOilLeak` for non-turbo engines — not `limiter`, `parts.turbo`,
   `gearboxRating` or `oilGrade`. The Audi can therefore be taken to 8200 rpm
   against its 7000 rpm limiter through a button that is actually rendered.
4. **The save contract does not protect the limiter.**
   `src/persistence/save.ts:36-38` bounds `limiter` to 0 or 3000…12000 and `boost`
   to `[0, Number.MAX_VALUE]`, with no per-engine redline constraint. An imported
   or persisted setup can carry a limiter above redline regardless of the UI.

### Policy — what any tune surface must satisfy

| ID  | Rule |
| --- | ---- |
| **P1** | `setup.limiter` may never exceed `spec.redline` — I4 **7000**, S85 **8250**, Audi **7000** (laboratory limiter). `limiter: 0` remains the documented unrestricted state. A resolver output above redline is clamped, never applied. |
| **P2** | `parts.turbo` may only be offered when `spec.induction === "turbo"`. The naturally aspirated S85 and the supercharged Audi must never receive a turbo part, and it must not be offered to them in the UI. |
| **P3** | Boost is per induction. **I4 (turbo):** a free experimental input — the existing unbounded save contract and the `unlimited-boost` test stay as they are; this is a deliberate sandbox input, not a defect. **S85 (natural):** boost must be **0**. **Audi (supercharger):** boost is capped at the fixed **0.8 bar** stock ceiling (`src/simulation/engine.ts:630` — "the 0.8 bar stock ceiling is not tuning"), so 0.8 is a hard limit, not a tunable. |
| **P4** | Oil fill may not exceed `spec.oilCapacity` — I4 **4.5 L**, S85 **9.3 L**, Audi **8.1 L** — and the oil grade may not be thinner than the engine's rated grade, the S85's being **10W-60**. The rated grade is currently a literal in `engineSetup`, not an `EngineSpec` field; W2 keeps the per-engine rating table inside `src/data/tuning.ts` (no contract change). If W2 prefers a single source in `EngineSpec`, it requests that from W4 first and does not edit `src/data/engines.ts` itself. |
| **P5** | **No tune surface may downgrade an engine below its rated gearbox.** The gearbox and clutch ratings a tune applies may never be **lower** than the engine's own — I4 **320 / 450 N·m**, S85 **650 / 750 N·m**, Audi **550 / 650 N·m**, read from `engineSetup`. A gearbox tune that carries lower ratings than the engine's own is a downgrade, not a tune. **A tune may still raise them above the rating** — the floor is not a pin: the "stock" option must mean *that engine's* stock gearbox, and a legitimate upgrade such as the 750/850 N·m race tune still applies on every engine. Added 2026-10-20 by the `W4-TUNE-003` decision; the gearbox preset surface joins the same resolver and the same P1–P4 mechanism — see "W4-TUNE-003 — gearbox tune policy extension" below. |

### What W2-T2 and W3 are now allowed to do

**W2 (`enginedurability-16`) — `src/data/tuning.ts`, `src/game/experiments.ts`:**

- Implement the resolver — e.g. `resolveTunePatch(patch, engineId)` — that applies
  P1–P4 to any patch before it reaches the engine.
- Make the **experiment** patches in `src/game/experiments.ts` engine-aware. This
  is the live, reachable half of the problem: `trackBuild` must not take the
  Audi above its 7000 rpm limiter, and `parts.turbo` must not be installed on a
  non-turbo engine.
- Keep the existing failure thresholds and the save/replay formats unchanged.

**W4 (`enginedurability-18`) — `src/game/lab.ts`, `src/persistence/save.ts`:**

- Route every patch application in `src/game/lab.ts` through the resolver, so the
  policy is enforced at the single apply point.
- **Do not change the SaveData v1 `limiter` bound in this cycle.** Clamping happens
  at the apply point, not at the storage boundary, so existing saves keep their
  stored values. Tightening the bound is a contract change and belongs to `W4-2`
  (save v1 compatibility fixtures), which must describe the migration.

**W3 (`enginedurability-17`) — `src/ui/**`:**

- Label only what the resolver actually exposes. No button may promise a value
  the resolver will clamp away — for example a boost figure the selected engine
  cannot deliver, or a "stock" gearbox rating that is not the engine's factory
  value.

**Forbidden for everyone in this cycle:** re-adding a `data-action="tune"` button;
applying an I4 preset to the S85 or the Audi; relaxing a simulation failure
threshold to make a tune behave; editing the save schema without a `W4-2`
migration note.

### The deletion, and who does it

The dead path is removed in one bounded, sequenced cleanup — not in this task:

1. **W4 first**: remove `case "tune":` and the `tunes` import from
   `src/game/lab.ts`. After this, `tunes` has no consumer.
2. **W2**: remove the `tunes` export from `src/data/tuning.ts`.
3. **W3**: remove the `"tune"` half of the styling loop and the `tunes` import
   from `src/ui/lab-ui.ts` — **after** `W3-U2` lands, to avoid a conflicting edit
   on `src/ui/lab-ui.ts`.
4. **W5** owns the one test that imports `tunes`
   (`tests/impact-realism.test.ts`, which applies `tunes.track.patch`) and, if it
   is retired, the stale `scripts/realism-smoke.mjs` locator.

`scripts/realism-smoke.mjs:104` clicks `[data-action="tune"][data-value="track"]`,
which already matches no element in the shipped markup — that locator is stale
today and deleting the path does not change it.

### Approval

`W2-T2` may start on this decision as recorded; **no further owner approval is
required for it**, because (a) W4 owns the contract and this is a contract
decision, (b) the decision changes nothing user-visible — the engine-tune buttons
do not exist in the shipped product today, so no feature is removed, and (c) it
only authorises a cleanup and specifies a policy. The **product owner** must
approve the opposite direction: restoring an engine-tune surface is a product
decision, not W4's, and it would need per-engine presets rather than the current
I4-blind set.

The normal publish policy is unchanged: any resulting PR still needs green hosted
CI, a green local gate reported by the responsible worker, and preapproved scope.

### SaveData v1 — the oil and limiter bounds, and the migration note

Recorded 2026-10-20 by W4 (`enginedurability-18`) on `codex/w4-save-v1-bounds-20261020`.
This subsection records the SaveData v1 consequence of the policy above: the rule that
the limiter may not exceed the engine's redline, and the matching rule for the oil
fill.

**The three layers — one rule, three places.**

| Layer | What it is | Whose |
| ----- | ---------- | ----- |
| **The v1 range is the compatibility contract** | what `validateSave` accepts: oil 0..8 (I4) and 0..12 (S85, Audi), limiter 0..12000 with the 3 000 lower bound. It never narrows. | `src/persistence/save.ts` (W4) |
| **The spec capacity is the physical truth** | the sump holds `oilCapacity` litres (4.5 / 9.3 / 8.1) and the engine's own limit is its `redline`. Enforced where the value is **used** — the simulation, and the apply point for the P1 limiter rule. | `src/simulation/engine.ts` (W2), the apply point |
| **The UI domain limit is an input limit** | the maximum the oil control accepts is the capacity. It limits what may be **entered** — it must not mutate a stored value. | `src/ui/lab-ui.ts` (W3) |

**The rule.** **SaveData v1 stays permissive, and no read path may silently rewrite a
persisted value.** An existing save keeps loading *with its stored value*: an I4 save
that carries 8 L still carries 8 L, an S85 save that carries 12 L still carries 12 L.
A value is normalised only where the value is *used*, never in the file.

**Why the accepted range is not narrowed.** `loadSave` answers a rejected file with a
fresh save. A file carrying 8 L for the I4, or a limiter of 12 000, is *valid data*
from the generation that wrote it, and rejecting it would destroy the player's
points, completed challenges and unlocked parts along with the engine settings.

**Considered and rejected: normalising the stored value on read.** An earlier design
of this note had `validateSave` bring the stored oil down to `oilCapacity` and the
stored limiter down to the redline. It was rejected, because it rewrites a persisted
value on a read path — the S85's 12 L would silently become 9.3 L and the I4's 8 L
would silently become 4.5 L, and the file would no longer say what the player set.
The physical ceiling is enforced in the simulation instead, so the engine still holds
no more than the sump can take while the file stays a faithful record. The rejected
design is recorded here rather than removed, because the difference between the two
is exactly the rule above.

**What a player sees.** Nothing in the save changes: the file keeps the value it had.
A legacy S85 save that carries 12 L runs with 9.3 L in the sump — the physical
ceiling, shown in the instruments — while the saved value stays 12 until the player
edits the oil control themselves, at which point the input limit applies to what
they type.

**What is not changed.** The accepted oil range, the `limiter` lower bound of 3 000,
`version: 1`, the file shape, the replay snapshot format, the `EngineState` field
set and the unknown-key policy. The gearbox rating bounds are **not** touched here:
P5 governs them at the apply point and they are absolute bounds, not
engine-specific ones. This also restores consistency with the W4-TUNE-001 decision,
which recorded that the clamp stays at the apply point and **no save bound is
touched**.

**Contract owners.** `src/persistence/save.ts` (W4) carries the accepted range. The
simulation's oil inventory — the constructor and the `configure` clamp — is the
physical ceiling and moves onto `oilCapacity` in `src/simulation/engine.ts` (W2). The
oil input's own maximum moves onto the same value in `src/ui/lab-ui.ts` (W3). **The
UI change may only be lowered together with this decision and the v1 compatibility
fixtures, so the two land in the same release and never a rewritten save.**

**Fixtures.** W5 owns the test file; this table is the fixture set, so the cases live
in the repository and not only in a message. Every row is one `validateSave` round
trip, and the two groups are the whole contract: the first must **keep its stored
value**, the second must **stay rejected**.

| Case | In | Out |
| ---- | -- | --- |
| I4 fill at the top of the v1 range | `oil: 8` | stored **8** — preserved |
| S85 fill at the top of the v1 range | `oil: 12` | stored **12** — preserved |
| Audi fill at the top of the v1 range | `oil: 12` | stored **12** — preserved |
| I4 default | `oil: 4.5` | stored 4.5 |
| S85 default | `oil: 9.3` | stored 9.3 |
| Audi default | `oil: 8.1` | stored 8.1 |
| No oil | `oil: 0` | stored 0 |
| Limiter above the redline | `limiter: 12000` | stored **12000** — preserved |
| No limiter | `limiter: 0` | stored 0 — the engine's own limit applies |
| S85 limiter above the redline | `limiter: 9000` | stored 9000 — preserved |
| Legacy file with no `engineId` | `oil: 8` | the I4; stored 8 |
| Out of the v1 range | `oil: 8.1` on the I4 | **rejected** — `null` |
| Out of the v1 range | `oil: 9.3` on the I4 | **rejected** — `null` |
| Out of the v1 range | `oil: 12.1` on the S85 or the Audi | **rejected** — `null` |
| The edge of the range | `oil: 8` accepted, `oil: 8.0000001` rejected on the I4 | the range is a boundary, not a hint |
| Negative fill | `oil: -1` | **rejected** — `null` |
| Not a number | `oil: NaN` | **rejected** — `null` |
| Limiter under 3 000 | `limiter: 2999` | **rejected** — `null` |
| Progress with a legacy fill | `oil: 12` on the S85, 4 200 points, one completed challenge, one unlocked part | all three **kept** |

The three existing W5 files that assert rejection — `tests/audi-simulation.test.ts`
(oil 8.1 on an I4 is null), `tests/s85-simulation.test.ts` (oil 9.3 on an I4 is null)
and `tests/systems.test.ts` (oil −1 is null) — must keep passing **unchanged**, and
they do, because the accepted range did not change.

### The limiter bound — the migration note

The W4-TUNE-001 decision asked for this note, and it is the same rule applied to
the limiter. **The SaveData v1 `limiter` bound is not changed.** The accepted range
stays 0..12 000 with the 3 000 lower bound, a file that carries a limiter above the
engine's redline is **accepted and keeps its stored value**, and the clamping happens
at the **apply point** — `src/game/lab.ts`, where the resolver runs — not at the
storage boundary. That is what "clamping happens at the apply point, not at the
storage boundary, so existing saves keep their stored values" means, and it is why
the two are not in tension.

The values the apply point now enforces, which is what the fixtures pin:

| Engine | `redline` | a manual limiter above it | becomes | a manual fill above `oilCapacity` | becomes |
| ------ | --------- | ------------------------- | ------- | ------------------------------- | ------- |
| `i4-turbo` | 7 000 | 12 000 | **7 000** | 8 L → **4.5 L** | 4.5 |
| `bmw-s85` | 8 250 | 10 000 | **8 250** | 12 L → **9.3 L** | 9.3 |
| `audi-ea837` | 7 000 | 12 000 | **7 000** | 12 L → **8.1 L** | 8.1 |

A legal value is never changed: an S85 limiter of 8 250 stays 8 250, an S85 fill of
9.3 L stays 9.3 L. `limiter === 0` — "no limiter", the engine's own limit applies —
is not a value above the redline and is left alone.

**What the player sees.** The panel shows the value that is installed, because the
resolved value is what the engine holds and what the panel is synced from. A save
that still carries 12 L on the S85 keeps 12 L **in the file**; the engine's fill is
the capacity.

**What is not changed.** The file's accepted range, `version: 1`, the file shape, the
replay snapshot format, the `EngineState` field set, and the unknown-key policy.

**The one thing that is still open.** The paths that take a *stored* setup — the load
and the import — are deliberately **not** clamped, because those are the
existing-save case this note protects. So a save that already carries a limiter
above the redline still holds it, and the fuel cut would fire above the redline.
Closing that without touching a stored value belongs at the cut site in the
simulation, not at the apply point; it is raised with the coordinator.

### Flagged, not decided here

`gearboxTunes` is engine-blind as well: its `stock` preset is 320/450 while the
S85's factory is 650/750 and the Audi's 550/650, so applying "Штатная · 320 Н·м"
to the S85 **downgrades** its gearbox — and unlike the engine-tune path, those
buttons **are** rendered. This is outside the W4-TUNE-001 scope (it is neither an
engine-tune button nor part of the limiter/oil/boost/parts policy) and is not
decided here. It is raised for the coordinator as a candidate backlog row.

→ **Resolved 2026-10-20** by the coordinator decision below: `gearboxTunes` joins
the policy as **P5**, and it gets its own tracked row `W4-TUNE-003`.

## W4-TUNE-003 — gearbox tune policy extension

Recorded 2026-10-20 by the coordinator. This subsection extends the policy above;
the policy table in "W4-TUNE-001 — engine-tune decision and policy" remains the
single authoritative list of rules, and **P5** is the added one.

### Decision

**`gearboxTunes` joins the P1–P4 tune policy** and gets its own tracked backlog
row **`W4-TUNE-003`** (P1, owner W4).

**Rationale.** It is the same defect class as the engine-tune buttons — I4-blind
presets applied to every engine — and the same fix mechanism, the per-engine
resolver from `W2-T2`. And unlike the engine-tune path, it is a **live reachable
downgrade**: the `stock` button **is** rendered and gives 320/450 N·m to every
engine, while the S85's factory is 650/750 and the Audi's 550/650.

### The added rule

**P5 — no tune surface may downgrade an engine below its rated gearbox or oil
fill.** The gearbox and clutch ratings a tune applies may never be **lower** than
the engine's own — I4 320/450 N·m, S85 650/750 N·m, Audi 550/650 N·m, read from
`engineSetup`. The oil fill half of the rule is already P4.

**The rule is a floor, not a pin.** A tune may still raise the ratings above the
rating — the 750/850 N·m race tune still applies on every engine. The "stock"
option must mean *that engine's* stock gearbox, not the inline-four's.

**Wording reconciliation.** The live task description for this row says "clamp
every gearbox tune to the engine rated values", which could be read as pinning the
value to exactly the rating. The authoritative W2-P5 task file says the tune must
resolve "**not below**" the rating "**while a legitimate upgrade above the rating
still applies**" — the floor. The floor is also what the recorded rule P5 above
says, and it is what the implementation does.

### What is now allowed

**W2** carries the rated gearbox and clutch values in the resolver, read from
`engineSetup` so that no rated value is written twice, and floors the two ratings.
**Implemented** in commit `ab8a165` on `codex/w2-p5-gearbox-policy-v2-20261020`:
`engineTunePolicy` gains `ratedGearboxRating` and `ratedClutchRating`, and
`resolveTunePatch` applies them with `Math.max`, guarded by `!== undefined`, so
the resolver stays pure, key-preserving and idempotent.

**W4** owns the apply point in `src/game/lab.ts`: both tune catalogues are
resolved, so the gearbox tune is resolved too.

**W3** owns the label wording — the buttons still read the inline-four's numbers,
so they must show the effective rating for the selected engine.

**W5** owns the resolver regression test; none exists yet.

### Dependencies

`W4-TUNE-003` depends on the W2 P5 resolver extension (`ab8a165`), the W4 apply
point in `src/game/lab.ts`, and W3's label wording.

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
