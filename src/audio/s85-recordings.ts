import type { AudioFrame } from "./engine-audio";

export type S85RecordingRole =
  "startup" | "idle" | "low" | "mid" | "high" | "deceleration";
export interface S85RecordingClip {
  id: string;
  role: S85RecordingRole;
  /** Measured recording RPM (rev/min), 0 for the non-looping startup event. */
  rpm: number;
  /** Normalized recorded load, used to select independently recorded load takes. */
  load: number;
  url: string;
  /** Linear calibration gain, not loudness normalization in the audio callback. */
  gain: number;
  /** Seconds in the decoded file, aligned to a complete firing cycle. */
  loopStart?: number;
  loopEnd?: number;
}
export interface S85RecordingBank {
  engineId: "bmw-s85";
  /** Identify modifications, microphone perspective and exhaust configuration. */
  configuration: string;
  rights: {
    author: string;
    license: string;
    sourceUrl: string;
    attribution: string;
    embeddedUse: boolean;
    verified: boolean;
  };
  clips: readonly S85RecordingClip[];
}
export interface S85RecordingVoice {
  id: string;
  weight: number;
  rate: number;
}

/** No rights-cleared S85 recordings have been supplied/acquired. Do not put
 * previews, extracted game audio or synthesized test signals in this bank. */
export const approvedS85Recordings: S85RecordingBank | undefined = undefined;

const roles: readonly S85RecordingRole[] = [
  "startup",
  "idle",
  "low",
  "mid",
  "high",
  "deceleration",
];
const finite = (n: number) => Number.isFinite(n);
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));

export function validateS85RecordingBank(bank: S85RecordingBank) {
  if (bank.engineId !== "bmw-s85" || !bank.configuration?.trim())
    throw new Error("S85 recording engine/configuration required");
  const rights = bank.rights;
  if (
    rights?.embeddedUse !== true ||
    rights.verified !== true ||
    ![
      rights.author,
      rights.license,
      rights.attribution,
      rights.sourceUrl,
    ].every((s) => typeof s === "string" && s.trim()) ||
    !/^https:\/\//.test(rights.sourceUrl)
  )
    throw new Error(
      "Verified S85 recording rights and source attribution required",
    );
  const ids = new Set<string>();
  for (const c of bank.clips) {
    if (!c.id || ids.has(c.id) || !roles.includes(c.role))
      throw new Error("Unique recording identity and valid role required");
    ids.add(c.id);
    if (
      !/^\/assets\/audio\/s85\/[A-Za-z0-9_./-]+\.(wav|ogg|mp3|flac)$/.test(
        c.url,
      ) ||
      c.url.split("/").some((p) => p === ".." || p === ".")
    )
      throw new Error("Recording resource must be a local S85 audio asset");
    if (
      !finite(c.rpm) ||
      c.rpm < 0 ||
      c.rpm > 8500 ||
      !finite(c.load) ||
      c.load < 0 ||
      c.load > 1 ||
      !finite(c.gain) ||
      c.gain <= 0 ||
      c.gain > 2
    )
      throw new Error("Invalid recording RPM/load/gain");
    if (c.role === "startup") {
      if (c.loopStart !== undefined || c.loopEnd !== undefined || c.rpm !== 0)
        throw new Error("Startup must be an unlooped event");
    } else if (
      c.rpm < 600 ||
      !finite(c.loopStart!) ||
      !finite(c.loopEnd!) ||
      c.loopStart! < 0 ||
      c.loopEnd! - c.loopStart! < 0.05
    )
      throw new Error("Valid loop points in seconds and measured RPM required");
  }
  for (const role of roles)
    if (!bank.clips.some((c) => c.role === role))
      throw new Error(`S85 ${role} recording missing`);
  // Each load take at each anchor is selected separately by the mixer. Validate
  // coverage by RPM so no absent middle range becomes one giant pitch shift.
  for (const decel of [false, true]) {
    const rpms = [
      ...new Set(
        bank.clips
          .filter((c) =>
            decel
              ? c.role === "deceleration"
              : c.role !== "deceleration" && c.role !== "startup",
          )
          .map((c) => c.rpm),
      ),
    ].sort((a, b) => a - b);
    if (
      rpms[0] > 1000 ||
      rpms[rpms.length - 1] < 7000 ||
      rpms.some((r, i) => i > 0 && r / rpms[i - 1] > 2.2)
    )
      throw new Error(
        "Recording anchors must cover idle to high RPM without wide pitch gaps",
      );
  }
}

/** A healthy recording must not conceal missing combustion or damaged exhaust.
 * The state-driven synth remains authoritative for those operating conditions. */
export function canUseS85Recordings(f: AudioFrame) {
  return (
    f.engineId === "bmw-s85" &&
    f.audible &&
    f.volume > 0 &&
    !f.seized &&
    finite(f.rpm) &&
    finite(f.load ?? 0) &&
    finite(f.throttle) &&
    !(f.exhaustLeak! > 0) &&
    !(f.exhaustRestriction! > 0) &&
    !(f.gasketLeak! > 0.01) &&
    !(f.wear > 0.15) &&
    !(f.knock > 0) &&
    // Oil supply deficit is not mechanical failure: a healthy cold starter has
    // no pump pressure yet. Its state-driven dry/shaft texture stays in the
    // synth overlay; actual part damage below still retires healthy recordings.
    !f.cylinderCompression?.some((p) => !finite(p) || p < 0.95) &&
    // Power also includes commanded injection/ignition. Zero on real ECU cut
    // or during cranking must not be mistaken for a broken cylinder.
    !(
      !(f.overrun || f.combustionCut || f.status === "CRANKING") &&
      f.cylinderPower?.some((p) => !finite(p) || p < 0.98)
    ) &&
    ![f.bearingKnock, f.valveTick, f.pistonSlap].some((a) =>
      a?.some((n) => n > 0.02),
    )
  );
}

function neighboringWeights(
  values: readonly number[],
  value: number,
  rpm = false,
) {
  if (value <= values[0]) return [[values[0], 1]];
  if (value >= values[values.length - 1])
    return [[values[values.length - 1], 1]];
  const hi = values.findIndex((v) => v >= value),
    a = values[hi - 1],
    b = values[hi];
  if (value === b) return [[b, 1]];
  // Only crossfade in the range where BOTH recordings reproduce the actual
  // engine speed with at most 1.5x transposition. No detuned secondary loop.
  const low = rpm ? Math.max(a, b / 1.5) : a;
  const high = rpm ? Math.min(b, a * 1.5) : b;
  const t = clamp((value - low) / (high - low));
  return [
    [a, Math.cos((t * Math.PI) / 2)],
    [b, Math.sin((t * Math.PI) / 2)],
  ].filter(([, w]) => w > 1e-8);
}

export function s85RecordingMix(
  bank: S85RecordingBank,
  f: AudioFrame,
): S85RecordingVoice[] {
  if (!canUseS85Recordings(f) || f.status !== "RUNNING" || f.rpm < 400)
    return [];
  const decel = !!(f.overrun || f.combustionCut);
  const clips = bank.clips.filter((c) =>
    decel
      ? c.role === "deceleration"
      : c.role !== "deceleration" && c.role !== "startup",
  );
  const rpms = [...new Set(clips.map((c) => c.rpm))].sort((a, b) => a - b);
  const voices: S85RecordingVoice[] = [];
  for (const [rpm, rpmWeight] of neighboringWeights(rpms, f.rpm, true)) {
    const takes = clips.filter((c) => c.rpm === rpm);
    const loads = [...new Set(takes.map((c) => c.load))].sort((a, b) => a - b);
    for (const [load, loadWeight] of neighboringWeights(
      loads,
      clamp(f.load ?? f.throttle),
    )) {
      const clip = takes.find((c) => c.load === load)!;
      voices.push({
        id: clip.id,
        weight: rpmWeight * loadWeight,
        rate: clamp(f.rpm / rpm, 2 / 3, 1.5),
      });
    }
  }
  return voices;
}
