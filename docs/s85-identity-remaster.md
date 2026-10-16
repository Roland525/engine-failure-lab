# S85 identity: limits and current pass

The user rejected previous small-detail passes. Base `dac2dbe`, branch
`codex/s85-identity-remaster`. This pass changes the S85 pressure source,
cam-cover silhouette, header proximity and engine inspection camera. It does
not establish a factory-identical engine or recorded E60 sound.

## References and assets

- BMW's [M5 recordings dated December 2004](https://www.press.bmwgroup.com/global/audio/topic/4274/m5?forceSitePreference=DESKTOP)
  remain reference audio; no BMW recording is shipped as a game sample.
- BMW's [S85 training manual](https://manuals.plus/m/fd95a930c590e80545f7dbed332c1203a695e8d77d6fe9ed9db7cfb0bdd6ee0b.pdf)
  and factory complete-engine photograph from `s85-casting-fidelity.md` inform
  geometry. They are not factory CAD or calibrated microphone measurements.
- [DomiWorks S85 scan](https://www.domi-works.com/products/bmw-s85b50-v10-engine)
  is a paid non-watertight STL. Game redistribution permission has not been
  established; it was not bought or included.
- [Sweet SFX E60 V10 library](https://www.sweetsfx.com/product/bmw-m5-e60-v10/)
  is a potential licensed recording source, not an acquired asset.
- The popular [Aquaphobic S85 GTA pack](https://www.gta5-mods.com/vehicles/bmw-s85-v10-engine-sound-oiv-add-on-fivem-sound)
  explicitly uses Forza/NFS recordings and disallows unauthorized reuploads;
  it is not included. A free download does not grant reuse rights.

## What changed

S85-only pressure fronts are shorter and more defined, and the intake excitation
has a second finite valve-flow front. Cylinder timing, 90/54 degree spacing,
bank routing, combustion cut, overrun pumping, faults and gain envelopes retain
their existing state inputs. No sustained independent oscillator is added.
The procedural output remains an approximation, not a recording. I4 and Audi
source paths are unchanged; the intentional S85 hash change is documented in
the Audi regression fixture rather than removing the assertion.

Matched 48 kHz procedural captures live under ignored `artifacts/s85-identity/audio/`.
At 7500 RPM the capture's filtered 900–4000/under250 amplitude ratio changes
2.30 → 2.94; RMS .111 → .115, peak .373 → .410 at volume .65. This demonstrates
a spectrum change without a large level jump, not a BMW recognition score.
The existing BMW recordings lack matched RPM/load/microphone information;
subjective equivalence remains unverified.

Cam-cover longitudinal lobes are more pronounced, while remaining outside
the mechanism. The silver casting tone is slightly darker and the exhaust
primary lane moves inward from Z1.8 to1.65. The more ambitious interleaved
layout was rejected because it crossed tubes; original separated heights and
merge endpoints remain. This is a bounded silhouette correction, not a full
remodel or proven equal-length factory exhaust reconstruction.

New **Мотор крупно** camera action crops the test-cell exhaust/gearbox and
frames the engine. It becomes the initial S85 camera on engine switching;
Overview still fits the whole bench. Responsive resizing uses the close
camera's own framing ratio. The action reuses the existing camera handler and
registered ScanLine icon. No simulation/save/replay contract changes, new
texture assets or dependency changes.

## Verification

Matched normal before/after side/front/top/three-quarter/X-Ray/mobile captures:
`artifacts/s85-identity/`. Explicit close desktop/phone and overview captures
check normal scene framing and mobile tool separation. No assembly elements
are hidden for these captures. S85 worklet/fallback browser checks pass eight
cases with exact PCM parity, bounded output and silent stopped tails. Existing
graphics smoke exercises pointer hits, rupture/oil/puddle/rewind and model swaps.
Final full suite: 609/609 tests across 67 files; typecheck, harness 7/7 and build passed. Independent source review found no blockers; its suggested close-camera pending-resize regression was added and passes. A too-dark cam-cover candidate failed the unchanged silver-casting assertion and was corrected before the final full run.
