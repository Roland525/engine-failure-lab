# Контракт молотка (logic → visual)

На базе `1d5bc56` молотка нет: поиск по src/tests не нашёл hammer. Нужна минимальная интеграция в существующую песочницу, без отдельного режима игры.

`src/core/impact.ts` — независимый контракт, без зависимостей Three.js. `HammerContact`: `part`, `point`, `normal`, `direction`, `energy`. Координаты **в метрах в исходной локальной системе детали**, нормаль наружу, направление скорости молотка внутрь поверхности, энергия (0,150] Дж. Нельзя передавать world-space camera ray вместе с local-space normal. Нельзя выбирать материал/толщину из UI: они принадлежат модели `impactProfiles`.

Идентификаторы: `oil-pan`, `valve-cover`, `block`, `head`, `radiator`, `intake`, `turbo`, `exhaust`, `gearbox`, `fan-shroud`. Только реально доступные наружные поверхности: разрез/X-Ray не разрешает ударить скрытый поршень сквозь блок. Несопоставленные meshes не принимают удар.

Результат `HammerImpact`: sequence `id`, `time`, валидированный contact, material/thickness, normalEnergy, scar, damageDelta и sound. `scar`: локальные point/normal, radius/depth (м), kind (scuff/dent/crack/puncture), accumulated damage, hits. Чугунная отливка не получает такую же вмятину, как тонкий поддон. Повторные удары на одной поверхности усиливают локальную деформацию/трещину с насыщением; скользящий удар даёт существенно меньше нормальной работы.

`ImpactState` задаёт optional runtime-поля для старых snapshots; поля сохраняются в клонируемом EngineState, не в Setup. Старые сохранения version 1 остаются валидны. Repair создаёт свежую модель и убирает следы/утечки. History хранит удары и деформацию; replay не должен вызывать новые удары. Ограничить количество patches, но не забывать повреждение механики при вытеснении старых patches.

Предлагаемое владение (нужно согласование до правки shared files):
- **logic**: core/types.ts (EngineState extends ImpactState), game/lab.ts (весь glue молотка/звука/паузы/replay), simulation, audio, persistence, регрессии. Зависимости не меняются.
- **visual**: graphics/scene.ts и engine graphics, весь DOM/CSS; кнопка `data-action="hammer"`; `LabScene.hammerEnabled: boolean` и `LabScene.onHammer?: (contact: HammerContact) => void`; отображение `state.impactScars`. Не править game/lab.ts и shared core/types.ts.
- logic toggles scene.hammerEnabled; обработчик onHammer запрещает мутации во время replay/menu, вызывает Engine.strike(contact), force-record истории и звуковой отклик. Visual отключает camera drag при ударе, не передаёт повторы одного pointerdown.
- Существующие coolantTemp/headTemp/blockTemp/radiatorTemp/oilTemp и fanSpeed/fanRotorSpeed/fanAngle — единственные источники нагрева и вращения. Радиатор неподвижен, вращается вентилятор.

Модель параметрическая: не обещает расчёт FEM или точность реального удара. Лёгкий удар не клинит вал; утечки после разрушения тонких деталей приводят к постепенным существующим отказам через смазку/нагрев, не прямым вызовом seize.
