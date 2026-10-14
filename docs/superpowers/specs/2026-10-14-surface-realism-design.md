# Surface realism and compact cockpit

User intent: improve the existing turbo inline-four's deformation, large-scale
detail and visual quality; improve the interface after graphics. The user
explicitly prefers autonomous execution with a short progress note, without
automatic approval checkpoints. Existing simulation, sandbox, audio, saves,
repair and replay are preserved. Base: 569bdfe0563fc5ef13a1818311215e0c0b5d2d28.

## Damage surfaces

Current local tessellation loses smooth normals and cracks are superficial
ribbons. Preserve smooth authored surfaces and their hard edges when adding
local geometry. Restrict impact displacement/fracture to the struck connected
surface; back walls and other parts must remain intact. Thin sheet dents and
folds, brittle casting/plastic fracture, and steel peening must remain distinct.
Create recessed, volumetric fracture surfaces with visible thickness for
existing crack impacts. The damage representation must have a genuinely open
boundary when breached, not a black patch on solid geometry. Repeated hits
compose locally and remain bounded. Repair and rewind restore sources and
dispose owned resources. Existing authored rod rupture must still compose.

Use existing Impact fields and deterministic hit identity/coordinates, no new
simulation damage model. Preserve stable zone registration. Geometry generation
must be bounded for 64 impacts; avoid per-frame rebuilding. Leaks continue to
use the same composed local wound and actual simulation fluid state.

## Engine geometry and appearance

Replace the intake's cylindrical silhouette with a shaped plenum and readable
four connected runners/flanges. Improve alternator housing, mechanical end
faces and important casing transitions. Add forms before tiny decorations.
Keep coil wells, belts, assembled connection endpoints and moving groups.
Do not obstruct the rod aperture, change the planar front-wall contract, reorder
existing zones, add floating equipment, or hide the workings behind a solid shell.

Reduce exaggerated uniform surface grain, preserve physical UV scale and
distinguish cast aluminium, hot iron, machined faces, painted metal and rubber.
Tune lighting for legible volume. Quality changes must preserve diagnostics,
economical quality and the shared renderer's state. No product dependencies.

## Cockpit after graphics

At 1440x900 give the scene at least 70% of screen height. Compact the upper
auxiliary instruments and lower cockpit while preserving two readable main
dials, ignition/start, H-shifter, pedals, warning lamps and precise throttle.
Move secondary detail into existing diagnostics/drawers rather than delete
controls. Preserve IDs/actions, keyboard bindings, hold behavior and mobile
touch targets. Do not add manual clutch or load control. On small screens
allow drawers to scroll without covering indispensable controls permanently.

## Verification

Capture fixed-camera before/after overview, intake, damaged sheet, casting and
radiator in the actual running game. Inspect silhouettes, smooth dent shading,
fracture thickness, lack of hovering scars and connection continuity. Check
repair/rewind and a simultaneous rod failure plus hammer wound. Meaningful
geometry regression tests verify surface continuity, locality, aperture and
resource lifecycle. Browser checks cover picking, mouse/touch, H-shifter,
start/stop, diagnostics, damaged scenes and phone widths. Record renderer work
and memory to detect unbounded growth. Run npm test, typecheck, harness and build.
If CPU contention causes unchanged heavy tests to time out, diagnose and run
the same suite with fewer workers without loosening assertions/timeouts.

Push only task branches. The primary integrates and updates the existing
authorized public site after verification; repository visibility is unchanged.

