# S85 reconstruction: implementation and remaining acceptance

The later exhaust reconstruction and its current verification are documented in
[`s85-exhaust-reconstruction.md`](s85-exhaust-reconstruction.md). Counts and
header-routing descriptions below describe the first integrated stage, PR22.

18 October 2026. Branch `codex/s85-full-remaster`, base `5be4a30`.

**The full remaster is not complete.** The current engine remains an authored,
photo-guided model. No factory CAD, acquired scan or rights-cleared S85 audio is
included. Passing software checks does not establish factory dimensional
accuracy or perceptual sound identity. The game still uses its existing S85
procedural sound until a real recording bank is supplied and verified.

## Reference study and asset decision

Before changing geometry, the following BMW photographs were examined:

- [P0015118, exposed trumpets/front](https://www.press.bmwgroup.com/global/photo/detail/P0015118/basic-engine-with-exposed-intake-trumpets-06/2004?language=en).
- [P0015810, top without collectors](https://www.press.bmwgroup.com/deutschland/photo/detail/P0015810/bmw-m5-v10-motor-von-oben-ohne-luftfilter-09-2004).
- [P0015808, complete assembly in BMW's M5 history](https://www.press.bmwgroup.com/spain/photo/compilation/T0444221ES/la-historia-del-bmw-m5).
- BMW M Engines training material, pages 18–22 and 36–37: block/bedplate,
  heads, timing/VANOS and throttle operating linkage. The BMW document is
  [reproduced by ShiftBMW](https://www.shiftbmw.com/wp-content/uploads/2022/11/03_M-Engines.pdf).
- [BMW M engine overview](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m-engines.html)
  for S85 identity/specification context.

The complete photograph supports broad moulded collector faces with rolled
shoulders, rather than the former inflated domes. The training illustrations
support shaped castings and an operating linkage along each five-throttle bank.
The dimensions used here are authored approximations, not measurements extracted
from BMW drawings. Reference photographs/PDFs are not redistributed in the game.

[DomiWorks' S85 scan](https://www.domi-works.com/products/bmw-s85b50-v10-engine)
was considered. Its non-watertight STL is sold as scan data; embedded-game
redistribution permission and suitability were not established. No scan was
acquired or incorporated. Other model searches did not establish a suitable,
licensed detailed engine asset.

The user confirmed that no licensed recordings are available.
[Sweet SFX's E60 library](https://www.sweetsfx.com/product/bmw-m5-e60-v10/)
is an acquisition candidate, not an included asset. Its listed car has modified
exhaust, intake and tuning; even acquiring it would not establish stock-car
sound. Its [licence](https://www.sweetsfx.com/licensing/) and the intended
distribution must be checked before inclusion. Previews, YouTube downloads and
audio extracted from games were not used.

## Geometry and materials changed

- Rebuilt collector roof sections and front shoulder proportions, retaining the
  mounting perimeter and using the same surface for seams, clips and emblems.
- Rebuilt the upper block profile around five bore positions per bank. The
  lower skirt remains planar throughout the rod rupture envelope so existing
  physical breach geometry and rewind remain valid.
- Added a closed, shallow relief to the timing cover and replaced its round
  wire-like perimeter with a seated flat cast land. Cam/chain containment stays
  covered by the existing clearance tests.
- Seated core plug bosses against the actual sculpted casting with build-time
  raycasts. There are no new per-frame raycasts.
- Added two bank throttle actuators, mounting brackets, electrical connections,
  ten spindle levers, ball joints, bank rods and actuator pushrods. All follow
  the existing actual throttle angle, including the moving rod endpoints.
- Reduced lacquer-like collector reflections and adjusted S85 polymer,
  aluminium casting and header roughness/normal response. Existing licensed
  textures and the existing lighting/shadows/contact shading are retained.
  No new bitmap textures or rendering passes are introduced.

These changes do not establish a complete, measured reconstruction of every
rear casting, exhaust collector, port, fastener or accessory. The headers retain
the prior clearance-tested authored routing; factory equal-length packaging is
not claimed. No turbocharger or supercharger is added to the S85.

## Recorded audio contract

`src/audio/s85-recordings.ts` exports `approvedS85Recordings = undefined`.
With this default the original procedural PCM and audio graph are retained.
Generated test tones exist only inside the browser verification script; they
are not S85 recordings or shipped game assets.

A future `S85RecordingBank` declares:

| Field | Units / requirement |
| --- | --- |
| `engineId` | Exact `bmw-s85` |
| `configuration` | Recording car modifications, exhaust/intake, microphone perspective |
| `rights` | Author, licence, HTTPS source, attribution; `embeddedUse` and `verified` must be boolean `true` |
| clip `id`, `role`, `url` | Unique ID; startup/idle/low/mid/high/deceleration; local `/assets/audio/s85/` resource |
| clip `rpm` | Measured rev/min, 0 only for startup; idle-to-high coverage for powered and overrun sets |
| clip `load` | Normalized 0–1 recorded load |
| clip `gain` | Linear calibration gain, greater than 0 and at most 2 |
| `loopStart`, `loopEnd` | Seconds in decoded PCM, aligned by the asset author; absent for startup |

All roles and usable idle-to-high RPM anchors are required. Loop bounds are
checked against decoded resources; missing, silent, invalid or non-finite audio
rejects the whole bank. Runtime checks cannot prove that a legal declaration is
true: documentary permission must be reviewed before approving a bank.

The player crossfades adjacent RPM/load takes with equal-power weights, limits
transposition to 2/3–1.5, uses actual RPM/load/ECU cut and gates off healthy
recordings for actual mechanical/combustion damage. Oil supply deficit alone is
not treated as a broken engine. Stateful procedural shaft, impacts, damage and
afterfire remain audible. Startup is an event; pause, stop, repair and engine
swap retire voices. Loading is asynchronous and atomic for the bank.

Decoded peaks calibrate headroom for overlapping takes. A bounded output bus
also contains the combined recorded tone and procedural transients when a bank
is configured. I4/Audi keep their original graph. AudioFrame's optional
`recordedTone` is a runtime 0–1 tonal handoff (default 0), not a new save field.

No simulation, Setup, SaveData v1 or replay schema fields change. First 935
impact IDs, names, parent relationships and local position/quaternion frames
match the base exactly; 54 linkage zones are appended (989 total), using the
existing intake damage/temperature system. Existing wounds can look different
on reshaped surfaces. Animation continues to use actual RPM, crank angle and
throttle, without independent engine health.

## Runtime evidence

`scripts/s85-remaster-smoke.mjs` records full-scene front/rear/top/left/right and
three-quarter images, explicitly isolated engine counterparts, collector-removed
linkage inspection, X-Ray and 390×844 layout. Full-scene shots retain workshop
obstructions; isolated inspection removes stand accessories/workshop to expose
the engine. Collector removal occurs only in the named inspection images.

Local, ignored captures are in `artifacts/s85-full-remaster/`:

- `before-*.png` and `after-*.png`: matched angles, inspected visually.
- `after-isolated-front.png`, `after-isolated-rear.png`,
  `after-isolated-left.png`, `after-isolated-right.png`,
  `after-isolated-top.png`, `after-isolated-three-quarter.png`.
- `after-collectors-removed-throttle-0.png` / `-1.png`: linkage motion.
- `after-cutaway.png`, `after-phone.png`.
- `operation/metrics.json`: real UI starter/throttle/release/gears/repair;
  warmed fixture, idle 792 rpm, ECU cut observed at 8239.8 rpm, release 4945.6
  rpm, second gear selected, boost 0 and audio/state RPM equal. Page errors: 0.

Visual inspection and focused tests found no new detached linkage or
surface-mounted hardware in the inspected poses. Existing path/rotation tests
and damage browser checks also pass. This is bounded inspection, not a proof
of zero mesh intersections anywhere in the entire authored engine.

Matched phone render counters (scene and additional passes, not FPS):
380→393 geometries, 47→47 textures, 1617→1723 draw calls (+6.6%),
1,337,521→1,430,737 triangles (+7.0%). The added mechanical detail costs GPU
work; no performance improvement is claimed. Repeated engine swaps stabilize
at 394 geometries / 47 textures after warming and exercising damage.

Browser graphics checks exercise pointer hits on both banks, physical rupture,
oil spray/puddle, repair/rewind, tuning and repeated swaps: no page errors.
Nine minified AudioWorklet/fallback cases are bit-exact, finite, bounded, with
silent stopped tails. Six recording-player browser cases pass, including invalid
duration rejection, pause/swap/startup, loud crossfade and combined headroom;
combined peak 0.771, silent tails, no page errors. These checks validate audio
software, not authentic S85 listening quality.

Final stable-tree checks: `npm test -- --no-file-parallelism` **621/621 in 70
files**, `npm run typecheck`, `npm run harness` **7/7**, and `npm run build` pass.
Build retains the existing over-500-kB chunk warning. Independent review found
and reproduced three recording-path defects: cold-start oil supply incorrectly
disabling healthy recordings, truthy string rights flags and excessive combined
peak level. All three were corrected with regression coverage before this run.

## Remaining acceptance

1. Acquire recordings with documented redistribution rights and suitable real
   S85 configuration. Author actual loop points/anchors, calibrate and listen
   through start/idle/load sweeps/8250 rpm/release and damage transitions.
2. Confirm model fidelity against additional detailed rear/underside and
   dimensional references, or acquire a suitable distributable detailed asset.
   Current photos and tests do not establish factory-exact surfaces or routing.
3. Repeat final multi-angle and listening acceptance with those actual assets.

The changes are an integrated foundation, not satisfaction of the user's full
visual-and-audio acceptance criteria. Do not close the full-remaster goal on
the strength of automated checks.
