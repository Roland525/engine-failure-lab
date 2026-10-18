# S85 rear shaft clearance

The full remaster remains open. Inspect the actual BMW P0015116 flywheel-side
photograph (3664×2332, research only) before changes. The retained five-speed
bench gearbox is not the original E60 SMG. Do not label its adapter as BMW CAD.

Confirmed defect: the shared stationary engine/bellhousing adapter is a solid
extrusion across the crankshaft centre. The S85 shaft passes through its faces.

1. Capture the current assembled and rear inspection views in the live game.
2. Add a failing ray/clearance regression against the actual adapter triangles:
   the rotating shaft envelope must pass through; surrounding plate must remain.
3. Bore the existing shared adapter without moving it or changing any zone IDs.
   Check I4 and Audi, which use the same test-cell gearbox.
4. Inspect the fixed part and actual control/damage behaviour. Run all required
   checks, request review, commit and integrate through a private PR.

Licensed S85 recordings and a production-quality, legally embeddable mesh remain
external acquisition work. No recording/scan preview is shipped as a substitute.
