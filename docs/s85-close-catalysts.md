# S85 close-coupled catalysts

This continues the approved remaster around the existing simulation. It adds the
two engine-side catalysts; the downstream test-cell silencer and five-speed
bench transmission remain. This is not the complete E60 underfloor exhaust or
factory CAD. Dimensions, foil pitch and harness packaging are authored estimates.

## References

- BMW [P0015135, paired manifolds and near-engine catalysts](https://www.press.bmwgroup.com/korea/photo/detail/P0015135/exhaust-mainfold-with-catalytic-converter-close-to-the-engine-06-2004), examined at3664×2332 before authoring.
- BMW [P0015116, complete engine from the flywheel side](https://www.press.bmwgroup.com/global/photo/detail/P0015116/complete-engine-from-the-flywheel-side-06/2004?language=en), for installed context.
- BMW [ST505 E60 M5 training](https://bmwtechinfo.bmwgroup.com/tech_training_manual/ST505%20E60%20M5%20Complete%20Vehicle.pdf), S85 exhaust section: one near-engine catalyst per bank, pre/post oxygen sensing and early EGT probes. The model follows the2004 reference configuration. The photographs/manual are research references, not shipped assets.

## Result

`s85-close-catalysts.ts` adds two hollow expanded stainless cans with actual neck
ports, supported vented shields, open foil channels and end retaining ferrules.
Four lambda probes and two early EGT probes have curved threaded-boss saddles,
boots and independent leads ending inside physically seated rear junctions.
There is no original straight tube left bypassing the catalyst volume.

Existing collector meshes now contain inlet/outlet tube surfaces. Their path
metadata describes the full continuous gas centreline through the enlarged can.
The existing circular-elbow builder is reused for the extensions; original
primary paths retain exactly the same inputs and algorithm.

The bench gearbox extends farther toward bank2. Its catalyst fans outboard to
clear the actual casting, end cap and split flange. The old bank2 inlet collar
geometry rotates inside its original mesh frame. All1010 previous numeric zone
IDs, names, parents and local positions/quaternions match the baseline exactly.
Twenty-six zones append,1036 total. Reconstructed surfaces can alter the visual
appearance of old local wounds. No simulation health, save/replay schema, audio,
dependencies or third-party media are added or changed.

## Defects reproduced and fixed

- Missing cans and sensor ports: initial actual-model tests failed on the base.
- Floating foil pack: retaining ferrules seat its outer rows against the can.
- Bank2 shell/gearbox intersection and EGT lead/merge intersection: both new
  regression tests and independent exact triangle checks reproduced the faults;
  outboard packaging and mirrored EGT orientation remove them.
- Leads ending .005 before the junction: endpoints now sit inside its face.
- Catmull outlet radii .065/.045 were smaller than the .104 pipe radius. Circular
  .18 elbows retain an open bore; both curvature regressions pass.
- Flat boss bases left a .0044 gap on the cylindrical neck. Subdivided saddles
  fit the curved surface; the clearance regression passes.
- Foil incorrectly became transparent in X-Ray. It now stays opaque while the
  outer cans disappear. Normal views retain it for inspection through damage.

Straight axial wall spans need no redundant rows. Shared foil webs omit
coincident internal faces; the enclosed foil avoids a duplicate shadow pass.
These changes retain the visible channels and leave texture resources unchanged.

## Verification and limits

Ten focused tests cover seating/bypass, ports, foil retention, casing and lead
clearance, bend radius, boss seating and X-Ray. Independent review rechecked its
three concrete findings on a fresh bundle: no remaining exact shell/casting or
lead/merge intersections, all six endpoints inside junctions.

New `scripts/s85-catalyst-smoke.mjs` uses actual mouse strikes on both shields
(zones1011/1024), verifies recorded exhaust hits and owned damaged geometry,
then rewinds and confirms all owned replacements clear. Close-ups and X-Ray
captures are under ignored `artifacts/s85-close-catalysts/`, together with
matched five-angle, three-quarter and phone views from the existing scripts.

Final stable tree: `npm test -- --no-file-parallelism` passes652/652 tests
in75 files. Typecheck, all seven harness scenarios and production build pass;
the existing500kB chunk warning remains. Actual browser controls pass: idle783rpm,
cut8229rpm, release4966rpm, second gear2999rpm, repair; audio timeline RPM equals
simulation RPM and S85 boost remains0. Both-bank damage/rupture/oil/puddle,
rewind, tuning and repeated model swaps pass without page errors. Final close
pointer-hit/rewind and five-angle/X-Ray/phone captures pass without page errors.

Matched phone counters: geometries397→414, textures47 unchanged, calls1765→1805,
triangles1,611,517→1,733,341 (+7.6%). The initial implementation cost1,763,389
triangles in that view; removal of redundant axial rows and internal foil faces
reduced it by30,048. These are scene counters, not measured device FPS. Warm
repeated S85 swaps stabilize at415 geometries/47 textures. Added assemblies have
a rendering cost; this stage does not claim a performance improvement over base.

No real recorded S85 bank has been acquired. Current sound remains procedural,
and this stage does not declare the original full-remaster goal complete.
