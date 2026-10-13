import { cockpit, faultControls } from "./cockpit-layout";
import { parts, oilGrades } from "../data/catalog";
import { experiments } from "../game/experiments";
import { auxiliaryInstruments } from "./aux-instruments";
const control = (
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  unit = "",
) =>
  `<label class="setting"><span>${label}<small>${unit}</small></span><input id="${id}" data-setting="${id}" type="number" min="${min}" max="${max}" step="${step}"></label>`;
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
export const layout = `
<main class="lab" id="lab">
<div id="scene" aria-label="Трёхмерный двигатель"></div>
<header class="topbar"><div class="brand"><b>ENGINE<span>LAB</span></b><small>ПРОВЕРЬ НА ПРОЧНОСТЬ</small></div><span id="status" class="status">Готов к запуску</span><div class="header-actions"><button data-action="help" aria-label="Как играть">?</button><button data-action="settings" aria-label="Звук и настройки">⚙</button></div></header>
<section class="readings" aria-label="Показатели двигателя">${auxiliaryInstruments()}<div class="inventory-readings">${metric("oil-level", "Масло в картере", "л")}${metric("gearbox-temp", "Коробка", "°C")}</div></section>
<nav class="viewbar" aria-label="Вид двигателя"><button data-view="Normal" class="active" aria-pressed="true">Общий вид</button><button data-view="Thermal" aria-pressed="false">Температура</button><button data-view="X-Ray" aria-pressed="false">Внутренности</button></nav>
<div class="camera-tools"><button data-action="camera" data-value="Overview" aria-label="Вернуть общий ракурс">↺ Ракурс</button><button id="exploded" data-action="exploded" aria-pressed="false">Разобрать вид</button></div>
<div id="thermal-legend" class="thermal-legend" hidden><div><span>Металл −80°</span><i></i><span>150°</span></div><div><span>Труба −80°</span><i></i><span>850°</span></div><small id="thermal-readout">Температура поверхности</small></div>
<div class="mechanical-state"><span id="mechanical-summary">4 цилиндра · мотор исправен</span><div><span>Смазка <b id="lubrication-value">—</b></span><meter id="lubrication-meter" min="0" max="1" value="1"></meter><span>Детали <b id="integrity-value">100%</b></span><meter id="integrity-meter" min="0" max="1" value="1"></meter></div></div>
<div id="temperature-tooltip" class="temperature-tooltip" role="status" hidden></div><aside id="transmission-status" class="transmission-status" aria-label="Состояние коробки"><div><b>КОРОБКА</b><span id="box-oil">2.0 л</span><span id="box-health">100%</span></div><p id="box-summary">Передачи исправны</p><button data-action="camera" data-value="Transmission">Осмотреть</button><button data-action="repair-gearbox">Починить КПП</button></aside><div class="scene-hint">Вращай мышью · приближай колёсиком · нажми на цилиндр</div>
<aside id="failure-panel" class="failure-card" aria-label="Результат поломки" hidden><div class="failure-heading"><span>ПОЛОМКА</span><button data-action="failure-close" aria-label="Свернуть отчёт">×</button></div><h2 id="failure-title"></h2><p id="failure-cause"></p><details><summary>Почему это случилось</summary><ol id="failure-chain"></ol><p id="failure-fix"></p></details><div class="failure-actions"><button data-action="replay">Смотреть повтор</button><button data-action="repair" class="primary">Пересобрать</button></div></aside>
<div id="warning" class="warning" hidden></div>
<div id="replay-transport" class="replay" hidden><span>ПОВТОР</span><button id="replay-pause" data-action="replay-pause" aria-label="Пауза повтора">Ⅱ</button><input id="replay-scrub" data-action="scrub" type="range" min="0" max="1000" value="0" aria-label="Момент повтора"><select id="replay-speed" data-action="replay-speed" aria-label="Скорость повтора"><option value=".1">0.1×</option><option value=".25" selected>0.25×</option><option value="1">1×</option></select><button data-action="replay-exit" aria-label="Закрыть повтор">×</button></div>
${cockpit}
<aside id="drawer" class="drawer" aria-label="Панель настроек" hidden><div class="drawer-heading"><h2 id="drawer-title">Условия теста</h2><button data-action="close-modal" aria-label="Закрыть панель">×</button></div>
<section id="conditions-content" class="drawer-page" hidden><p class="intro">Выбери готовый опыт или выставь свои условия. Опыт пересобирает двигатель.</p><div class="experiment-grid">${Object.entries(
  experiments,
)
  .map(
    ([id, e]) =>
      `<button data-action="experiment" data-value="${id}">${e.name}</button>`,
  )
  .join(
    "",
  )}</div><p id="experiment-hint" class="experiment-hint">Все условия и детали можно менять вручную.</p><div class="settings-grid">${control("oil", "Объём масла", 0, 8, 0.1, "л")}<label class="setting"><span>Вязкость масла</span><select id="oilGrade" data-setting="oilGrade">${Object.keys(
  oilGrades,
)
  .map((x) => `<option>${x}</option>`)
  .join(
    "",
  )}</select></label>${control("coolant", "Охлаждающая жидкость", 0, 100, 1, "%")}${control("boost", "Наддув", 0, 3, 0.1, "bar")}${control("limiter", "Отсечка", 3000, 12000, 100, "RPM")}<label class="setting toggle"><input id="limiter-off" data-setting="limiter" type="checkbox">Без отсечки</label></div>${faultControls}<details class="advanced"><summary>Детали и настройка двигателя</summary><div class="settings-grid">${control("afr", "Топливная смесь", 10, 18, 0.1, "AFR")}<label class="setting toggle"><input id="fan" data-setting="fan" type="checkbox">Вентилятор</label><label class="setting toggle"><input id="oilPump" data-setting="oilPump" type="checkbox">Масляный насос</label>${Object.entries(
  slotNames,
)
  .map(
    ([slot, name]) =>
      `<label class="setting"><span>${name}</span><select id="part-${slot}" data-part="${slot}"><option value="stock">Заводская деталь</option>${parts
        .filter((p) => p.slot === slot)
        .map((p) => `<option value="${p.id}">${p.name}</option>`)
        .join("")}</select></label>`,
  )
  .join(
    "",
  )}</div></details><p class="footnote">Для полностью холодного опыта нажми «Пересобрать».</p></section>
<section id="diagnostics-content" class="drawer-page" hidden><div class="supplemental-readings">${metric("head-temp", "Головка", "°C")}${metric("boost-value", "Наддув", "bar")}${metric("drive-torque", "На колёсах", "Н·м")}</div><div class="inspection-tools"><button data-action="camera" data-value="Starter">Осмотреть стартер</button><button data-action="camera" data-value="Transmission">Осмотреть коробку</button></div><nav class="data-tabs"><button data-tab="graph" class="active">График</button><button data-tab="events">События</button><button data-tab="cylinder">Цилиндры</button></nav><div id="graph-page"><div class="graph-key"><span>Обороты / 12 000</span><span>Масло / 8 bar</span><span>Головка / 200°C</span></div><canvas id="graph" aria-label="График последних 30 секунд"></canvas><small>Последние 30 секунд · шкала 0–100%</small></div><div id="events-page" hidden><ol id="events"></ol></div><div id="cylinder-page" hidden><div class="cylinder-tabs">${[0, 1, 2, 3].map((i) => `<button data-cylinder="${i}">Цилиндр ${i + 1}</button>`).join("")}</div><div id="cylinder-detail"></div><button data-action="focus-cylinder">Рассмотреть цилиндр</button></div></section>
<section id="settings-content" class="drawer-page" hidden><label class="setting"><span>Звук</span><input id="volume" data-action="volume" type="range" min="0" max="1" step=".01" value=".35"></label><label class="setting"><span>Качество изображения</span><select id="quality" data-action="quality"><option value=".75">Экономное</option><option value="1.5" selected>Высокое</option><option value="2">Максимальное</option></select></label><div class="file-buttons"><button data-action="export">Сохранить в файл</button><button data-action="import">Загрузить файл</button></div><p id="save-status"></p></section>
<section id="help-content" class="drawer-page" hidden><p>Поверни ключ в START и удерживай или нажми S. ON включает зажигание без прокрутки; OFF выключает его. Для газа держи большую кнопку «Газ» или W: отпустишь — газ сбросится. Ползунок задаёт точный газ и остаётся в выбранном положении. Пробел ставит опыт на паузу.</p><p>Тяни рукоятку через средний паз и вставляй её в передачу. Отдельной педали сцепления нет: привод размыкается автоматически. Q/E также переключают передачи, B тормозит. N — нейтраль. Изношенные синхронизаторы переключаются медленно, сломанные зубья лишают тяги только свою передачу.</p><p>Вращай двигатель мышью, приближай колёсиком. Внутренности показывают движущиеся детали; температура окрашивает их от холодного синего до горячего красного.</p><p>При −40°C густое масло затрудняет запуск. Повторяй попытки: тепло от прокрутки сохраняется между ними. Более жидкое масло помогает.</p><p>После повреждения клапанов, прокладки или турбины можно снова попробовать завести мотор. Компрессия, мощность и звук сохраняют последствия. Заклинившие вкладыши и разрушенный кривошипный механизм стартер не провернёт. Осмотри повреждение и посмотри повтор. Пересборка восстанавливает детали и охлаждает двигатель до температуры воздуха.</p></section>
</aside><input id="import-file" type="file" accept="application/json" hidden><div id="toast" role="status" hidden></div><pre id="debug" hidden></pre>
</main>`;
