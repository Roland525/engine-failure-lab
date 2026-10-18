# S85 exhaust reconstruction continuation

Base `59ace5b`, branch `codex/s85-header-reconstruction`. This continues the
approved full-remaster specification after PR22; the full goal remains open.

## Evidence and scope

The additional references examined before geometry changes were BMW's
[P0015116 flywheel-side photograph](https://www.press.bmwgroup.com/global/photo/detail/P0015116/complete-engine-from-the-flywheel-side-06/2004?language=en)
and the actual original BMW7836402 manifold photographed by
[Prussian Motors, stock49463](https://prussianmotors.com/products/2006-2010-bmw-e60-m5-e63-m6-s85-v10-factory-bank-1-right-exhaust-manifold-w-dent),
particularly outer and five-port views1/2/4. BMW's M Engines training document
also identifies stainless five-into-one manifolds with a near-engine catalyst
per bank. Reference media are not redistributed in the game.

The old tubes ran in long parallel lanes, with short rear drops. The new module
`s85-exhaust-manifold.ts` authors separate return routes, retaining all ten port
centres and the existing five-pipe merge endpoints. These are photo-guided
interpretations, not measured BMW centre lines or verified equal-length tubes.
The corresponding opposite bank is mirrored/staggered rather than independently
measured. Exact factory bends and catalyst geometry remain acceptance work.

## Changes and defects resolved

- Replaced the old primary centre lines with individual folded paths. Straight
  sections join circular elbows tangentially; the old spline attempts locally
  collapsed the tube bore or crossed other tubes and were rejected.
- Primary walls remain genuinely hollow. Circular elbow radius .18 model units
  exceeds tube radius .112, avoiding local folded surfaces. No acoustic or
  exhaust-flow calibration is inferred from this authored geometry.
- Replaced the solid flange plates with through-port, two-stud flanges. Added
  twenty studs and nuts, with bearing faces seated against the actual flange.
  Bank2 nuts face outward despite its retained reversed flange-local Z frame.
- Finished all primary returns before the merge lip so the tubes enter axially.
  Widened the reducer entry slightly to contain the complete tube-wall bundle;
  retained its original outlet and location. Both centreline-only and diagonal
  endpoint checks missed this contact defect; the new test checks actual
  vertices against the actual inner shell surface.
- Physical UV scale is applied to studs before transformation/batching. There
  are two batched hardware meshes, not twenty separate per-frame objects.

All original989 zone IDs/names/parents/local position/quaternion frames match
the base exactly. Two hardware zones are appended,991 total, using the existing
exhaust damage system. Wounds on reshaped surfaces can look different. There
are no simulation, audio, Setup, SaveData or replay schema changes, imported
meshes/textures, dependencies or public deployment.

## Verification

The six new regressions cover rear return bends, open flange ports and bolt
bores, actual casting/accessory triangle clearance after the intended port
seat, finite bend radius plus nonlocal self-clearance, both-bank nut seating,
and complete tube-wall containment at the reducer lip. Existing mutual-primary
and gearbox clearance assertions remain. The former monotonic-X/Catmull-only
test contradicted return routing; its rear packaging bound is retained, with
front and stand bounds added instead of the obsolete implementation assumption.

Review independently confirmed path continuity, non-overlapping elbow
cutbacks, dense primary separation and clearance against all non-exhaust zone
triangles. Review identified the reversed-bank nuts, reducer entry and stud UV
issues; those defects were reproduced/corrected before final verification.

Local ignored captures: `artifacts/s85-header-reconstruction/before-*.png` and
`after-*.png`, all five sides, three-quarter, assembled/explicitly isolated,
X-Ray, linkage inspection and390×844. Full-scene shots retain stand/workshop;
only named inspection shots remove them. Render counters are scene totals
including additional passes, not FPS measurements.

Runtime controls: warmed real UI start, idle800rpm, ECU cut8251rpm, release to
4972rpm, first/second gears and repair pass; actual audio/state RPM match and
boost stays0. Graphics smoke covers both-bank pointer hits, rupture/oil/puddle,
rewind, tuning and repeated model swaps with zero page errors. Warmed repeated
S85 swaps stabilize at396 geometries/47 textures.

Matched phone counters:393→395 geometries,47→47 textures,1723→1727 draw calls,
1,430,737→1,586,177 triangles (+10.9%). Curved tube walls use144 longitudinal
steps instead of72 to retain the elbow contour. More detail increases GPU work;
there is no claimed FPS improvement.

Final stable-tree verification: `npm test -- --no-file-parallelism`627/627 in71
files, `npm run typecheck`, `npm run harness`7/7 and `npm run build` pass. Build
retains its existing over-500-kB chunk warning. The self-clearance test initially
timed out because it issued hundreds of thousands of assertions; identical
sampling and comparisons now aggregate the minimum before asserting, without
increasing the timeout or relaxing geometric limits.

## Recording acquisition remains unresolved

Additional search did not establish a usable real S85 recording bank:
[Freesound755507](https://freesound.org/people/Omidzamani/sounds/755507/)
identifies only BMW M5, not E60/S85, and is NC. The
[muted.io CC0 pack](https://muted.io/performance-cars/) contains68 numbered WAV
filenames with no engine identity in its archive directory. The archive was
downloaded into ignored research artifacts and all68 WAVs were inspected for
BWF/iXML/LIST/ID3 descriptions: none contained identity metadata. No named S85
configuration was established. The popular GTA sound pack explicitly derives
from Forza/NFS and is unsuitable. Nothing from these candidates is included.
SweetSFX remains an unacquired licensed-library candidate; the approved bank is
still undefined and current game audio is still procedural.

The model remains an authored approximation. Remaining full acceptance includes
factory fidelity of rear castings, independently verified bank-specific exhaust
packaging/catalysts and authentic recordings/listening. This stage does not
close the full-remaster goal.
