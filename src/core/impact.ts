/** Hammer contacts use SI units and the struck component's undeformed local frame.
 * Renderers own hit testing; simulation owns validation, damage and event IDs.
 */
export type ImpactPart =
  | "oil-pan" | "valve-cover" | "block" | "head" | "radiator"
  | "intake" | "turbo" | "exhaust" | "gearbox" | "fan-shroud";
export type ImpactVector = [number, number, number];
export interface HammerContact {
  part: ImpactPart;
  point: ImpactVector;
  /** Outward-facing surface normal, in the same local frame as point. */
  normal: ImpactVector;
  /** Hammer velocity direction into the surface, not a camera ray in world space. */
  direction: ImpactVector;
  /** Kinetic energy in joules; accepted range (0, 150]. */
  energy: number;
}
export type ImpactMaterial = "sheet-steel" | "cast-aluminium" | "cast-iron" | "thin-aluminium" | "polymer";
export interface ImpactProfile {
  material: ImpactMaterial;
  thickness: number;
  /** Approximate plastic work threshold for a 24 mm hammer face, joules. */
  yieldEnergy: number;
  fractureEnergy: number;
  maxDepth: number;
  brittle: boolean;
}
/** Tuned reduced-order response, not finite-element/fracture physics. */
export const impactProfiles: Readonly<Record<ImpactPart, ImpactProfile>> = {
  "oil-pan": { material: "sheet-steel", thickness: .0012, yieldEnergy: 6, fractureEnergy: 85, maxDepth: .018, brittle: false },
  "valve-cover": { material: "cast-aluminium", thickness: .003, yieldEnergy: 32, fractureEnergy: 65, maxDepth: .001, brittle: true },
  block: { material: "cast-iron", thickness: .009, yieldEnergy: 260, fractureEnergy: 320, maxDepth: .0003, brittle: true },
  head: { material: "cast-aluminium", thickness: .008, yieldEnergy: 180, fractureEnergy: 240, maxDepth: .0005, brittle: true },
  radiator: { material: "thin-aluminium", thickness: .00035, yieldEnergy: 1.5, fractureEnergy: 22, maxDepth: .022, brittle: false },
  intake: { material: "cast-aluminium", thickness: .003, yieldEnergy: 30, fractureEnergy: 60, maxDepth: .001, brittle: true },
  turbo: { material: "cast-iron", thickness: .006, yieldEnergy: 150, fractureEnergy: 220, maxDepth: .0004, brittle: true },
  exhaust: { material: "sheet-steel", thickness: .0015, yieldEnergy: 10, fractureEnergy: 110, maxDepth: .014, brittle: false },
  gearbox: { material: "cast-aluminium", thickness: .005, yieldEnergy: 95, fractureEnergy: 150, maxDepth: .0007, brittle: true },
  "fan-shroud": { material: "polymer", thickness: .003, yieldEnergy: 8, fractureEnergy: 35, maxDepth: .003, brittle: true },
};
export interface ImpactScar {
  part: ImpactPart;
  point: ImpactVector;
  normal: ImpactVector;
  radius: number;
  depth: number;
  /** Accumulated local integrity loss, [0, 1]. */
  damage: number;
  hits: number;
  kind: "scuff" | "dent" | "crack" | "puncture";
}
export interface HammerImpact {
  id: number;
  time: number;
  contact: HammerContact;
  material: ImpactMaterial;
  thickness: number;
  normalEnergy: number;
  scar: ImpactScar;
  /** Incremental integrity loss, not total accumulated damage. */
  damageDelta: number;
  sound: { gain: number; frequency: number; decay: number };
}
/** Optional runtime fields: old snapshots remain valid; repair replaces state. */
export interface ImpactState {
  impactSequence?: number;
  lastImpact?: HammerImpact;
  impactScars?: ImpactScar[];
  impactCoolantLeak?: number;
  impactOilLeak?: number;
  impactGearboxLeak?: number;
  impactIntakeLeak?: number;
  impactFanDamage?: number;
}
function unit(v: unknown): ImpactVector | null {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) return null;
  const length = Math.hypot(...v);
  if (length < 1e-8) return null;
  return v.map(x => x / length) as ImpactVector;
}
export function validateContact(input: HammerContact): HammerContact | null {
  if (!input || !Object.hasOwn(impactProfiles, input.part) ||
      !Number.isFinite(input.energy) || input.energy <= 0 || input.energy > 150 ||
      !Array.isArray(input.point) || input.point.length !== 3 ||
      !input.point.every(x => Number.isFinite(x) && Math.abs(x) <= 10)) return null;
  const normal = unit(input.normal), direction = unit(input.direction);
  if (!normal || !direction) return null;
  const incidence = -normal.reduce((sum, x, i) => sum + x * direction[i], 0);
  if (incidence <= 0) return null;
  return { ...input, point: [...input.point], normal, direction };
}
/** Deterministic, non-mutating response. Repeated hits must share a local patch. */
export function resolveHammerImpact(
  input: HammerContact, id: number, time: number, previous?: ImpactScar,
): HammerImpact | null {
  const contact = validateContact(input);
  if (!contact) return null;
  const profile = impactProfiles[contact.part];
  const incidence = Math.max(0, -contact.normal.reduce((sum, x, i) => sum + x * contact.direction[i], 0));
  const normalEnergy = contact.energy * incidence * incidence;
  const nearby = previous?.part === contact.part &&
    Math.hypot(...contact.point.map((x, i) => x - previous.point[i])) < previous.radius + .012 &&
    contact.normal.reduce((sum, x, i) => sum + x * previous.normal[i], 0) > .75;
  const old = nearby ? previous : undefined;
  const damage = old?.damage ?? 0;
  const work = Math.max(0, normalEnergy - profile.yieldEnergy * (1 - damage * .35));
  // Work hardening/saturation stops unlimited growth; castings chip/crack, not crumple.
  const depth = Math.min(profile.maxDepth, (old?.depth ?? 0) +
    (profile.brittle ? 0 : work / profile.yieldEnergy * profile.thickness * .6 *
      (1 - (old?.depth ?? 0) / profile.maxDepth)));
  const damageDelta = Math.min(1 - damage, profile.brittle
    ? Math.max(0, normalEnergy - profile.fractureEnergy * .45) / profile.fractureEnergy * .28
    : work / profile.fractureEnergy * .22);
  const totalDamage = damage + damageDelta;
  const kind = profile.brittle
    ? totalDamage >= .22 ? "crack" : "scuff"
    : totalDamage >= .55 && depth > profile.thickness * 2 ? "puncture"
      : depth > .0001 ? "dent" : "scuff";
  const radius = Math.min(.045, .012 + Math.sqrt(depth * profile.thickness) * 2);
  const scar: ImpactScar = {
    part: contact.part, point: old ? [...old.point] : [...contact.point],
    normal: old ? [...old.normal] : [...contact.normal],
    radius, depth, damage: totalDamage, hits: (old?.hits ?? 0) + 1, kind,
  };
  return {
    id, time, contact, material: profile.material, thickness: profile.thickness,
    normalEnergy, scar, damageDelta,
    sound: {
      gain: Math.min(1, Math.sqrt(contact.energy / 80)) * (.3 + incidence * .7),
      frequency: profile.material === "polymer" ? 180 : profile.brittle ? 1700 : 650,
      decay: profile.material === "polymer" ? .035 : profile.brittle ? .09 : .18,
    },
  };
}
