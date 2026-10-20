import type { EngineId, Setup } from "../core/types";
import { resolveTunePatch } from "../data/tuning";

export const experiments: Record<
  string,
  { name: string; hint: string; patch: Partial<Setup> }
> = {
  coldVapor: {
    name: "Пар холодного выхлопа",
    hint: "Воздух 5°C: лёгкий пар на холодном запуске должен исчезнуть после прогрева выпуска. Это не утечка антифриза.",
    patch: { ambient: 5 },
  },
  richSmoke: {
    name: "Богатая смесь — тёмный выхлоп",
    hint: "AFR 10.3. Добавь газ и сравни с исправным мотором: сажа выходит из трубы, а не из блока.",
    patch: { afr: 10.3 },
  },
  wetGasket: {
    name: "Антифриз в цилиндрах",
    hint: "Повреждена прокладка: белый плотный пар из трубы, падает запас охлаждения и компрессия. Двигатель может продолжать работать.",
    patch: { gasketCondition: 0.1 },
  },
  oilTurbo: {
    name: "Масло через турбину",
    hint: "Внутренняя утечка турбины: сизый дым из выхлопа и расход масла без обязательной лужи под мотором.",
    patch: { turboOilLeak: 0.9 },
  },
  wornPistons: {
    name: "Изношенные поршни и кольца",
    hint: "Поршневая группа 30%: масло попадает в цилиндры, появляется сизый дым, ниже компрессия и тяга.",
    patch: { pistonCondition: 0.3 },
  },
  lateIgnition: {
    name: "Позднее зажигание",
    hint: "Искра после ВМТ: меньше полезного момента, горячее выпуск. После прогрева возможны прострелы от остаточного топлива.",
    patch: { ignitionTiming: -6 },
  },
  hotMisfire: {
    name: "Пропуски в горячем выпуске",
    hint: "Искра 65%, AFR 11.5: прогрей выпуск газом. Несгоревшее топливо может вспыхивать в трубе; на холодном моторе огня быть не должно.",
    patch: { spark: 65, afr: 11.5 },
  },
  liftPops: {
    name: "Прострелы на сбросе",
    hint: "Позднее зажигание и подача топлива на сбросе. Прогрей мотор, раскрути и отпусти газ. Верни штатные настройки, чтобы сравнить с обычной отсечкой топлива.",
    patch: { ignitionTiming: -8, overrunFuel: true, afr: 11.8 },
  },
  torqueAbuse: {
    name: "Наддув против штатной КПП",
    hint: "1.8 bar, усиленное сцепление, штатные зубья 320 Н·м. Газ и тормоз во второй создают перегрузку: сравни момент с пределом КПП.",
    patch: {
      boost: 1.8,
      afr: 12.2,
      gearboxRating: 320,
      clutchRating: 850,
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
  trackBuild: {
    name: "Усиленная трековая сборка",
    hint: "1.5 bar, ковка, охлаждение и КПП 750 Н·м. Сравни разгон и температуры со штатной сборкой.",
    patch: {
      boost: 1.5,
      afr: 12.2,
      limiter: 8200,
      gearboxRating: 750,
      clutchRating: 850,
      parts: {
        rods: "forged-rods",
        pistons: "forged-pistons",
        pump: "race-pump",
        radiator: "race-radiator",
        turbo: "race-turbo",
        springs: "race-springs",
      },
    },
  },
  healthy: {
    name: "Исправный мотор",
    hint: "Заведи и вставь рычаг в первую передачу, затем добавляй газ. Привод переключается сам.",
    patch: {},
  },
  thermostatOpen: {
    name: "Термостат открыт",
    hint: "Радиатор включён с холодного запуска: зимой мотор медленно прогревается.",
    patch: { thermostat: 1, ambient: -10 },
  },
  thermostatClosed: {
    name: "Термостат закрыт",
    hint: "Малый контур работает, но радиатор не получает тепло. Перегрев появится после прогрева.",
    patch: { thermostat: 2 },
  },
  cloggedFilter: {
    name: "Забитый воздушный фильтр",
    hint: "Сравни давление впуска и тягу на больших оборотах. Холостой ход почти не меняется.",
    patch: { airFilterRestriction: 1 },
  },
  battery: {
    name: "Слабый аккумулятор",
    hint: "Заряд 15%. Сравни напряжение и скорость стартера с исправным аккумулятором.",
    patch: { batteryCharge: 15 },
  },
  misfire: {
    name: "Пропуски зажигания",
    hint: "Искра пропадает в части циклов. Слушай неровный выхлоп и следи за моментом.",
    patch: { spark: 55 },
  },
  coolantLeak: {
    name: "Течь охлаждения",
    hint: "Жидкость постепенно уходит. Температура растёт после потери охлаждения.",
    patch: { coolantLeak: 0.6 },
  },
  oilLeak: {
    name: "Течь масла",
    hint: "Масло уходит под мотор. Давление и защитная плёнка падают постепенно.",
    patch: { oilLeakRate: 0.6 },
  },
  alternator: {
    name: "Отказ генератора",
    hint: "Двигатель расходует заряд аккумулятора. Без питания искра пропадает.",
    patch: { alternator: false },
  },
  clutch: {
    name: "Пробуксовка привода",
    hint: "Автоматический привод буксует: обороты растут, а разгон слабее.",
    patch: { clutchHealth: 0.25 },
  },
  gearboxDry: {
    name: "Коробка без масла",
    hint: "Плёнка истончается, подшипники нагреваются. Двигатель и коробка ломаются независимо.",
    patch: { gearboxOil: 0 },
  },
  gearboxTeeth: {
    name: "Повреждённые зубья",
    hint: "Сколы снижают передаваемый момент. Под нагрузкой зубья продолжают разрушаться.",
    patch: { gearCondition: 0.28 },
  },
  gearboxBearings: {
    name: "Изношенные валы КПП",
    hint: "Подшипники шумят, нагреваются и могут заблокировать коробку.",
    patch: { gearboxBearingCondition: 0.22, gearboxOil: 0.4 },
  },
  gearboxSelector: {
    name: "Изношенный механизм выбора",
    hint: "Рычаг переключает медленнее. Большая разница оборотов продолжает разрушать синхронизаторы.",
    patch: { synchronizerCondition: 0.28 },
  },
  gearboxBroken: {
    name: "Сломанный механизм выбора",
    hint: "Передача не включится: осмотри погнутую вилку и почини коробку.",
    patch: { synchronizerCondition: 0.05 },
  },
  gearboxStripped: {
    name: "Срезаны зубья второй",
    hint: "Первая передача работает, вторая теряет тягу. Сравни их рычагом и осмотри сколы.",
    patch: { damagedGear: 2, gearCondition: 0.05 },
  },
  gearboxJammed: {
    name: "Заклинен вал коробки",
    hint: "Привод защиты отключает коробку. Мотор продолжает работать, но на колёсах нет тяги.",
    patch: { gearboxBearingCondition: 0.05 },
  },
  gearboxLeak: {
    name: "Течь сальника КПП",
    hint: "Отдельная лужа растёт под коробкой. Следи за её запасом масла и нагревом подшипников.",
    patch: { gearboxLeak: 1 },
  },
  mechanicalOverrev: {
    name: "Опасное понижение",
    hint: "Разгони привод и резко понизь передачу. Колёса могут перекрутить мотор даже при отсечке.",
    patch: { load: 0, boost: 1.2 },
  },
  cold: {
    name: "Мороз −40°",
    hint: "Густое масло. Держи стартер; тепло сохраняется между попытками.",
    patch: { ambient: -40, oilGrade: "20W-50" },
  },
  oil: {
    name: "Только 1 л масла",
    hint: "Недостаток масла: сравни давление, смазку и износ под нагрузкой.",
    patch: { oil: 1 },
  },
  cooling: {
    name: "Без охлаждения",
    hint: "Разгон под нагрузкой нагревает головку. Следи за температурой и компрессией.",
    patch: { coolant: 0 },
  },
  boost: {
    name: "Наддув 3 bar",
    hint: "Высокое давление в цилиндре вызывает детонацию и повреждает поршень или шатун.",
    patch: { boost: 3 },
  },
  overrev: {
    name: "Без отсечки",
    hint: "В нейтрали мотор может перекрутиться. После повреждения клапанов попробуй снова завести.",
    patch: { limiter: 0, load: 0 },
  },
  turbo: {
    name: "Турбина без насоса",
    hint: "Турбина и вкладыши теряют смазку. Следи за первым симптомом и отпусти газ.",
    patch: { oilPump: false, boost: 1.5 },
  },
};

/**
 * Resolve an experiment patch against the selected engine (W4-TUNE-001,
 * P1–P4, see `resolveTunePatch` in `src/data/tuning.ts`).
 *
 * The experiment patches are written for the turbo inline-four, so applying
 * one verbatim could take the Audi above its own limiter, put a turbo part
 * on an engine that has no turbo, or ask the supercharger for more than its
 * fixed stock ceiling. Resolving the patch here keeps every experiment
 * honest for the engine that is actually loaded.
 *
 * An unknown experiment id resolves to an empty patch; the coordinator
 * ignores an unknown experiment before it gets here.
 */
export function resolveExperimentPatch(
  experimentId: string,
  engineId: EngineId,
): Partial<Setup> {
  const experiment = experiments[experimentId];
  if (!experiment) return {};
  return resolveTunePatch(experiment.patch, engineId);
}
