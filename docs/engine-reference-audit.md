# Engine reference and verification record

## BMW S85 — factory fidelity pass, 16 October 2026

The user requests closer real-engine likeness before the next engine. Previous passing tests establish regressions/operation, not visual or acoustic identity.

| Item | Reference | Implementation status |
| --- | --- | --- |
| 90° V10, ten throttles, four cams / forty valves | BMW training / factory photographs | Rig and actual desktop/cutaway/phone inspected after dimension changes |
| Bore 92 mm; stroke 75.2 mm | BMW M engine data | Existing bore/stroke ratio verified |
| Cylinder pitch 98 mm; rod length 140.7 mm; piston compression height 27.4 mm | BMW December 2004 M6 press kit, same S85 as M5 | Actual mesh/animation now 98 / 140.7 / 27.399999 mm; old measured values 110.0714 / 118.2857 / 25.4643 |
| Peak torque 520 Nm at 6100; 373 kW at 7750; limit 8250 rpm | BMW factory specifications | Existing actual simulation fixtures; other curve points remain calibrated interpolation |
| Aluminium-silicon running surfaces without separate cylinder bushes | BMW TIS | Integrated bore surfaces; no removable-liner claim |
| Cast aluminium head covers; primary chain drives intake cam, exhaust driven by reversing gear pair | BMW S85 training, pp. 18–23 | Corrected material, opposite rotation and lobe phases; gear clocking independent of valve timing; closed timing chest |
| Intake valve head 35 mm, exhaust 30.5 mm, stems 5 mm | BMW press kit / training | Actual meshes corrected; healthy-cycle valve/crown gap minimum 3.8128 mm, authored squish margin 1.2 mm (not a claimed BMW tolerance) |
| Top/front/stripped-engine/head/exhaust layout | BMW P0015115, P0015147, P0015139, P0015140 and BMW M engine-bay image | Matched desktop/front/top/cutaway/fluids/phone captures inspected; outer contours, bank stagger and casting margins remain authored |
| Sound at start, idle/rev blips and drive-past | BMW recordings PA0003655/54/53/52, 3 December 2004 | Audited 16 October; operating-point match and subjective identity remain unverified |

Sources:

- [BMW M6 press kit, December 2004: shared S85 engine](https://www.press.bmwgroup.com/usa/article/attachment/T0017405EN_US/34639)
- [BMW M engine data/photos](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m-engines.html)
- [BMW-authored S85 TIS, mirrored](https://workshop-manuals.com/bmw/5_series_e60/m5_s85_sal/6_si_techniques/11__engine_%28s85%29/2_sbt__s85b50_engine_e60_e61_m5_e63_e64_m6/page_3869/)
- [BMW S85 training manual, mirrored](https://bmwrepairguide.com/virtual-library/technical-training/ST505-E60-M5-Complete-Vehicle.pdf)
- [BMW 2005 S85 Engine training, 59 pages, mirrored](https://manuals.plus/m/fd95a930c590e80545f7dbed332c1203a695e8d77d6fe9ed9db7cfb0bdd6ee0b.pdf)
- [BMW M5 audio](https://www.press.bmwgroup.com/global/audio/topic/4274/m5?forceSitePreference=DESKTOP)

Absolute outer dimensions, ECU maps, materials/process tolerances and an identical recorded sound are not established by these checks. The dished chamber roof is illustrative; its volume is not a verified S85 combustion-chamber volume or compression-ratio reconstruction. Do not invent measurements or label the model factory CAD.

Review caught a modulo-wrapped sixth crank support and initially coincident gear teeth; both corrected with regressions. Actual Normal-view screenshots also exposed tooth tips outside the old timing chest; the case now encloses the rims with a hollow rear wall and ray-tested front/side coverage. On matched camera/view, render calls remain 851; triangles 572280 → 603416 (+5.44%), geometry resources 319 → 321, textures 38. Local screenshots/metrics are ignored in artifacts/s85-reference. Healthy kinematics, damage/rupture/oil/rewind/tuning and engine swaps were exercised in the browser. No new simulation, save or audio contract fields in this S85 pass.

### Bounded sound comparison, 16 October

The source MP3s were decoded in browser memory, with 0.5-second windows and a 16384-point Hann FFT (50% overlap, stereo mid, disjoint energy bands). The source named “idling” includes rev blips and edited fades. PA0003655 at 3–4 seconds has 3.72–6.16% of energy above 4 kHz; current fixed-7500-RPM synthesis has 0.236% (6000 RPM: 0.163%). This is a real difference between the excerpts, not an established error at matched RPM/load: microphone, recording chain, processing and operating point are undocumented. No arbitrary hiss/EQ patch was made to force these figures to agree. Do not describe this audit as proof of a BMW-identical sound.

Current PCM clips (idle/3000/6000/7500/coast), machine-readable analysis and a short explicitly unmatched A/B are local ignored artifacts in engine-visual-response/artifacts/s85-factory-audit. Fresh audio checks: 51 tests and eight actual Chrome worklet/fallback cases, maximum PCM difference zero. These prove stability and serialization parity, not human recognition.

## Audi A7 C7 3.0 TFSI, July 2010 European specification

Reference identity: early mechanically supercharged V6, not the later turbocharged EA839 or facelift power variant. Audi-authored July 2010 sheet specifies 2995 cc, 84.5 × 89 mm, compression 10.3:1, 220 kW / nominal 300 PS at 5250–6500, 440 Nm at 2900–4500, four valves per cylinder and two charge-air coolers. The launch press release places the belt-driven compressor in the 90° valley and gives up to 0.8 bar boost. Preserve the laboratory's five-speed gearbox rather than claiming the complete A7/S tronic drivetrain.

- [Audi technical sheet, July 2010, mirrored](https://biz-file.com/f/1109/A7_Sportback_3_0_TFSI_Technical_Data.pdf)
- [Audi A7 launch release](https://audi-mediacenter.pl/komunikat,10376,elegancja-w-wielkim-stylu-%E2%80%93-audi-a7-sportback.html)
- [Eaton R1320 rotor technology](https://www.eaton.com/us/en-us/catalog/engine-solutions/tvs-r1320.html)

The Audi sheet lists 8.1 litres including filter; distinguish this published capacity from any separately documented service-change amount. Nominal 300 PS and published 220 kW are rounded factory labels; do not silently change conversion arithmetic to force equality.

[Audi-authored SSP 437, mirrored](https://www.audiclub.fi/audifinns/filedata/fetch?id=1873564) establishes the early EA837 architecture: firing order 1–4–3–6–2–5, permanently belt-driven compressor at 2.5 times crank speed, counter-rotating four-lobe rotors with 160-degree twist, bypass recirculation and two integrated charge-air coolers. Its CAJA/A6 power and compression figures are not the A7 calibration. The factory A7 sheet's 6500 rpm is the upper rated-power point, not documented ECU fuel cut; any laboratory speed limit must be labelled as a bench calibration until an A7-specific source establishes it. Training pages 6, 20 and 22 were visually inspected for the complete assembly and charger housing. Local research images/PDF are ignored artifacts, not game assets.

### Implemented model and limits

`audi-ea837` is a dedicated six-cylinder engine/profile; 440 Nm plateau and 220 kW plateau are tested at settled warm full load. Brake-torque reconstruction includes the mechanical compressor drive loss. The actual rotor RPM/phase/bypass are recorded, including cranking, ignition-off coast and fuel cut. Intake and separate belt impacts affect the real charge/drive; turbo spool, turbine temperature/failures and turbo oil leakage are excluded. Inertia, losses and thermal/cooling scales are calibrated laboratory parameters, not measured Audi ECU maps.

The independent V6 rig uses the published 84.5-mm bore, 89-mm stroke, 90-mm centres, 153-mm rods and 18.5-mm bank stagger (SSP437); the existing bench gearbox/exhaust infrastructure remains authored laboratory equipment. Outer housing contours, rotor radius/length and smooth lobe profile, piston compression height and chamber roofs are procedural approximations. The rotor clearance check does not establish a production Eaton conjugate CAD or an exact compressor efficiency map.

### Compatibility contract

- `EngineId`: new `audi-ea837`; missing ID still means legacy I4, unknown save IDs are rejected. SaveData remains version 1, existing saved settings/parts remain accepted.
- Optional `EngineState.superchargerRpm` is rotor RPM; `superchargerAngle` is wrapped radians (0–2π); `superchargerBypass` is normalized (0 closed, 1 open). Missing/non-Audi defaults are 0 / 0 / 1. Replay captures these actual fields by value. AudioFrame carries optional RPM/bypass with the same defaults; rendering does not infer a healthy drive from crank RPM when telemetry is absent.
- New recorded impact target `supercharger-belt` is accepted only on Audi. Drive condition derives from those impacts; no independent compressor-health scalar is introduced. Intake damage and belt damage remain separate.
- EngineSpec adds induction kind and calibrated inertia/friction/thermal/cooling/dyno/stress scales, plus `valveLimit` in RPM. Existing I4/S85 constants are preserved; Audi's 7800 mechanical threshold and 7000 laboratory limiter are not sourced production failure/ECU thresholds.
- Audi oil accepts the published 8.1-litre inventory, with a 12-litre sandbox input bound. The old I4 8-litre and S85 12-litre bounds remain unchanged. Five-speed gearing is the existing laboratory drivetrain.
  - **Superseded 2026-10-20** by `docs/DECISIONS.md` → "SaveData v1 — the oil and
    limiter bounds": the 8/12 litre band is no longer the oil input's maximum. The
    engine spec's `oilCapacity` is the single source of truth (4.5 / 9.3 / 8.1 L),
    and the band survives only as the range SaveData v1 *accepts* so that existing
    files are never rejected. See the decision note for the migration.
- No new package, backend, currency, career, publication or tunnel setting.

Audio has a distinct six-cylinder pulse schedule and compressor order driven by supplied rotor telemetry, separate from the I4 and S85 paths. Eight legacy stereo PCM fixtures, including a changing-RPM sweep, retain exact hashes; 10 Audi and eight legacy Chrome minified-worklet/fallback cases match sample-for-sample. The actual integrated game recording covers START, acceleration, gears 1–2–3, lift-off and pause: 6.91 seconds at 48 kHz, peak 0.243, RMS 0.0644, pause tail exactly zero, no page/processor errors. All 967 actual frames retain six cylinders and exactly 2.5× crank RPM on an intact drive. The procedural sound has not been established identical to a recorded Audi or by a human listening comparison. Local procedural WAV/JSON are ignored artifacts in engine-visual-response/artifacts/audio-audi.
