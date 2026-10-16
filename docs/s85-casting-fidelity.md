# S85 exterior follow-up — 16 October 2026

The user rejected the previous S85 model's likeness, particularly the externally visible crank mechanism below the cylinder banks. This pass addresses actual assembly shape and material separation. It does not claim a factory CAD model or exact visual identity has been obtained.

## References and interpretation

- BMW's [S85 engine-bay photograph](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m-engines.html), factory front image P0015115 and exploded/heads/exhaust images P0015147/P0015139/P0015140 remain the source references.
- A larger [reproduction of the complete factory engine image](https://www.careta.com.my/sites/default/files/2023-01/The-BMW-S85-V10-engine-1.jpg) was inspected to separate the silver cast cam covers, black coil strip, dark composite collectors and compact, full-width primary exhaust tubes. It is a local ignored reference, not a redistributed game texture. Another search result labelled S85 showed a different silver-box intake and was not used as an S85 source.
- BMW's [December 2004 M6 press kit](https://www.press.bmwgroup.com/usa/article/attachment/T0017405EN_US/34639) describes the shared S85 bedplate, two oil reservoirs and five-into-one headers. External wall profiles and tube outside diameter remain photo estimates; no new measured factory dimensions are claimed.

## Changes

The old shallow bedplate box left a genuine side opening between the bank feet and the lower engine. Its existing mesh now has hollow side skirts, end bulkheads and crankshaft apertures. The old oil pan was a solid extrusion through its reservoir; it is now open above, with a stepped floor and separate side walls. These are real faces with an internal void, not a dark decal or solid filler. X-Ray and selected-cylinder views retain the existing shell transparency.

Exposed cam covers use silver cast aluminium around the separate black coil carrier. The paired composite collectors have fuller upper domes and a finer pebbled normal response. M/V10 emblems use a subdivided surface fitted to the actual collector triangles rather than a fixed flat plane that intersects the dome. Their alpha-tested 512×256 canvas maps are owned by the badge and released on model disposal.

Five primary exhaust paths now merge beside the engine rather than extending along the gearbox. The photo-estimated outside radius changes from 0.063 to 0.112 model units (approximately 36.8 mm outside diameter at the existing bore scale); this is not a calibrated header specification. A staggered bundle preserves tube-to-tube clearance. Monotonic longitudinal controls prevent the last cylinder's pipe from folding back on itself. The existing opposite-bank pipe still passes below the gearbox and above the stand. Exhaust response uses the same simulation and outlet; sound/simulation coefficients do not change.

## Compatibility and checks

Existing mesh origins and numeric impact zone order are preserved. No new simulation, audio, save-schema or replay fields are introduced. The extra black coil strip joins an existing hardware material batch. The S85-specific surface overrides leave Audi and I4 materials alone; one additional cached sampler reuses the existing polymer normal asset. Existing saved wounds on reshaped regions still use their original local coordinate frame, although the visible surface shape has changed.

`scripts/s85-casting-smoke.mjs` captures matched before/after side, lower-case, front, three-quarter, top, X-Ray and 390×844 views. Local outputs are ignored under `artifacts/s85-casting/`. Focused geometry tests check closed lower side walls, a hollow oil reservoir/crank sweep, emblem seating, correct material separation, compact/nonreversing headers and actual radius-based pipe clearances. Existing tests continue to check legacy impact IDs and mechanical clearances.

The previous four-worker full run hit the existing 5-second I4 surface-damage timeout; assertions/timeouts were not weakened. Final verification uses one worker to avoid the known CPU-contention issue. Passing mechanics tests does not establish exact visual likeness.
