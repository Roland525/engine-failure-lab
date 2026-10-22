# Актуальное дополнение — 22 октября 2026

Пользователь поручил проверить результат внешних агентов, убрать ветки и лишний процесс, вернуть удобную разработку и определить улучшения. Это отдельная задача восстановления, а не повторное выполнение старой цели S85.

База: main `e06acb3`, 60 коммитов после интегрированной передачи `8485d8b`. Сохранены полезные изменения toolchain/CI/a11y/layout; убраны действующие инструкции W1–W6 и supervisor, оригиналы архивированы. Исправления tune/experiment и audio replay, результаты проверок, состояние истории и порядок восстановления описаны в `maintenance/2026-10-22-project-recovery.md`. Рабочие инструкции: README, AGENTS и docs/README.

Старые ветки сведены в `archive/pre-cleanup-20261022`; её нельзя сливать в main. SHA каждого старого имени сохранён в `archive/branches-2026-10-22.json`. 13 старых PR закрыты без слияния. Файлы 11 старых worktree и ignored artifacts сохранены. Проект находится в фактически существующем каталоге Desktop/cardurability; старый OneDrive-путь в исторических отчётах устарел.

Далее идут неизменённые датированные технические записи. Они полезны как история и источники, но старые ветки/разрешения/счётчики проверок не описывают текущий checkout.

---
# AI CONTEXT BLOCK — ENGINE FAILURE LAB

## 19 октября: чёрные крышки катушек S85 и стендовой впуск

Ветка `codex/s85-ignition-covers`, база2da898a (PR28), прежний собственный worktree. Перед авторингом изучены high-res BMW P0015116 и P0015118: прежде отсутствовали заметные чёрные крышки с пятью выступами. Новые hollow polymer shells присоединены к прежним cam-cover groups; зеркальные bank-aware контуры имеют вырезы под intake neck и маслозаливную горловину. Formed feet посажены на casting, промежутки оставляют место retaining hardware. Loom поднят над алюминием, под крышей, разъёмы/зажимы зеркальны по банкам. Фотоавторские размеры, не измеренный CAD.

Review2P2 (intake/oil intersections) воспроизведены exact edge/triangle тестами и исправлены. Проверка обнаружила ещё старое пересечение first coil/filter до новых крышек:102/68crossings. Два стендовых фильтра вынесены вперёд/наружу на2новые cradles; полые bins и lids с настоящими отверстиями, rounded bellows minR.26>outerR.172. Это test-cell equipment, не заводские E60 airboxes. Все1037 IDs/names/parents/metadata/quaternions прежние; ровно2 rootpositions431/467 изменены[-1.7,2.08,±1.61]→[-2.3,2.08,±2.11], остальные1035позиции exact. Socket/band surfaces baked внутри исторических frames; independent12fitting worldvertex diff<=4.59e-8, endpoints gap0. Fourappend=1041. Save/replay/schema/simulation/audio/dependencies/media не меняются; старые раны остаются на своих meshes, вид на новых поверхностях может отличаться.

Focused15/15, topology обеих крышек/bin/lid, no nonadjacent selfintersections, finite wire clearance/curvature, seating и XRay подтверждены. Actual mousehits1037/1038 head/plastic, rewindowned0. Старый smoke выбирал boundary vertex и после округления попадал в underlyingcoil; исправлен interior5px probe, damage code не менялся. Report `docs/s85-ignition-covers.md`, ignoredartifacts/s85-ignition-covers. Source watcher исключает artifacts после подтверждённых EBUSY при watch referencephotos. Final suite/runtime/integration смотреть в отчёте/Git.

Full goal открыт: whole-engine заводская схожесть ещё не принята, особенно front cooling/VANOS dressing и overall manufactured silhouette. Аудио procedural, approvedbankundefined. Пользователь разрешил продолжать без покупок/запросов источников; не возобновлять vendorпереписку. Дополнительный public-source поиск19Oct: Freesound718130 CC0 «BMW E60» без указания M5/S85;755507 CC-BY-NC4 «BMW M5 Rev» без поколения/двигателя. Они не устанавливают S85 identity и полный six-role bank, поэтому не добавлены как «настоящий S85».

## 19 октября: движение выпуска S85 и стендовой merge

Собственный checkout s85-full-remaster, ветка `codex/s85-exhaust-motion`, база351289f (PR27). Runtime доказал offset до.00924 между movingcat и staticrootstub; две старые tailтрубы/collars заканчивались в одной точке. `S85ExhaustMotion`: старые rootcollectors/collars следуют powertrain через matrices, геометрия dents/scars не переписывается; hollow2inlet benchmerge, старый downpipe стал transform-driven bellows до fixedsilencer. Bank2route сначала опускается наружу; actualclearancetest нашёл прежнее пересечение lower gearboxweb. Все1036 oldIDs/имена/parents/restframes прежние;1append=1037. Это benchconnections, не E60 underfloorexhaust. Historicallocalwounds сохраняют ID/frame, но могут не попадать на изменённые поверхности.

Review2P2 исправлены с RED→GREEN:196badedges/96inwardoutletrim; matched frontouter/backinner plate boundaries/48borewalls и independentrimfix. Fresh independentaudit0bad/0deg, focused17/17. Frozenfulltests659/65976files186.96s, typecheck/harness7/buildpass, прежний chunksizewarning. Runtime720° idle/redline/stop:gap<=5.6e-16; actualmousehits572/593/1036/610 targetexhaust, rewindowned0; UI idle808/cut8262/release4992/gear2/repair, audiRPM==stateRPM boost0. Graphicsdamage/rupture/oil/tuning/swaps errors0. WarmS85resources422/47stable; phonecullsmodifiedrearfixture, unchangedtriangles неравны zeroaddedcost. Generalcapture rightcamera исправлен: прежний -6.2 был за wallz-5; новый -4.6 внутри. Report `docs/s85-exhaust-motion.md`, ignoredartifacts/s85-exhaust-motion. PR/main status смотретьGit.

Audio unchangedprocedural; freshbrowserworklet==fallback finite/bounded/stoptailspass и текущие PCMband/sweep captures underartifacts/s85-exhaust-motion/audio, не настоящие записи. Approvedbankundefined. Fullgoal открыт; пользователь разрешил автономно продолжать авторскую работу без покупки источников. Не возобновлять запросы на переписку/покупку и не объявлять fullremaster завершённым.

## 18 октября: два near-engine catalysts и датчики S85

Ветка `codex/s85-close-catalysts`, база5bb784f (PR26), прежний checkout. До авторинга изучены high-res BMW P0015135 (парные коллекторы/катализаторы) и P0015116, BMW ST505 exhaust section. Конфигурация раннего2004 образца:2near-engine cat,4lambda,2EGT; не заявлять late2006 sensor deletion или полный E60 underfloor exhaust. `s85-close-catalysts.ts`: полые cans/реальные отверстия/седла датчиков, vented shields с опорными кольцами, foil channels/endferrules, boots/6leads в посаженные junctions. Старые collector meshes теперь lead/tail surfaces без bypass-трубы; pathmetadata continuous gas CurvePath. Generic circular elbow helper извлечён из прежнего primary builder без изменения primary inputs/алгоритма. Прежний test-cell silencer и5speed benchКПП сохранены.

RED→GREEN: отсутствующиеcats/ports, foilpack support, bank2canvsactualgearbox и EGTwirevsmerge (подтверждены independent exacttriangles), wireendgap.005, Catmull minR.065/.045<pipeR.104, flatbossgap.0044, foil opacity.035 вXRay. Bank2can выведен наружу, EGTmirror-π/2, junctionend+.02 внутриface+.025, tails с круглыми.18коленами, седла по цилиндру, opaquefoil. Old bank2collar geometry повёрнута внутри прежнегоframe. Все1010 IDs/имена/parent/localframes прежние,26append=1036. No simulation/save/replay/audio/dependencies/media changes. Пропорции/foil pitch/harness author estimates, неfactoryCAD. Report `docs/s85-close-catalysts.md`; ignoredartifacts/s85-close-catalysts.

Новый runtime `scripts/s85-catalyst-smoke.mjs`: реальные mouse hits зон1011/1024 targetexhaust, damageowned, rewind clears0; close2banks/XRay. Числа финальных проверок/PR/main смотреть в текущемотчёте/Git. В ходе research старый dev5195 process завершился EBUSYwatch на распакованномreference .txt; terminal handle подтвердил exit1, новый dev5195 запущен handle79351. Не перезапускать живой сервер лишь из-за observation timeout. Full goal открыт; настоящих записей S85 нет.

Финальный frozen source:652/652tests75files, typecheck/harness7/7/build pass, прежнее chunk warning. All1010frames match,26append=1036. UI idle783/cut8229/release4966/gear2/repair, graphicsdamage/rupture/oil/rewind/tuning/swaps pageerrors0. Финальные пятьсторон/close2banks/XRay/mobile осмотрены. Phone397→414geometry,47textures,1765→1805calls,1,611,517→1,733,341triangles(+7.6%, неFPS), на30,048triangles меньше первойверсии; warm415/47stable. Independent review подтвердило исправление своих3findings freshbundle. Sourceоптимизация убрала лишниеaxialrows и coincidentinternalfoilfaces; XRayfoilopaque, enclosingfoil не требует duplicate shadowpass.

## 18 октября: реконструкция задних стенок банков после PR25

Текущая ветка `codex/s85-bank-casting`, база0151583 (PR25), прежний собственный worktree. Повторно изучен BMW P0015116 high-res; вместо плоской прямоугольной задней поверхности water-jacket созданы4 глухие округлённые выемки/банк с центральной/поперечной перемычкой. `s85-bank-rear.ts` заменяет только16 rear-plane triangles;14,076 остальных triangle сохранены verbatim. Первую heightfield-версию отклонили по screenshot из-за ступенчатых скосов; final matched outline loops/fillets/floors. Глубина .052, запас до последнего bore>.28. Gasket/rod-fracture lower panel/side faces не меняются. Все1010 IDs/имена/parents/local frames совпадают, без новых zones/media/state/audio/dependencies. Это авторские пропорции, не measured CAD. Report `docs/s85-bank-rear.md`, ignored `artifacts/s85-bank-casting`. Проверки и PR/main смотреть по текущему отчёту/Git; полный goal остаётся открыт.

Stable tree642/642 tests,74files; typecheck/harness7/7/build pass, прежнее chunk warning. Independent review3/3 плюс численный winding/seam аудит без blocker. Browser пять сторон/close rear/X-Ray/390px осмотрены; UI idle779/cut8260/coast4976/gear2/repair, both-bank damage/rupture/oil/rewind/tuning/swaps безpageerrors. Phone397geometry/47textures/1765calls неизменны;1,599,925→1,611,517triangles(+.72%, неFPS). Warm S85 swaps398/47 stable. Следующий конкретный пробел: после merge трубы идут прямо в test-cell silencer; заводские close-coupled catalysts и их крепления/датчики ещё отсутствуют. Не называть нынешний стендовой выпуск полным заводским exhaust. Аудио по-прежнему procedural.

## 18 октября: пользователь поручил продолжать без приобретённых ассетов

Последнее прямое поручение: проект некоммерческий; если права сторонних ассетов мешают, обходиться без них и продолжать разработку. Это разрешает авторскую реконструкцию, не превращает restricted/game-rip материалы в разрешённые. Не останавливать оставшуюся геометрию только из-за отсутствия покупного скана/записей. DomiWorks пользователь связывается сам (прямой отказ от нашей отправки), писем/покупок/принятия EULA нет. Approved S85 bank undefined; текущий звук procedural, не называть настоящей записью.

Ветка `codex/s85-rear-assembly`, базаebaaf5d (PR24), прежний собственный worktree. BMW P0015116 high-resolution изучен до авторинга. `s85-rear-assembly.ts`: S85-only замены заднего cast фланца с blind reliefs и соединением с реальным crankcase, ступенчатого маховика с friction land, annular pressure ring/корпуса/выжимного/воротника, U-fork;18 hinged diaphragm leaves. Реальные clutch0..1 snapshots двигают подшипник, лепестки, pressure thrust и диск с двусторонним зазором. Три drive tabs скользят в настоящих пазах; spokes смещены60° и tabкороче для зазора. Старая 5-speed test-cell КПП сохранена: не заявлять factory SMG/CAD.

Initial morph вариант отвергнут после RED damage freeze; final transform animation сохраняет dents/scars/rewind без правки общих damage funcs. Review также воспроизвело и исправлено: spline углы требовали bore.095, не.083; отсутствующий pressure force path; key/spoke/leaf столкновения; fork/housing overlap при clutch1 (геометрия вилки+.01X, старый frame сохранён). Все991 old zone frames совпадают;19append (1010). Старый intake test ошибочно скрывал все будущие zonesafter926 — ограничен intake fittings по именам с сохранением прежних926 и2clips/bank. Полный новый отчёт/проверки/ограничения: `docs/s85-rear-assembly.md`. No save/replay/simulation/audio/dependencies/media changes.

Финальное стабильное дерево:639/639 тестов,73файла, typecheck/harness7/7/build pass, прежнее chunk warning. Independent final review9/9, последний P2 исправлен. Browser all sides/clutch0/1/X-Ray/phone осмотрены; actual UI idle792/cut8261/release4966/gear2, damage/rupture/oil/rewind/tuning/swaps без pageerrors. AudioRPM=stateRPM, boost0. Matched phone395→397geometry,47textures,1727→1765calls,1,586,761→1,599,925triangles (+.83%, не FPS); warm S85 swaps398/47 стабильны. Артефакты ignored artifacts/s85-rear-assembly. Статус PR/main проверять по Git. Полный goal открыт: следующий видимый недостаток — плоские задние торцы банков, затем exhaust/catalyst likeness и звук.

## 18 октября: аудит полного S85 и проход вала через заднюю плиту

Ветка `codex/s85-rear-shaft-clearance`, база23c24fe (PR23), собственный прежний worktree. Высокое разрешение BMW P0015116 изучено: текущие задние отливки/сцепление остаются приближёнными и не проходят полную приёмку. Найдено фактическое пересечение коленвала со сплошной стационарной переходной плитой стендовой КПП. В том же mesh сделано отверстие .13, без движения/смены ID. RED три модели → GREEN; world-space rays проверяют проход .105 вокруг actual crank axis и сохранение стенки. S85 shaft radius .09. Все991 old IDs/имена/parent/local frames совпадают. Общая пятиступенчатая КПП сохранена, это не заводская E60 SMG. Симуляция/audio/save/replay/schema не меняются.

Полный npm test -- --no-file-parallelism630/630,72файла; typecheck/harness7/7/build проходят (прежнее chunk warning). Уточнённые world-space3/3 отдельно проходят. Actual UI idle792/cut8265/release4984/gear2/repair, graphics both-bank damage/rupture/oil/rewind/tuning/swaps, pageerrors0. Все пять сторон и adapter-only before/after осмотрены. Phone395geometry/47textures/1727calls прежние, triangles1586177→1586761. Полный аудит требований, границы доказанного и путь приобретения: `docs/s85-remaster-acceptance.md`. Артефакты ignored `artifacts/s85-rear-clearance`.

Нужны настоящие исходники: DomiWorks7500SEK/.6mm/non-watertight STL — кандидат, право на browser redistribution не подтверждено; SweetSFX Standard не включает RPM sweeps, Ultimate включает, за деталями к продавцу. EULA7.4h требует защиты от извлечения; браузерную доставку нужно письменно согласовать. Подготовлен, НЕ отправлен `artifacts/s85-acquisition/sweetsfx-inquiry.md`; отдельный вопрос о разрешении переписки задан. Покупок/писем/принятия EULA нет. Approved bank всё ещё undefined, текущий звук procedural. Не объявлять full remaster завершённым; дальнейшая полная приёмка требует правомерного source asset/audio и повторной проверки.

## 18 октября, продолжение: возвратные трубы и крепление выпуска S85

Ветка `codex/s85-header-reconstruction`, база `59ace5b` (PR22), тот же собственный checkout `s85-full-remaster`. Дополнительно изучены BMW P0015116 со стороны маховика и реальные пять ракурсов оригинального BMW7836402/Prussian Motors49463. `s85-exhaust-manifold.ts`: индивидуальные возвратные трассы вместо длинных parallel lanes, прямые/касательные круговые колена, полые стенки, сквозные фланцы и20 шпилек/гаек двумя batch-mesh. Круговой радиус .18 при radius трубы .112 предотвращает folding; это авторские размеры по фото, не measured CAD/equal length. Все старые989 zone IDs/имена/parent/local frames совпали с базой, две новые exhaust zones в конце (991). Симуляция/аудио/save/replay/dependencies/media не меняются.

Ревью выявило гайки второго банка на внутренней стороне и заход диагональной трубы через merge lip; обе ошибки воспроизведены и исправлены: ориентация гайки по наружной стороне без смены старой локальной системы, axial entrance до кромки и немного более широкий вход сборника с прежним выходом. Stud UV приведены к physical scale до batching. Старый тест требовал Catmull.points и монотонный X, противоречащий возвратным изгибам: rear bound1.72/radius сохранены, добавлены front/stand bounds. Новые проверки всех труб: реальные engine/accessory triangles после port seat, взаимный зазор, min bend/self clearance, отверстия, обе стороны крепежа, actual vertices против inner reducer shell. Первый полный прогон нашёл старый path-type test; второй — timeout из-за сотен тысяч expect. Сетка/сравнения сохранены, проверяется агрегированный минимум без увеличения timeout. Финальные результаты смотреть ниже/в отчёте текущей задачи.

Browser: все стороны/разрез/mobile осмотрены, rupture/oil/puddle/rewind/tuning/swaps без pageerrors. UI idle800/ECUcut8251rpm/release4972/gear2/repair, audioRPM=stateRPM и boost0. Matched phone geometry393→395,textures47,calls1723→1727,triangles1430737→1586177 (+10.9%); дополнительная дискретизация колен дороже, FPS не заявлен. Источники, границы доказанного и captures: `docs/s85-exhaust-reconstruction.md`, ignored artifacts/s85-header-reconstruction. Подтверждённого бесплатного S85 sound bank дополнительный поиск не дал: Freesound755507 не устанавливает E60/S85, muted.io CC0 zip содержит только68 numbered filenames, GTA audioизForza/NFS непригодно. Approved bank по-прежнему undefined, звук procedural. Полная цель остаётся открытой: звук, задние отливки и заводская точность ещё не приняты.

Финальное стабильное дерево: npm test -- --no-file-parallelism627/627,71файл; typecheck/harness7/7/build проходят (прежний chunk>500kB warning). Весь CC0-архив дополнительно скачан только в ignored research artifacts, все68 WAV проверены на descriptive BWF/iXML/LIST/ID3 metadata: идентификации двигателя нет. Ни один файл в игру не включён. Состояние интеграции смотреть по PR/Git текущей задачи.

## 18 октября: реконструкция форм S85 и подготовка настоящих записей — цель ещё не завершена

Ветка `codex/s85-full-remaster`, база `5be4a30`, отдельный checkout `C:/Users/super/Projects/engine-lab-worktrees/s85-full-remaster`. Пользователь утвердил подход, спецификацию и самостоятельное выполнение; прямо сообщил, что лицензированных записей нет. Изучены реальные BMW P0015118/P0015810/P0015808 и BMW M Engines training p18–22/36–37. Перестроены верхние секции коллекторов, верхний профиль блока, закрытая выемка передней крышки и плоский литой пояс; заглушки посажены на actual casting. Добавлены два привода и десять рычагов/шарниров дросселей с тягами/кронштейнами/разъёмами, движение от actual throttle. Скорректированы S85 roughness/normal/reflections. Нижняя стенка сохранена плоской в зоне rod rupture: первая попытка скульптуры ломала старую проверку пробоя, геометрия исправлена без ослабления assertion.

Все первые 935 numeric impact IDs, имена, parent/local frames совпадают с базой, новые 54 зоны добавлены в конце (989). SaveData/Setup/replay/симуляция не изменены. Новых bitmap/mesh/audio ассетов и зависимостей нет. `s85-recordings.ts`/`s85-recording-player.ts`: строгий manifest прав/конфигурации/anchors/loop seconds, atomic loading, RPM/load/overrun mixing, lifecycle/startup, bounded output и сохранение procedural damage/transients. `approvedS85Recordings` остаётся undefined: текущий звук НЕ заменён настоящим S85. I4/Audi и default PCM прежние. Runtime-only optional AudioFrame.recordedTone default0; в сохранения не входит. Документарные права проверяет человек, boolean-флаги сами не доказывают лицензию.

Полный финальный npm test -- --no-file-parallelism:621/621,70файлов; typecheck/harness7/7/build проходят (прежнее предупреждение chunk>500kB). Девять Chrome minified Worklet/fallback cases bit-exact, шесть recording-player browser cases проходят, combined peak.771, silent tails0. Review выявил dry-pressure gate на здоровом холодном старте, truthy string rights и headroom clipping; воспроизведены и исправлены. Runtime: actual UI start/газ/ECU cut8239.8rpm/сброс/1→2/repair, audio RPM=state RPM, boost0, pageerrors0. Graphics smoke проверил обе банки, rupture/oil/puddle/rewind/tuning/repeated swaps. Все стороны/снятые collectors/разрез/390px осмотрены; before/after в ignored artifacts/s85-full-remaster. Matched phone calls1617→1723, triangles1337521→1430737 (+7%), geometry380→393,textures47. Новая детализация дороже, улучшение FPS не заявлено.

Подробный статус, sources, contract/defaults/совместимость и оставшаяся приёмка: `docs/s85-full-remaster.md`. Полный remaster НЕ объявлять выполненным: настоящих правомерных записей нет, задние отливки/выпуск и размеры не подтверждены заводскими данными. DomiWorks scan и SweetSFX library не приобретены/не включены; у SweetSFX записан модифицированный автомобиль. Эта работа — проверенная основа, не доказательство 1:1 и не основание закрыть goal. Состояние интеграции смотреть по Git/PR текущей задачи; публичная игра не публиковалась.

## 17 октября: S85 и EA837 — исправления сборки и поверхностей

Ветка `codex/visual-engine-surface-quality`, база `3b6663f`. Пользователь по-прежнему отвергает качество обоих моторов; цель 1:1 не объявлять достигнутой. S85: вместо растянутых параллельных U-lanes выпуск упакован в пять позиций с более длинным отходом от портов; прежние проверки диаметра/подключений/отсутствия пересечений сохранены. Добавлены верхние чёрные кожухи над VANOS, четыре зоны строго после прежних 931. Audi: рёбра компрессора теперь прилегают к настоящей кривой крыши, вместо плавающих горизонтальных полос; build-only raycasts, не на кадре/ударе. Batched hardware получил physical UV до transforms и скруглённые кромки. Общий loftCasting скругляет торцы, сохраняя монтажные плоскости; PBR убирает фотографию пятнистого листового металла с отливок и уменьшает масштаб зерна. Новых bitmap, импортированных двигателей, зависимостей, симуляции/аудио/сохранений/повторов/контрактов нет. Поиск Polycam S85/Sketchfab Audi выполнен, пригодный для включения ассет не подтверждён. Подробности и источники: `docs/engine-surface-quality.md`. Результаты финальных проверок и интеграцию смотреть в отчёте текущей задачи/Git, не выводить их из этого описания.

## 16 октября: пользователь снова отверг сходство и звук S85

Ветка `codex/s85-identity-remaster`, база `dac2dbe`. Запрос — заметное сходство реального E60 S85, а не очередной крепёж. Этот bounded pass меняет S85-only finite pressure/intake sources: более короткие фронты и второй intake-flow front; общий gain, firing schedule90/54, реальная цилиндровая мощность/fuelcut/overrun/faults прежние. I4/Audi source paths и random sequence прежние. У Audi regression fixture прежний S85 hash меняется явно, потому что пользователь прямо заказал revoice; I4 hash сохраняется. Игровых samples из Forza/NFS/YouTube/BMW не добавлено. Изучены BMW M5 PressClub audio2004, S85 training, DomiWorks платный STL, SweetSFX платная recording library; лицензированный готовый ассет не приобретён/не включён. Подробности/ссылки/лимиты — `docs/s85-identity-remaster.md`.

Текущий PCM7500: filtered900–4000/under250 amplitude ratio2.30→2.94, RMS.111→.115, peak.373→.410 приvolume.65. Это измеримое изменение тембра, не доказательство BMW perceptual identity; human listening/matched recording не подтверждены. Безопасность/serialization: восемь Chrome minified Worklet/fallback cases bit-exact, конечные значения, stopped tails zero. Локальные before/after idle/rev/coast и metrics: ignored `artifacts/s85-identity/audio/`.

Cam-cover lobes .1→.26, серебристая отливка чуть темнее (слишком тёмный вариант отклонён прежним тестом и исправлен, assertion не ослаблен), боковая трасса exhaustZ1.8→1.65. Более плотная interleaved попытка пересекала трубы и отклонена: старые separated Y lanes/merge positions сохранены. Numeric zones931/mesh order/origins прежние. Это correction текущей модели, не full CAD reconstruction/доказанный factory equal-length header.

Новый `Engine` camera preset и кнопка «Мотор крупно» используют существующий camera handler; начальный S85 ракурс теперь ближе к мотору, Overview по-прежнему весь стенд. Resize использует правильный ratio close framing. Desktop/390px осмотрены, control clearance и registered icon проверены. Close crop может обрезать часть стендовых труб/КПП намеренно, не прячет геометрию. Общие типы/save/replay/симуляция/dependencies/текстуры не менялись. Review не нашёл блокеров; предложил close pending-resize test — добавлен/прошёл. Graphics smoke: реальные удары обоих банков, rupture/oil/puddle/rewind/tuning/repeated swaps без page errors, прогретый S85 geometry379/textures49 стабилен. Финальный npm test -- --no-file-parallelism:609/609,67файлов после исправления оттенка; typecheck/harness7/7/build прошли. Туннель/публичная сборка не менялись. Не объявлять цель «1в1» завершённой по числу тестов.

## 16 октября: впуск, гофра и разъёмы катушек S85

Ветка `codex/visual-s85-intake-detail`, база `ea57bf1` (PR #18 уже в main), прежний checkout engine-hammer-pipework. `s85-intake-detail.ts`: вместо сплошных двух neck/десяти throttle cylinders — Lathe с внутренней стенкой, открытым каналом и annular mouths; у прежних butterfly meshes появился сквозной вал, вращение по существующему s.throttle. Гофра двух воздуховодов теперь цельная наружная/внутренняя стенка с annular ends, прежние накладные 11 колец заменены двумя cuff beads в прежней zone. По actual curve/tangent добавлены плоские стальные хомуты/винтовые корпуса. Десять coil loom branches используют меньший corrugated sleeve; существующие connector shells/locking tabs переставлены на реальные провода, добавлены batched retention clips. Уплотнение cam covers сдвинуто на нижнюю кромку, где оно касается отливки.

У collector dome добавлено скруглённое плечо к прежнему нижнему clamshell perimeter. UV/нормали разделены корректно, возвращается indexed geometry; неизменённые проверки UV и посадки эмблем проходят. Factory complete-engine photo прежнее, детали/размеры авторские, не CAD 1:1. Формы каналов не заявляются полной связной объёмной моделью всего впуска. Симуляция/аудио/save/replay/общие типы/здоровье не менялись, новых bitmap/dependency нет. Первые 926 impact IDs прежние, новые 5 zones добавлены после прежнего A/C belt; локальные оси/origins прежние, вид старых ран на новых поверхностях может отличаться. Изменения ignition connector в общем engine-dressing.ts применены только к BMW, Audi сохраняет прежние координаты.

`scripts/s85-intake-smoke.mjs`: Chrome before/after cuff/coil/closed-open throttles/390×844, explicit isolated inspection скрывает collector shells одинаково с обеих сторон сравнения; обычная сборка их сохраняет. Assert проверяет actual rendered throttle angles, а не временную позу до следующего frame. Ignored `artifacts/s85-intake-detail/`. Matched phone triangles1409761→1420769 (+0.78%), calls1755→1765, geometry372→377, textures49 прежние; счётчики включают сцену и дополнительные проходы, не обещание FPS. Полный `npm test -- --no-file-parallelism`: 607/607,67файлов; typecheck/harness7/7/build прошли. После удаления повторного UV-scale у necks (AssemblyBuilder уже делает physical UV) повторены focused3 и build. Graphics smoke: pointer hits обоих банков, rupture/oil/puddle/rewind/tuning/repeated swaps без page errors; прогретый S85 geometry379/textures49 стабилен. Подробности — `docs/s85-intake-detail.md`. Статус интеграции проверять по GitHub; публичная сборка/туннель не менялись.

## 16 октября: передний привод и соединения S85

Продолжение по просьбе пользователя, ветка `codex/visual-s85-drive-detail`, база `babadf5`, прежний checkout engine-hammer-pipework. Прежние solid-cylinder шкивы заменены проточенным профилем с настоящими сквозными отверстиями лицевой части и painted finish. Один круглый spline-шнур заменён двумя flat six-rib ремнями: основной и A/C находятся в разных осевых плоскостях, spans идут по касательным, контактные участки — по дугам шкивов. Общая схема сверена с заводским фото и BMW TIS 11 28 010 (переиздание); размеры/упрощённая трассировка остаются авторскими, не factory CAD. Источник/ограничения — `docs/s85-accessory-detail.md`.

Новый `s85-accessory-drive.ts`: статическая геометрия ремней/шкивов; вращение лицевых частей, ободков и bolt instances следует уже записанным `angle + crankCycles * 4π`, без отдельного счётчика/времени. Cycle counter нужен для дробных передаточных отношений при wrap720°. Legacy без optional crankCycles использует 0. Передаточное отношение — по визуальным диаметрам; физика приводного ремня/обрыв/модель кондиционера не добавляются. A/C-пулей и натяжитель вынесены вперёд; старые numeric mesh IDs/локальные оси прежние, main belt сохранил ID. Новые 17 zones добавлены после всех прежних 909. Поверхности и положение двух шкивов изменились, поэтому вид старых местных ран может отличаться.

В `engine-dressing.ts` добавлены объединённые по parent/material ободки VANOS, нижние рёбра/бобышки крышек, хомуты на actual hose curve/tangent, гофра жгута, опирающийся на кронштейны auxiliary compressor housing. Используются прежние диагностические зоны и X-Ray; новых общих контрактов, состояния здоровья, save/replay-полей, звука, зависимостей и bitmap-ассетов нет. `s85-machined-detail.ts` использует тот же список положения шкивов, чтобы центры ступиц не оставались на прежней глубине.

Matched screenshots: `scripts/s85-drive-smoke.mjs` (assembled front, isolated drive/VANOS, pause/rewind), `scripts/s85-casting-smoke.mjs` теперь принимает CAPTURE_DIR (обычные desktop/X-Ray/390×844). Ignored `artifacts/s85-drive-detail/`; в isolated inspection одинаково скрыт внешний радиатор/вентилятор, в обычной игре они остаются. Desktop/phone/cutaway/крупные планы осмотрены. Browser graphics smoke: actual pointer hits обоих банков, puncture/oil/puddle/rewind, tuning, engine cycles, ошибок страниц нет. После прогрева повторы S85 стабильны: geometry374/textures49; matched normal phone geometry355→373, textures49 прежние, calls1723→1759, triangles1317401→1409809 (+7.0%, сцена/несколько проходов, не обещание FPS). Детализация увеличивает работу GPU; новых проходов/теней/текстур нет.

Первая полная проверка обнаружила inward winding ремня; направление треугольников исправлено, outward-solid-volume assertion сохранён и focused10 прошли. Итоговый `npm test -- --no-file-parallelism` на исправленной версии: 604/604, 66 файлов. Typecheck, harness7/7 и production build прошли. Статус PR/main проверять по GitHub. Точное сходство 1:1 не заявляется; туннель/публичная сборка не заменялись.

## 16 октября: исправление открытого низа и основных отличий S85

После PR #15 пользователь вновь отверг сходство S85 и указал на видимые снизу внутренности. Работа `codex/visual-s85-casting-fidelity` в прежнем engine-hammer-pipework; база `42f4158`. До неё отдельный быстрый запрос про неограниченный наддув I4 уже интегрирован PR #16, `797e679` / main `42f4158`: убран max=3 у поля, отсутствующий HTML max читается как Number.MAX_VALUE, v1 save принимает конечный неотрицательный boost, числовой ввод не переполняет step-quantization. Chrome подтвердил setup/save 12.5 bar, 7 релевантных тестов/typecheck/build прошли. Это снятие пользовательского потолка, не изменение физики турбины или Audi stock .8 bar.

У S85 был реальный зазор между низом bored banks и прежним мелким bedplate-box. Существующий mesh заменён полыми боковыми стенками с торцевыми перегородками/отверстиями вала; position и numeric impact ID сохранены. Поддон переделан из сплошной extrusion в полую открытую сверху ступенчатую чашу: материал больше не занимает масляный объём/нижний ход механизма. Все прежние зоны/ID/локальные координаты mesh остаются, форма поверхности изменилась. X-Ray/выбор цилиндра по-прежнему раскрывает механизм.

По крупному factory complete-engine фото различены серебристые литые крышки ГБЦ, отдельный чёрный coil carrier и чёрные composite plenums. Крышки раньше ошибочно были целиком чёрными. Купола впуска полнее, pebbled normal мельче; эмблемы 512×256 посажены на actual collector triangles с постоянным зазором .0015, вместо fixed-Y плоской таблички сквозь купол. Новый helper `s85-emblem.ts`, picking эмблем выключен, существующий dispose освобождает owned badge texture/geometry. S85-specific material response не меняет Audi/I4, новая normal repeat использует прежний CC0 asset с одним дополнительным cached sampler.

Выпускные primaries теперь заканчиваются x1.6 вместо2.45, cone x1.84 вместо2.69, то есть пучок заканчивается возле мотора, а не вдоль КПП. Радиус .063→.112 model units (photo estimate наружного диаметра около36.8мм, не factory spec). Разные траектории упакованы у слияния без пересечений; тест зазоров теперь берёт actual radii, а не hardcoded старый диаметр. Review поймал обратный ход control points последнего цилиндра; исправлено монотонными lane controls. До/после, источник/ограничения — `docs/s85-casting-fidelity.md`, ignored `artifacts/s85-casting/`. Другой search result с серебристым коробчатым впуском не принят за S85.

Финально: 599/599 тестов,65файлов с одним worker; typecheck, harness7/7, build прошли. При4workers ранее неизменённый I4 surface-damage превысил5s; assertions/timeout не ослаблялись. Browser S85: side/lower/front/top/3-4/X-Ray/390×844 осмотрены; реальные удары обоих банков, puncture/oil/лужа/rewind/тюнинг/циклы моделей прошли без page errors. Matched phone render counters:1308137→1317377 triangles (+.71%), calls1723→1721 (pose-dependent small difference, не обещание оптимизации), geometry355 прежние, textures48→49; после прогрева повторные I4/S85 swaps стабильны. Звук, симуляция, сохранения/повторы/общие типы не менялись в S85 проходе. Внешние контуры и акустическая идентичность остаются приближением; «1 в 1» не подтверждено. Публичный сайт и туннель не заменялись. Статус PR/main проверять по GitHub.

## 16 октября: общий проход материалов и детализации S85 / EA837

Пользователь вновь отверг низкую детализацию обоих новых моторов и попросил искать готовые ассеты. Ветка `codex/visual-engine-remaster`, существующий checkout engine-hammer-pipework, база `fd57b87` (Audi PR #14 уже в main). Использованы реальные локальные CC0 PBR-карты ambientCG Metal050C/Metal027/Plastic012A: 657180 байт суммарно, normals 1024px, colour/roughness 512px WebP. Roughness ремапируется в авторские диапазоны; machined map ограничена 88..153, чтобы не создавать вид мятой зеркальной фольги. Загрузка и texture cache общие на оба мотора. Источники/лицензия/derivatives — `public/assets/engine-surfaces/CREDITS.md`; аудит поиска — `docs/engine-remaster-assets.md`. Найденный бесплатный TFSI scan оказался рядной четвёркой, не EA837; права/исходная загрузка S85 Polycam не установлены. Эти модели/превью не включены, получение точного заводского CAD не заявляется.

Крышки ГБЦ обоих моторов и корпус компрессора Audi имеют переменный продольный профиль вокруг болтовых площадок, отдельные нормали торцов и непрерывный UV-шов. У Audi головка/блок с фигурными боковыми площадками, задняя крышка ГРМ повторяет контуры распредвалов вместо высокой скруглённой коробки. Криволинейные стенки ГРМ сглажены с сохранением резких торцевых граней. Генераторы имеют реальные сквозные вентиляционные окна и видимые обмотки. Добавлены объединённые по материалу/родителю Torx-крепления с углублениями, шайбы, площадки отливки, разъёмы/фиксаторы катушек, прокладки; S85 filter boxes — отдельные крышки, рёбра и защёлки. Детали следуют существующим банкам/разборке и используют прежние диагностические зоны/impact targets. Общие типы, симуляция, звук, сохранения и формат повтора не менялись.

Скорректированы экспозиция, свет окружения и направленный свет, усилена локальная контактная тень без новых проходов/источников/разрешений shadow map. I4 разделяет освещение сцены, но новый material pass применяется только к S85/EA837. Сопоставимые desktop/phone/close/top/X-Ray кадры до/после: ignored `artifacts/engine-remaster/`; исходные ZIP/референсы также ignored. В matched phone кадре S85 render counters 1202753→1308089 triangles, 1655→1719 calls; Audi 654665→755773 triangles, 1075→1127 calls. Это суммарные счётчики сцены с несколькими проходами, не голые полигоны двигателя и не гарантия FPS. Текстур после прогрева S85 48, Audi 46; повторные циклы I4/S85/Audi дают стабильные geometry/texture counts.

Полный финальный `npm test`: 591/591, 63 файла; typecheck, harness 7/7, build прошли. Новые focused tests ловят UV-seam растяжение, неверные single-sided нормали, гранёные нормали крышки ГРМ, несквозные окна генератора и совместимость старых ударов. Read-only review выявил сдвиг numeric impact mesh IDs при вставке деталей до gearbox/tuning и смену локальной системы координат задней крышки Audi. Исправлено: новый крепёж добавляется в конец списка после всех старых zone producers, origins крышек сохранены. Fixtures с fd57b87 проверяют legacy counts 876/532 и крышки Audi 106/194. Повторный review не нашёл блокеров. Browser graphics smoke обоих моторов прошёл: реальные pointer удары по обоим банкам/ремню, puncture/масло/струи/лужа/rewind, тюнинг и многократная смена двигателей; page errors нет. Финальные desktop/top/close/X-Ray/phone снимки и матовость осмотрены. Интеграцию/статус PR проверять по GitHub; публичный сайт и туннель этим проходом не меняются.

## 16 октября: Audi A7 C7 3.0 TFSI после завершённого этапа S85

S85 factory-reference pass интегрирован PR #13, `main` `430569a`. Затем начат отдельный `codex/audi-ea837` в существующем engine-hammer-pipework. Добавлен ранний компрессорный EA837, не EA839 turbo: 2995 cc, 90° V6, 220 кВт / номинальные 300 PS, 440 Н·м при 2900–4500; мощность 220 кВт при 5250–6500. Полная идентичность CAD/записи звука не заявляется. Источники, калибровки и единицы — `docs/engine-reference-audit.md`, план — `docs/superpowers/plans/2026-10-16-audi-ea837.md`.

Новый engineId `audi-ea837` поддерживают выбор двигателя, новый опыт/ремонт, импорт/автосохранение v1 и повторы; legacy без ID остаётся I4. Optional recorded `superchargerRpm` (rotor RPM), `superchargerAngle` (radians wrap2π), `superchargerBypass` (0 closed / 1 open), defaults 0/0/1. Здоровый постоянный привод 2.5× crank действует при стартере, выключенном зажигании и сбросе. Давление до 0.8 bar следует demand/bypass и реальным повреждениям впуска/ремня. Target `supercharger-belt` применим только Audi; состояние выводится из recorded impacts, отдельного здоровья нет. Механические потери нагнетателя учтены в brake torque. Турбомеханизмы и масляная течь турбины на Audi исключены; I4/S85 численные коэффициенты сохранены в явных параметрах профилей. Стендовая отсечка 7000 и valveLimit 7800 — калибровки, не подтверждённые заводские ECU/failure thresholds. Масло 8.1 л по опубликованной ёмкости including filter; документированное сервисное количество отдельно не установлено.

Отдельный AudiEngineModel: шесть поршней/шатунов, 24 клапана, четыре распредвала, split-pin crank, два винтовых четырёхлопастных ротора, центральный корпус/два охладителя/передний ременной привод/задние цепи. Движение и цвета используют настоящий EngineState. S85Damage параметризован layout с прежними defaults; отдельная шестициллиндровая смазка и поддержка установленных деталей. В UI прежний компактный selector, шесть вкладок A1–B3, реальные RPM/байпас в диагностике, турбинные настройки скрыты. Пятиступенчатая КПП и free sandbox сохранены. Авторские внешние контуры/профиль роторов/камера сгорания не являются заводским CAD.

Отдельный процедурный V6/Roots звук использует реальные шесть цилиндров и compressor RPM/bypass. Старые восемь I4/S85 PCM fixtures, включая rev-sweep, побитно прежние; Chrome 10 Audi + 8 legacy worklet/fallback случаев parity0. Actual game capture START→газ→1→2→3→сброс→пауза: 6.91s/48kHz, peak0.243/RMS0.0644, хвост паузы0, ошибок нет; все967frames имеют шесть цилиндров, rotor=2.5×crank при исправном ремне. Совпадение с реальной записью Audi/человеческое прослушивание не подтверждены. WAV и browser snapshots находятся в ignored artifacts, не Git.

Финальная проверка объединённого кода: npm test 583/583, 61 файл; typecheck, harness 7/7 и production build прошли. Root integration smoke после финального graphics commit проверил DOM выбор/запуск/газ/сброс/сохранение после reload/смену трёх двигателей/390×844 без overflow/page errors. Graphics smoke: pointer-удары по цилиндрам 2/5 и ремню, drive1→.28→repair1, пробоина второго банка/струи/лужа/rewind, установленный тюнинг, повторные смены всех трёх двигателей со стабильными ресурсами. Осмотрены Normal/top/ротора closeup/phone и сравнены с Audi training illustrations. Полные 720° проверки головки/клапанов/поршней, реальные вершины вращающихся роторов/закрытый корпус и трассы впуска прошли. Исправлены неподдерживаемые impact targets oil-filter/radiator, ложная whole-engine emissive-подсветка при selected=-1 и отсутствующий angle fallback. Read-only reviews симуляции и финальной графики не оставили блокеров. Данные/снимки локальны в artifacts/audi-graphics и audi-integration. Состояние PR/main проверять по GitHub; публичная сборка и туннель не менялись.

## 16 октября: продолжение заводской сверки S85, затем Audi EA837

Прямое поручение пользователя: сначала довести S85 по реальным источникам, затем добавить старый компрессорный 3.0 TFSI от A7. Это заменяет историческое ограничение «не нужны новые двигатели». Текущий этап: `codex/visual-s85-reference-fidelity`, база `16cb90d`. Данные и ограничения источников собраны в `docs/engine-reference-audit.md`.

Графические размеры выводятся из bore 92 мм: шаг цилиндров 98 мм (прежние .67 model units были неверны), шатун 140.7 мм (прежние .72 были короткими), ход 75.2 мм, высота днища над пальцем 27.4 мм. Новые координаты применены к кинематике, локальным повреждениям, масляным форсункам и тюнинг-деталям. Отливки банка/головки/поддона имеют фигурные профили и камеры сгорания; геометрия не выдаётся за заводской CAD. Заводское обучение BMW уточняет: крышки ГБЦ из литого алюминия, не магния; впускные клапаны 35 мм, выпускные 30.5 мм, стержни 5 мм. Первичная цепь приводит впускной распредвал; выпускной вращается навстречу через зубчатую пару. Фазы кулачков и клапанов согласованы с этим направлением.

Звук повторно проверен по официальным BMW PA0003655/54/52. В коротком заводском отрывке больше энергии выше 4 кГц, чем в текущем синтезе; RPM/нагрузка/микрофон неизвестны, поэтому такая разница не даёт оснований подгонять EQ или добавлять шипение. В этом этапе код звука не менялся. 51 релевантный тест и 8 actual Chrome worklet/fallback случаев прошли, PCM побитно совпадает. Это не подтверждение субъективной идентичности BMW. Исходные MP3, WAV и спектральные артефакты локальны/ignored.

Проверки S85 закрыты: 547/547 тестов (полный запуск с одним worker), typecheck, harness 7/7 и build. При четырёх workers неизменённый I4 surface-damage тест дважды превышал 5 секунд; отдельно 17/17 и полный последовательный запуск прошли без изменения assertions/timeout. Browser reference smoke на объединённом checkout: desktop/phone, Normal/X-Ray/Fluids, page errors нет; снимки до/после осмотрены. Отдельный graphics smoke проверил оба банка, удары/пробой/масло/повтор/тюнинг. В одинаковом ракурсе 851 draw calls без роста, 572280→603416 triangles (+5.44%), +2 geometry resources, текстуры 38. Review-замечания по шестой коренной опоре, clocking зубьев и открытым зубьям в Normal устранены и перепроверены. Нет новых полей симуляции/сохранений/повторов/аудио. Публичный сайт и туннель не менялись.

Следующий этап — ранний A7 C7 по листу Audi July 2010: 2995 cc, 220 кВт / номинальные 300 PS, 440 Н·м; механический нагнетатель между 90° банками, не более поздний EA839 turbo. SSP 437 используется для архитектуры, не для переноса A6 CAJA мощности/компрессии в A7. Существующая пятиступенчатая стендовая КПП сохраняется. Состояние интеграции проверять по GitHub; это не утверждение абсолютной идентичности звука/CAD S85.

## 15 октября: детализация и акустика S85 после повторного отзыва — проверено

После объединения PR #10 (`0c15034`) пользователь снова указал на мыльную малодетальную модель, пересечения и неубедительный звук BMW V10. Это отдельный проход качества, не подтверждение сходства прежними 533 тестами. Интеграция: `codex/visual-s85-quality`, checkout engine-hammer-pipework, база `0c15034`. Геометрия и звук разработаны независимо в существующих checkout engine-exhaust-scenarios / engine-visual-response и объединены здесь коммитами `c0a64f0` / `b9d3403`.

Исправлены точки присоединения впуска к внутренней стороне головки и выпуска к наружной, скрытая впуском маслозаливная горловина, трасса нижнего шланга, кольца гофры вне кривой патрубка и силовой кабель через поддон. Уточнение: зазор runners к cam cover сам по себе проходил проверку; дефект впуска относился к точке порта, не объявлять все runners доказанно пересекавшими крышку. Новые трассы пяти первичных выпускных труб не пересекаются до сварного корпуса слияния; противоположный банк проходит под КПП выше стенда. Проверки зазоров используют выборки кривых и реальные треугольники корпусов, не полноценный CAD-анализ всего двигателя.

Добавлены объединённые по материалу фланцы, прокладки, малый крепёж, заглушки/рёбра отливки, опоры/валы привода насоса и генератора, фиксаторы впуска, колодки/гофры проводки и штуцеры. Кромки коллекторов отделены нормалями от купола; боковая UV-развёртка исправлена (прежняя нулевая площадь UV-треугольников давала полосы). Крышки ГБЦ имеют матовое покрытие, не глянцевую автомобильную краску. Усилена мелкая фактура пластика без новых текстур/зависимостей; более выраженный key/fill при прежнем числе источников. До/после в ignored artifacts/s85-detail и s85-quality. В одинаковом ракурсе модель: 591735→644151 треугольников (+8.9%), +32 draw calls, число shadow casters/текстур прежнее. Это прирост детализации, не обещание одинакового FPS на любом устройстве.

Заводские аудио BMW M5 от 03.12.2004: https://www.press.bmwgroup.com/global/audio/topic/4274/m5?forceSitePreference=DESKTOP — PA0003655 холостой ход (запись содержит перегазовки, не стационарная калибровка), PA0003654 проезд, PA0003653/52 запуск. Это референсы, не включённые в игровые assets. В S85 убраны фиксированные металлические моды 480/1450/2800 Hz, запускавшиеся заново при каждой вспышке, и случайная смена тембра каждого импульса. Теперь согласованные фронты давления и впуска, дробное планирование/интерполяция и согласованные отражения банков; реальные 90°/54°, нагрузка/сброс/повреждения сохранены. I4 PCM побитно прежний. Новых полей типов, AudioFrame, сохранений/повторов или зависимостей нет. WAV сравниваются при одинаковых RPM/нагрузке и нормированной громкости в ignored artifacts/s85-acoustic-detail checkout engine-visual-response. Синтез остаётся процедурным; численные метрики/согласованность циклов и worklet parity не доказывают субъективное сходство BMW.

Общая проверка: 541 тест / 57 файлов, typecheck, harness 7/7 и production build прошли. После финальной правки матовости крышки отдельно повторены 24 релевантные проверки, typecheck/build и browser detail screenshots. s85-detail-smoke + s85-graphics-smoke: desktop/phone, реальные удары по обоим банкам, установленный тюнинг, пар/прострелы, пробой корпуса/масло/лужа, повторная смена двигателей со стабильными ресурсами, page errors нет. Ресурсы после прогрева: I4 436 геометрий / 37 текстур, S85 321 / 38. Аудио: 8 actual Chrome worklet/fallback случаев bit-exact; реальная игра запуск/разгон/1→2/2→3/сброс/пауза дала peak 0.256, RMS 0.052, хвост паузы 0, processor errors нет (ignored artifacts/audio-response/after-driving.wav). Независимый read-only review аудио/геометрии/материалов не нашёл блокеров. Состояние PR/слияния проверять по GitHub; публичная сборка и туннель этим проходом не заменялись.

## 15 октября: исправление сходства S85 с M5 E60 — проверено

Пользователь отверг результат PR #10: внешний вид, тембр и характеристики не похожи на E60. Не считать прежние 525 тестов доказательством узнаваемости. Продолжение в том же PR/ветке codex/s85-exhaust. Пересмотрены реальные заводские фото BMW P0015115 (вид спереди) и BMW M engines S85 (подкапотный 3/4): главный силуэт задают широкие парные фигурные тёмные впускные корпуса, а не узкие овальные ресиверы с крупными боковыми табличками. Снимки источников находятся в ignored artifacts/s85-reference, чужие фото не включаются в assets.

Исправлено: масло 10W-60 в factory engineSetup (OilGrade расширен, старые значения и сохранённые настройки не заменяются), 450 Н·м при 3500 вместо 460 по пресс-киту BMW UK 16.05.2005. Коэффициенты вязкости 10W-60 в catalog — игровые безразмерные cold/hot 0.65/1.7, не измеренные cSt. Шкала S85 больше не отмечает красную зону на пике мощности 7750: штатный предел 8250. В диагностике добавлены настоящие момент вала и мощность в л.с. (из state.power kW /0.73549875); момент входа коробки не выдаётся за момент двигателя. UI уточняет, что это стендовая 5-МКПП, не SMG III автомобиля E60. Реальный browser в явно прогретом full-load fixture при 7750 показал 507 л.с./460 Н·м и 10W-60. В sweep при 6100 получено 520 Н·м, при 3500 — 450. Точки между опубликованными опорами остаются аппроксимацией.

Графика: широкие фигурные парные корпуса впуска с небольшими верхними M/V10 эмблемами, низкие контурные крышки с катушками, профилированная передняя крышка ГРМ/VANOS, разные шкивы, передний масляный фильтр и более компактные нержавеющие коллекторы. Ход/диаметр поршня 75.2/92; радиус кривошипа 0.228869565 при игровом диаметре 0.56. Согласованы шейки, поршни, шатуны и источник течи фильтра. Реальные screenshots до/после: ignored artifacts/s85-reference; проверены front/top/three-quarter и phone. Модель процедурная, не заводской CAD.

Аудио S85 теперь имеет отдельные короткие zero-mean импульсы давления/впуска и два акустических тракта банков с задержками и отражением. Меньше басового шума и насыщения верхнего диапазона; интервалы 90°/54° сохранены. I4 PCM побитно прежний. Восемь браузерных сценариев minified AudioWorklet/fallback дали delta 0; сравнения WAV при одинаковых входах сохранены в ignored artifacts/audio-s85-reference рабочего checkout engine-visual-response. Это процедурный синтез; субъективное совпадение с реальной записью E60 не подтверждено. Новых полей аудиоконтракта и формата сохранения нет.

Общая финальная проверка интегрированного дерева: 533 теста / 56 файлов, typecheck, harness 7/7, production build прошли. Browser s85-reference-smoke и s85-session-smoke прошли без page errors; запуск, выбор/сохранение двигателя, 10 поршней/40 клапанов, установка деталей, desktop и 390/320 px portrait + 844 px landscape. Независимый read-only review не нашёл блокирующих дефектов. Ветка codex/s85-exhaust обновляет PR #10; статус слияния см. в GitHub.

Источники: https://www.press.bmwgroup.com/united-kingdom/article/detail/T0013049EN_GB/the-new-bmw-m5?language=en_GB ; сервисный бюллетень BMW SI B11 01 15 о 10W-60 для S85 https://static.nhtsa.gov/odi/tsbs/2015/MC-10147859-9999.pdf ; фото https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m-engines.html и BMW P0015115.

## 15 октября: активная работа — S85, выпуск, звук и детали

Новое прямое поручение пользователя расширяет прежние ограничения: добавить BMW S85 V10, компактный выбор двигателя, видимые отдельные тюнинг-детали, устранить прозрачный низ выпуска, улучшить газы/прострелы и звук, включая изменение тембра после ударов. Историческое «не нужны новые двигатели» ниже больше не относится к этой задаче. Реализация и финальные проверки завершены в ветке `codex/s85-exhaust`; публикация внешнего сайта не выполнялась.

Ветка интеграции `codex/s85-exhaust`, существующий checkout `C:/Users/super/Projects/engine-lab-worktrees/engine-hammer-pipework`, база `c322a61`. План и список требований: `docs/superpowers/plans/2026-10-15-s85-exhaust.md`. Временный dev-сервер этой ветки — localhost:5174; основной localhost:5173 и туннель не заменены.

Уже реализованы профили/симуляция/сохранения и UI: optional `Setup.engineId` и `EngineState.engineId` (`i4-turbo` / `bmw-s85`, default legacy I4), optional `EngineState.parts` — снимок установленных деталей для повтора. Экспорт `engineSpecs`, `getEngineSpec`, `engineSetup` из `data/engines.ts`. S85: десять цилиндров, NA, 90° банки, 90°/54° вспышки, заводские опорные точки 520 Н·м / 6100 и 373 кВт / 7750, отсечка 8250, масло 9.3 л. Это калиброванная игровая модель, не полный расчёт S85. Инерция сцепления согласована с инерцией нового мотора на всех пяти передачах. SaveData v1 сохранён, S85 принимает до 12 л, I4 прежние 8. Смена архитектуры требует нового Engine; configure не может молча заменить мотор и стереть повреждения.

В верхней полосе маленький selector. Смена создаёт новый опыт, очищает газ/стартер/повтор, сохраняет выбор; готовые опыты сохраняют выбранный двигатель, на NA исключён наддув. Установка деталей через configure не чинит повреждения и заблокирована в повторе. Старые stage-карточки заменены выбором деталей; добавлены billet-rods, coated-pistons, high-flow-pump, triple-core-radiator, hybrid-turbo, titanium-springs. UI показывает десять диагностических цилиндров и скрывает турбо-настройки на NA. Полная проверка: 525 тестов / 53 файла, typecheck, harness 7/7, production build — успешно. В первом полном прогоне был выход за прежний бюджет теней: отключены тени декоративных комплектов, тест не ослаблен. Проверка камеры выявила возврат к старому ракурсу после resize во время движения; масштабируется и pending target, две регрессии прошли.

Графика: отдельный S85EngineModel, 10 поршней/шатунов, 40 клапанов, четыре распредвала с кулачками, общий пятиколенный вал и фазы 90°/54°, два ряда дросселей/впуска/выпуска. Автосмена модели по снимку engineId. Повреждения обоих рядов, сохранение нескольких отказов, настоящая сквозная пробоина корпуса при выбросе шатуна и восстановление при rewind. Естественная пробоина показывается одна на банк; удары остаются местными Worker-деформациями. Установленные детали меняют геометрию без пересоздания на каждом кадре. У выпуска настоящие внутренние стенки и торцевые кромки, ray-тесты наружной стенки/внутренней стенки/winding, улучшенные дым и короткое пламя от настоящего afterfire.

S85OilSystem сохраняет 10 остаточных плёнок, струи охлаждения поршней, внешний выброс и лужу по записанным oilSpilled/oilSpray/oilLeakTime. Пробой второй банки даёт источник и посадку с соответствующей стороны. Пустой запас останавливает струю, лужа остаётся; перемотка восстанавливает вид. Никакого дополнительного визуального здоровья.

Аудио: порядок S85 1–6–5–10–2–7–3–8–4–9, интервалы 90°/54°, атмосферный впуск, постоянные изменения акустики от вмятины/пробоины. Optional AudioFrame.engineId и доли exhaustLeak/exhaustRestriction 0…1, defaults legacy I4/0/0. Удары передают металлический transient отдельно от газового глушения; прострелы — конечные волны от настоящего события, выдуманные limiter pops убраны. PCM в восьми браузерных сценариях minified AudioWorklet и резервного синтезатора совпадает побитово; peak <=0.860. Реальные запуск/газ/1→2/2→3/сброс/пауза: peak0.301, хвост тишина, processor errors нет. Тембр процедурный; субъективное качество оценивает пользователь.

Финальные scripts/s85-session-smoke.mjs и scripts/s85-graphics-smoke.mjs прошли на объединённой версии: реальный запуск через кнопку, reload/сохранение, смена моторов, десять диагностических цилиндров, видимые комплектующие, реальные pointer-удары в цилиндры 2 и 9 с Worker, steam от wetGasket и вспышка liftPops, пробой корпуса/масло, 1440×900 и мобильные окна 390×844, 320×667, 844×390. Browser errors отсутствуют. Снимки до/после в ignored artifacts/s85-exhaust и artifacts/s85-graphics. После прогрева и повторных смен ресурсы стабильны: I4 436 геометрий /37 текстур, S85 256/38. Разные этапы снимков могут показывать другие цифры из-за ленивой загрузки/частиц. Повторный обзор кода: существенных незакрытых замечаний нет.

## 15 октября: единая ответственность и интеграция готовой работы

Пользователь прямо отменил разделение ролей: отдельного агента внутренней разработки больше нет, текущий агент отвечает и за логику, и за графику, и за интеграцию. Поручено объединить всю готовую работу PR №3–9 с `main`. Последний кодовый коммит цепочки — `c0f1e30`; все остальные актуальные ветки входят в его историю. Проверенный код: 485 тестов, typecheck, harness 7/7, build и desktop/mobile browser-проверка. Публичный сайт этим поручением отдельно обновлять не просили.

Единственная посторонняя незалитая ветка `codex/logic-6d0e0dc5` относится к закрытому PR №1: автономный ранний `src/core/impact.ts`, его контракт и тесты не были подключены к игре. Он заменён действующими Strike/Impact, simulation/impacts и graphics/impact-profile; возвращать параллельный API с другими единицами толщины и лимитом 150 J не нужно.

## Рабочие копии перенесены с рабочего стола

По просьбе пользователя семь checkout engine-* находятся в C:/Users/super/Projects/engine-lab-worktrees/. Перенос выполнен через git worktree move; ветки, локальные артефакты и незакоммиченные изменения сохранены. Основной репозиторий остаётся в C:/Users/super/OneDrive/Desktop/cardurability. Новые рабочие копии не создавать на рабочем столе.

## 15 октября: молоток по навесным деталям, соединённые трубы и плотный выхлоп

Checkout `C:/Users/super/Projects/engine-lab-worktrees/engine-hammer-pipework`, ветка `codex/visual-hammer-pipework`, база `3677260136d9eb5164ef8489e6da6031fcea2746` (PR #8). Прямое поручение: стартер/радиатор/остальные детали должны повреждаться молотком с заметным откликом; исправить удар боком, пересечения труб, неподключённую турбину, слабый дым и вспышки, убрать щиток над коллектором, улучшить графику и видимость вращения вентилятора.

Добавлены цели `ImpactTarget`: `starter`, `battery`, `intake`, `exhaust`. Геометрия контакта, трещины и последствия используют прежние записанные Impact, без второго здоровья. Смятый стартер теряет пусковой момент; разрыв аккумулятора отключает питание без механического клина; пробитый впуск теряет наддув; вмятины выпуска ограничивают полезный момент. Для них есть русские предупреждения. Это калиброванные игровые последствия, не расчёт электромотора/гидродинамики методом конечных элементов. Радиатор, вентилятор, генератор, КПП и внутренности сохраняют ранее реализованные последствия. Декоративная табличка/прижим аккумулятора не являются его корпусом.

Головка молотка направлена осью X к нормали поверхности; ударный торец встречает точку контакта, при выключении инструмента молоток скрывается сразу. Пыль и до 48 мелких обломков в одном InstancedMesh восстанавливаются из времени/места/материала записанного удара, включая повтор; для пыли выделены 12 общих sprite. Расчёт деформаций остаётся в Worker.

От фильтра воздух идёт к настоящему осевому патрубку компрессора; уменьшены чрезмерные передние кольца/колесо. От горячей улитки выпуск идёт через полый конический переходник в downpipe. Переложены обе крупные линии интеркулера снаружи блока и навесных деталей, увеличено число радиальных сегментов трубы 12→24; горячие соединения получили металлические муфты вместо резиновых. Удалены Folded exhaust heat shield, его отбортовки и стойки. Таблички крышки больше не пересекаются с выпуклой поверхностью, добавлена местная SVG-маркировка. Общий ракурс ниже и сохраняет использование высоты широкого окна при прежних пределах кадрирования.

Дым использует неоднородную затенённую текстуру плотности, более густое начало струи и расширяющиеся клубы; состав/расход берутся из `EngineState.exhaust`. Исправный горячий мотор не получает выдуманного дыма. Вместо геометрического конуса вспышка состоит из пересекающихся мягких shader-поверхностей с короткой записанной длительностью; прозрачное пламя не является окклюдером AO. Новый необязательный `ExhaustState.outletFraction` — доля 0…1, доходящая до среза; default/legacy 1. Simulation объединяет повторные удары в одну пробоину и распределяет выход между срезом и трещинами. Графика использует тот же список источников и дробь; максимум три видимых места утечки по 8 sprite, плюс 24 sprite основной струи. Больше трёх пробоин продолжают учитываться в симуляции, визуально показаны три последних. Полная химия/акустика/распределение давления в выпуске не моделируются.

Вентилятор на горячем моторе вращается по настоящему `fanAngle`: browser-снимки с интервалом 7 simulation steps показывают 1.536→3.165 рад и изменившееся положение лопастей. Контрастная метка на одной лопасти помогает видеть движение одинакового семилопастного ротора. Настройка подписана как автоматический режим; существующее включение выше 98°C и пассивная теплоотдача радиатора сохранены. Не объявлять холодный остановленный вентилятор неисправным только по фотографии при 93.8°C.

Студийные отражения: локальная 1K HDRI [Studio Small 09, Sergej Majboroda / Poly Haven](https://polyhaven.com/a/studio_small_09), 1.62 MB, CC0; лицензия/источник в public/assets/lighting/CREDITS.md. Загрузка не обращается к внешнему сайту, есть прежняя процедурная среда на случай ошибки. Основная сцена и монитор повреждения получают одну среду, ресурсы освобождаются при замене/закрытии. Новых зависимостей, Setup-полей и UI-обработчиков нет; SaveData v1 прежний, старые снимки без новых целей/доли сохраняют прежнее поведение.

Проверки: полный `npm test -- --no-file-parallelism` — 485 тестов / 48 файлов; typecheck, harness 7/7 и build прошли. Дополнительные тесты — accessory-hammer и pipe-clearance: пуск/ремонт стартера, питание АКБ, потеря наддува, разделение выхлопа и повтор, ударный торец, зазоры пяти основных трасс к реальным треугольникам корпусов и высота табличек. Старая проверка заполнения широкого кадра сначала обнаружила регрессию, исправлена камера, assertions сохранены.

`scripts/hammer-pipework-smoke.mjs`: реальные pointer-клики по восьми семействам деталей с применённой Worker-деформацией, снимки до/после труб/впуска/крышки/дыма/вращающегося вентилятора; состав и прострелы проверяются через настоящую simulation в явно прогретых fixtures. Независимый финальный прострел — сценарий liftPops с прогревом и отпусканием газа; позднее зажигание само по себе не гарантирует вспышку при любом рабочем режиме. При пробитом выпуске подтверждена доля на срезе 0.726 и видимые частицы у трещины. Browser errors отсутствуют; desktop 1440×900 и phone 390×844, локальные артефакты в artifacts/hammer-pipework/ не включены в Git. В main интегрирует основной агент через PR.

## 14 октября: открытый выпуск, сценарии дыма и прострелы; местные лужи

База `8cb0ac2`, отдельный checkout `engine-exhaust-scenarios`, ветка `codex/visual-exhaust-scenarios`. Поручение пользователя: видимая выхлопная труба, разные симптомы/дым, игра с зажиганием и прострелы; затем проверить неподвижный вентилятор и исправить капли/лужу под пробоиной.

Прежний выпуск уже шёл через глушитель, но заканчивался напольной вытяжкой. Теперь последний участок ведёт к полому открытому патрубку с `Exhaust gas outlet`; оба конца соединений сохранены и проверяются прежним assembly-тестом. Ракурс `Exhaust` и кнопка «Осмотреть выхлоп» в диагностике позволяют приблизить выход. Старый универсальный дым от центра ГБЦ/турбины удалён; поток выходит из среза трубы. Нормальный выхлоп горячего исправного мотора почти невидим, холодный пар исчезает по прогреву, антифриз даёт белый пар, масло — сизый, очень богатая смесь — тёмную сажу. Бюджет фиксирован: 24 sprite + две короткие shader-вспышки, без динамического выделения частиц на кадр.

`src/simulation/exhaust.ts` — единственный источник состава и дискретных прострелов. Профиль использует реальное горение, RPM, смесь, положение дросселя/fuelCut, компрессию, температуры и запасы жидкостей. Масло/антифриз расходуются из существующих oilLevel/coolantLevel; сгоревшее масло не попадает в oilSpilled, антифриз в цилиндрах не увеличивает внешний coolantSpilled. Пустой запас прекращает соответствующий дым. Прострел требует остаточного топлива, горячего выпуска и смены реального 720° цикла; seed делает события воспроизводимыми. Штатный сброс прекращает впрыск и не создаёт случайный салют. Изменение угла зажигания влияет на полезный момент, тепло выпуска и детонацию. Это упрощённый угол лабораторной настройки, не полноценная карта ЭБУ и не моделирование химии/катализатора.

Общие контракты предварительно обозначены пользователю: необязательные Setup `ignitionTiming` (−10…40° до ВМТ, default 12), `overrunFuel` (default false), `gasketCondition`, `pistonCondition` (0…1, default 1), `turboOilLeak` (0…1, default 0). Validation JSON v1 проверяет диапазоны/boolean; старые файлы получают defaults. Необязательный `EngineState.exhaust` содержит flow/fuel/steam/oil/soot/condensation (нормализованные), oilBurned (л), coolantBurned (% исходного резервуара), afterfireSequence (счётчик), afterfireTime (секунды симуляции), afterfireStrength (0…1). History хранит их обычным structuredClone. AudioFrame.afterfire? — однокадровая сила события; timeline подавляет повтор/rewind/паузы, и Worklet использует тот же event. В production нет нового debug API.

В «Готовых опытах» добавлена свёрнутая подгруппа «Выхлоп и зажигание» с восемью сценариями: coldVapor, richSmoke, wetGasket, oilTurbo, wornPistons, lateIgnition, hotMisfire, liftPops. Всего теперь 35 опытов. Ручные параметры находятся в подгруппе «Зажигание и выхлоп»; диагностическая строка показывает состав и расход. Остальная панель остаётся свёрнутой, действия используют прежние обработчики; добавлено лишь закрытие drawer для нового ракурса.

Вентилятор действительно вращался по fanAngle; воспроизведение на горячем моторе подтвердило смену угла 1.536 → 4.359 рад за 0.1 s при fanRotorSpeed 0.825. Холодный мотор не включает его до 98°C; тепло отводится и естественной конвекцией. Принудительная составляющая теплоотдачи теперь следует actual fanRotorSpeed (инерция запуска/выбега), а не только команде fanSpeed. Диагностика показывает «остановлен/вращается», процент и объяснение автоматического включения; ракурс `Cooling` делает лопасти видимыми.

`ImpactLeaks` раньше рисовал капли от отверстия, а OilSystem ставил общую лужу в [0,0.266,0]. Теперь падение и отдельная лужа каждого канала используют один источник и баллистическую траекторию, включая приземление на стенд или пол. Капли меньше и вытягиваются по мере падения; пробой поддона стекает без струи от давления насоса. Геометрия лужи зависит от реального spilled-запаса; общая центральная/КПП лужа скрывается при местном следе. Два канала одной пробоины сохраняются независимо, исчезает поток опустевшего резервуара, а уже пролитая жидкость остаётся. Необязательный coolantSpilled записывает внешний расход охлаждения в процентах. При ремонте геометрия/материалы луж очищаются, rewind воспроизводит состояние. Полные каналы каждого литейного ребра не моделируются: старый block-контакт допускает оба канала, произвольное отверстие в реальном моторе само по себе не гарантирует ни масло, ни антифриз. Гидродинамика и числовая скорость течи по-прежнему калиброванные игровые.

Новые проверки: `tests/exhaust.test.ts`, `tests/leak-landing.test.ts`; существующие макеты GPU-сцены получили sink plume, прежние assertions не удалены. Камера теперь считает world AABB, чтобы новый выступающий патрубок укладывался в прежний запас 0.95 на всех проверяемых пропорциях. `scripts/exhaust-smoke.mjs` — восемь состояний до/после, меню и mobile, реальный AudioWorklet/прострел/PCM; `scripts/cooling-leaks-smoke.mjs` — пробитый поддон, местная лужа, реальное горячее вращение и диагностика. Артефакты локальны в `artifacts/exhaust/` и `artifacts/cooling-leaks/`, в Git не входят. Подтверждены 477 тестов / 46 файлов (один worker), typecheck, harness 7/7 и build. Обе browser-проверки до/после завершены без ошибок; реальный AudioWorklet дал конечный PCM peak 0.166 и одно событие прострела. Screenshots проверены на desktop и 390px mobile.

Источники: [Fel-Pro о проникновении антифриза через прокладку](https://www.felpro.com/gaskets-101/can-you-drive-your-vehicle-with-a-blown-head-gasket.html), [Motorservice о сизом выхлопе/масле турбины](https://www.ms-motorservice.com/int/en/technipedia/oil-consumption-caused-by-unfavourable-operating-conditions-for-turbocharger-381), [NGK о богатой смеси и пропусках](https://ngksparkplugs.com/en/resources/spark-plug-basics), [Holley о позднем зажигании и неисправностях смеси](https://documents.holley.com/097a50376f5c78eadec8b7ff82c3a8d9bf46536f.pdf), [HELLA о включении вентилятора и теплоотдаче радиатора](https://www.hella.com/techworld/en/car-parts/thermal-management/radiator-fans/). Не переносить предупреждения/параметры карбюраторных малых двигателей на этот I4: штатное выключение зажигания не продолжает впрыск, возможен только остаточный заряд уже горячего выпуска.

## 14 октября: аудит функциональных поломок и генератор

База `33206c7`, отдельный checkout `engine-fault-audit`, ветка `codex/logic-fault-audit`. Пользователь попросил проверить последствия всех поломок после наблюдения, что повреждённый генератор не меняет работу АКБ. Найдено: корпус/обмотки/шкив генератора передавали `other`, поэтому их деформация не уменьшала зарядку. Новая цель `alternator` использует записанные Impact.depth/crack для снижения отдачи; отдельной модели здоровья нет. Лёгкие удары не выключают генератор, последствия сохраняются до полного ремонта.

Необязательные поля EngineState `batteryCurrent`, `alternatorCurrent`, `electricalLoad` — амперы, плюс у АКБ означает зарядку. Электрические потребители, ограничение отдачи генератора, зарядка и просадка под нагрузкой связаны одним балансом; АКБ 55Ah не разряжается искусственно быстро. Прежний флаг исправного генератора больше не обеспечивает горение при физически повреждённом узле и пустой батарее. Панель показывает реальный заряд до 0.1% и ток; малые приборы помещаются на 320px. Setup/SaveData и UI-действия прежние; History записывает поля, legacy-снимки без них не показывают выдуманный ток.

Аудит всех 27 готовых опытов и шести основных отказов — `npx tsx scripts/fault-audit.mjs`; подробные выводы, ограничения и источники — [FAULT_AUDIT.md](FAULT_AUDIT.md). 11 новых регрессий плюс существующие проверки: **462 теста / 44 файла**, typecheck, harness 7/7 и build прошли. Полный прогон выполнен на одном worker из-за прежнего 5-секундного surface timeout при одновременной browser-нагрузке; требования тестов не менялись. Browser `scripts/electrical-fault-smoke.mjs` воспроизвёл старые два удара с 14.2V/зарядом до 100%; после исправления — 12.45V, разряд и предупреждение. Проверены ПК/телефон, реальные клики, ремонт и UI-выключатель. Артефакты игнорируются в `artifacts/fault-audit/`. Изменения опубликованы в своей ветке через PR, основная ветка/production не заменены.

## 14 октября: простые «Условия теста»

Прямое поручение пользователя: убрать стену кнопок и сделать условия понятными, с раскрывающимися подразделами. База `e2e2890`, отдельный checkout `engine-conditions-ui`, ветка `codex/visual-simple-conditions`.

При первом открытии видны четыре свёрнутых раздела: готовые опыты, среда и жидкости, двигатель и детали, неисправности. Опыты разделены на пять тем; замена деталей, неисправности питания/двигателя и КПП раскрываются отдельно. Native `details name` оставляет открытой одну тему каждого уровня, поддерживает клавиатуру и касание без новых обработчиков. Все 27 опытов сохранены, как и id/data-setting/data-part, пределы и шаги полей. На узком телефоне настройки идут в одну колонку. Изменены только разметка `src/ui/layout.ts`, `cockpit-layout.ts` и оформление `src/compact-cockpit.css`; контракты, симуляция, сохранения и UI-действия не менялись.

Подтверждены 451 тест / 43 файла, typecheck, harness 7/7 и build. В реально запущенной игре проверены ручные изменения температуры, наддува и масла КПП в фактическом Setup; применение сломанного/исправного пресета, наличие каждого опыта ровно один раз, уникальность полей, раскрытие клавиатурой, сворачивание соседней темы и отсутствие горизонтального скролла на 320×667. Ошибок браузера нет. Парные desktop/phone снимки и локальная проверка находятся в игнорируемом `artifacts/conditions/` и `artifacts/conditions-check.mjs`. Существующие dashboard/damage-audio smoke получили клики раскрытия для новой разметки; их полный повторный прогон не выполнялся в этой задаче.

## 14 октября: ситуационные варианты разрушения

База `55929f2`, отдельный checkout `engine-failure-variants`, ветка `codex/visual-failure-variants`. Прямое поручение пользователя: разнообразить реальные повреждения по обстоятельствам отказа, включая направление изгиба клапанов, и добавить механизмы поломок. Предварительно обозначен общий контракт: необязательный `Failure.damage` с записанными `mechanism`, `seed`, локальным `azimuth` (радианы), `severity` (0.5–1.5), `valve` (локальный слот 0–3, значим для клапанов), `breach` (пробой картера). `Strike.valve?` передаёт реально задетый слот от родительского клапана. Старые события без профиля сохраняют прежнюю геометрию и правила блокировки. SaveData и UI-обработчики не менялись; History сохраняет профиль через существующий structuredClone.

Добавлено 14 механизмов внутри прежних шести семейств: изгиб/прогар/отрыв тарелки клапана; скол днища/трещина межкольцевой перемычки/тепловой задир поршня; разрыв/изгиб шатуна; смятие/усталостное выкрашивание вкладыша; прорыв огневого кольца/тепловое коробление прокладки; повреждение кромок лопаток/контакт ротора турбины с корпусом. Режим выбирается по существующим RPM, температуре, смазке, детонации и контакту. Геометрия зависит от сохранённой фазы, направления и энергии удара, выбранной детали и детерминированной материальной вариации. Ни Math.random на кадр, ни отдельной визуальной модели здоровья нет. Одинаковый seed и одинаковые условия дают одинаковый результат, включая перемотку.

Тепловой прогар клапана теперь накапливается при горячем выпуске и бедной смеси. Межкольцевая трещина снижает компрессию и увеличивает существующий blow-by, но сама по себе не заклинивает вал. Тепловой задир заклинивает; оторванная тарелка повреждает поршень и блокирует механизм. Прогоревший клапан может затем получить более тяжёлый отказ; захваченный профиль не заменяется просто от остывания. Отдельные удары по двум клапанам одного цилиндра сохраняются раздельно. Пробой и выброс масла связаны с `breach`; debug/service `forceFailure('rod')` по прежнему контракту гарантирует полный выброс шатуна, поэтому сохранены старые oil-inventory регрессии. Естественный изгиб шатуна не создаёт обязательного отверстия в блоке. Осколки новых поршней/клапанов/лопаток ограничены своей камерой/корпусом, не продолжают вращаться вместе с валом; красное мигание нового повреждённого металла убрано.

В отчётах и диагностике показывается конкретный механизм, а не только название семейства. Панель отчёта смещена ниже инструментов, чтобы её можно было свернуть на ПК/телефоне.

Проверены **451 тест / 43 файла**, typecheck, семь сценариев harness и build. `tests/failure-variants.test.ts` содержит 42 проверки контекстов, естественных thermal/detonation отказов, вторичной катастрофы, нескольких клапанов, конечной геометрии всех 14 механизмов, повторов, ремонта и legacy-событий. `scripts/failure-variants-smoke.mjs` проверяет восемь browser-сценариев до/после и phone 390×844; ошибок нет. Старые клапанные случаи имели одинаковую геометрию во всех условиях; новая пара повредила слоты 3 и 0 с разными формами. Артефакты локальны в `artifacts/failure-variants/`, в Git не входят.

Механизмы сверены с [MAHLE о столкновении клапана и поршня](https://workshop-heroes.mahle.com/en/article/sheared-off-valves), [Motorservice о межкольцевых трещинах](https://www.ms-motorservice.com/trbfep/en/technipedia/damage-due-to-abnormal-combustion-1-3-1010), [Motorservice о тепловых задирах](https://www.ms-motorservice.com/int/en/technipedia/damage-from-overheating-973) и [Garrett о повреждениях турбины](https://www.garrettmotion.com/knowledge-center-category/turbo-replacement/why-do-turbochargers-fail/). Это параметрическая механическая/геометрическая модель: пороги и скорость развития повреждений игровые, а не OEM-калибровка; нет FEM или отдельного решателя столкновений осколков. Не обещать абсолютно точную реальную форму каждой трещины. Изменения идут через PR поверх предыдущих задач, main и прежняя production-сборка не заменяются.

## 14 октября: связь оборотов с колёсами и диагностика сцепления

По прямому запросу пользователя проверена жалоба на заводской мотор: около 7000 RPM на пятой при продолжающемся разгоне. База `0215734` (PR #3), ветка `codex/logic-gear-coupling`, отдельный checkout `engine-gear-coupling`.

На исправном замкнутом приводе заводской версии рассогласование не воспроизвелось: все пять передач сохраняют связь RPM/скорости до рабочего предела. Пятая с главной парой 4.1 и колесом 0.31 m даёт 28.76768 RPM на км/ч; при 7000 RPM это 243.3 км/ч. При 6800 RPM модель почти достигает равновесия тяги и сопротивления: за 15 s скорость менялась лишь на 0.26 км/ч, RPM — на 8. На реальном browser-переключении 4→5 RPM падает до 4909, затем вместе со скоростью растёт до 5341 (171→186 км/ч).

Подтверждён дефект диагностики: CLUTCH SLIP смотрел только на Setup.clutchHealth<0.7. Исправное, но недостаточное по моменту сцепление могло реально буксовать без предупреждения, а изношенное, но удерживающее вал — получать ложное предупреждение. Новый `simulation/drive-coupling.ts` вычисляет нейтраль/переключение/размыкание/соединение/замыкание/пробуксовку из существующих RPM, скорости, выбранной передачи, главной пары, состояния КПП и положения сцепления. Отношение оборотов используется также stepDrivetrain; численная динамика штатного привода сохранена, искусственного ограничения скорости или свободного роста скорости при фиксированном RPM не добавлено.

Интерфейс показывает реальное состояние под рычагом, включая телефон; tooltip содержит обороты от колёс и разницу на сцеплении. UI-обработчики, типы, сохранения и контракт EngineState не менялись. Пробуксовка в тестовом сценарии с недостаточным сцеплением при ~6974 RPM / 100 км/ч теперь отмечается; нормальное соединение при переключении отделено от неисправности.

Проверены 409 тестов / 42 файла, typecheck, семь harness-сценариев и build. `tests/drive-coupling.test.ts` проверяет заводскую кинематику на всех пяти передачах, недостаточную ёмкость сцепления, отсутствие ложной пробуксовки у изношенного замкнутого сцепления и состояния переключения. `scripts/gear-coupling-smoke.mjs` проверяет browser 4→5, разгон и сообщения до/после; desktop/mobile screenshots локальны в `artifacts/gear-coupling/`, browser errors нет. При новых жалобах на существенный непрерывный разгон с неизменным RPM на исправном сцеплении всё ещё нужно воспроизведение конкретного сохранения/условий; не объявлять такой сценарий исправленным без подтверждения.

## 14 октября: звук на сбросе, отклик молотка и читаемость

Ветка `codex/visual-response-polish`, отдельный checkout `engine-visual-response`, база `dd31336`. По прямому запросу заказчика исправлены аудио и визуальный отклик; физика, сохранения, поля EngineState и UI-обработчики не менялись. Внешних изменений контрактов нет.

- При RUNNING с отключённым топливом синтезатор сохраняет более слышимые импульсы компрессии и шум вращения, привязанные к настоящим RPM/компрессии. В PCM-сценарии 4500 RPM громкость сброса относительно газа выросла с 0.203 до 0.535 RMS. Отключение топлива и остановка/клин сохранены. Ударные голоса получили более короткое затухание и постоянные частоты вместо свиста с падающей частотой. Субъективную реалистичность нового тембра должен оценить пользователь.
- Геометрия ударов рассчитывается в module Worker. Основной поток удерживает прежнюю поверхность до готовности новой; устаревшие ответы после ремонта/нового состояния отбрасываются. Не более одного расчёта на mesh одновременно; нет очереди пересчётов на каждый кадр анимированного отказа. При недоступном Worker остаётся синхронный резервный путь. Три browser-удара по поддону: раньше 111–283 ms, после 1–3 ms основного потока. Полученные 18210/19221/19965 вершин совпадают, вычисление в фоне может занять несколько кадров.
- Более яркие fill/hemisphere/exposure, мягче AO; детали двигателя и мастерская читаются лучше. Зелёные верхние уплотнения форсунок теперь прикреплены к подвижной сборке вместе с форсунками, а не остаются на стенде при вибрации.
- Видимые подписи Осмотр/Молоток/Тюнинг, понятнее действия Условия опыта/Диагностика/Восстановить, контрастные кнопки и фокус. На 390×844 виды и инструменты размещены отдельными рядами, без наложения. Обработчики и id сохранены.

`scripts/response-audit.mjs` снимает desktop/mobile до/после, проверяет фактический RUNNING на сбросе, применённые деформации и browser errors. Артефакты `artifacts/response-polish/` локальные, не входят в Git. Проверки очереди Worker/отмены повреждения — `tests/impact-worker.test.ts`; регрессия слышимого сброса — `tests/audio-response.test.ts`.

Подтверждены 401 тест / 41 файл, typecheck, семь сценариев harness и production build. Browser AudioWorklet прошёл реальный запуск, разгон, 1→2, 2→3, сброс и паузу с записью PCM: peak 0.301, processor errors нет, хвост паузы — тишина. Субъективное прослушивание пользователем ещё нужно.

Изменения предложены через PR; `main` и прежняя публичная production-сборка не заменены. Локальный preview можно запустить из указанного checkout.

Актуализировано 14 октября 2026 года. Это контекст для продолжения существующего проекта, а не новая спецификация на реализацию. Репозиторий: https://github.com/Roland525/engine-failure-lab, **private**, основная ветка `main`. Первый Git-коммит — `136e517`; до загрузки на GitHub разработка шла без Git, поэтому подробной истории предыдущих изменений в репозитории нет.

## Идея и ожидания пользователя

ENGINE FAILURE LAB — браузерная 3D-песочница со стендом, рядным четырёхцилиндровым турбомотором и пятиступенчатой коробкой. Игрок запускает двигатель, задаёт газ, нагрузку и условия, наблюдает нагрев, смазку, износ и поломки, смотрит разрез и повтор, затем ремонтирует и повторяет опыт. Это лаборатория двигателя; скорость относится к виртуальному автомобилю, сцена не едет по дороге.

Пользователь долго недоволен ощущением технического прототипа: примитивной геометрией, мылом, неясными повреждениями, звуком, отсутствием ощущения нагрузки и перегруженным интерфейсом. Главный приоритет — ENGINE PRESENCE AND FEEL. Нужны убедительная механика и заметный feedback от действий, качественные существующие поломки. Не нужны новые двигатели, открытый мир, карьера, валюта или большие дополнительные игровые системы. Последний большой запрос требовал довести существующие системы, не переписывать игру. Пользователь разрешает работать автономно в пределах порученной задачи.

## Стек и запуск

TypeScript, Vite, Three.js, обычный DOM/CSS, процедурная геометрия и Web Audio. Шрифты Fontsource входят в сборку. `npm install`, затем `npm run dev -- --host 127.0.0.1`; обычный адрес http://127.0.0.1:5173/. Для production: `npm run build`, результат в `dist/`, требуется HTTP-сервер и WebGL 2. Звук разблокируется действием пользователя. Backend отсутствует.

## Что уже работает

Свободный режим открывается сразу. START/S удерживается для прокрутки; ON/OFF управляет зажиганием. Газ — педаль/W или точный ползунок; тормоз — B. Коробка имеет H-рычаг с перетаскиванием, N и 1–5, клавиши Q/E и выбор передачи. Сцепление управляется автоматически. Есть нагрузка стенда, температура воздуха −80…+120°C, масла и жидкости, настройки деталей и готовые эксперименты. Все детали бесплатны.

Симуляция считает момент и обороты, впуск/наддув, холостой ход, отсечку и отключение топлива на сбросе, отдельные температуры, аккумулятор/стартер/генератор, искру, детонацию, компрессию, остаточную плёнку и износ цилиндров. Коробка имеет собственное масло, плёнку, температуру подшипников, зубья передач и механизм выбора. Повреждённую коробку можно ремонтировать отдельно. Поломки двигателя: bearing, rod, piston, valve, gasket, turbo. Накопленные дефекты сохраняются до ремонта; поддерживаются повторные попытки запуска.

Важно: нулевое давление не означает мгновенное отсутствие плёнки. Клапан, прокладка и турбина не должны принудительно убивать мотор, если модель позволяет продолжать работу. Отказы вкладыша, шатуна и поршня могут заклинить механизм. Повтор хранит снимки состояния и реконструирует повреждения; сохранение в localStorage хранит сборку/настройки/seed, а не весь текущий эксперимент. Есть экспорт/импорт JSON. Legacy progression/challenges и поля версии 1 остаются в коде для совместимости; активный gameplay использует песочницу.

## Последний проход качества

### Деформации, формы двигателя и компактный интерфейс — 14 октября 2026

Пользователь просил существенно улучшить деформации и детализацию, затем UI.
Рабочая ветка `codex/surface-realism`, база `569bdfe0563fc5ef13a1818311215e0c0b5d2d28`.
План и спецификация находятся в `docs/superpowers/`. Согласование перед работой
нужно только по явной просьбе пользователя; краткое описание действия не является
обязательным запросом подтверждения. Соответствующий локальный brainstorming skill
изменён по поручению пользователя; сам skill и его резервная копия не входят в Git.

Новая поверхность удара сохраняет исходные сглаженные нормали и жёсткие границы,
локально уплотняет сетку и вырезает реальное отверстие при записанном `Impact.crack`.
Лист получает чашу и вытянутую складку, литьё — скол; у отверстия видны толщина
стенки и края. Пересекающиеся прорези объединяются без внутренних пересечённых
«волосков». Изолированные обратные/соседние оболочки не втягиваются в удар.
Общие вершины жёстких граней получают согласованное смещение: обычная вмятина
не разрывает закрытый корпус на ребре. Кромка прорези проецируется на реальную
исходную оболочку перед деформацией; плоская экстраполяция больше не проваливает
её под крутой изогнутый переход полого впуска. Толщина внутренних стенок сохранена.
При проекции выбирается исходный остров и наружная грань: соседняя передняя
оболочка не перетягивает кромку повреждения с задней стенки.
Пакет отдельных рёбер радиатора допускает местное смятие нескольких соседних
полос. Кэш, владение геометрией, ремонт, перемотка и штатный пробой шатуном
сохранены. Это процедурная деформация, а не расчёт напряжений методом FEM.

`impactMouthPoint` задаёт общий исходный центр прорези и утечки. Композиция
смещения принимает необязательную нормаль поверхности для исключения обратной
стороны. Масло и охлаждающая жидкость из пробитого блока отображаются независимо:
пустой резервуар охлаждения больше не скрывает записанную утечку масла.
EngineState, Impact, Setup, сохранения, UI-действия и зависимости не расширялись.
Толщина стенки переводится из мм в координаты сцены по коэффициенту 0.006.

Впуск получил полый профилированный ресивер с круглой горловиной и четыре
изогнутых канала; генератор — прорези корпуса, торцевые рамки и обмотки внутри.
Головка и задняя часть блока имеют дополнительные контуры литья. Зоны ударов
и движущиеся группы не перенумерованы, передняя стенка пробоя шатуном остаётся
на z=0.7. Исправлен winding нового полого впуска: внешняя стенка имеет наружную
нормаль, FrontSide picking совпадает с ближайшей реальной оболочкой с обеих сторон.
Снижены высота микрорельефа и контраст альбедо; шероховатость отделена
от глубины пор. В сопоставимых кадрах число геометрий/текстур остаётся 431/34,
число треугольников выросло примерно на 2.4%.

`src/compact-cockpit.css` — последний импорт в main.ts и владелец размеров
основного экрана. Старые файлы сохраняют оформление состояний. На 1440×900
сцена выросла с 554 до 634 px (70.4%), панель управления — 180 px; на 320×667
сцена выросла с 243 до 305 px. Сохранены два прибора, перетаскивание H-рычага,
стартер, педали, точный газ и все панели. Проверены семь размеров, реальные
запуск/газ/передачи/ремонт, поломка/повтор, четыре повышения передачи, звук
поломок и удары мышью/касанием. Парные снимки хранятся локально в
`artifacts/surface-realism/`, `artifacts/surface-damage/` и `artifacts/visual-fidelity/`.
Итоговый прогон: `npm test` — 399/399, 40 файлов; `npm run typecheck`,
`npm run harness` — 7/7, `npm run build` прошли. Регрессии ревью подтвердили
нулевое число открытых рёбер у обычной вмятины, точное прилегание кромок на
изогнутом впуске, изоляцию соседних оболочек и совпадение утечки с нужной стороной.
Порог прежнего теста кромки 0.008 и остальные старые требования не ослаблены.
Выпуск `96b5c9b` загружен в ранее опубликованный сайт по поручению пользователя:
https://engine.webproject.id.lv/?release=96b5c9b . Ветка запушена в origin,
чистый основной checkout обновлён fast-forward, проверенный dist перенесён
сначала assets, затем index. Публичные HTML и три entry assets сверены по
содержимому/хешам: `index-CXCQCRsr.js`, `three-Bo1lNwaC.js`, `index-CuUlCLBM.css`.
На публичном адресе прошли compact-cockpit (семь размеров и реальные действия),
realism (удар мышью/касанием, тюнинг/сохранения), damage-audio и снимки высокого
качества desktop/phone. Репозиторий остался private, main не обновлялся.

### Звук оборотов и переключений — 14 октября 2026

Пользователь уточнил проблему со звуком: неправильно звучат обороты и переключения.
База `971658c0a506addc57f18448b6d698f0781ae4bf`, ветка `codex/audio-response`.
На реальном 1→2 ECU выключал горение для синхронизации, но синтез убирал также
импульсы компрессии: вращающийся двигатель превращался в шум воздуха. Впуск
продолжал звучать по удерживаемой педали, несмотря на закрывающийся дроссель.
Звук включения выдавался после выбора передачи при полностью открытом сцеплении.
Дополнительная звуковая отсечка 12.5 Hz работала поверх фактического fuelCut.

В AudioFrame добавлен необязательный `combustionCut`: AudioTimeline передаёт
реальный ECU cut, EngineSynth/AudioWorklet сохраняют компрессионные импульсы
на частоте вращения и не добавляют независимый ритм/хлопки поверх него.
Старые аудиокадры без поля сохраняют прежнюю синтетическую отсечку. Частота
вспышек I4 остаётся RPM/30; проверены 1500/3000/6000 RPM. При rev matching и
активном повышении передачи шум впуска следует фактическому throttlePlate;
учтено переключение ниже 9 km/h, где revMatchTarget отсутствует. Звук включения
ждёт clutch <= 0.3 и конец выбора, громкость зависит от inputTorque/shiftShock.
Нейтраль не создаёт отложенное включение. EngineState/Setup/сохранения/повтор,
физика коробки и зависимости не менялись; поле относится только к аудиокадру.

Добавлены 9 регрессий реальных переходов и спектральной частоты. Старый тест
звуковой отсечки явно проверяет legacy кадр; новая ECU-семантика проверяется
отдельно. Fixture engagement теперь сначала подтверждает тишину при clutch=1,
затем включает сцепление; пороги прежних проверок не ослаблены.
`tests/audio-browser.mjs` теперь бандлит standalone модуль: прежний transform
оставлял относительный import transmission и ломал загрузку теста. Синтезатор
по-прежнему сериализуется самодостаточно, проверяется minified/worklet/fallback.

`scripts/audio-response-smoke.mjs` записывает PCM из реального игрового Worklet:
запуск действием пользователя, разгон, 1→2, 2→3, сброс газа и пауза. До/после
сохранены локально в `artifacts/audio-response/`, не в Git. До изменения
события включения приходили с gearLoad около нуля, теперь после передачи момента.
Независимое ревью обнаружило и проверило исправление малоскоростного впуска;
после него блокирующих замечаний нет. Субъективное прослушивание не подтверждено:
проверены PCM, спектр, тайминг и реальный браузер. Звук остаётся процедурным.

Проверены 374 теста / 37 файлов, typecheck, harness 7/7, production build и
audio-browser (minified/offline/realtime Worklet и ScriptProcessor fallback).
`npm test` на четырёх workers дважды упёрся в 5-секундный timeout разных тяжёлых
неаудиотестов; полный `npx vitest run --maxWorkers=1` прошёл с прежними timeout
и assertions. Проверены также живые drivetrain/damage-audio сценарии.

Код `08abd6434d1166466118372e553177f2bf482da5` отправлен в
`origin/codex/audio-response`, интегрирован fast-forward в локальную
`codex/engine-remaster` и установлен на существующий сайт:
https://engine.webproject.id.lv/?release=08abd64 . HTML совпадает с проверенным
build; `index-oZxQO4OL.js`, `three-DwPJy6J1.js`, `index-B117FGFL.css` отвечают 200.
На публичной production-сборке прошли audio-response/damage-audio smoke:
реальный разгон с двумя переключениями, сброс, пауза, события повреждений,
без page/processor errors. Запись после публикации — 8.48 s / 48 kHz, peak 0.301,
RMS 0.089, хвост паузы 0. Старые хэшированные assets сохранены для открытых вкладок.
Публикация использует прежний HTTP/tunnel; visibility репозитория не менялась.

### Современный I4: формы, навесное оборудование и рендер — 14 октября 2026

Запрос: значительно улучшить графику и добавить реальные узнаваемые детали.
Пользователь выбрал современный turbo I4 с настоящим навесным оборудованием.
База `adac177968bc55a31d503f722f4526b6fef01a80`, интеграционная ветка
`codex/visual-fidelity`. Геометрия разрабатывалась отдельно на
`codex/mechanical-fidelity`, код `9078b6dcc7a41233e09d1ee2541ed96f8aaf7371`
интегрирован cherry-pick как `22296eb`. Рендер/материалы — `8a431da`.

`mechanical-detail.ts`: профилированная крышка с двумя камерами распредвалов,
четырьмя настоящими отверстиями под катушки и герметизирующим фланцем; ступенчатые
обработанные края головки, опорные приливы выпускных каналов, перемычки к опорам
коренных подшипников. Большой прямой выпускной цилиндр заменён криволинейными
парными каналами 4→2→1 к существующему входу турбины. Добавлены вентиляция картера
с сепаратором, подключённый к водяным бобышкам пластинчатый маслоохладитель,
обслуживаемый масляный фильтр и датчик давления с проводкой. У турбины уточнены
крепление привода wastegate и трубка сигнала. КПП получила стыковочные/сервисные
фланцы, рёбра и крепёж по фактическому профилю корпуса. Старый скрытый фильтр
заменён новым модулем, дублирующего фильтра нет.

Общие ориентиры подключения: [Garrett о турбосистеме](https://www.garrettmotion.com/racing-and-performance/choosing-a-turbocharger/turbo-system-optimization/)
и [Bosch о рампе распределённого впрыска](https://www.bosch-mobility.com/en/solutions/fuel-supply/fuel-rail-pfi/).
Это авторская обобщённая модель, не точная копия определённого серийного мотора.
Навесное не добавляет отдельную модель здоровья: использованы существующие зоны
head/oil/coolant и снимки. Head/cover движутся при разборке; service-модуль и КПП
следуют powertrain. Радиатор и вентилятор остаются на стенде. Число уникальных
треугольников мотора выросло с 211036 до 243094 (+15.2%), число зон с 795 до 869.

`scene-renderer.ts`: GTAO контактных теней в половинном разрешении на высоком/
максимальном качестве общего вида, MSAA4 и один OutputPass после линейного
композита. AO обновляется до 15 Hz и сразу при движении камеры/изменении
повреждения; цветная сцена всегда рисуется заново. Прозрачные поверхности,
дым и капли не перекрывают AO. Диагностические виды и экономное качество
рисуются напрямую. Добавлены световые карты отражений; свет подчёркивает объём
без прежнего равномерного высветления. Обновлены микронормали/цветовая вариация
разных материалов, лаковая поверхность окрашенных деталей; clearcoat убирается
в диагностике и возвращается в Normal. Исправлен физический масштаб UV на
RoundedBoxGeometry. Стенд получил канальные фланцы, косынки, крепёж и детали
тисков; стационарный кабель проложен по полу с креплениями.

Независимое ревью обнаружило новые препятствия перед пробоиной шатуна. Передние
диагональные рёбра теперь разрываются с отверстием; имена передних/задних рёбер
различаются. При пробитии первого цилиндра фильтровый модуль теряет крепление
и опускается на стенд, гибкие ветви сохраняют крепление у мотора. Концевые муфты
и хомуты движутся с модулем. Геометрические и instanced bounds пересчитываются,
rewind/repair восстанавливают оригиналы. Это прежнее параметрическое authored
повреждение по Failure, не расчёт ударной динамики или дополнительные отказы.
Итоговое ревью: блокирующих дефектов не найдено, 8/8 механических регрессий прошли.

Подтверждены **365 тестов / 36 файлов**, typecheck, harness 7/7 и production build.
В GPU-тестовых адаптерах damage/shadow добавлен новый render sink без удаления
проверок. Проверка соединений охватывает 24 конца вместо прежних 10, все пять
прежних труб и допуски сохранены. Browser QA и кадры: `scripts/visual-fidelity-smoke.mjs`
(крупные планы, Normal/X-Ray/Thermal, две пробоины, экономное качество, телефон),
remaster/assembly/dashboard/drivetrain/damage-audio smoke. Снимки до/после
сохранены локально в `artifacts/visual-fidelity/`, исходный baseline — реально
запущенная предыдущая сборка. Артефакты и node_modules не в Git.

Все перечисленные browser smoke прошли в объединённой версии без ошибок.
В drivetrain-smoke устранена гонка fixture: WebDriver успевал разогнать старую
передачу до фактического клика и ошибочно считать это flare переключения.
UI-запрос теперь ставится на замороженном fixture, наличие pendingGear проверяется,
затем запускается измерение. Порог RPM/сцепления/повреждения не ослаблен.

Код `cb6b83d40c4040335a80675e94a483d4301d7f8c` отправлен в
`origin/codex/visual-fidelity` и интегрирован fast-forward в локальную
`codex/engine-remaster`. Существующий публичный адрес обновлён:
https://engine.webproject.id.lv/?release=cb6b83d . HTML совпадает с проверенным
build, `index-CUUaf1Hr.js`, `three-DwPJy6J1.js` и `index-B117FGFL.css` отвечают 200.
Публичная production-игра проверена Chrome: desktop/phone showcase и реальный
запуск со звуком/событиями поломок/паузой без console errors. Снимки:
`artifacts/visual-fidelity/public-desktop.png` и `public-phone.png`.
Видимость репозитория не менялась. Временный geometry-preview на 5182 остановлен,
нужные кадры перенесены из отдельного checkout в локальные артефакты основного.

Контракты EngineState/Setup/SaveData/повтора, UI-обработчики и зависимости не
менялись. Добавлены только приватные metadata графических мешей. При разборке
соединения расходятся вместе с агрегатами; универсальное растягивание всех
шлангов в exploded-виде не добавлено. Материалы/геометрия по-прежнему процедурные,
фотореализма и FPS на конкретном устройстве не обещать. Большой Three.js чанк
остаётся предупреждением build.

### Поведение тахометра, скорости и КПП — 14 октября 2026

Пользователь уточнил: нереалистично **поведение всей связки**, а не только внешний
вид приборов. База `87d6bde10f91a9c04934fc03437302943c6a4d9e`, ветка
`codex/drivetrain-response`. На реальном переходе прежнее частично отпущенное
сцепление требовало большого проскальзывания до последних 0.5% хода, после чего
резко включалась жёсткая связь. Теперь статическое/скользящее трение используют
один непрерывный предел момента `capacity * engagement²`; реакция рассчитывается
из обеих инерций, без присваивания RPM или скорости. Износ/перегрев по-прежнему
уменьшают доступный момент. Автосцепление быстрее открывается при угрозе остановки
и плавно закрывается после переключения.

`revMatchTarget` выводит целевые обороты из скорости колёс, передачи, главной пары
и уже записываемой фазы автоматического сцепления. Пока обороты выше цели,
автоматическое переключение снимает тягу через существующий `fuelCut`; это больше
не звучит как повторяющийся ограничитель оборотов. Обычное повышение передачи
вблизи отсечки не получает прежний штраф 0.45% зубьев только за разницу RPM:
сильный shift shock оставлен для опасного выбора передачи с перекруткой.
Обычный износ, перегрузка моментом и небезопасное понижение остаются в модели.

Малая педаль больше не отключает воздух холостого хода и не имеет плоской зоны
5–15%: она открывает оставшийся диапазон воздуха поверх bypass. На прогретом
ненагруженном двигателе проверены различающиеся установившиеся обороты, отсутствие
остановки и работа холостого хода. Это запрос воздуха, не задание RPM.

`LabUI.animateInstruments` вызывается каждый RAF; текст/диагностика остаются на
прежней частоте. `NeedleDynamics` добавляет только короткий отклик стрелок
(65 ms тахометр, 120 ms скорость), без изменения показаний модели. Pause/seek
сразу показывают снимок. Шкала штатного тахометра 0–8000, красная зона с 6500;
тюнинг с более высокой отсечкой расширяет шкалу, механический предел учитывает
пружины. H-рычаг также обновляется каждый кадр. Поля EngineState, Setup и форматы
сохранений/повтора не менялись; общий контракт — новый метод UI в координаторе.

Подтверждены **354 теста / 34 файла**, typecheck, семь harness-сценариев и build.
Регрессии охватывают четыре повышения, безопасное понижение, сброс газа,
частичное сцепление, малую педаль и пятую на отсечке 6000: RPM/скорость остаются
связанными, скорость ограничена примерно 208 км/ч для штатной главной пары.
`scripts/drivetrain-smoke.mjs` записывает четыре настоящих переключения через UI,
RPM/скорость и частоту стрелок в Chrome. Снимки до взяты с предыдущей публичной
сборки, после — из работающей новой игры, включая телефон. Локальные материалы:
`artifacts/drivetrain-response/`. Dashboard/remaster/damage-audio проверки также
выполнены; субъективное прослушивание человеком не подтверждено. Независимый
агент ревью завершился ошибкой лимита, этот проход проверен основным агентом.

Код `ce6f1a3b107b98962806bc176db1ee6db8634751` отправлен в
`origin/codex/drivetrain-response` и интегрирован fast-forward в локальный checkout
`codex/engine-remaster`. Существующая публичная сборка обновлена без изменения
видимости репозитория. HTML https://engine.webproject.id.lv/?release=ce6f1a3
совпадает с проверенным `dist/index.html`; `index-CHGCyQvI.js`,
`three-B2Z-p3NG.js` и `index-B117FGFL.css` отвечают HTTP 200. Через публичный сайт
проверены реальные старт/разгон/1→2/сброс: 4822 RPM при 38 км/ч на первой,
3939 RPM при 52 км/ч на второй, затем снижение RPM без browser errors.
Округлённые цифровые показания согласованы с передачей. Снимки публичной версии
на desktop/phone сохранены рядом с before/after, артефакты не включены в Git.

Ограничения: это параметрическая трансмиссия с виртуальным автомобилем 1400 кг,
без отдельной модели шин/пробуксовки и точной калибровки конкретного реального
двигателя. Не обещать полностью реалистичную автомобильную физику.

### Соединения, сцепление, ремни и вмятины — 14 октября 2026

Пользователь проверил публичную сборку и справедливо указал, что прежний проход
не устранил плавающие детали, двойной вид вентилятора, пересекающиеся коллекторы,
обрыв выпуска и неясное сцепление/рычаг. Дополнительно потребовал связать RPM со
скоростью на пятой, показать настоящие вмятины, двигать ремни и проверить быстрый
износ при 2000–3000 RPM. База `5e8270f1f741db8a824fd8ed915e64b481db094b`, ветка
`codex/assembly-integrity`, существующий managed worktree engine-remaster.

`assembly-connections.ts` строит полый овальный впускной ресивер с круглым
патрубком дросселя, соединённые воздуховоды с манжетами и хомутами, поддержанный
глушитель и выход в фланец вытяжки стенда. Концы больших труб имеют metadata
`connection.from/to` с именем узла и точкой; тест проверяет близость к реальной
геометрии. Четыре коротких выпускных канала сходятся в общий коллектор;
повторяющиеся пересекающиеся конечные трубы удалены. Теплозащита имеет реальные
щели. Оставлен один семилопастный вентилятор; прежняя трёхлучевая опора, похожая
на второй вентилятор, заменена прямой поперечиной. Есть глубокий кожух и панель
крепления к радиатору. У КПП появились соединительная плита, прилегающие
конические рёбра колокола и продольные рёбра по её настоящему профилю. Стартер
закрыт в общем виде и открыт в разрезе. UV зерна рассчитываются по размерам
примитивов и длине труб, вместо растягивания на всю деталь.

`EngineModel.powertrain` объединяет двигатель, КПП, внутреннее масло и группы
механических повреждений. Радиатор, вентилятор, батарея, глушитель и лужи остаются
на стенде. Преобразования масляных плёнок и фрагментов шатуна отдельно проверены
в мировых координатах. Турбинные фрагменты переводятся в фактическую группу
повреждения, чтобы не удваивать движение опор. Контракт передней панели блока
на z=0.7 и `rupturedCastWall` сохранён.

Исправное отпущенное сцепление теперь связывает инерции коленвала и автомобиля:
реакция вычисляется из свободного момента мотора и дорожного сопротивления с
ограничением по доступному моменту сцепления. Прежняя вязкая связь требовала
постоянного проскальзывания даже без повреждений. Изношенное/перегретое сцепление
по-прежнему буксует. На первой/второй без газа и тормоза есть плавный ползущий
ход; тормоз удерживает машину. Управление троганием бережёт RPM и сохраняет
эксперимент перегрузки КПП газом и тормозом. H-ручка уменьшена, кнопки стали
прозрачными метками с областями нажатия не меньше 28 px; ручка и стержень
анимируются одним положением, межрядовое движение проходит через нейтраль.

`belt-drive.ts`: плоские замкнутые ленты по общим касательным шкивов, движущиеся
зубья и контрольные метки. Шкивы ГРМ имеют соотношение 1:2. Положение ленты
восстанавливается из angle и crankCycles, без времени браузера. Резиновая лента
помечена `impactElastic`: удары записываются/звучат, но постоянная пластическая
вмятина не заменяет её анимированную сетку. Механический обрыв ремня не добавлен.

`impact-tessellation.ts` уточняет треугольники только около удара. Прежних шести
глобальных делений не хватало для крупных листов. Вмятины меняют геометрию;
трещины и отколотая поверхность проецируются на исходную кривую поверхность,
затем повторяют её деформацию. Отдельные трубки-«волоски» удалены. Вмятина
листового металла глубже повреждения литья; повтор/ремонт возвращает исходную
сетку. Светлая сатиновая окраска поддона делает изменение нормалей читаемым.

Быстрые 10% износа на свежем исправном штатном моторе при 2000/3000 RPM не
воспроизведены: пятиминутные проверки дают менее 0.5% потери, без отказа.
Формулы износа не отключены. `weakestEnginePart` поясняет индикатор ресурса
именем самой изношенной детали, вместо сообщения «растёт износ» без причины.
Износ сохраняется между остановками до ремонта; число «Детали» — минимум
ресурса узлов, а не процент всех сломанных деталей.

Проверки: **338 тестов / 33 файла**, typecheck, harness 7/7, build.
Chrome: remaster-audit, assembly-smoke (настоящий удар мышью по поддону и две
фазы ремня), realism-smoke (удары/тюнинг/телефоны), dashboard-smoke (7 размеров,
запуск/газ/передачи/естественная поломка/повтор/ремонт), damage-audio-smoke.
Ревью обнаружило и подтвердило исправление смены топологии ремня после удара,
неподвижных масляных каналов и смещения фрагмента шатуна. Скриншоты до/после
лежат в игнорируемых artifacts/remaster и artifacts/assembly. Это всё ещё
процедурная сборка, не заявлять фотореалистичность или полноценный расчёт трещин.

Код `afd55436294da56ab21399e013163b188eb0c0ca` запушен в
`origin/codex/assembly-integrity`, рабочая папка fast-forward обновлена.
Проверенный dist опубликован на существующем https://engine.webproject.id.lv/
(assets до index, старые hashed assets сохранены). Публичный HTML совпадает с
сборкой; `index-BQJ7jewT.js`, `three-B2Z-p3NG.js`, `index-B117FGFL.css` отвечают
200. Свежие публичные desktop/phone screenshots проверены в Chrome. Уже
открытые вкладки требуют обновления; для явного открытия сборки есть
https://engine.webproject.id.lv/?release=afd5543. Production debug global нет.

### Remaster сцены и местных повреждений — 13 октября 2026

Новый запрос: заметно довести существующую 3D-песочницу, молоток, приборы и H-рычаг.
База прохода — `6d343bd4c248758898404a3437142a558db12c73`. Работа в отдельном
worktree и ветке `codex/engine-remaster-pass`, затем перенесена в рабочую папку
на `codex/engine-remaster`. По последующему поручению пользователя сборка коммита
`1b663859f9f4cffe85a30920daba2d59abbdda68` опубликована на существующем
https://engine.webproject.id.lv/. Сайт раньше отдавал старый `dist`; новая сборка
подготовлена в `artifacts/remaster-public-release`, assets скопированы до замены
index.html. Публичные HTML/JS/CSS отвечают 200 и совпадают со сборкой, desktop/phone
проверены в Chrome через публичный адрес. Старые hashed assets сохранены для
уже открытых вкладок; их нужно перезагрузить, чтобы получить новую версию.

`turbo-housing.ts` строит замкнутые асимметричные корпуса с настоящими кольцевыми
устьями; открытая трубчатая спираль удалена. `remaster-hardware.ts` добавляет общий
вал и горячее колесо в существующий `turboRotor`, фланцы коллектора/выхлопа,
крепление единственного wastegate-актуатора, опоры радиатора, интеркулера и фильтра,
задний мотор/спайдер вентилятора, хвостовик КПП, сальник и выходной фланец,
опирающийся на существующий вращающийся выходной вал. Все фазы берутся из модели.
Крышка — окрашенный металл; зерно и обработка металлов стали мельче. Задняя стенка
блока имеет рельеф рубашки. **Передняя панель остаётся плоской на z=0.7**: прежний
`rupturedCastWall` должен сохранять настоящее отверстие от удара шатуна, ремонт
и rewind. Не менять этот контракт без переделки соответствующего механизма.

Стенд касается пола, колонны совпадают с резиновыми опорами мотора. Вместо сетки
и пересекающихся маленьких кубиков разметки стоят две цельные полосы краски.
Исправлена опора КПП. Материалы, свет и размеры чанков остаются процедурными.

`Strike` имеет новые optional `material` (`thin/cast/steel/plastic`), `thickness`
(мм) и `direction` (направление подхода в локальных координатах mesh). Старые
снимки без них используют определение по target. Picking передаёт эти поля и
выбирает цилиндр по месту удара в блок/головку. Мелкие instanced-болты пропускаются
при ударе, чтобы не деформировать все экземпляры одной геометрии. Соты радиатора
собраны в один обычный mesh: его полосы сгибаются местно, число draws не растёт.

`impact-profile.ts` задаёт вытяжку/складку тонкого металла, неглубокий скол отливки,
мелкий след стали и разлом пластика. Косой удар слабее нормального. Близкие удары
накапливаются с расстоянием, слабые удары ниже порога не создают фиктивную трещину.
Общая деформация ограничена местной раной; следы и выход жидкости используют одну
композицию. Трещины разветвляются и следуют повреждённой поверхности. Кеш учитывает
новые поля; ремонт и перемотка возвращают исходную геометрию.

Новый `ImpactTarget: fan` уменьшает эффективность **существующего** `fanSpeed`,
не создаёт течь радиатора и не добавляет отдельное здоровье/вращение вентилятора.
Разлом пластиковой крышки даёт течь масла, не разрывает прокладку ГБЦ. Разлом блока
повреждает поршень выбранного цилиндра, головки — его клапан. Повреждённая турбина
под наддувом получает дополнительный нагрев/износ и небольшой дисбаланс ротора.
Recoverable/seized семантика и остаточная масляная плёнка сохранены.

`ImpactLeaks` показывает брызги масла при давлении и мягкий локальный пар горячей
течи охлаждения. `vapor.ts` — процедурная мягкая плотность, без картинок/постэффектов.
Общий дым турбины и пар головки требуют соответствующих температуры, повреждения
и наличия жидкости; холодный отказ сам по себе не создаёт бесконечный эффект.

Приборы полностью размещены внутри SVG: цифровое окно в пустом нижнем секторе,
единицы и подпись в центре, шкалы свободны. Шарнир рычага теперь в центре H-пазов;
нейтраль — вертикальный шток с нулевой проекцией, крайние положения не растягивают
его от нижней кромки рамки. Drag и 1–5/N сохранены. Панель исправной КПП скрыта:
осмотр/сервис доступны в «Тюнинг», а при отказе появляется прежняя панель ремонта.

`tests/remaster.test.ts`: материалы, толщина/косой удар, местность/накопление,
ограничение серии ударов, течь крышки без ложного клина, реальная цепочка масла до
вкладыша/клина, охлаждения до перегрева, турбина под наддувом, вентилятор без течи,
repair/rewind геометрии и эффектов. `scripts/remaster-audit.mjs` снимает ракурсы
общий/крупный/турбина/радиатор/вентилятор/КПП/пол, разные раны, шесть пар крайних
значений приборов, N/1–5, mouse drag и вращение/выбег из реальных шагов Engine.
Он привязывает координатор только подменой ответа **dev** main.ts в тестовом
браузере; production debug-глобала нет. `DASHBOARD_URL` задаёт адрес.
Снимки до/после и проверка находятся локально в `artifacts/remaster/` и не в Git.

Тембр удара AudioTimeline теперь выбирается из поверхности `material`, со старым
fallback по target. Финальный обязательный прогон: **321 тест / 32 файла**, typecheck,
семь harness-сценариев, production build успешно. `npm test` ограничивает параллельную
работу четырьмя workers: при полной конкуренции на Windows тяжёлый thermal-сценарий
периодически выходил за 5 секунд; отдельно он выполнялся за 2 секунды. Ни таймауты,
ни проверки/ожидания тестов не ослаблены. Dashboard smoke прошёл семь размеров,
запуск/газ/передачи, естественный отказ, повтор и ремонт; browser console errors нет.
В проходе добавлено 14 тестов. Финальные realism/remaster audit прошли: местный
удар изменил 90 пикселей в проверяемой области, тюнинг/сохранение/мобильные органы
управления работают; приборы не перекрываются при всех шести парах значений,
рычаг проверен в N/1–5 и реальным drag. Фазы вентилятора/турбины равны записанным
фазам; после отключения fan его скорость за секунду снизилась с 0.991 до 0.216,
сохранён естественный выбег. Shipped damage-audio smoke получил PCM и события
gear/selector/hammer-cast, тишину при остановке/паузе, без browser errors.

Ограничения: это параметрическая деформация, не FEM; материалы и геометрия
процедурные. Масштаб повреждений/числа не являются расчётом прочности реального
мотора. Большой чанк Three.js остаётся предупреждением сборки.

### Звук поломок — 13 октября 2026

Запрос пользователя: улучшить звуки поломок. `AudioFrame.damageEvents` теперь передаёт до восьми независимых событий: шесть отказов мотора, зубья КПП, механизм выбора и три тембра молотка (тонкий металл, отливка, сталь). Удар молотком больше не использует тембр прежней поломки двигателя; одновременный удар и отказ сохраняются отдельно. Новые отказы КПП распознаются на переходе списка faults, сервис позволяет следующему отказу прозвучать снова. Для каждой неудачной попытки включения введён runtime `shiftRejectEvent`, он сохраняется в снимках. Начальный повреждённый снимок, пауза, mute и rewind не порождают старых событий.

В синтезаторе есть до восьми коротких голосов с отдельными структурными частотами, шумом, затуханием и отскоком. Их хвост ограничен 300 ms даже при замороженном снимке. Старый impact-путь поддерживается для старых AudioFrame. Постоянный стук вкладыша, цокот клапана и шум повреждённого поршня следуют слоту соответствующего цилиндра и нагрузке. Сколотая шестерня даёт периодический треск по фазе вала; подшипник КПП — отдельный гул, в том числе в нейтрали. Клин/остановка прекращает вращательные слои. При инициализации EngineAudio кадр посылается ровно один раз, чтобы новый worklet не удваивал transient через processorOptions + postMessage.

Подтверждено: **307 тестов / 31 файл**, typecheck, build и семь сценариев harness. `tests/damage-audio.test.ts` покрывает тембры, локальные симптомы, одновременные события, отказ КПП, отдельные отклонённые попытки включения, mute/pause/rewind/service и точную тишину после хвоста. `node tests/audio-browser.mjs` проверяет minified AudioWorklet, побитовое совпадение PCM с резервным EngineSynth, реальные realtime worklet/fallback графы и паузу. В headless Chrome используется `--disable-audio-output`: Chromium подставляет тестовый OS sink, остальной граф и analyser настоящие. Без флага на данном Windows-хосте audio clock оставался 0. Этот флаг применяется только к тестовому браузеру, не к игре и не к настройкам пользователя.

`node scripts/damage-audio-smoke.mjs` проверяет саму игру через UI: запуск и ненулевой PCM настоящего shipped worklet, события gear/selector/hammer-cast и затихание на остановленном моторе/паузе; адрес задаётся `DASHBOARD_URL`. `scripts/realism-smoke.mjs` также прошёл. Образцы WAV и метрики лежат локально в `artifacts/audio`, staged build — `artifacts/failure-audio-release`. Звук процедурный: объективные PCM/браузерные проверки подтверждены, субъективное прослушивание человеком не подтверждено.

### Молоток, КПП и тюнинг — 13 октября 2026

Новый запрос: больше реализма, молоток с деформацией и последствиями, ощутимые переключения, естественные поломки КПП, тюнинг и удобный UI. Опечатку пользователь уточнил: убрать **нагрузку**, не мастерскую. Ручной ползунок удалён; `Lab` принудительно задаёт `load: 0` при старте, импорте и опытах. Поле и старые расчёты модели оставлены для совместимости старых JSON и harness, в живой игре они не дают сопротивления.

`simulation/impacts.ts` принимает местный удар по mesh, координатам, нормали, цилиндру и энергии 5–200 J. Слабый удар не клинит блок. Удары накапливают местные вмятины/трещины; повреждают подачу масла, охлаждение, опоры КПП, конкретную шестерню или сцепление и внутренние детали цилиндра. Течи — runtime, не Setup; масло/масло КПП учитываются с сохранением инвентаря. Отказы вызываются через прежний механизм `Engine.fail`; recoverable/seized семантика сохраняется. До 64 следов; отдельный сервис КПП удаляет только её следы и течь. `impactSequence` не уменьшается при этом, чтобы новые звуковые события не терялись.

`graphics/impact-damage.ts` приватно тесселирует только ударенную геометрию через Three TessellateModifier, деформирует локальные вершины, добавляет маленький след и трещину. До authored damage возвращает исходную геометрию, после накладывает местную деформацию; кеширует её по hit IDs и версии source positions. Это предотвращает повторное накопление деформации. Ремонт/rewind восстанавливают базовую геометрию. `impact-leaks.ts` реконструирует капли из места трещины по времени снимка. `scene.ts` делает picking, имеет два режима курсор/молоток, анимацию молотка, энергию и target label. Удары запрещены на паузе/в повторе. В режиме молотка можно приближать, вращение одной кнопкой/одним пальцем выключено.

`TransmissionState` теперь хранит rating, clutchRating, finalDrive, inputTorque, debris, fatigue, shiftShock и clutch. Износ зубьев зависит от момента относительно оставшейся прочности, не только от отсутствия масла. Стружка ускоряет контактный износ. Сильные рассогласования при выборе изнашивают синхронизатор и целевую передачу; upshift снижает air pedal на время переключения. Усилен звуковой transient; finalDrive согласован в физике, звуке и графике. Перегрев/буксование изнашивают сцепление. Не заставлять штатную КПП ломаться при обычной езде.

`data/tuning.ts`: четыре пресета двигателя и три КПП, независимые настройки сцепления и главной пары. Новый drawer «Тюнинг» открывается иконкой прибора рядом с молотком. Пресеты не чинят текущий мотор. Новые опыты `torqueAbuse`, `trackBuild`; defaultSetup содержит новые параметры, чтобы обычный опыт сбрасывал предыдущий тюнинг КПП. Внизу вместо нагрузки показан входной момент / предел КПП. JSON v1 сохраняет новые optional-поля с проверкой диапазонов.

Проверки: 285 тестов / 30 файлов; `impact-realism.test.ts` проверяет местность, течи и сохранение масла, разные виды ударов, quiet/abuse КПП, реальный двигатель с газом+тормозом до срезания второй за 90 секунд, независимый сервис, аудио без дублей, сохранения и композицию геометрии с authored отказом. Кеш также учитывает параметры ударов, чтобы новый опыт с повторно использованным ID не возвращал прежнюю вмятину. `scripts/realism-smoke.mjs` проверяет попадание мышью и на мобильном размере, реальные изменённые пиксели вокруг удара, тюнинг и reload, три мобильные компоновки. Снимки в `artifacts/realism`. Полный dashboard smoke сохраняет семь экранов и запуск/газ/передачи/поломку/повтор. Staged production находится в `artifacts/realism-release`, публичный адрес остаётся прежним.

Ограничения: **не FEM и не полноценный soft-body движок**, деформация локально-параметрическая, трещины визуальные, пределы энергии/прочности игровые. Качественные механизмы опираются на [SKF о поверхностной усталости](https://evolution.skf.com/us/understanding-and-preventing-surface-distress/) и [SKF о загрязнении и ресурсе](https://evolution.skf.com/contamination-and-bearing-life/); числовые константы не являются данными реального двигателя. Геометрия по-прежнему процедурная, фотореализма не обещать.

### Автомобильный интерфейс — 13 октября 2026

После отзывов игроков о непонятном интерфейсе пользователь выбрал автомобильную
приборную панель. `laboratory.css` теперь задаёт крупные стрелочные тахометр и
спидометр, подписанную кнопку «Запуск» с удержанием, отдельный «Стоп», рычаг КПП и
педали. Газ и нагрузка остаются внизу; температура воздуха перенесена в «Условия».
Питание и неисправности свёрнуты по умолчанию. Условия, данные, ремонт и пауза
расположены отдельной группой; иконки Lucide имеют подписи или title.

Управление использует прежние обработчики и симуляцию. Холодный запуск по-прежнему
требует удержания стартера. Нельзя превращать эту кнопку в мгновенный запуск,
который обходит аккумулятор, вязкость и накопленное тепло. Состояние выбранной
передачи отображается на рычаге; отдельный ремонт повреждённой КПП сохранён, в том
числе в горизонтальной компоновке. Свет мастерской стал нейтральнее, вывеска
уменьшена. Геометрия мотора остаётся процедурной; фотореализма этот проход не добавил.

Проверка интерфейса: `node scripts/dashboard-smoke.mjs`, адрес задаётся
`DASHBOARD_URL`. Проверяются семь экранов от 320×667 до 1440×900, включая планшеты,
доступность органов управления, небланковый WebGL-кадр, запуск, газ, передачи,
режимы осмотра, настройки, пауза и отдельный ремонт КПП. `--failure-only` проверяет
естественную поломку на наддуве, доступность ремонта и повтор; `--showcase` сохраняет
кадры высокого качества. Снимки до/после находятся локально в `artifacts/dashboard`.
Для внешнего доступа настроен https://engine.webproject.id.lv/ через локальный
Cloudflare Tunnel, `scripts/start-public.ps1` запускает сервер готовой сборки.
Учётные данные туннеля хранятся только в `%USERPROFILE%\.cloudflared`.

Финальная проверка этого прохода: 266 тестов / 29 файлов, typecheck в составе
production build, семь сценариев harness и полный dashboard smoke успешно.
Готовая сборка обновлена по публичному адресу, HTML и новые JS/CSS отвечают HTTP 200;
снимки высокого качества сняты через Cloudflare. На телефоне открытый отчёт поломки
временно скрывает inset, чтобы панели не накладывались. Рендер inset пропускает
нулевую область и сохраняет конечную матрицу камеры; это покрыто регрессией.

В предыдущем проходе добавлен `graphics/presence.ts`: новые профили отливок, рёбра, крепёж, опоры, теплозащита, детали турбины и щупа; небольшое движение мотора от момента, вспышек и состояния цилиндров. Фазы вентилятора и турбины с инерцией записываются в EngineState. Переработаны колокол КПП, материалы, освещение, общий ракурс. Тогда `laboratory.css` уменьшал HUD: пять компактных приборов сверху, крупное числовое RPM и управление снизу; большие старые дублирующие приборы были скрыты. Текущий автомобильный интерфейс описан выше. Корпуса остаются процедурными, фотореализма нет.

`graphics/damage-camera.ts` выбирает опасный узел до отказа и выводит компактный inset: изолированная живая геометрия, плёнка/нагрев/износ/отказ, температура и остаточное состояние. Использует тот же WebGLRenderer через scissor, отдельного контекста нет. Основная камера при новом отказе не прыгает. Новый отказ двигателя замедляет симуляцию до 0.2× на две секунды реального времени. X-Ray скрывает мастерскую, аккумулятор и кабели. Thermal подшипника КПП использует локальную bearingTemp; предупреждения масла используют общий порог.

Последняя исправленная ошибка: «звук пропадает после отпускания газа». На реальном переходе симуляция отключала топливо, а механический звук был почти неслышен. В AudioFrame добавлены overrun и cylinderCompression; синтезатор сохраняет слышимые импульсы сжатия и механический шум на сбросе без включения топлива. Регрессионный тест проходит реальный переход газ → сброс → холостой ход и проверяет PCM. Полная остановка и клин по-прежнему дают ограниченный хвост и затем тишину. Новый субъективный прослушанный browser-аудит после этой маленькой правки **NOT VERIFIED**; подтверждены PCM и тесты.

## Архитектура: читать в первую очередь

- `src/game/lab.ts`: главный координатор, фиксированный шаг 120 Hz, ввод, события, RAF, pause/replay, slow-motion.
- `src/core/types.ts`: Setup, EngineState, Cylinder, TransmissionState, Failure, SaveData.
- `src/simulation/engine.ts`: центральная модель и повреждения.
- `src/simulation/air-management.ts`, `drivetrain.ts`, `transmission.ts`, `electrical.ts`, `thermal-management.ts`: связанные подсистемы.
- `src/graphics/engine-model.ts`: сборка модели, зоны, анимации и диагностические материалы.
- `src/graphics/geometry.ts`, `detailing.ts`, `presence.ts`, `gearbox.ts`: процедурные детали.
- `src/graphics/damage.ts`, `casting-fracture.ts`, `bearing-wear.ts`, `transmission-damage.ts`: деформации и восстановление по снимкам.
- `src/graphics/scene.ts`, `workshop.ts`, `damage-camera.ts`: рендер, камера, hover/picking, окружение и inset.
- `src/audio/engine-audio.ts`: AudioTimeline и один синтезатор для AudioWorklet/резервного пути.
- `src/ui/lab-ui.ts`, `layout.ts`, `shifter.ts`: интерфейс и рычаг; `src/laboratory.css` — последняя серия CSS-переопределений.
- `src/core/history.ts`, `src/persistence/save.ts`: повтор и сохранения.
- `tests/audio.test.ts`, `quality-pass.test.ts`, `damage-focus.test.ts`, `recoverable-failures.test.ts`, `coordinator.test.ts`: важные регрессии последних изменений.

## Проверки, ограничения и дальнейшая работа

Последние подтверждённые проверки: **265 тестов / 29 файлов**, typecheck, семь сценариев harness, production build — успешно. Build предупреждает о размере чанка Three.js; это не ошибка сборки. После большого визуального прохода выполнен реальный browser playtest запуска, передач, Normal/X-Ray/Thermal, потери смазки до клина и мобильной компоновки 390×844; console errors отсутствовали. Это прошлые результаты, а не гарантия для новых изменений.

Слабости: механика и деформация параметрические, не fracture physics; inset показывает упрощённо изолированные детали, выбор узла основан на score, без полноценной устойчивой режиссуры и специально сделанного разреза для каждой поломки. Тепловые цвета — диагностическая палитра, не термография. Материалы/геометрия ещё могут выглядеть примитивно. Несколько больших CSS-файлов с каскадом переопределений создают риск наложений. Синтез звука процедурный, субъективное качество не доказано тестами. Не обещай «реальную физику», «релиз готов» или безупречный звук.

Дальше улучшать существующее ощущение двигателя и звук, визуальную читаемость каждого отказа, качество кадров damage-camera, реакции на нагрузку и переключения; после каждой визуальной итерации смотреть саму игру. Не заменять такой polish добавлением валюты или новых меню.

`DEVELOPMENT.md` и старые планы содержат исторические описания: RP, challenges, прежний интерфейс, количество meshes и старые результаты тестов могут быть устаревшими. При противоречии сверять текущий код и этот файл. Локальные `artifacts/quality-pass/` со screenshots до/после и ZIP-бэкапом исключены из Git вместе с `node_modules/`, `dist/`, `.env*`; свежий clone их не содержит. Не пытаться искать эти картинки в репозитории как обязательные assets — снимай новые baseline в своей среде.
