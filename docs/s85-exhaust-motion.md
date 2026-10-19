# S85 moving exhaust and bench junction

The running engine previously moved its near-engine catalysts but left the
collector stubs stationary. Actual redline snapshots reproduced a neck-centre
offset up to.00924 model units. Both return pipes also ended at the same point,
with coincident outlet collars rather than two physical merge inlets.

## Changes

The original root-level collector meshes and their collars now follow the
powertrain through matrix animation. Their parents, position/quaternion rest
frames, numeric impact IDs and local wound coordinates are retained. Damage
geometry and scar children follow that matrix; animation does not rebuild or
overwrite dents every frame.

The two return paths enter separate bores of a hollow capsule-to-round bench
collector. A short stainless bellows joins its moving outlet to the fixed
silencer inlet. The bellows transforms between those endpoints without changing
its position buffer, so impact processing remains stable. These are test-cell
connections, not claims about factory E60 underfloor routing. The existing
near-engine S85 cans/probes and original simulation remain.

Bank2 first descends outboard before turning under the gearbox. A new clearance
regression reproduced the former return tube crossing its lower reinforcing web.
The return also stays clear of bank1. Socket/band geometry is reseated inside
the existing frames, eliminating the stacked collars at the old common endpoint.

All1036 previous zone identities/names/parents/rest frames match the main
baseline. One exhaust zone appends:1036, the bench merge,1037 total. No fields,
units, defaults or versions in EngineState, Setup, SaveData or replay change.
Rerouted surfaces can change whether a historical local wound still lies on
metal; retaining its identifier/frame does not guarantee an identical old scar.

## Verification

- Watched moving-joint and duplicate-endpoint regressions fail on the base.
  Added clearance, through-bore, bellows endpoint, dent/scar/rewind and directed
  closed-edge checks. Focused17/17 pass.
- Independent review reproduced96 reversed outlet-rim faces and inlet plate
  T-junctions. The new topology regression failed with196 bad edges. Matching
  front/back plate boundaries and bore walls plus the corrected rim now have
  zero open/nonmanifold/inconsistently directed edges and zero degenerate faces.
  Fresh independent outward-ray/topology checks confirm the fixes.
- Final `npm test -- --no-file-parallelism`:659/659,76files,186.96s. Typecheck,
  harness7/7 and production build pass; the existing chunk-size warning remains.
- `s85-exhaust-motion-smoke.mjs`: actual browser snapshots through720° at780,
  8250 and0RPM, neck offset<=5.6e-16. Mouse hits reach collector zones572/593,
  new merge1036 and bellows610; damage appears and rewind clears owned geometry.
  No page errors. Independent return/casting/fixture and six sensor-lead surface
  audits found no additional crossings in these changed parts.
- Actual UI: idle808, limiter8262 with fuel cut, throttle release4992, gear2,
  repair. AudioRPM equals stateRPM and boost remains0. Both-bank piston hits,
  rod rupture/oil/puddle, rewind, tuning and repeated model swaps pass.
- Complete/isolated front/rear/top/both sides, close joints, X-Ray and390px
  captures are under ignored `artifacts/s85-exhaust-motion/`. The complete right
  capture camera was corrected to remain inside the workshop wall; its old
  position showed the wall rather than the engine. Warm S85 resources stabilize
  at422 geometries/47 textures. Phone frames cull the changed rear fixture, so
  their unchanged triangle counter is not evidence of zero rendering cost.

## Sound and full acceptance

The sound source is unchanged procedural S85 synthesis. Fresh captures of idle,
load bands and RPM sweep are under `artifacts/s85-exhaust-motion/audio/` and are
explicitly procedural. The browser test confirms the serialized worklet matches
the fallback bit-for-bit, remains finite/bounded and stops its tails. These
checks prove audio execution, not authentic S85 timbre or recorded fidelity.
`approvedS85Recordings` remains undefined; no outside audio/assets were acquired
or shipped. See `s85-remaster-acceptance.md` for the still-open full goal.

Decision: correct the bench merge along with vibration continuity because
moving the old coincident endpoints would preserve the visible overlap. This
adds authored fixture packaging, without claiming new factory geometry. No
review findings were deferred.
