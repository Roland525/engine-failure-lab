import { cockpit, faultControls } from "./cockpit-layout";
import { parts, oilGrades } from "../data/catalog";
import { experiments } from "../game/experiments";
import { auxiliaryInstruments } from "./aux-instruments";
import { gearboxTunes } from "../data/tuning";
const control = (
  id: string,
  label: string,
  min: number,
  max: number | null,
  step: number,
  unit = "",
) =>
  `<label class="setting"><span>${label}<small>${unit}</small></span><input id="${id}" data-setting="${id}" type="number" min="${min}"${max === null ? "" : ` max="${max}"`} step="${step}"></label>`;
const metric = (id: string, label: string, unit: string) =>
  `<div class="reading"><span>${label}</span><div><strong id="${id}">—</strong><small>${unit}</small></div></div>`;
const slotNames: Record<string, string> = {
  rods: "Шатуны",
  pistons: "Поршни",
  pump: "Масляный насос",
  radiator: "Радиатор",
  turbo: "Турбина",
  springs: "Пружины клапанов",
};
const experimentGroups: [string, string, string[]][] = [
  [
    "exhaust",
    "Выхлоп и зажигание",
    [
      "coldVapor",
      "richSmoke",
      "wetGasket",
      "oilTurbo",
      "wornPistons",
      "lateIgnition",
      "hotMisfire",
      "liftPops",
    ],
  ],
  ["baseline", "Обычный запуск и тюнинг", ["healthy", "cold", "trackBuild"]],
  [
    "fluids",
    "Масло и охлаждение",
    [
      "oil",
      "oilLeak",
      "cooling",
      "coolantLeak",
      "thermostatOpen",
      "thermostatClosed",
    ],
  ],
  [
    "power",
    "Питание и зажигание",
    ["battery", "alternator", "misfire", "cloggedFilter"],
  ],
  ["stress", "Перегрузка двигателя", ["boost", "overrev", "turbo"]],
  [
    "gearbox",
    "Коробка передач",
    [
      "torqueAbuse",
      "clutch",
      "gearboxDry",
      "gearboxTeeth",
      "gearboxBearings",
      "gearboxSelector",
      "gearboxBroken",
      "gearboxStripped",
      "gearboxJammed",
      "gearboxLeak",
      "mechanicalOverrev",
    ],
  ],
];
const experimentButtons = (ids: string[]) =>
  ids
    .map(
      (id) =>
        `<button data-action="experiment" data-value="${id}">${experiments[id].name}</button>`,
    )
    .join("");
const groupedExperiments = experimentGroups
  .map(
    ([id, label, ids]) =>
      `<details id="experiments-${id}" class="experiment-group" name="experiment-groups"><summary>${label}</summary><div class="experiment-grid">${experimentButtons(ids)}</div></details>`,
  )
  .join("");
export const layout = `
<main class="lab" id="lab">
<div id="scene" role="img" aria-label="Трёхмерный двигатель"></div>
<header class="topbar"><div class="brand"><b>ENGINE<span>LAB</span></b><label class="engine-choice"><span class="sr-only">Двигатель</span><select id="engine-choice" data-action="engine" aria-label="Выбрать двигатель" title="Смена двигателя начинает новый опыт"><option value="i4-turbo">2.0 Turbo · I4</option><option value="bmw-s85">BMW S85 · V10</option><option value="audi-ea837">Audi 3.0 TFSI · V6</option></select></label></div><span id="status" class="status" aria-live="polite">Готов к запуску</span><div class="header-actions"><button data-action="help" aria-label="Как играть" title="Как играть"><i data-lucide="circle-help" aria-hidden="true"></i></button><button data-action="settings" aria-label="Звук и настройки" title="Звук и настройки"><i data-lucide="settings-2" aria-hidden="true"></i></button></div></header>
<section class="readings" aria-label="Показатели двигателя">${auxiliaryInstruments()}<div class="inventory-readings">${metric("oil-level", "Масло в картере", "л")}${metric("gearbox-temp", "Коробка", "°C")}</div></section>
<nav class="viewbar" aria-label="Вид двигателя"><button data-view="Normal" class="active" aria-pressed="true"><i data-lucide="box" aria-hidden="true"></i><span>Двигатель</span></button><button data-view="Thermal" aria-pressed="false"><i data-lucide="thermometer" aria-hidden="true"></i><span>Нагрев</span></button><button data-view="X-Ray" aria-pressed="false"><i data-lucide="scan-line" aria-hidden="true"></i><span>Разрез</span></button></nav>
<div class="camera-tools"><button data-action="camera" data-value="Engine" aria-label="Приблизить двигатель" title="Приблизить двигатель"><i data-lucide="scan-line" aria-hidden="true"></i><span>Мотор крупно</span></button><button data-action="camera" data-value="Overview" aria-label="Вернуть общий ракурс" title="Вернуть общий ракурс"><i data-lucide="rotate-ccw" aria-hidden="true"></i></button><button id="exploded" data-action="exploded" aria-pressed="false" aria-label="Разнести детали" title="Разнести детали"><i data-lucide="layers" aria-hidden="true"></i><span>Разобрать вид</span></button></div>
<div class="impact-tools" role="group" aria-label="Инструменты"><div class="tool-modes"><button data-action="tool" data-value="inspect" class="active" aria-pressed="true" title="Осмотр и вращение" aria-label="Осмотр"><i data-lucide="mouse-pointer-2"></i><span>Осмотр</span></button><button data-action="tool" data-value="hammer" aria-pressed="false" title="Молоток: удар по детали" aria-label="Молоток"><i data-lucide="hammer"></i><span>Молоток</span></button><button data-action="tuning" title="Тюнинг двигателя и коробки" aria-label="Тюнинг"><i data-lucide="gauge"></i><span>Тюнинг</span></button></div><label id="hammer-settings" hidden><span id="impact-target">Молоток</span><strong id="hammer-energy-value">50 J</strong><input id="hammer-energy" data-action="hammer-energy" type="range" min="5" max="200" step="5" value="50" aria-label="Энергия удара"></label></div>
<div id="thermal-legend" class="thermal-legend" hidden><div><span>Металл −80°</span><i></i><span>150°</span></div><div><span>Труба −80°</span><i></i><span>850°</span></div><small id="thermal-readout">Температура поверхности</small></div>
<div class="mechanical-state"><span id="mechanical-summary">4 цилиндра · мотор исправен</span><div><span>Смазка <b id="lubrication-value">—</b></span><meter id="lubrication-meter" min="0" max="1" value="1"></meter><span>Детали <b id="integrity-value">100%</b></span><meter id="integrity-meter" min="0" max="1" value="1"></meter></div></div>
<div id="temperature-tooltip" class="temperature-tooltip" role="status" hidden></div><aside id="transmission-status" class="transmission-status" aria-label="Состояние коробки"><div><b>КОРОБКА</b><span id="box-oil">2.0 л</span><span id="box-health">100%</span></div><p id="box-summary">Передачи исправны</p><button data-action="camera" data-value="Transmission">Осмотреть</button><button data-action="repair-gearbox">Починить КПП</button></aside><div class="scene-hint">Вращение: перетяни двигатель · Масштаб: колесо или два пальца</div>
<aside id="failure-panel" class="failure-card" role="alert" aria-label="Результат поломки" hidden><div class="failure-heading"><span>ПОЛОМКА</span><button data-action="failure-close" aria-label="Свернуть отчёт" title="Свернуть отчёт"><i data-lucide="x" aria-hidden="true"></i></button></div><h2 id="failure-title"></h2><p id="failure-cause"></p><details><summary>Почему это случилось</summary><ol id="failure-chain"></ol><p id="failure-fix"></p></details><div class="failure-actions"><button data-action="replay"><i data-lucide="play" aria-hidden="true"></i>Повтор</button><button data-action="repair" class="primary"><i data-lucide="wrench" aria-hidden="true"></i>Починить</button></div></aside>
<div id="warning" class="warning" role="status" aria-live="polite" hidden></div>
<div id="replay-transport" class="replay" hidden><span>ПОВТОР</span><button id="replay-pause" data-action="replay-pause" aria-label="Пауза повтора">Ⅱ</button><input id="replay-scrub" data-action="scrub" type="range" min="0" max="1000" value="0" aria-label="Момент повтора"><select id="replay-speed" data-action="replay-speed" aria-label="Скорость повтора"><option value=".1">0.1×</option><option value=".25" selected>0.25×</option><option value="1">1×</option></select><button data-action="replay-exit" aria-label="Закрыть повтор">×</button></div>
${cockpit}
<aside id="drawer" class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" tabindex="-1" hidden><div class="drawer-heading"><h2 id="drawer-title">Условия теста</h2><button data-action="close-modal" aria-label="Закрыть панель" title="Закрыть панель"><i data-lucide="x" aria-hidden="true"></i></button></div>
<section id="tuning-content" class="drawer-page" hidden><h3>Детали двигателя</h3><p id="engine-specification" class="intro"></p><div class="component-tuning"><p class="intro">Выбери конкретную деталь. Она меняется в модели и влияет на работу мотора. Установка не чинит повреждения.</p><div class="settings-grid">${Object.entries(
  slotNames,
)
  .map(
    ([slot, name]) =>
      `<label class="setting"><span>${name}</span><select id="part-${slot}" data-part="${slot}"><option value="stock">Заводская деталь</option>${parts
        .filter((p) => p.slot === slot)
        .map((p) => `<option value="${p.id}">${p.name}</option>`)
        .join(
          "",
        )}</select><small id="part-note-${slot}" class="part-note"></small></label>`,
  )
  .join(
    "",
  )}</div></div><div class="inspection-tools"><button data-action="inspect-parts">Посмотреть установленные детали</button></div><h3>Трансмиссия</h3><div class="gearbox-packages">${Object.entries(
  gearboxTunes,
)
  .map(
    ([id, tune]) =>
      `<button data-action="gearbox-tune" data-value="${id}">${tune.name}</button>`,
  )
  .join(
    "",
  )}</div><div class="settings-grid">${control("gearboxRating", "Предел КПП", 250, 900, 10, "Н·м")}${control("clutchRating", "Сцепление", 350, 950, 10, "Н·м")}${control("finalDrive", "Главная пара", 3, 5, 0.1)}</div><h3>Состояние шестерён</h3><div class="gear-health-strip">${[1, 2, 3, 4, 5].map((n) => `<span data-gear-health="${n}">${n}: 100%</span>`).join("")}</div><div class="inspection-tools"><button data-action="camera" data-value="Transmission">Осмотреть КПП</button><button data-action="repair-gearbox">Обслужить КПП</button></div></section>
<section id="conditions-content" class="drawer-page" hidden><p class="intro">Открой нужный раздел. Ручные настройки применяются сразу.</p><details id="conditions-experiments" class="conditions-group" name="conditions-groups"><summary><span>Готовые опыты<small>Выбрать ситуацию и пересобрать мотор</small></span></summary><div class="conditions-body">${groupedExperiments}</div></details><p id="experiment-hint" class="experiment-hint">Готовый опыт заменяет текущую сборку и восстанавливает детали.</p><details id="conditions-fluids" class="conditions-group" name="conditions-groups"><summary><span>Среда и жидкости<small>Температура, масло, охлаждение</small></span></summary><div class="conditions-body"><div class="settings-grid">${control("ambient", "Температура воздуха", -80, 120, 1, "°C")}${control("oil", "Объём масла", 0, 12, 0.1, "л")}<label class="setting"><span>Вязкость масла</span><select id="oilGrade" data-setting="oilGrade">${Object.keys(
  oilGrades,
)
  .map((x) => `<option>${x}</option>`)
  .join(
    "",
  )}</select></label>${control("coolant", "Охлаждающая жидкость", 0, 100, 1, "%")}<label class="setting toggle"><input id="fan" data-setting="fan" type="checkbox">Вентилятор: автоматический режим</label><label class="setting toggle"><input id="oilPump" data-setting="oilPump" type="checkbox">Масляный насос</label></div></div></details><details id="conditions-engine" class="conditions-group" name="conditions-groups"><summary><span>Двигатель и детали<small>Наддув, смесь, зажигание и выхлоп</small></span></summary><div class="conditions-body"><div class="settings-grid">${control("boost", "Наддув", 0, null, 0.1, "bar")}${control("limiter", "Отсечка", 3000, 12000, 50, "об/мин")}<label class="setting toggle"><input id="limiter-off" data-setting="limiter" type="checkbox">Без отсечки</label>${control("afr", "Топливная смесь", 10, 18, 0.1, "AFR")}</div><details id="exhaust-settings" class="experiment-group"><summary>Зажигание и выхлоп</summary><div class="settings-grid">${control("ignitionTiming", "Угол зажигания", -10, 40, 1, "° до ВМТ")}<label class="setting toggle"><input id="overrunFuel" data-setting="overrunFuel" type="checkbox">Топливо на сбросе</label>${control("gasketCondition", "Исправность прокладки", 0, 1, 0.05, "0–1")}${control("pistonCondition", "Поршни и кольца", 0, 1, 0.05, "0–1")}${control("turboOilLeak", "Масло в выпуск турбины", 0, 1, 0.05, "0–1")}</div><p class="footnote">Отрицательный угол — искра после ВМТ. Прострелам нужны топливо и горячий выпуск. Штатный сброс отключает впрыск.</p></details><button data-action="tuning">Выбрать детали двигателя</button></div></details>${faultControls}<p class="footnote">Чтобы восстановить детали и полностью остудить мотор, нажми «Восстановить».</p></section>
<section id="diagnostics-content" class="drawer-page" hidden><div class="supplemental-readings">${metric("head-temp", "Головка", "°C")}${metric("boost-value", "Наддув", "bar")}${metric("drive-torque", "На колёсах", "Н·м")}${metric("crank-torque", "На валу двигателя", "Н·м")}${metric("engine-power", "Мощность двигателя", "л.с.")}</div><div class="inspection-tools"><button data-action="camera" data-value="Starter">Осмотреть стартер</button><button data-action="camera" data-value="Transmission">Осмотреть коробку</button><button data-action="camera" data-value="Exhaust">Осмотреть выхлоп</button><button data-action="camera" data-value="Cooling">Осмотреть охлаждение</button></div><p id="cooling-reading"></p><p id="exhaust-reading" class="exhaust-reading"></p><div class="inspection-tools" role="group" aria-label="Служебные виды двигателя"><button data-view="Fluids" aria-pressed="false">Смазка</button><button data-view="Stress" aria-pressed="false">Нагрузка</button></div><nav class="data-tabs" role="tablist" aria-label="Данные двигателя"><button role="tab" id="tab-graph" data-tab="graph" aria-controls="graph-page" aria-selected="true" tabindex="0" class="active">График</button><button role="tab" id="tab-events" data-tab="events" aria-controls="events-page" aria-selected="false" tabindex="-1">События</button><button role="tab" id="tab-cylinder" data-tab="cylinder" aria-controls="cylinder-page" aria-selected="false" tabindex="-1">Цилиндры</button></nav><div id="graph-page" role="tabpanel" aria-labelledby="tab-graph" tabindex="0"><div class="graph-key"><span>Обороты / 12 000</span><span>Масло / 8 bar</span><span>Головка / 200°C</span></div><canvas id="graph" aria-label="График последних 30 секунд"></canvas><small>Последние 30 секунд · шкала 0–100%</small></div><div id="events-page" role="tabpanel" aria-labelledby="tab-events" tabindex="0" hidden><ol id="events"></ol></div><div id="cylinder-page" role="tabpanel" aria-labelledby="tab-cylinder" tabindex="0" hidden><div id="cylinder-tabs" class="cylinder-tabs" role="tablist" aria-label="Цилиндры">${[0, 1, 2, 3].map((i) => `<button role="tab" id="cylinder-tab-${i}" data-cylinder="${i}" aria-controls="cylinder-detail" aria-selected="${i === 0}">Цилиндр ${i + 1}</button>`).join("")}</div><div id="cylinder-detail" role="tabpanel" aria-labelledby="cylinder-tab-0" tabindex="0"></div><button data-action="focus-cylinder">Рассмотреть цилиндр</button></div></section>
<section id="settings-content" class="drawer-page" hidden><label class="setting"><span>Звук</span><input id="volume" data-action="volume" type="range" min="0" max="1" step=".01" value=".35"></label><label class="setting"><span>Качество изображения</span><select id="quality" data-action="quality"><option value=".75">Экономное</option><option value="1.5" selected>Высокое</option><option value="2">Максимальное</option></select></label><div class="file-buttons"><button data-action="export">Сохранить в файл</button><button data-action="import">Загрузить файл</button></div><p id="save-status"></p></section>
<section id="help-content" class="drawer-page" hidden><p>Удерживай «Запуск» или S до запуска двигателя. «Стоп» выключает двигатель. Кнопка с ключом включает зажигание без прокрутки. Для газа держи большую кнопку «Газ» или W: отпустишь — газ сбросится. Ползунок задаёт точный газ и остаётся в выбранном положении. Пробел ставит опыт на паузу.</p><p>Тяни рукоятку через средний паз и вставляй её в передачу. Отдельной педали сцепления нет: привод размыкается автоматически. Q/E также переключают передачи, B тормозит. N — нейтраль. Изношенные синхронизаторы переключаются медленно, сломанные зубья лишают тяги только свою передачу.</p><p>Вращай двигатель мышью, приближай колёсиком. Внутренности показывают движущиеся детали; температура окрашивает их от холодного синего до горячего красного.</p><p>При −40°C густое масло затрудняет запуск. Повторяй попытки: тепло от прокрутки сохраняется между ними. Более жидкое масло помогает.</p><p>После повреждения клапанов, прокладки или турбины можно снова попробовать завести мотор. Компрессия, мощность и звук сохраняют последствия. Заклинившие вкладыши и разрушенный кривошипный механизм стартер не провернёт. Осмотри повреждение и посмотри повтор. Пересборка восстанавливает детали и охлаждает двигатель до температуры воздуха.</p></section>
</aside><input id="import-file" type="file" accept="application/json" hidden><div id="toast" role="status" hidden></div><pre id="debug" hidden></pre>
</main>`;

