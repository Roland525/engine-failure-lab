# S85 intake and ignition detail

Base `ea57bf1`, branch `codex/visual-s85-intake-detail`.

The two lateral intake necks and ten individual throttle housings were solid
cylinders. They now have annular mouths, actual inner walls and flared throttle
entries. Existing butterfly meshes gain a through-spindle, rotate from the same
captured throttle value and retain their numeric impact IDs. This is visual
construction, not a new airflow model or calibrated factory throttle diameter.

The two intake bellows use continuous corrugated outer/inner walls and closed
annular ends, replacing a smooth tube with separate rings laid over it. Flat
metal clamp bands and screw housings follow the real curve/tangent. Coil wiring
branches use a smaller version of the same sleeve; existing connector shells
and locking tabs now meet their actual wires instead of floating alongside them.
Small retention clips are batched by parent/material. Cam-cover gasket side
tracks sit against the casting's lower edge rather than outside it.

Collector tops have a rolled transition into the original lower parting
perimeter. Surface normals follow this shoulder; UV seams remain separate and
the returned geometry retains an index. The factory complete-engine photo from
`s85-casting-fidelity.md` remains the visual reference. This is an authored
approximation with unchanged texture assets, not a factory scan/CAD replica.

No dependencies, simulation/audio coefficients, health states, save or replay
fields change. The first 926 zone IDs are preserved. New fittings append after
the previous A/C belt and use the existing view/thermal/damage handling. Local
axes and origins of replaced meshes remain; old wounds may look different on
reshaped surfaces. The neck/pipe bores are geometric wall detail, not a complete
connected volumetric/CFD representation of the collector and intake ports.

`scripts/s85-intake-smoke.mjs` captures matched before/after assembled cuffs,
coil connectors, closed/open throttle mechanisms and 390×844 views. Only the
explicit throttle inspection hides collector shells/emblems, identically in both
captures; ordinary game views keep the assembly. Open/closed poses assert the
actual recorded throttle rotations after rendering, not just a temporary pose.
Local outputs are ignored under `artifacts/s85-intake-detail/`.

Focused tests raycast the open bores, inner walls and annular ends; check outward
wall volume, seam normals, old impact indices, true throttle rotations and
fitting visibility/parenting. Existing emblem seating, UV and clearance tests
remain unchanged. Full `npm test -- --no-file-parallelism`: 607/607, 67 files;
typecheck, harness 7/7 and build passed. After removing duplicate physical UV
scaling from the raw neck geometry, the three focused tests and build passed
again. Existing S85 graphics smoke passed real pointer hits on both banks,
rupture/oil/puddle/rewind, tuning and repeated engine swaps without page errors.
Warm S85 resource counts remain stable at geometry 379 / textures 49.

Matched phone scene counters: 1,409,761 → 1,420,769 triangles (+0.78%),
1,755 → 1,765 calls; geometry 372 → 377, textures unchanged at 49. These include
scene/shadow passes and are not a frame-rate claim. Geometry is built once;
no per-frame sleeve generation or separate visual clock is added.
