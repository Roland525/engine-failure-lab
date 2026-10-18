import type { AudioFrame } from "./engine-audio";
import {
  canUseS85Recordings,
  s85RecordingMix,
  validateS85RecordingBank,
  type S85RecordingBank,
  type S85RecordingClip,
} from "./s85-recordings";

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Only used when a recording bank is configured. Bound the combined recorded
 * and procedural transient bus, while the legacy no-bank graph stays exact. */
export function createS85RecordingOutput(
  context: BaseAudioContext,
  destination: AudioNode,
) {
  const input = context.createGain(),
    limiter = context.createWaveShaper();
  input.gain.value = 0.25;
  const curve = new Float32Array(8193);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = 0.86 * Math.tanh((4 * x) / 0.86);
  }
  limiter.curve = curve;
  limiter.oversample = "2x";
  input.connect(limiter);
  limiter.connect(destination);
  return input;
}

/** Runtime resources only: none of this graph, its playheads or its buffers
 * enter saves/replays. All target speeds and gates come from AudioTimeline. */
export class S85RecordingPlayer {
  private readonly bank: S85RecordingBank;
  private readonly master: GainNode;
  private readonly abort = new AbortController();
  private buffers = new Map<string, AudioBuffer>();
  private loops = new Map<string, Voice>();
  private startup?: Voice;
  private pending?: Promise<boolean>;
  private disposed = false;
  private ready = false;
  private calibration = 1;

  constructor(
    private context: BaseAudioContext,
    bank: S85RecordingBank,
    destination: AudioNode,
  ) {
    validateS85RecordingBank(bank);
    this.bank = structuredClone(bank);
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(destination);
  }

  /** A failed/missing clip rejects the WHOLE bank; never quietly play a partial
   * library and stretch its remaining clip over the absent RPM ranges. */
  load(): Promise<boolean> {
    if (this.pending) return this.pending;
    if (this.ready) return Promise.resolve(true);
    if (this.disposed) return Promise.resolve(false);
    this.pending = (async () => {
      const files = new Map<string, Promise<AudioBuffer>>();
      const decoded = await Promise.all(
        this.bank.clips.map(async (clip) => {
          if (!files.has(clip.url))
            files.set(
              clip.url,
              (async () => {
                const response = await fetch(clip.url, {
                  signal: this.abort.signal,
                });
                if (!response.ok)
                  throw new Error(`S85 recording unavailable: ${clip.id}`);
                return this.context.decodeAudioData(
                  await response.arrayBuffer(),
                );
              })(),
            );
          const buffer = await files.get(clip.url)!;
          if (
            buffer.numberOfChannels < 1 ||
            buffer.numberOfChannels > 2 ||
            buffer.duration <= 0 ||
            (clip.loopEnd !== undefined && clip.loopEnd > buffer.duration)
          )
            throw new Error(
              `S85 recording duration/channels invalid: ${clip.id}`,
            );
          return [clip.id, buffer] as const;
        }),
      );
      if (this.disposed) return false;
      this.buffers = new Map(decoded);
      let maximum = 0;
      for (const clip of this.bank.clips) {
        const buffer = this.buffers.get(clip.id)!;
        let peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel);
          for (const sample of samples) {
            if (!Number.isFinite(sample))
              throw new Error("Non-finite S85 recording PCM");
            peak = Math.max(peak, Math.abs(sample));
          }
        }
        if (peak < 1e-6)
          throw new Error("Silent S85 recording cannot replace the engine");
        maximum = Math.max(maximum, peak * clip.gain);
      }
      // At most 2 RPM x 2 load takes, with sum(weights) <= 2. Reserve half
      // scale for mechanical/transient overlay and interpolation overshoot.
      this.calibration = Math.min(1, 0.5 / (2 * maximum));
      this.ready = true;
      return true;
    })()
      .catch(() => {
        this.buffers.clear();
        this.ready = false;
        return false;
      })
      .finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }

  private voice(clip: S85RecordingClip, loop: boolean): Voice {
    const source = this.context.createBufferSource(),
      gain = this.context.createGain();
    source.buffer = this.buffers.get(clip.id)!;
    source.loop = loop;
    if (loop) {
      source.loopStart = clip.loopStart!;
      source.loopEnd = clip.loopEnd!;
    }
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.master);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(this.context.currentTime, loop ? clip.loopStart! : 0);
    return { source, gain };
  }

  private target(param: AudioParam, value: number, duration = 0.025) {
    const now = this.context.currentTime;
    // cancelAndHold preserves the actual current envelope during rapid pedal
    // changes; resetting from AudioParam.value caused discontinuous ramps.
    param.cancelAndHoldAtTime(now);
    param.linearRampToValueAtTime(value, now + duration);
  }

  /** Return true only while recordings actually own the healthy engine tone. */
  update(frame: AudioFrame) {
    if (!this.ready || this.disposed) return false;
    if (!canUseS85Recordings(frame)) {
      this.reset();
      return false;
    }
    if (
      frame.starterEdge! > 0 &&
      frame.starterEngaged &&
      frame.status === "CRANKING"
    ) {
      this.stopStartup();
      const clip = this.bank.clips.find((c) => c.role === "startup")!;
      const voice = this.voice(clip, false);
      this.startup = voice;
      this.target(voice.gain.gain, clip.gain, 0.012);
      const ended = voice.source.onended;
      voice.source.onended = (e) => {
        ended?.call(voice.source, e);
        if (this.startup === voice) this.startup = undefined;
      };
    }
    if (!frame.starterEngaged || frame.status !== "CRANKING")
      this.stopStartup();
    const mix = s85RecordingMix(this.bank, frame);
    const active = mix.length > 0 || !!this.startup;
    this.target(
      this.master.gain,
      active
        ? Math.min(1, Math.max(0, frame.volume)) *
            this.calibration *
            (frame.overrun || frame.combustionCut
              ? 0.4
              : 0.38 +
                0.62 * Math.min(1, Math.max(0, frame.load ?? frame.throttle)))
        : 0,
    );
    if (mix.length && !this.loops.size) {
      for (const clip of this.bank.clips)
        if (clip.role !== "startup")
          this.loops.set(clip.id, this.voice(clip, true));
    }
    const targets = new Map(mix.map((v) => [v.id, v]));
    for (const clip of this.bank.clips) {
      const voice = this.loops.get(clip.id);
      if (!voice) continue;
      const target = targets.get(clip.id);
      if (target) this.target(voice.source.playbackRate, target.rate, 0.018);
      this.target(voice.gain.gain, target ? target.weight * clip.gain : 0);
    }
    if (!active) this.reset();
    return active;
  }

  private stop(voice: Voice) {
    this.target(voice.gain.gain, 0, 0.018);
    voice.source.stop(this.context.currentTime + 0.02);
  }
  private stopStartup() {
    if (this.startup) {
      this.stop(this.startup);
      this.startup = undefined;
    }
  }
  reset() {
    this.target(this.master.gain, 0, 0.018);
    this.stopStartup();
    for (const voice of this.loops.values()) this.stop(voice);
    this.loops.clear();
  }
  dispose() {
    if (this.disposed) return;
    this.reset();
    this.disposed = true;
    this.ready = false;
    this.abort.abort();
    this.buffers.clear();
    this.master.disconnect();
  }
}
