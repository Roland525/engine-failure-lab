# S85 / EA837 surface and manufacturing pass — 16 October 2026

The user rejected the low-detail appearance of both new engines and explicitly asked to search for ready-made assets. This pass retains the existing articulated engine rigs, dimensions, simulation, local damage, selection, tuning, cutaway and replay support.

## Asset search and actual usage

- **Used:** ambientCG Metal050C, Metal027 and Plastic012A. The local WebP derivatives supply aluminium, powder-coat and polymer normal/roughness response. Source links, CC0 redistribution terms and the exact remaps are recorded in [CREDITS](../public/assets/engine-surfaces/CREDITS.md). No runtime CDN or account is required. Combined maps: 657,180 bytes; normals 1024px, colour/roughness 512px. Shared texture cache spans model changes.
- **Rejected:** [SPLEEN VISION's TFSI engine scan](https://sketchfab.com/3d-models/tfsi-engine-1ee66fed927c4aa68afaea4fd5dfc782). Its visible geometry is a transverse inline-four, not the supercharged EA837 V6. A generic TFSI title does not establish the correct engine. The public API advertises CC BY and 340k triangles, but its download endpoint requires authentication. Neither its model nor its preview is shipped.
- **Unverified candidate:** [Polycam S85 scan](https://poly.cam/explore/capture/3D817388-8567-4C6A-883B-497A2F983968/BMW%2BM%2BS85%2BV10%2BEngine). Redistribution rights and an accessible source download were not established, so it is not included. Search results and low-resolution scans are not factory CAD.

The engine shapes remain authored approximations informed by the existing [factory reference audit](engine-reference-audit.md). This work does not claim an exact licensed S85/EA837 CAD model has been obtained.

## Geometry and rendering

Both cam covers and the Audi charger now vary along their length with outward bolt-pad lobes. A shared loft preserves cap normals, continuous contour UVs and a smooth lighting seam without closing internal clearances. Audi block/head edges have scalloped cylinder lands; the rear timing chest follows the cam bosses instead of being a tall rounded box. Curved timing-chest walls use creased normals so the curve is smooth while end lands stay sharp.

Alternators have actual vent openings, separate winding bundles and hubs. Added Torx recesses, washers, casting lands, coil connectors/locks and gasket strips follow the existing bank assemblies. S85 air-filter boxes gain separate lids, reinforcing ribs and retaining clips. Hardware is merged per finish and parent, with the existing diagnostic zones and impact targets. No individual draw call is added for each screw.

Directional/environment exposure and contact occlusion were adjusted together to retain relief without a white metallic wash. No extra light, shadow map or postprocess pass was added. The existing I4 shares the scene lighting, but not the new engine-specific material pass.

## Verification method

`node scripts/engine-remaster-smoke.mjs --before` captures the base revision; the default run captures the change with identical assembly/close/top cameras, X-Ray and 390×844 layouts. It checks that the real 1024px normal maps loaded, captures renderer counters and rejects page errors/phone overflow. Screenshots and downloaded source packages stay under ignored `artifacts/engine-remaster/`.

Focused tests check single-sided casting normals, UV continuity, smooth timing-chest lighting and physically open alternator windows. Existing clearance, damage, drive, replay, tuning and resource tests remain authoritative. Renderer counters include multiple passes and the workshop, so they are not advertised as bare engine polygon counts or a device FPS guarantee. No simulation, save/replay or audio contract changes are required.

Legacy saved impacts retain their numeric zone IDs: new hardware is appended after every original zone producer. The Audi rear timing covers retain the original Object3D position, with the new geometry translated into that local frame. Regression fixtures use pre-remaster `fd57b87` counts (S85 876 / Audi 532) and the Audi cover indices 106/194. Full final verification: 591 tests, typecheck, seven harness scenarios and production build; independent review findings corrected and rechecked.
