import { shifterMarkup } from "./shifter";
import { dial, pedal, warningLamps } from "./instruments";

export const faultControls = `<details class="advanced" open><summary>Питание и неисправности</summary><div class="settings-grid">${[
  ["batteryCharge", "Заряд аккумулятора", 100, 1, "%"],
  ["spark", "Исправность зажигания", 100, 1, "%"],
  ["coolantLeak", "Течь охлаждения", 1, 0.05, ""],
  ["oilLeakRate", "Течь масла", 1, 0.05, ""],
  ["airFilterRestriction", "Засор воздушного фильтра", 1, 0.05, ""],
  ["gearboxOil", "Масло коробки", 3, 0.1, "л"],
  ["gearboxLeak", "Течь коробки", 1, 0.05, ""],
  ["damagedGear", "Передача для дефекта", 5, 1, ""],
  ["gearCondition", "Состояние зубьев", 1, 0.05, ""],
  ["gearboxBearingCondition", "Подшипники коробки", 1, 0.05, ""],
  ["synchronizerCondition", "Механизм выбора", 1, 0.05, ""],
]
  .map(
    ([id, label, max, step, unit]) =>
      `<label class="setting"><span>${label}<small>${unit}</small></span><input id="${id}" data-setting="${id}" type="number" min="${id === "damagedGear" ? 1 : 0}" max="${max}" step="${step}"></label>`,
  )
  .join(
    "",
  )}<label class="setting"><span>Термостат</span><select id="thermostat" data-setting="thermostat"><option value="0">Исправен</option><option value="1">Заклинил открытым</option><option value="2">Заклинил закрытым</option></select></label><label class="setting toggle"><input id="batteryConnected" data-setting="batteryConnected" type="checkbox">Аккумулятор подключён</label><label class="setting toggle"><input id="alternator" data-setting="alternator" type="checkbox">Генератор работает</label></div><p class="footnote">Меняй условия на работающем моторе. Давление, плёнка, нагрев и износ реагируют со временем.</p></details>`;

export const cockpit = `<footer class="control-deck cockpit">
  <div class="cockpit-row">
    <section class="instrument-cluster" aria-label="Приборная панель">
      <div class="dials">${dial("tach", "ТАХОМЕТР", "×1000 RPM", 12000, 12)}${dial("speedo", "СПИДОМЕТР", "km/h", 240, 12)}</div>
      ${warningLamps()}<div class="cluster-strip"><span id="dashboard-gear">N</span><span id="battery-reading">12.6 V</span><span id="clutch-reading">Коробка исправна</span></div>
    </section>
    <section class="ignition-module" aria-label="Ключ зажигания">
      <span class="control-label">ЗАЖИГАНИЕ</span>
      <div class="key-labels"><span>OFF</span><span>ON</span><span>START</span></div>
      <button id="starter" class="ignition-key" aria-label="Ключ START: удерживай для запуска или S" aria-pressed="false"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="43" fill="#11191d" stroke="#72818b" stroke-width="4"/><circle cx="50" cy="50" r="28" fill="#56636b" stroke="#aab7bd" stroke-width="2"/><g id="key-shape" transform="rotate(-40 50 50)"><path d="M43 20h14v44H43z" fill="#c9d0d1"/><path d="M34 49h32v37H34z" fill="#182229" stroke="#80909b" stroke-width="2"/><path d="M40 56h20M40 63h20M40 70h20" stroke="#46565f" stroke-width="2"/></g></svg></button>
      <span id="starter-label">Ключ · OFF</span>
      <div class="key-buttons"><button id="stop" data-action="stop" aria-label="Ключ OFF: выключить зажигание">OFF</button><button data-action="ignition" aria-label="Ключ ON: включить зажигание">ON</button></div>
    </section>
    <section class="shifter-module" aria-label="Механическая коробка передач">
      <span class="control-label">5 ПЕРЕДАЧ · АВТОПРИВОД</span>
      ${shifterMarkup}
      <select id="gear" data-action="gear" aria-label="Передача" class="accessible-gear"><option value="0">N</option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join("")}</select>
      <span id="shift-feedback">Тяни рычаг · Q/E</span>
    </section>
    <section class="pedal-box" aria-label="Педали">${pedal("brake", "Тормоз", "B")}${pedal("gas", "Газ", "W")}</section>
    <div class="cockpit-actions"><button data-action="conditions">Условия</button><button data-action="diagnostics">Диагностика</button><button id="report" data-action="report" hidden>Поломка</button><button data-action="repair" class="repair" title="Восстановить детали и температуры">↺ Пересобрать</button><div><button id="pause" data-action="pause" aria-label="Пауза">Ⅱ</button><select id="speed" data-action="speed" aria-label="Скорость симуляции"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option></select></div></div>
  </div>
  <div class="environment-row"><label class="ambient-control"><span>Воздух <small>°C</small></span><input id="ambient" data-setting="ambient" type="number" min="-80" max="120" step="1" value="20" aria-label="Температура воздуха"><button data-action="ambient" data-value="-40">−40°</button><button data-action="ambient" data-value="20">+20°</button></label><label class="pedal precise-throttle"><span>Точный газ <strong id="throttle-value">0%</strong></span><input id="throttle" data-action="throttle" type="range" min="0" max="100" value="0" aria-label="Газ"></label><label class="deck-load"><span>Нагрузка <strong id="load-value"></strong></span><input id="load" data-action="load" type="range" min="0" max="100" step="1" aria-label="Нагрузка стенда"></label></div>
  <div class="start-info" id="start-info">Поверни ключ в START и удерживай / S</div>
</footer>`;
