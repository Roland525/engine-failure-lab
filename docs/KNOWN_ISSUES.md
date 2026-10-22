# Текущие ограничения — 22 октября 2026

См. [отчёт восстановления](maintenance/2026-10-22-project-recovery.md) для подтверждённых регрессий и результатов их исправления. Старые PR не подтверждают пригодность кода: они закрыты без слияния, исходники доступны через архив refs.

Открыты: цельная визуальная приёмка S85 по референсам, настоящий проверенный sound bank, измерения производительности на целевых устройствах и калибровка физических крайних условий. Procedural audio не является записью S85; численные guards температуры не являются подтверждением физической точности. Большой production chunk остаётся предупреждением сборки.

Основной smoke теперь должен проверять текущие органы управления всех трёх двигателей и реальное отсутствие горизонтальной прокрутки на 390px. Старые одноразовые scripts/отчёты могут зависеть от прежних селекторов и локальных артефактов.

После перемещения каталога проекта старые worktree-ссылки Git требовали repair; кто переместил каталог, не установлено. Связи существующих worktree исправлены, один отсутствующий stale registration удалён. Оставшиеся detached checkout — сохранённые файлы, не текущие рабочие ветки.

Ниже — подробный исторический каталог ограничений на 19 октября. Упоминания незавершённой интеграции PR29/30 устарели; технические границы точности остаются актуальны, если не указано обратное.

---
# Known issues, limitations and uncertainty

Snapshot19October2026. Separate observed defects from unproven acceptance; do not invent bugs from missing tests.

## Highest-priority unfinished acceptance

| Item | Evidence/status | Next action |
| --- | --- | --- |
| S85 visual fidelity | User repeatedly rejected quality; authored geometry is not factory CAD. Stages through PR29 improve bounded regions; whole assembly not accepted | Compare matched real-photo views and operating states; correct concrete discrepancies |
| Authentic S85 sound absent | Verified `approvedS85Recordings=undefined`. Procedural revoice and recording mixer are not real recordings | Obtain usable proven S85 sources with rights and role/RPM/load coverage, or explicitly retain this limitation |
| Whole-model clearance | Changed regions have exact tests/review; no proof every mesh clears every other mesh under all damage/animation states | Inspect assembled and explicitly isolated views, full720° and vibration, finite geometry rather than bounding boxes alone |
| Integration baseline | This delivery combines PR29 code with PR30 handoff after explicit user authorization | Fetch current main and verify both PRs; do not use the original docs-only branch as the latest application |

## Concrete defects addressed by the PR29 delivery

- Previously missing black five-lobed coil covers are included in this delivery.
- Old filter boxes intersect first coils (pre-cover exact directed crossings102/68); PR29 relocates them to supported bench cradles.
- Solid filter top/box had no actual outlet passage; PR29 uses hollow bin and real circular lid hole.
- Concealed coil loom clearance/side mirroring adjusted with the covers. Review caught early cover/intake/oil-filler/carrier intersections and those were fixed before commit.
- Windows Vite watcher exited with EBUSY on extracted reference files under generated artifacts; this delivery excludes artifacts from watching.

## Model and physics limits

- Calibrated game simulation, not FEM, CFD, SPICE, engine-life prediction or certified OEM maps. Damage times/strengths/film thresholds and many engine scales are authored. Piston chamber/squish is illustrative, not verified compression-volume CAD.
- Fourteen failure mechanisms are seeded parametric geometry. Detached debris/rupture/inset are illustrative, not complete dynamic fragment collision. Not every screw/hose has a separate functional failure; `other` zones can be cosmetic.
- Common five-speed gearbox, bench silencer, merge/adapter and supported filter equipment are lab fixtures, not full factory E60/Audi installation.
- S85 early near-engine catalyst/probe layout was referenced; do not claim full underfloor exhaust or all production-year sensor variants.
- Impact IDs/local frames preserved where possible, but rerouting surfaces can make historical wounds miss new metal. PR29 deliberately moves exactly2filter roots; document this exception rather than promise unchanged appearance.
- Thermal colors are diagnostic palettes; some surfaces lack separately modeled temperature. Display speed is virtual drivetrain speed, not workshop movement.
- Hammer64-impact cap; no strikes while paused or in replay. Three visible exhaust leak sources is a rendering cap; additional leaks can still affect simulation.

## Audio limits

Worklet/fallback bit parity, finite/bounded output and mute tails test safety/software consistency. They do not establish that the sound resembles a real S85. Current synthesis includes state-driven load/combustion/damage and transients; avoid describing it as authentic recording or replacing it with one wide-range pitch-shifted loop.

DomiWorks scan and SweetSFX E60 library were researched but not acquired. Browser redistribution rights and source coverage remain unresolved; SweetSFX candidate describes a modified car. User declined vendor email and will contact DomiWorks independently. Do not reopen a purchase gate while geometry can progress.

Additional primary-source search19October found Freesound718130 (CC0, only “BMW E60”, no verified M5/S85) and755507 (CC-BY-NC4, only “BMW M5 Rev”, no generation/engine). Neither establishes verified S85 six-role coverage; neither imported. Search did not prove no suitable source exists anywhere.

## Technical debt and environment hazards

- Several large orchestration/engine/audio modules and layered CSS overrides; local layout fixes can affect another viewport or modal. Avoid broad rewrites during remaster; test desktop/phone/short-height layouts.
- Production chunk warning >500kB remains. Geometry detail adds GPU cost. Resource stability and triangle counters are not measured frame-rate acceptance on target hardware.
- Some `scripts/*smoke.mjs` are historical with old selectors/ports. In particular `npm run smoke` defaults to `/usr/bin/chromium` and obsolete menu/sandbox interactions; it is not the modern complete acceptance gate. Use relevant current scripts and inspect their options.
- Recent scripts commonly expect installed Chrome (`channel:"chrome"`); older scripts use `CHROMIUM_PATH`, and defaults vary. Heavy geometry/browser work in parallel can cause test timing pressure; reproduce sequentially before changing assertions or timeouts.
- Some geometry construction emits Three.js `toNonIndexed` warnings. Recorded green suites tolerate these; do not confuse warnings with errors or claim they were removed.
- Historical docs contain obsolete reward systems, manual load UI, branch roles and test totals. Latest code/Git plus handoff scope take precedence; old reports are retained evidence, not current global guarantees.
- Asset paths and static hosting/subfolder behavior need a real host check if changed. No public tunnel health/production contents were verified in migration. Do not run deployment scripts to find out without authorization.
- No new discovered simulation failure remains reproduced in the migrated scope. A full-repo exhaustive code/security/performance audit was not performed.

## Information not available

Complete old conversation transcripts, all other tasks' raw messages, uncommitted work in inaccessible stale worktrees, user listening judgement, licensed S85 files, measured full-engine exterior CAD, current public-site state and target-hardware FPS are unknown. Ignored artifacts are local-only; report files in Git describe their checks but do not replace the files themselves.
