import { shifterMarkup } from "./shifter";
import { dial, pedal, speedoScale, warningLamps } from "./instruments";
import { defaultSetup } from "../data/catalog";

const faultInputs = (fields: [string, string, number, number, string][]) =>
  fields
    .map(
      ([id, label, max, step, unit]) =>
        `<label class="setting"><span>${label}<small>${unit}</small></span><input id="${id}" data-setting="${id}" type="number" min="${id === "damagedGear" ? 1 : 0}" max="${max}" step="${step}"></label>`,
    )
    .join("");
export const faultControls = `<details id="conditions-faults" class="conditions-group" name="conditions-groups"><summary><span>Неисправности<small>Течи, питание и износ коробки</small></span></summary><div class="conditions-body"><details id="faults-engine" class="experiment-group" name="fault-groups"><summary>Питание и двигатель</summary><div class="settings-grid">${faultInputs(
  [
    ["batteryCharge", "Заряд аккумулятора", 100, 1, "%"],
    ["spark", "Исправность зажигания", 100, 1, "%"],
    ["coolantLeak", "Течь охлаждения", 1, 0.05, ""],
    ["oilLeakRate", "Течь масла", 1, 0.05, ""],
    ["airFilterRestriction", "Засор воздушного фильтра", 1, 0.05, ""],
  ],
)}<label class="setting"><span>Термостат</span><select id="thermostat" data-setting="thermostat"><option value="0">Исправен</option><option value="1">Заклинил открытым</option><option value="2">Заклинил закрытым</option></select></label><label class="setting toggle"><input id="batteryConnected" data-setting="batteryConnected" type="checkbox">Аккумулятор подключён</label><label class="setting toggle"><input id="alternator" data-setting="alternator" type="checkbox">Генератор работает</label></div></details><details id="faults-gearbox" class="experiment-group" name="fault-groups"><summary>Коробка передач</summary><div class="settings-grid">${faultInputs(
  [
    ["gearboxOil", "Масло коробки", 3, 0.1, "л"],
    ["gearboxLeak", "Течь коробки", 1, 0.05, ""],
    ["damagedGear", "Передача для дефекта", 5, 1, ""],
    ["gearCondition", "Состояние зубьев", 1, 0.05, ""],
    ["gearboxBearingCondition", "Подшипники коробки", 1, 0.05, ""],
    ["synchronizerCondition", "Механизм выбора", 1, 0.05, ""],
  ],
)}</div></details><p class="footnote">Давление, смазка, нагрев и износ реагируют со временем.</p></div></details>`;

export const cockpit = `<footer class="control-deck cockpit">
  <div class="cockpit-row">
    <section class="instrument-cluster" aria-label="Приборная панель">
      <div class="dials">${dial("tach", "ТАХОМЕТР", "×1000 RPM", 12000, 12)}${dial("speedo", "СПИДОМЕТР", "km/h", speedoScale(defaultSetup).maximum, 12)}</div>
      ${warningLamps()}<div class="cluster-strip"><span id="dashboard-gear">N</span><span id="battery-reading">12.6 V</span><span id="clutch-reading">Коробка исправна</span></div>
    </section>
    <section class="ignition-module" aria-label="Запуск и зажигание">
      <span class="control-label">Двигатель</span>
      <div class="key-labels"><span>OFF</span><span>ON</span><span>START</span></div>
      <button id="starter" class="ignition-key" aria-label="Запустить двигатель: удерживать" title="Удерживай для запуска двигателя. S — ручной стартер." aria-pressed="false"><i data-lucide="power" aria-hidden="true"></i><span>ЗАПУСК</span></button>
      <span id="starter-label">Зажигание выкл.</span>
      <div class="key-buttons"><button id="stop" data-action="stop" aria-label="Заглушить двигатель" title="Выключить двигатель и зажигание"><i data-lucide="square" aria-hidden="true"></i><span>Стоп</span></button><button data-action="ignition" aria-label="Включить зажигание" title="Включить зажигание без запуска двигателя"><i data-lucide="key-round" aria-hidden="true"></i></button></div>
    </section>
    <section class="shifter-module" aria-label="Механическая коробка передач">
      <span class="control-label">Коробка передач</span>
      ${shifterMarkup}
      <select id="gear" data-action="gear" aria-label="Передача" class="accessible-gear"><option value="0">N</option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join("")}</select>
      <span id="shift-feedback">Нейтраль</span>
    </section>
    <section class="pedal-box" aria-label="Педали">${pedal("brake", "Тормоз", "B")}${pedal("gas", "Газ", "W")}</section>
    <div class="cockpit-actions"><button data-action="conditions"><i data-lucide="sliders-horizontal" aria-hidden="true"></i><span>Условия опыта</span></button><button data-action="diagnostics" title="График, события и состояние цилиндров"><i data-lucide="activity" aria-hidden="true"></i><span>Диагностика</span></button><button id="report" data-action="report" hidden><i data-lucide="triangle-alert" aria-hidden="true"></i><span>Поломка</span></button><button data-action="repair" class="repair" title="Восстановить двигатель, коробку и температуру"><i data-lucide="wrench" aria-hidden="true"></i><span>Восстановить</span></button><div><button id="pause" data-action="pause" aria-label="Пауза" title="Пауза"><i data-lucide="pause" aria-hidden="true"></i></button><select id="speed" data-action="speed" aria-label="Скорость симуляции"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option></select></div></div>
  </div>
  <div class="environment-row"><label class="pedal precise-throttle"><span>Газ <strong id="throttle-value">0%</strong></span><input id="throttle" data-action="throttle" type="range" min="0" max="100" value="0" aria-label="Газ" title="Зафиксировать положение газа"></label><div class="driveline-readout"><span>Момент / предел КПП</span><strong id="gear-rating">0 / 320 Н·м</strong></div></div>
  <div class="start-info" id="start-info">Поверни ключ в START и удерживай / S</div>
</footer>`;
