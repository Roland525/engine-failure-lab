# S85 rear assembly reconstruction

The user explicitly chose continued authored development without acquired assets
when third-party rights are an obstacle. Noncommercial intent does not by itself
change a source licence. No asset was purchased, no model/audio was imported and
no vendor contacted. DomiWorks correspondence remains with the user.

This implements the rear mechanical part of the approved remaster specification,
around the existing working simulation. It is not a claim of factory CAD or an
exact original E60 SMG clutch: the game's existing five-speed test transmission
is retained. Real recorded S85 audio remains unavailable and the sound is still
procedural; development no longer waits for acquisition of that material.

## Reference and visible change

BMW [P0015116, flywheel side](https://www.press.bmwgroup.com/global/photo/detail/P0015116/complete-engine-from-the-flywheel-side-06/2004?language=en)
was examined at3664×2332 before authoring. It shows a relieved rear mounting
flange and diaphragm pressure assembly, unlike the previous featureless plate
and solid discs. The photograph is an ignored research reference, not shipped.

`src/graphics/s85-rear-assembly.ts` replaces S85-only geometry at existing origins:

- Rear casting: shaped upper rim, six blind relief pockets with actual floors,
  shaft passage and a neck meeting the real crankcase end. The old adapter left
  approximately .282 model units between it and the engine casting. Boundary
  faces avoid duplicate internal extrusion caps. Alloy response replaces the
  generic olive plate colour.
- Flywheel: stepped friction land seats the driven disc instead of leaving
  .0835 axial gap. Existing starter ring and flywheel identity remain.
- Pressure assembly: annular moving pressure ring, integral thrust land, fixed
  steel housing/fulcrum and18 separately damageable spring leaves. Three drive
  tabs remain engaged in real axial housing notches; rear spokes lie between the
  tabs. Tab ends clear the moving diaphragm throughout release travel.
- Release assembly: .095 bores clear both the .073 input shaft and actual spline
  corners reaching approximately .089 radius. A U-shaped fork replaces the bar
  through the shaft. Its replacement geometry sits .01 farther back while the
  original mesh frame remains unchanged, clearing the rotating housing by at
  least .0035 at full release. The old solid crank-mounted centre becomes an
  annular thrust collar.

The existing `EngineState.clutch` remains0=engaged,1=released. The gearbox still
sets bearing travel `2.38 - clutch*.07`; leaf hinges follow that bearing. Their
outer arms contact the pressure thrust land, determining about .02384 pressure
travel. The driven disc moves a small positive .006, opening clearance on both
sides, instead of moving backwards .045 into the flywheel. No independent clutch
control, new simulation health, save fields or replay fields were introduced.

## Damage and compatibility

The first deformation attempt used morph targets. Review reproduced a real
failure: hammer clipping discarded those attributes and froze the clutch shape.
The final design uses existing object transforms. Dents and scar children follow
each leaf/pressure ring and return to the same snapshot on rewind. No shared
damage algorithms or I4/Audi geometry were changed.

All991 prior zone IDs/names/parents/local positions/quaternions match baseebaaf5d.
Nineteen new zones are appended: fixed housing and18 leaves,1010 total. Existing
cover bolt instance matrices are repositioned onto the new outer housing; their
zone/frame and instance ordering remain. As with other reshaped surfaces, old
wound appearance can differ. Replaced unreferenced geometries are disposed;
shared geometries remain alive for their other consumers.

The old intake test incorrectly treated every future zone after926 as an
external fitting that must disappear in X-Ray. It now targets named intake/loom/
coil/upper-cover/VANOS fittings, retaining the926 identity boundary and two loom
clips per bank. New moving internals remain visible in X-Ray. The adapter bore
test starts outside the extended casting; all original clearance/land assertions
remain, with no larger tolerances.

## Verification

Nine new tests cover axial seating/separation, the shaft and every release
part, pressure dent movement, diaphragm thrust contact across travel, actual
drive-tab/groove surfaces and rear clearances, all-leaf bearing contact, casting
attachment/blind reliefs, damaged-leaf/scar rewind, and fork/housing clearance.
Review additionally
samples101 clutch positions. It found spline/force-path/damage defects and later
tab/spoke/leaf and fork/housing collisions; each was reproduced and corrected.
The final bounded independent review reran all nine new tests successfully and
confirmed the last fork clearance defect resolved.

Runtime scripts: `scripts/s85-remaster-smoke.mjs`, new
`scripts/s85-rear-smoke.mjs`, `scripts/s85-operation-smoke.mjs` and
`scripts/s85-graphics-smoke.mjs`. Local ignored captures are under
`artifacts/s85-rear-assembly/before-*.png` and `after-*.png`: five sides,
three-quarter, assembled/explicitly isolated, X-Ray and390px. The clutch close-up
is labeled as an inspection with bellhousing/workshop removed; no hidden part
is presented as a complete-assembly check.

Typecheck, all seven harness scenarios and production build pass on the final
geometry. `npm test -- --no-file-parallelism` passes639/639 tests in73 files.
The existing build warning about chunks over500kB remains.

Fresh browser scripts pass without page errors: actual idle792rpm, fuel-cut
8261rpm, throttle-release4966rpm, second gear2935rpm; audio timeline RPM equals
simulation RPM and boost remains0. Both-bank pointer damage, rupture/oil/puddle,
rewind, tuning, repeated model swaps and clutch snapshots pass. All991 legacy
zone frames match exactly; total zones1010.

Matched390px counters: geometries395→397, textures47 unchanged, calls1727→1765,
triangles1,586,761→1,599,925 (+.83%). These are scene render counters, not a claim
about measured device FPS. After warm-up, repeated S85 swaps stabilize at398
geometries and47 textures. Five sides, assembled/isolated views, clutch0/1,
X-Ray and phone screenshots were visually inspected.

This report does not establish complete factory visual fidelity: rear bank
faces, factory exhaust/catalyst packaging and authentic sound remain part of
the original remaster acceptance.
