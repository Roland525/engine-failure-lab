# S85 rear jacket casting continuation

Continues the approved remaster's casting work after PR25, with authored
geometry rather than an acquired model. The user explicitly asked to keep
developing when third-party source rights are an obstacle.

## Reference and implementation

BMW [P0015116, engine from the flywheel side](https://www.press.bmwgroup.com/global/photo/detail/P0015116/complete-engine-from-the-flywheel-side-06/2004?language=en)
was inspected again at high resolution before editing. Its rear cast surfaces
have reliefs and structural lands; the game showed two uninterrupted flat
rectangles. The new contours are photo-guided authoring, not measured BMW CAD.
This stage does not establish an exact reproduction of the entire head/block.

`s85-bank-rear.ts` replaces the rectangular rear wall of each water jacket
with four blind, rounded reliefs. A centre spine, cross-web and perimeter retain
the full seating depth. Matched rounded loops connect the openings to recessed
floors, with no duplicate flat face underneath. Pocket depth is .052 model units,
leaving over .28 between the deepest floor and the last bore's rear extent.

A sampled heightfield was rejected after runtime inspection showed stepped
shoulders. Explicit rounded contours now produce the fillets. The rest of the
bore, deck, side-wall and lower fracture-panel geometry is retained verbatim;
the thin gasket continues to use its original perimeter. The mesh origins,
parents and all1010 existing numeric damage zones remain identical. No zones,
materials, textures, saved fields, replay fields or simulation/audio state are
added. Existing damage acts on the reconstructed surface.

## Verification evidence

The new actual-model tests first failed on both original flat walls (zero
relief); they now verify closed floors, full-depth perimeter/spine, clearance
from the final bore and all five open bore passages in both banks. Independent
review confirmed14,076 non-rear triangles unchanged,16 old flat triangles
removed,2,914 replacement triangles with consistent winding, no degenerate faces
or unmatched internal edges. All three focused tests passed during review.

Runtime captures are ignored local files under `artifacts/s85-bank-casting/`:
matched complete and isolated front/rear/top/left/right, three-quarter, X-Ray,
390px phone, plus labelled clutch/rear close-ups with the bellhousing/workshop
hidden. The inspection image is not evidence of a fully assembled transmission.
The ordinary assembled captures retain those components.

Final stable tree:642/642 tests in74 files pass with
`npm test -- --no-file-parallelism`. Typecheck, all seven harness scenarios and
production build pass; the existing500kB chunk warning remains. All1010 legacy
zone identities and local frames match the baseline exactly.

Fresh browser checks pass without page errors: idle779rpm, limiter8260rpm,
coast4976rpm, second gear2991rpm, repair, both-bank impacts, rupture/oil/puddle,
rewind, tuning and repeated engine swaps. Audio timeline RPM equals actual
simulation RPM and S85 boost remains0. Matched phone counters retain397
geometries,47 textures and1765 render calls; triangles1,599,925→1,611,517
(+.72%). These are scene counters, not measured device FPS. Warm repeated S85
swaps stabilize at398 geometries/47 textures.

All five sides, close rear/clutch views, X-Ray and390px captures were visually
inspected. This stage does not replace real S85 audio: the recording bank is
still empty and current playback remains procedural. Head rear hardware,
exhaust/catalyst packaging and overall reference likeness still need work under
the full goal.
