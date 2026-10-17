# S85 / EA837 surface and assembly corrections — 17 October 2026

The requested goal is convincing likeness of both real engines. This pass is a
correction to the authored models, not a declaration that either matches CAD 1:1.

## Changes

- S85 primary headers now pack directly into their five-position collector cross
  section. Longer port departures keep the pipes apart; the formerly very deep,
  parallel U-shaped lanes are removed. Diameters, port positions and collector
  connections remain. Existing full-path clearance assertions are retained.
- Separate moulded upper timing covers on the S85, referenced to the complete
  factory engine photograph used in earlier passes. Each attaches to its bank's
  cover assembly and follows exploded, normal and cutaway views.
- EA837 reinforcing ribs follow the actual curved charger housing. Previously
  their horizontal geometry floated up to approximately 0.060 model units above
  the falling shoulders. A regression raycasts the casting below rib vertices.
  Raycasts run during construction only, never during simulation or strikes.
- EA837 batched hardware uses physical UV scale before transforms and small edge
  radii. Both engines' lofted castings have rounded end shoulders while retaining
  their original mounting planes and local origins.
- Shared cast surfaces no longer multiply a photograph of stained sheet metal
  into the alloy colour. Grain is finer; roughness separates casting, machining
  and moulded plastic. Existing local CC0 normal/roughness assets are reused.

## References and asset search

- BMW complete-engine photograph, for silhouette comparison only:
  https://www.careta.com.my/sites/default/files/2023-01/The-BMW-S85-V10-engine-1.jpg
- Audi's contemporary supercharger explanation and illustration (2011):
  https://www.audi-technology-portal.de/en/drivetrain/engine-efficiency-technologies/supercharger
- S85 Polycam capture was found, but an accessible downloadable game asset and
  redistribution terms were not established:
  https://poly.cam/explore/capture/3D817388-8567-4C6A-883B-497A2F983968/BMW%2BM%2BS85%2BV10%2BEngine
- Audi TFSI scan with attribution licence was found, but could not be confirmed
  as the required early EA837 assembly; it was not substituted for this motor:
  https://sketchfab.com/3d-models/audi-tfsi-engine2-18f29cb6155e423c904bba7a98ad7f8c

No third-party engine mesh or new bitmap has been imported. Existing asset
licences remain in public/assets/engine-surfaces/CREDITS.md. Reference photos
are not shipped as game assets.

## Compatibility and verification

The existing 931 S85 impact-zone IDs keep their order; four upper-cover/fastener
zones are appended. Audi IDs are unchanged. Mesh-local wound coordinates keep
their origins; the appearance of wounds on changed surfaces can differ. No
simulation, health, save/replay, audio contract or dependency changes.

Desktop, top, close, cutaway and 390×844 browser captures are under ignored
artifacts/engine-remaster. These compare the same camera poses; phone overview
deliberately shows the full test bench. The engine close button remains available.
Visual improvement is judged from these captures, not from a passing test count.

Final checks: 611 tests across 68 files, typecheck, seven harness scenarios and
production build passed. Both engines' browser assembly/close/top/cutaway/phone
captures completed without page errors or horizontal overflow. Read-only code
review found no actionable defects; it did not independently validate rendered
collisions. Matched S85 phone render triangles 1,420,769 → 1,434,257 (+0.95%);
draw calls 1,765 → 1,773; textures 49 → 47. Audi textures 47 → 45. Counters
include scene/shadow passes and do not measure device FPS. Public hosting and
the shared tunnel are unchanged.
