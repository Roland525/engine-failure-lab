# Последнее поручение — 22 октября 2026

**Прямое, доступно в текущей беседе:** пользователь недоволен результатом внешних агентов, просит проверить их изменения, подчистить ветки и проект, вернуть удобный процесс и предложить улучшения. Нужна практическая рабочая основа без новой бюрократии. Это поручение следует после завершённой передачи PR29/30 и разрешает текущую очистку; прежние ограничения documentation-only не являются текущим заданием.

Нельзя приписывать внешним агентам непроверенные причины ошибок. Подтверждены diff, конкретные воспроизведения и состояние Git; нет полного журнала их разговоров или доказательства, кто переместил каталог. Незавершённые ветки сохраняются в архиве, а не сливаются автоматически.

Ниже сохранены предыдущие требования и предпочтения; даты и формулировки «latest task» относятся к прежней передаче.

---
# User feedback, approvals and rejected approaches

Snapshot19October2026. **Direct** entries below are visible in this conversation or retained original user request. **Historical** entries are preserved in project documentation/session summaries; complete old chat transcripts were not retrieved.

## Direct current instructions

- Full BMW S85 V10 remaster is a serious reconstruction, not minor polish. The previous implementation was called unacceptable in both visual quality and audio fidelity.
- Study multiple real photographs before geometry changes. Model authentic naturally aspirated S85B50 mechanical arrangement; no turbo/supercharger or fictional engine parts. Search a compatible high-quality model if scratch work cannot meet quality.
- No floating/disconnected pieces, unintended intersections, exhaust through solids, wrong accessory/belt placement or implausible attachment. Verify every camera side and operating motion.
- Replace plastic-looking homogeneous surfaces with credible PBR materials and preserve sharp mechanical detail/performance.
- Real S85 recordings preferred, separate startup/idle/low/mid/high/deceleration, smooth RPM/load response and8250RPM behavior. No generic V8/turbo/game-rip replacement and no single synthetic pitch shift presented as authenticity.
- Preserve simulation/damage/controls and synchronize motion/audio to real simulated RPM. Provide screenshots/report. Do not declare complete until recognizable S85 and major visual/audio defects are resolved.
- User reported **no licensed recordings currently available**.
- User approved authored external-form reconstruction and recording-player infrastructure with honest absence-of-recordings limitation; approved specification and autonomous execution.
- DomiWorks email permission explicitly declined: **“Нет, свяжусь самостоятельно.”** No vendor email was sent. Prepared local inquiry is not permission to send later.
- User says the game is noncommercial and, if source rights are a problem, **skip those sources and continue development**. Do not stall geometry on purchases; do not treat noncommercial intent as an asset licence.
- Latest task: preserve knowledge for OpenCode; create/update8handoff documents; commit only docs in `docs/codex-handoff`, push if authorized, no force-push/main changes/automatic merge or new features.
- Latest steering: **“просто быстро создай контекст и все”** — finish context promptly; no further feature research/testing needed for migration.
- Subsequent direct instruction supersedes the initial no-merge restriction specifically for the saved feature: **“заверши цель уже pr29 чтобы перенести проект поллностью”**. Finish verification/integration of PR29 and transfer code plus documentation; do not restart unrelated feature development or claim absent authentic audio was supplied.

## Historical product preferences retained in repository

- Continue the existing game, no rewrite. Main goal is believable engine presence/feel, not more systems to disguise an unfinished prototype.
- User repeatedly disliked primitive/cartoon geometry, blur, weak audio/load sensation, unclear damage and overloaded UI.
- Free sandbox immediately, all parts free. No economy, paid upgrades, career, mandatory challenges or mode selection on entry.
- Five forward gears/H-lever with automatic clutch; no separate clutch pedal. Preserve keyboard/touch interactions and engine screen space.
- Primary views: engine/temperature/internals. Secondary numbers belong in diagnostics; compact cockpit and mobile readability matter.
- Oil pressure and residual film differ; no instantaneous seizure merely from zero pressure. Damaged valve/gasket/turbo may run/restart according to the model, catastrophic mechanical failures can block rotation.
- Functional damage required: alternator/battery/starter and other supported components must affect real state, not only acquire dents. Dense smoke/afterfire must come from actual conditions, not healthy-engine decoration.
- Old parallel specialist workflow was removed: current coordinator owns simulation/audio/graphics/integration. Earlier instruction to merge finished PR3–9 is historical and already reflected in main; it is not permission to merge during this migration.
- Keep private repository private; publishing public site requires separate request. New task worktrees outside desktop; preserve other tasks' changes.

## Approaches rejected or corrected by evidence

Some are direct user complaints; others are implementation/review failures, **not attributed as user quotes**:

| Approach | Rejection/correction and lesson |
| --- | --- |
| “Generic V10 with more bolts” called an accurate S85 | User quality complaint persists; likeness must be reference-led and whole-model accepted |
| Procedural sound passing numerical tests called authentic | Authenticity unproven; real recordings absent; disclose gap |
| Fictional forced induction on S85 | Explicitly forbidden; use natural induction profile and actual boost0 |
| Reintroducing currency/career/clutch pedal | Contrary to retained product requirements |
| Generic rear block/clutch or floating cast reliefs | Rebuilt in later PRs; do not return obsolete versions from older branches |
| Scattered/overlapping header routes or sharp spline folds | Exact clearance/curvature review led to return paths with circular elbows and connected hardware |
| Sculpting lower rupture panel without checking damage | Broke existing breach behavior; changed geometry to retain functionality instead of weakening test |
| Early rear heightfield with stair-stepped bevels | Rejected by screenshot review; matched loops/fillets used |
| First black coil-cover envelope | Independent review found intake/oil-filler/carrier intersections; fixed before PR29, not accepted merely because initial tests were green |
| Broad “all rest frames unchanged” claim after moving filters | Compatibility audit forced explicit2filter exceptions and socket-surface baking inside old axes |
| Mouse test targeting an edge vertex | Browser rounded into underlying coil; probe now requires interior pixel neighborhood, no damage-code workaround |
| Camera outside opaque workshop wall | PR28 changed capture position; do not count a wall screenshot as engine inspection |
| More GPU detail described as optimization | Counters show cost increases; no FPS claim without measurements |

## Communication expectations

Work autonomously within authorized scope and avoid repetitive approval questions. Explain real blockers accurately. Report concrete verified outcomes, changed files/commit, tests, screenshots and integration state; do not hide remaining work behind “complete”, test totals or elaborate plans. Separate plans, historical results, assumptions and verified current code.
