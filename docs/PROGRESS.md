# Текущее состояние — 22 октября 2026

Рабочая база восстановления: `e06acb34d9426f793a58b1e16ff694299b276947` (main после работы внешних агентов). PR29 и PR30 уже входят в историю main; заново интегрировать их не нужно. Последующие 60 коммитов проверены по diff: полезные CI/Node24, доступность диалогов, landscape-layout и ограниченные исправления сохранены.

Исправлены подтверждённые регрессии: незаметная подмена условий экспериментов и I4 tune limiter, ошибочные события аудио при повторах и возвращении в live; штатный browser smoke приведён к текущему UI и Windows. Финальный gate: 701/701 тест, typecheck, harness7/7 и build pass; browser smoke всех3двигателей pass,0errors,15captures. Подробности в [отчёте восстановления](maintenance/2026-10-22-project-recovery.md).

Старый процесс W1–W6/CTO/supervisor выведен из действующих инструкций, документация сохранена в archive. Архив истории старых веток: `archive/pre-cleanup-20261022`; удалены 61 удалённое и 42 локальных старых имени. 13 незавершённых PR закрыты без слияния. 11 существующих worktree сохранены с файлами и detached HEAD. Карта восстановления: `archive/branches-2026-10-22.json`.

Полная приёмка S85 и настоящие записи звука по-прежнему не завершены. Ниже сохранён прежний отчёт: его номера тестов, ветки, ограничения разрешений и описание pending PR относятся к 19 октября, а не к текущей задаче.

---
# Progress and Git snapshot

Verified19October2026. Delivery follow-up combines PR30 documentation and PR29 implementation after the user's explicit request to finish PR29 for transfer. Recheck Git/PR status before continuing.

## Delivery state and original migration baseline

- Private origin: `https://github.com/Roland525/engine-failure-lab.git`.
- Initial main was `2da898a49f8f3845f40c572b11730d2de53f0130` (PR28). Documentation PR30 then merged at `7c36bef07f5ea8a62456b091887de9b995fa9985`.
- Latest implementation began at `7a39a5b04384a00366f38bff42594e6f94aab649` on `codex/s85-ignition-covers`; this delivery also includes merged PR30 documents and the present integration notes.
- [PR29](https://github.com/Roland525/engine-failure-lab/pull/29) is the integration record for this delivery. The user explicitly authorized finishing and merging it after the initial no-merge migration. Obtain the final merge SHA/status from Git/PR, not the superseded open-PR snapshot. Local checks are not hosted CI results.
- Handoff branch: `docs/codex-handoff`, created from main2da898a in its own `codex-handoff` worktree. Only handoff documentation belongs in its commit. Its final commit is available through `git log -1 docs/codex-handoff`; a document cannot contain its own final commit hash without changing it.
- Initial documentation-only no-merge restriction was superseded specifically for PR29 by the user's later direct instruction. No force-push, unrelated cleanup or public publication is authorized.

## Implemented on main

Three engine profiles/rigs (I4 turbo, S85 NA V10, EA837 supercharged V6); immediate free sandbox; conditions/fault experiments and tuning; five-speed automatic-clutch H-shifter; state-driven thermal/electrical/lubrication/air/drivetrain simulation; persistent failures/local impacts and leaks; diagnostics/X-Ray/Thermal/exploded views; procedural audio; recent-state replay; validated v1 setup saves/import/export; desktop/mobile UI. Architecture and caveats: `PROJECT_CONTEXT.md`, `ARCHITECTURE.md`.

S85 stages through PR28: reference dimensions and cam drive, closed crankcase, PBR/accessory/intake details, collector/block forms, ten throttle linkages, recording infrastructure, return headers/flanges, rear adapter bore, rear clutch/castings, bank reliefs, close catalysts/probes and mechanically connected moving exhaust. These are implemented stages, **not full S85 acceptance**.

## Latest completed implementation delivered through PR29

Black hollow five-lobed coil lids, bank-aware inlet/oil-filler cutouts and formed mounting feet; concealed/mirrored wiring; correction of old filter/first-coil overlap with hollow ported bins on explicit test-cell cradles and rounded ducts. Two old filter positions intentionally change, other old frames preserved;1037→1041 zones. No simulation/audio/save/replay/dependency change. The feature report exists on that branch as `docs/s85-ignition-covers.md`, not yet in main-based handoff branch.

Observed on frozen7a39a5b source before this migration:

Final integration rerun after merging main7c36bef into the PR29 branch:671/671 tests in77files,208.89s; typecheck, harness7/7 and production build pass. Application source/tests/scripts/config match7a39a5b exactly; only handoff documentation changes further. The existing production chunk-size warning remains. Final Git/PR29 merge status identifies the delivered main commit.

| Check | Result / limits |
| --- | --- |
| Full unit/geometry suite |671/671,77files,259.03s using `npm test -- --no-file-parallelism` |
| Typecheck / harness / build | Pass /7of7 / pass; existing large-chunk warning |
| Independent review | Earlier2P2 cover collisions corrected; no significant remaining finding in changed scope; zero nonadjacent shell self-intersections |
| Geometry/compatibility | Both shells/bin/lid closed winding checks; exact obstruction/loom/foot checks; all12 rebaked fittings match independent world reconstruction within4.59e-8; exactly2 filter pose exceptions |
| Running game | Multiangle/close/X-Ray/exploded/390px; actual mouse damage on1037/1038 and rewind to zero owned geometry; no page errors |
| Controls | Idle~796, fuel-cut~8223, release~4900RPM, gear2/repair; audioRPM=simRPM, boost0 |
| Existing graphics interactions | Both-bank impacts, rupture/oil/puddle/rewind/tuning/swaps pass |
| Cost | Matched phone1,733,341→1,797,661 scene triangles (+3.71%),1805→1813calls;47textures unchanged; warm geometry436 stable. Not an FPS measurement |

Main PR28 historical/previous-session verification:659/659 in76files, typecheck/harness7/build pass; moving exhaust gap<=5.6e-16 through tested poses. These totals differ because PR29 is not merged. No full runtime suite was rerun for this documentation-only migration.

## Work still open

1. Whole-engine S85 likeness and complete assembled mechanical clearance acceptance, especially front cooling/VANOS dressing and manufactured silhouette.
2. Real S85 recording source/identity/rights and six-role bank. `approvedS85Recordings` is undefined; current sound procedural. No authentic-sound listening acceptance.
3. New team must fetch fresh main and confirm both PR30 and PR29 ancestry before starting; do not duplicate this delivery. Earlier migration notes describing two pending branches are historical.
4. Targeted visual/performance polish, CSS/smoke-script maintenance; see `KNOWN_ISSUES.md` and `ROADMAP.md`.

## Other local worktrees

All accessible checkouts inspected with `git status --porcelain` were clean at snapshot. Existing engine-* worktrees remain attached to older branches: `codex/logic-unlimited-boost`, `codex/visual-audi-ea837`, `codex/visual-failure-variants`, `codex/logic-fault-audit`, `codex/logic-audi-ea837`, `codex/visual-engine-surface-quality`, `codex/logic-audi-acoustics`. They are not automatically pending/unmerged merely because their branch names remain. Many older S85/visual branches also exist; use ancestry/PR status before cherry-picking. A stale prunable desktop worktree registration exists; its directory was unavailable, so its contents were not inspected or cleaned up. Do not delete unrelated worktrees during onboarding.

Ignored local screenshots/audio/research under `artifacts/` and temporary review ledgers are not in a fresh clone. Preserve the original feature worktree if those are needed. No unrelated files were staged for handoff.
