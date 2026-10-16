# S85 front drive detail

Base: `babadf5`; branch: `codex/visual-s85-drive-detail`.

The previous six pulleys were solid cylinders and the single belt was a round
spline tube that missed their contact surfaces. The model now has separate main
and A/C circuits, with straight tangent spans, circular contact arcs and a flat
back with six geometric contact ribs. Pulley faces have real lightening holes,
axial grooves, machined rims and recessed hubs. The lower auxiliary pulley has
a supported compressor housing instead of hanging in front of empty space.

The factory complete-engine photograph already recorded in
`s85-casting-fidelity.md` is the appearance reference. BMW TIS
[11 28 010](https://workshop-manuals.com/bmw/6_series_e63/m6_s85_coupe/2_repair_instructions/11__engine_%28s85%29/28__v-ribbed_belt_w.tens.-deflect.elemt/1_ra__replacing_alternator_drive_belt_%28s85%29/)
explicitly treats removal of the A/C belt as a preliminary step for the alternator
belt. This is a reproduction of BMW's service document, not a licensed source of
game textures. No photo, service image or new remote bitmap ships in the game.
The pulley locations, widths and simplified routing remain authored approximations,
not measured factory geometry or an exact service diagram.

VANOS caps gain concentric seating lands, with lower timing-cover bosses and ribs.
Coolant clamps follow the actual interpolated hose centreline and tangent;
the existing front harness gains a corrugated sleeve. Small static parts are
merged by parent/material. No objects or geometry are created per animation frame.

## State and compatibility

Pulley faces, rims and bolt instances rotate from existing recorded `angle` plus
`crankCycles * 4π`; their diameter ratio determines shaft speed. The existing
optional cycle counter prevents jumps when crank phase wraps through 720°.
Old frames without it default to zero and remain deterministic. Pause, repair
and rewind do not run a separate visual clock. No new state, health, save/replay
fields, simulation coefficients, dependencies or audio changes are introduced.
The compressor housing is exterior geometry, not a new simulated A/C subsystem.

New zones are appended after all pre-existing producers. Existing numeric mesh
IDs and mesh-local axes remain; the main belt retains its original zone. A/C and
its tensioner move forward into the second axial plane. Reshaped pulley/belt
surfaces can alter the appearance of old wounds without changing their IDs or
serialized local points. New details use the existing diagnostic/view handling.

## Evidence

`scripts/s85-drive-smoke.mjs` captures matched assembled front and isolated drive /
VANOS close views and checks captured phase, pause and rewind. Only isolated
inspection images hide the test-stand radiator/fan, identically before and after;
normal gameplay retains the assembled cooling system.
`scripts/s85-casting-smoke.mjs` supports `CAPTURE_DIR` and records ordinary desktop,
X-Ray and 390×844 mobile views. Outputs stay ignored in
`artifacts/s85-drive-detail/`. The existing S85 graphics smoke checks real pointer
hits on both banks, rupture/oil/puddle/rewind, tuning and repeated engine swaps.

Focused tests check tangent continuity, closed belts and pulley clearance, real
face holes, outward belt winding, divided shaft phases including 720° wrap,
bolt orbits, pause and rewind. Final `npm test -- --no-file-parallelism`: 604/604,
66 files; typecheck, seven-scenario harness and production build passed.
Matched phone scene counters: 1,317,401 → 1,409,809 triangles (+7.0%),
1,723 → 1,759 calls; geometry 355 → 373, textures unchanged at 49. These include
scene/shadow passes and are not a frame-rate guarantee. Warm repeated engine
swaps retain stable resource counts. Passing these checks does not establish
exact S85 visual likeness.
