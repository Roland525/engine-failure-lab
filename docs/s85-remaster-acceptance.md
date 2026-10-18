# S85 full remaster — acceptance remains open

18 October continuation: the user explicitly asks to proceed without acquired
assets if rights are an obstacle. Source acquisition is now optional for ongoing
authored development, not a reason to stop geometry work. The external-source
statements below describe the earlier audit, not a mandatory purchase gate.
[Rear assembly reconstruction](s85-rear-assembly.md) supersedes the generic
clutch/adapter evidence below; original rear bank and exhaust fidelity and real
recorded sound still require honest acceptance. No unauthorized media is used.

This is the acceptance audit for the original full-remaster request, not a
redefinition of success around the implemented stages. Tests do not establish
factory visual fidelity or authentic sound. The current model is authored from
photographs; the current audio remains procedural.

## Evidence and outstanding work

| Requested result | Current evidence | Acceptance |
| --- | --- | --- |
| Study multiple real S85 photographs before authoring | BMW P0015118 front/trumpets, P0015810 top, P0015808 three-quarter, P0015116 rear; BMW M Engines training; original7836402 manifold photographs | Done for the implemented stages |
| Original S85 proportions and mechanical arrangement | Correct 90°/ten-cylinder layout and documented bore/stroke/spacing; photo-guided collectors and bank profiles | Partial: a verified high-fidelity external model is still required |
| Both banks, valve covers, plenums and ten throttles | Present, actual throttle drives ten linkages; five-angle captures | Present, exterior fidelity not fully accepted |
| Accessory drive, block and exhaust | Present; return bends, open flanges and hardware; actual triangle/pipe clearance checks | Partial: rear castings, bank-specific factory routing and catalysts remain inaccurate or unverified |
| Bolts, brackets, hoses, wiring, clamps and connections | Added in prior stages; compatible impact zones | Present, not proof every attachment is factory correct |
| No forced induction or fictional engine components | S85 has no turbo/supercharger; actual boost0 | Pass for forced induction; retained five-speed test-cell gearbox is explicitly not E60 SMG |
| Avoid inaccurate generic geometry; seek a licensed asset if needed | Generic rear bank faces/clutch assembly remain obvious in the rear image | Not accepted; asset acquisition is the next fidelity route |
| No floating parts or accidental intersections anywhere | Specific header, stud, reducer and shaft/adapter defects fixed and tested | Not proven for the entire assembly at every operating state |
| No pipes through solid engine parts | Primary paths checked against actual engine/accessory triangles after deliberate port seats | Covered region passes; complete exhaust/catalyst acceptance remains open |
| Correct belts, pulleys, accessories and attachments | Existing mechanical drive tests and multiangle inspection retained | Partial; not a measured factory assembly comparison |
| Inspect from all camera directions | Front/rear/top/both sides, three-quarter, X-Ray and390px runtime captures | Inspection performed; remaining discrepancies recorded, not waived |
| Realistic PBR aluminium, steel, paint, rubber and plastic | Existing licensed CC0 maps, differentiated material responses and S85 roughness/normal/reflection adjustments | Implemented; full visual acceptance remains open |
| Resolution, normal maps and reflections | Existing1024px normals/512px colour and roughness; physical UV scale | No new high-resolution imported engine asset; not a claim of maximum fidelity |
| Shadows, AO and contact shading | Existing directional/environment/contact shading retained | Present, no new claim of comprehensive geometry AO |
| Sharp detail with reasonable rendering cost | Batched hardware; matching phone draw/resource counters recorded | More detail costs more triangles; no FPS improvement claimed |
| Real S85 licensed recordings replace current sound | `approvedS85Recordings` is still `undefined` | Blocked by missing source recordings/rights; not implemented |
| Startup/idle/low/mid/high/deceleration layers | Recording manifest/mixer/player supports and validates all roles | Infrastructure only; no real recordings loaded |
| Smooth RPM/load transitions and authentic V10 character | Browser/player tests cover transitions; no licensed matched reference bank | Authentic character/listening acceptance missing |
| Throttle response, limiter and RPM decay | Actual game start/idle792, fuel-cut8265, release4984 and gear2 tested | Functional controls pass; original simulation retained |
| Avoid one pitch-shifted sample/generic V8/turbo/game audio | No such replacement sample shipped | Pass for provenance; real S85 sound remains missing |
| 5.0L NA V10, approximately8250RPM | Existing S85 simulation/profile; runtime fuel cut near8250, boost0 | Retained and tested |
| Sound/animation use actual simulated RPM | Actual audioRPM equals stateRPM through idle/limiter/release; snapshot-driven mechanics retained | Functional synchronization passes; sound authenticity missing |
| Preserve damage, interaction, saves and replays | Full tests and runtime rupture/oil/rewind/tuning/swaps; all991 prior zone identities/local frames match base | Pass for this bounded change; no schema changes |
| Final multiangle screenshots and clear report | Current-stage captures and reports below | Current progress documented; no final accepted model exists yet |

## Current bounded repair: stationary rear adapter

The S85 crankshaft passed through a solid test-cell engine/bellhousing adapter.
The actual before inspection image and three failing model tests reproduced
the closed passage. `src/graphics/gearbox.ts` now bores that same mesh, leaving
the surrounding plate. The bore clears a .105-radius envelope around the actual
crank axis; the S85 shaft radius is .09. Both plate lands remain detectable by
double-sided rays. The shared I4/Audi adapters are checked too.

All991 existing S85 zone IDs, names, parents, local positions/quaternions match
base23c24fe. No simulation, audio, Setup, SaveData or replay fields changed. No
third-party mesh/audio/image, dependency, public deployment or purchase added.

Checks: full `npm test -- --no-file-parallelism`630/630 in72files; typecheck;
harness7/7; production build pass. The world-space refinement of the three bore
tests also passes independently. Existing build warning about chunks over500kB
remains. Runtime start/idle/limiter/release/first-to-second/repair and graphics
both-bank impacts/rupture/oil/puddle/rewind/tuning/swaps pass, pageerrors0.

Matched phone resource counts:395 geometries,47textures,1727calls unchanged;
1,586,177→1,586,761 scene triangles. Warm repeated S85 swaps stabilize at396
geometries/47textures. These counters include scene passes and do not measure FPS.

Independent read-only review found no actionable defect in this bounded repair;
it verified the shared .13 bore clears S85/Audi .09 and I4 .105 shafts, retained
plate material and unchanged mesh registration, and reran the three focused tests.
That review does not establish complete-engine factory fidelity.

Ignored local artifacts: `artifacts/s85-rear-clearance/before-*.png` and
`after-*.png` (assembled and explicitly isolated). Adapter-only inspection images
are labeled; they hide the engine and gearbox to expose this part. They are not
presented as a complete-engine inspection. Prior stage reports:
[full remaster](s85-full-remaster.md), [headers](s85-exhaust-reconstruction.md).

## Acquisition needed to meet the original quality target

The present authored rear faces and generic clutch are visibly unlike BMW
[P0015116](https://www.press.bmwgroup.com/global/photo/detail/P0015116/complete-engine-from-the-flywheel-side-06/2004?language=en).
The high-resolution factory image was examined locally as a reference, not
redistributed in the game or Git. Further generic bolts or arbitrary profile
tweaks are insufficient to accept this model as a high-fidelity S85.

[DomiWorks S85 scan](https://www.domi-works.com/products/bmw-s85b50-v10-engine)
is a concrete candidate: listed7500SEK, .6mm scan resolution, non-watertight STL.
It is not an acquired, game-ready asset. The seller must confirm complete part
coverage and permission to derive and distribute an optimized browser-game mesh
before purchase. Public product information does not establish those rights.
The scan would still require retopology, PBR work and integration with damage.

[SweetSFX E60 V10](https://www.sweetsfx.com/product/bmw-m5-e60-v10/) is the
recording candidate. Actual product variant descriptions were inspected:
Standard excludes RPM ramps/sweeps; Ultimate includes them and directs enquiries
to info@soundingsweet.com. Ultimate price/coverage up to8250RPM must be confirmed.
The file list describes a modified exhaust/intake/tuning configuration, so this
cannot silently be represented as a stock car.

The [licensing page](https://www.sweetsfx.com/licensing/) permits embedding in
games but also restricts separately accessible/extractable sound files under
7.4(h). Browser delivery makes processed loops retrievable. Obtain explicit
written confirmation for this delivery method rather than assume compatibility.
An exact information-only enquiry is prepared locally at
`artifacts/s85-acquisition/sweetsfx-inquiry.md`; it is UNSENT. Sending it requires
the separately requested user authorization. No purchase/EULA acceptance is
authorized by that enquiry.

Free candidates have not established both S85 identity and compatible rights;
see the header report for the68-file CC0 metadata audit and rejected game rips.
There is no approved source bank in the repository. Do not close the goal until
the source/rights dependencies are resolved, the true model/audio are integrated,
and the original acceptance checks pass.
