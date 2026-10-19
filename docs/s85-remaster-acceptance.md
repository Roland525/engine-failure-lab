# S85 full remaster — acceptance remains open

18 October continuation: the user explicitly asks to proceed without acquired
assets if rights are an obstacle. Source acquisition is now optional for ongoing
authored development, not a reason to stop geometry work. The external-source
statements below describe the earlier audit, not a mandatory purchase gate.
[Rear assembly reconstruction](s85-rear-assembly.md) supersedes the generic
clutch/adapter evidence below. Subsequent [bank castings](s85-bank-rear.md),
[close catalysts](s85-close-catalysts.md) and [moving exhaust](s85-exhaust-motion.md)
supersede the earlier missing-part findings. Whole-assembly likeness and real
recorded sound still require honest acceptance. No unauthorized media is used.

19 October: [ignition covers](s85-ignition-covers.md) restore the missing black
five-lobed shells, correct under-cover wiring and remove the old first-coil/filter
overlap. The two relocated filters/cradles are explicitly test-cell equipment.
Exactly two old filter positions change;1037 old IDs/parents remain and four new
zones append. Full-engine fidelity is still not established by this repair.

This is the acceptance audit for the original full-remaster request, not a
redefinition of success around the implemented stages. Tests do not establish
factory visual fidelity or authentic sound. The current model is authored from
photographs; the current audio remains procedural.

## Evidence and outstanding work

| Requested result | Current evidence | Acceptance |
| --- | --- | --- |
| Study multiple real S85 photographs before authoring | BMW P0015118 front/trumpets, P0015810 top, P0015808 three-quarter, P0015116 rear; BMW M Engines training; original7836402 manifold photographs | Done for the implemented stages |
| Original S85 proportions and mechanical arrangement | Correct90°/ten-cylinder layout and documented bore/stroke/spacing; photo-guided collectors, bank profiles and castings | Partial: whole-assembly reference comparison remains; an external purchase is not mandatory |
| Both banks, valve covers, plenums and ten throttles | Present, actual throttle drives ten linkages; hollow black five-lobed coil lids, cast covers and under-cover loom; five-angle captures | Present, exterior fidelity not fully accepted |
| Accessory drive, block and exhaust | Rebuilt rear casting/clutch/bank reliefs, return headers, open flanges and near-engine catalysts/probes; moving exhaust connects to bench silencer | Implemented in stages; complete factory likeness remains unaccepted; fixture is explicitly bench geometry |
| Bolts, brackets, hoses, wiring, clamps and connections | Added in prior stages; compatible impact zones | Present, not proof every attachment is factory correct |
| No forced induction or fictional engine components | S85 has no turbo/supercharger; actual boost0 | Pass for forced induction; retained five-speed test-cell gearbox is explicitly not E60 SMG |
| Avoid inaccurate generic geometry; seek a licensed asset if needed | Rear bank/casting/clutch/catalysts rebuilt after the original audit; paid scan reviewed but not acquired | Authored model remains under visual review; user selected continued work without acquired assets |
| No floating parts or accidental intersections anywhere | Header/stud/reducer/shaft/rear clutch fixes, catalyst seating, moving stubs/merge/bellows and return clearance checks | Changed regions pass their checks; not proven for every remaining part at every operating state |
| No pipes through solid engine parts | Primary paths and new return branches checked against engine/gearbox/fixture and each other; corrected bank2 lower-web crossing | Covered exhaust regions pass; no blanket whole-model collision claim |
| Correct belts, pulleys, accessories and attachments | Existing mechanical drive tests and multiangle inspection retained | Partial; not a measured factory assembly comparison |
| Inspect from all camera directions | Front/rear/top/both sides, three-quarter, X-Ray and390px runtime captures | Inspection performed; remaining discrepancies recorded, not waived |
| Realistic PBR aluminium, steel, paint, rubber and plastic | Existing licensed CC0 maps, differentiated material responses and S85 roughness/normal/reflection adjustments | Implemented; full visual acceptance remains open |
| Resolution, normal maps and reflections | Existing1024px normals/512px colour and roughness; physical UV scale | No new high-resolution imported engine asset; not a claim of maximum fidelity |
| Shadows, AO and contact shading | Existing directional/environment/contact shading retained | Present, no new claim of comprehensive geometry AO |
| Sharp detail with reasonable rendering cost | Batched hardware; matching phone draw/resource counters recorded | More detail costs more triangles; no FPS improvement claimed |
| Real S85 licensed recordings replace current sound | `approvedS85Recordings` is still `undefined` | Blocked by missing source recordings/rights; not implemented |
| Startup/idle/low/mid/high/deceleration layers | Recording manifest/mixer/player supports and validates all roles | Infrastructure only; no real recordings loaded |
| Smooth RPM/load transitions and authentic V10 character | Browser/player tests cover transitions; no licensed matched reference bank | Authentic character/listening acceptance missing |
| Throttle response, limiter and RPM decay | Latest actual UI idle796, fuel-cut8223, release4900 and gear2 tested | Functional controls pass; original simulation retained |
| Avoid one pitch-shifted sample/generic V8/turbo/game audio | No such replacement sample shipped | Pass for provenance; real S85 sound remains missing |
| 5.0L NA V10, approximately8250RPM | Existing S85 simulation/profile; runtime fuel cut near8250, boost0 | Retained and tested |
| Sound/animation use actual simulated RPM | Actual audioRPM equals stateRPM through idle/limiter/release; snapshot-driven mechanics retained | Functional synchronization passes; sound authenticity missing |
| Preserve damage, interaction, saves and replays |671 tests and runtime rupture/oil/rewind/tuning/swaps; all1037 prior zone identities/parents match main, only two filter root positions deliberately move | Pass for the current bounded stage; no schema changes; historical scars can miss reshaped surfaces |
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
Additional19October primary-source checks: [Freesound718130](https://freesound.org/people/C-R-I-X-U-S/sounds/718130/)
is CC0 but identifies only an E60, without M5/S85 confirmation;
[Freesound755507](https://freesound.org/people/Omidzamani/sounds/755507/)
permits attributed noncommercial adaptation but identifies only “BMW M5 Rev”,
without generation/engine confirmation. Neither page supplies verified S85
startup/idle/load/deceleration coverage. No media from either was imported.
There is no approved source bank in the repository. Do not close the goal until
whole-model fidelity and authentic audio pass the original acceptance checks.
An external model purchase is optional; absent real sound must remain an explicit
limitation rather than silently being replaced by a claimed authentic recording.
