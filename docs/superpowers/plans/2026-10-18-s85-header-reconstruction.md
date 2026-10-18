# S85 header reconstruction continuation

The approved full-remaster specification remains the scope. PR22 integrated its
first stage, not final acceptance. Current base:59ace5b. Previous goal turn is
progress (implementation, verification, private PR merge). This turn addresses
an observed remaining discrepancy, not another sound synthesis substitute.

Reference evidence examined before geometry changes:
- BMW P0015116, complete engine/flywheel side.
- Original BMW bank1 manifold7836402, Prussian Motors stock49463, views1/2/4:
  five individual ports, compact return bends, short bundled merge, pierced
  two-bolt flanges. No licensed image/mesh is included in the game.
- BMW M Engines: stainless 5-into-1 manifolds, near-engine catalyst per bank.

Implementation:
1. Capture current assembled/isolated angles. Add RED geometric checks for
   return bends and real through-port flanges.
2. Author five distinct 3D primary paths from existing ports to existing merge
   endpoints. Clear neighboring pipes and actual engine/accessory triangles;
   preserve existing zone order/origins/identities. Rebuild flange holes and
   short merge/catalyst connection where the references support them.
3. Inspect final five sides and compare reference packaging; exercise actual
   damage/rewind/controls. Record limits: photo-guided dimensions, not CAD.
4. Run full required checks, review and integrate via private PR. Authentic
   recording acquisition still remains open. Do not close the full goal.

Additional audio search: Freesound755507 is labeled only BMW M5 (not confirmed
S85) and NC; generic CC0 performance-car pack does not identify the engine on its
page; GTA pack is explicitly extracted Forza/NFS audio. None is a verified
replacement recording bank. No previews or unidentified engines substituted.
