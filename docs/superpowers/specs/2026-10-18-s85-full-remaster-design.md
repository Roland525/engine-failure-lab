# S85B50 reconstruction design

User brief: 18 October 2026. Base: `5be4a30`, `origin/main`.
The user approved reconstruction of the exterior around the existing working
simulation, plus a separate recording-layer player; licensed recordings are
not currently available. This document is the reviewable technical design.

## Acceptance

The finished engine must be mechanically recognizable as the naturally
aspirated E60 S85B50. No turbocharger or supercharger. Compare the assembled
model with factory photographs, including front, rear, top and both sides.
Detail counts and passing tests do not establish likeness. Do not describe
procedural audio as authentic recorded S85 sound. The full goal stays open
until the significant visual AND audio defects are resolved.

## Evidence and baseline

Factory references examined in BMW PressClub:

- [P0015118, exposed intake trumpets, front](https://www.press.bmwgroup.com/global/photo/detail/P0015118/basic-engine-with-exposed-intake-trumpets-06/2004?language=en).
- [P0015810, top without air collectors](https://www.press.bmwgroup.com/deutschland/photo/detail/P0015810/bmw-m5-v10-motor-von-oben-ohne-luftfilter-09-2004).
- [P0015808, complete engine, three-quarter](https://www.press.bmwgroup.com/spain/photo/compilation/T0444221ES/la-historia-del-bmw-m5).
- [BMW technical overview](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m-engines.html): 4,999 cm3, 92.0 x 75.2 mm, 507 hp at 7,750 rpm, 520 Nm.

Baseline runtime captures: ignored `artifacts/s85-full-remaster/before-*.png`
in the primary checkout, produced by `scripts/s85-casting-smoke.mjs` at
localhost:5194. No page errors; 380 geometries and 47 textures in that capture.
The current smooth, elongated collector domes and oversized simplified front
casting shapes dominate the image. These need shape reconstruction before
additional fasteners. Full rear/opposite-side captures are still required.

Existing 92 mm bore, 98 mm cylinder pitch, 140.7 mm rod length, bank angle,
firing sequence and 8,250 rpm limiter should be retained. Photo-based exterior
dimensions remain authored estimates; they must not be presented as factory CAD.

## Geometry architecture

Keep `S85EngineModel` as the coordinator, its animation transforms and the real
`EngineState` as the only source of operating/damage state. Rebuild exterior
surfaces in focused geometry modules, retaining existing mesh-local origins and
the order of the first 935 registered impact zones. Append any new zones.

1. Sculpt each collector from explicit cross-sections, with a broad moulded
   upper face, distinct shoulders, end taper, lower seam and correctly seated
   inlet. Avoid an inflated cylindrical silhouette. Fit existing emblem and
   retaining hardware to the actual resulting surface.
2. Rework each bank's front timing chest as a cast enclosure with a mechanically
   plausible flange, phaser reliefs and connected lower case. Existing cam and
   chain swept volumes remain clear. Place black upper covers according to the
   factory assembly, rather than adding independent decorative blocks.
3. Reconcile cam covers, head/block silhouette and sump against the references.
   Route all ten intake paths into the inboard head faces, all exhaust primaries
   from the outboard ports into the collectors. Preserve hollow bore surfaces.
4. Inspect the complete accessory drive, brackets, electrical loom, hoses and
   mountings from all sides; move/remove unsupported or intersecting decoration.
   Use the existing belt-tangent geometry and actual crank-angle animation.

Where a changed shape invalidates a wound's appearance, document that limitation
without silently reassigning the saved numeric part identifier. If keeping an
origin is insufficient, add an explicit compatibility mapping before replacement.

## Materials and rendering

Use the existing licensed local maps, physical UV scale and shared texture cache.
Give moulded black polymer, cast alloy, machined lands, steel exhaust and rubber
different roughness/normal responses. Remove broad, chrome-like highlights from
castings while keeping machined highlights readable. Avoid fake photograph
lighting baked into base colour. Changes should be S85-specific unless the
shared change is demonstrably correct for the other engines too.

Retain existing contact/AO and shadow architecture. Compare warmed draw calls,
triangles, texture counts and frame timing at matched cameras. No per-frame
geometry rebuilding or build-time inspection raycasts in the render loop.

## Recorded audio architecture and rights

Introduce a separate S85 recording-layer player behind `EngineAudio`, driven by
the same `AudioTimeline` frame. Use independent startup, idle, low-, mid- and
high-rpm, and overrun recordings, with RPM anchors and load metadata. Blend
neighboring RPM layers with continuous equal-power weights; restrict pitch
scaling to nearby anchors. Startup is an event, not a looping running layer.
Fuel cut, pause, stop, replay, rebuild and engine swaps must mute/retire layers
correctly. Keep actual damage transients, missing combustion and exhaust damage
audible rather than replacing their behavior with a healthy recording.

The recording manifest records source URL, author, licence, engine/configuration,
anchor rpm, load, loop points in seconds and channel/gain metadata. No third-party
audio is enabled or shipped without validated rights. A manifest that has no
approved samples must not masquerade as a completed recording replacement.
Legacy I4 and Audi synthesis remain unchanged.

[Sweet SFX M5 E60 V10](https://www.sweetsfx.com/product/bmw-m5-e60-v10/)
is a candidate, not an acquired source. Its published file list identifies a
Wroteck exhaust, stage-1 tune and carbon intake: label this configuration if used,
and do not call it a stock exhaust. Confirm embedded-game distribution rights and
usable under-load coverage before purchase/import. Previews are not reusable assets.

[DomiWorks S85 scan](https://www.domi-works.com/products/bmw-s85b50-v10-engine)
is a paid, non-watertight STL, not a verified game-ready licensed asset. Published
information does not establish redistribution rights. It can only be used after
those rights and suitability are confirmed. No purchase is authorized.

## Contracts and compatibility

Keep `Setup`, `EngineState`, SaveData v1 and replay schema intact unless a later
review establishes an unavoidable need. Recording manifests and decoded buffers
are runtime resources, never save data. Their absent/default state is no acquired
recordings. RPM remains rev/min, angles radians, volume normalized 0..1, loop
points seconds. Existing oil-pressure/film distinction and mechanical seizure
rules remain authoritative. Rendering must not introduce separate health.

## Verification and integration

Add regressions for actual attachment/clearance defects before their fixes.
Capture matched front/rear/top/left/right and three-quarter views, including
the normal complete scene and explicitly labelled isolated inspection views.
Check moving parts through a full 720-degree cycle, X-Ray, damage on both banks,
rewind, repair, engine swaps and mobile controls.

Test the recording mixer with original test signals for crossfade continuity,
RPM-anchor selection, load/overrun behavior and silent stopped tails. These
signals test software; they are never claimed to be S85 recordings. Real-audio
listening from idle to limiter and throttle release remains pending until actual
licensed samples exist.

Run `npm test`, `npm run typecheck`, `npm run harness`, `npm run build` and runtime
graphics checks on the final changed tree. Review changes, commit, open a private
repository PR and integrate verified work according to project instructions.
Do not publish the game or alter repository visibility. Report commit, files,
verification, screenshots, integration state and unresolved acceptance criteria.
