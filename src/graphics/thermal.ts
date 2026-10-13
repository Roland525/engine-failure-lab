import * as T from "three";
import type { ZoneName } from "./geometry";
import type { EngineState } from "../core/types";

const engine = { min: -80, max: 150, stops: [-80, 20, 80, 110, 150] };
const exhaust = { min: -80, max: 850, stops: [-80, 100, 350, 600, 850] };
const colors = [0x21477d, 0x287e94, 0x478958, 0xc49b38, 0xc64028].map(
  (v) => new T.Color(v),
);

/** Exhaust hardware needs its own scale: engine metal saturates at 150°C. */
export function getThermalRange(zone: ZoneName) {
  return zone === "exhaust" || zone === "turbo" ? exhaust : engine;
}
export function getThermalColor(
  zone: ZoneName,
  temperature: number,
  target = new T.Color(),
) {
  const { stops } = getThermalRange(zone);
  let index = 0;
  while (index < stops.length - 2 && temperature > stops[index + 1]) index++;
  const mix = T.MathUtils.clamp(
    (temperature - stops[index]) / (stops[index + 1] - stops[index]),
    0,
    1,
  );
  return target.copy(colors[index]).lerp(colors[index + 1], mix);
}
export const thermalColor = getThermalColor;

export interface SurfaceTemperature {
  label: string;
  temperature: number;
}

/** Choose visible solid surfaces, allowing diagnostic glass to be picked through. */
export function visibleSurfaceHit(hits: T.Intersection[]) {
  return hits.find(({ object }) => {
    for (let parent: T.Object3D | null = object; parent; parent = parent.parent)
      if (!parent.visible) return false;
    if (!(object instanceof T.Mesh)) return false;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    return materials.some(
      (material) => material.visible && material.opacity >= 0.15,
    );
  });
}

/** Metadata follows the intersected component, not its proximity to a bore. */
export function temperatureForObject(
  object: T.Object3D,
  state: EngineState,
): SurfaceTemperature | undefined {
  let zone: ZoneName | undefined;
  let cylinder = -1;
  let gearbox = false;
  let electrical = false;
  let clutch = false;
  let boxBearing = false;
  let temperatureSystem: string | undefined;
  let label = "";
  for (let parent: T.Object3D | null = object; parent; parent = parent.parent) {
    zone ??= parent.userData.zone;
    if (cylinder < 0 && parent.userData.cylinder >= 0)
      cylinder = parent.userData.cylinder;
    gearbox ||= !!parent.userData.gearbox;
    electrical ||= !!parent.userData.electrical;
    clutch ||= !!parent.userData.clutch;
    boxBearing ||= !!parent.userData.boxBearing;
    temperatureSystem ??= parent.userData.temperatureSystem;
    // A generic unnamed submesh should use its zone's readable component name
    // instead of inheriting the entire powertrain assembly's title.
    if (
      !label &&
      parent.name &&
      (parent.userData.zone || parent.userData.cylinder >= 0)
    )
      label = parent.name;
  }
  // No electrical surface temperature is simulated; do not misrepresent
  // the battery or insulated cable as engine block metal.
  if (!zone || electrical) return undefined;
  const local = state.cylinders[Math.max(0, cylinder)];
  const names: Record<ZoneName, string> = {
    head: "Головка блока",
    block: cylinder >= 0 ? "Гильза" : "Блок цилиндров",
    oil: "Масляный контур",
    coolant: "Контур охлаждения",
    turbo: "Корпус турбины",
    exhaust: "Металл выпуска",
    piston: "Поршень",
    rod: "Шатун",
    bearing: cylinder >= 0 ? "Вкладыш" : "Коленвал",
    valve: "Клапан",
    other: boxBearing
      ? "Подшипник вала коробки"
      : clutch
        ? "Диск сцепления"
        : gearbox
          ? "Коробка передач"
          : "Навесное оборудование",
  };
  const componentNames: Record<string, string> = {
    "Water-jacket block casting": "Блок цилиндров",
    "Multi-layer head gasket": "Прокладка головки",
    "Cylinder head casting": "Головка блока",
    "Ribbed valve cover": "Клапанная крышка",
    "Wet sump oil pan": "Поддон двигателя",
    "Oil filler cap": "Маслозаливная крышка",
    "Spin-on oil filter": "Масляный фильтр",
    "Intake plenum": "Впускной коллектор",
    "Compressor scroll housing": "Корпус компрессора",
    "Hot turbine scroll housing": "Корпус турбины",
    "Aluminum radiator": "Радиатор",
    "Coolant expansion tank": "Расширительный бачок",
    "Rounded twin-shaft gearbox casting": "Картер коробки",
    "Bored gearbox end casting": "Крышка коробки",
    "Gearbox inspection cover": "Крышка коробки",
    "Clutch bellhousing": "Картер сцепления",
    "Clutch friction disc": "Диск сцепления",
    "Air filter housing": "Корпус воздушного фильтра",
    "Air filter lid": "Крышка воздушного фильтра",
    "Filtered air to compressor inlet": "Впуск перед компрессором",
    "Front-mounted charge-air intercooler": "Интеркулер",
    "Compressor outlet to intercooler": "Патрубок наддува",
    "Intercooler outlet to throttle": "Патрубок после интеркулера",
    "Electronic throttle body": "Дроссельный узел",
    "Throttle butterfly": "Дроссельная заслонка",
    "Thermostat outlet housing": "Корпус термостата",
    "Thermostat valve": "Клапан термостата",
    "Thermostat small-circuit bypass": "Малый контур охлаждения",
    "Coolant pump housing": "Водяной насос",
    "Fuel injection rail": "Топливная рампа",
  };
  const temperatures: Record<ZoneName, number> = {
    head: state.headTemp,
    block: state.blockTemp,
    oil: state.oilTemp,
    coolant: state.coolantTemp,
    turbo: state.turboTemp,
    exhaust: state.exhaustTemp,
    piston: local.temp,
    rod: local.bearingTemp ?? state.oilTemp,
    bearing:
      cylinder >= 0 ? (local.bearingTemp ?? state.oilTemp) : state.oilTemp,
    valve: state.headTemp,
    other: boxBearing
      ? (state.transmission?.bearingTemp ?? state.gearboxTemp)
      : clutch
        ? (state.clutchTemp ?? state.gearboxTemp)
        : gearbox
          ? state.gearboxTemp
          : state.blockTemp,
  };
  const temperature =
    temperatureSystem === "intake"
      ? (state.intakeTemp ?? temperatures[zone])
      : temperatureSystem === "radiator"
        ? (state.radiatorTemp ?? state.coolantTemp)
        : temperatures[zone];
  if (!Number.isFinite(temperature)) return undefined;
  return {
    label:
      (/^Gear (\d) (output|layshaft) wheel$/.test(label)
        ? `Шестерня ${label.split(" ")[1]}-й передачи`
        : boxBearing
          ? "Подшипник вала коробки"
          : componentNames[label]) ??
      `${names[zone]}${cylinder >= 0 && zone !== "exhaust" ? ` ${cylinder + 1}` : ""}`,
    temperature,
  };
}
