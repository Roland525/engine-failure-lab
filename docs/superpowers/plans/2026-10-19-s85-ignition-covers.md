# S85 moulded ignition covers

> **For agentic workers:** Use superpowers:executing-plans inline.

**Goal:** Restore the black five-lobed covers over the coils, a conspicuous missing feature in the current bank silhouette.

**Architecture:** Append two hollow shaped polymer shells to the existing bank-cover groups. Keep the aluminium cam covers, coils and their frames. Seat formed feet on the actual casting and lift the existing under-cover loom out of that casting. Correct the pre-existing first-coil/filter overlap with separated, supported test-cell air cleaners and open lid ports. No external media is shipped.

**Tech stack:** TypeScript, Three.js, Vitest, Playwright.

**Spec:** `../specs/2026-10-18-s85-full-remaster-design.md`, autonomously approved.

## Evidence and constraints

- BMW P0015116 shows the complete rear/side with five raised lobes per black cover. P0015118 shows the uncovered coils/cam covers from the front. Both high-resolution photos inspected before authoring.
- All1037 existing IDs/names/parents remain unchanged. Explicit pose exceptions: filter roots431/467 move from `[-1.7,2.08,±1.61]` to `[-2.3,2.08,±2.11]`; all1035 other rest positions and every old quaternion stay unchanged. Socket surfaces are baked into their historical frames. Four zones append: two covers and two bench cradles.
- Shells must enclose coils/wires, seat formed feet, clear retaining hardware/oil filler/intake, and remain hollow; X-Ray/exploded/damage/rewind must work.
- No simulation/save/replay/audio/dependency changes; dimensions and housing detail are photo-authored, not measured CAD.
- Primary remaining whole-engine comparisons: front cooling/VANOS dressing and exact overall manufactured silhouette. Do not shrink full acceptance to these two covers.

## Task1: shaped covers and wiring fit

- [x] Study both factory references; capture matched baseline.
- [x] Watch missing-cover model tests fail, then implement coherent hollow five-lobed shells and seated feet.
- [x] Verify wire clearance and correct actual interference; record the two explicit filter pose changes.
- [x] Check topology, all five surface lobes, internal clearance, attachments, X-Ray and damage/rewind.
- [x] Inspect runtime full/isolated five sides, close both banks, cover damage, controls and resource stability.
- [x] Run full tests/typecheck/harness/build and independent final review (671/671; harness7/7; no significant findings).
- [x] Commit and private PR29; integration was explicitly requested by the user. Final main inclusion is authoritative in the PR29/Git merge record, rather than this pre-merge checklist.

Ruling: Ignore generated `artifacts/` in the development watcher. On two reference acquisitions Vite exited with Windows EBUSY while trying to watch an extracted photograph. These ignored research/test files are not source dependencies; excluding them keeps the development server alive without altering rendering or production assets.

Review-driven expansion: the first cover envelope crossed both intake necks and the oil-filler service region. Bank-aware mirrored contours, inlet/service scallops and vented feet resolve those findings. Exact triangle checks also reproduced the original filter/first-coil overlap before these covers (102/68 edge crossings), so the two filters move onto explicit bench cradles. They are hollow rather than solid boxes, with real circular lid ports; rounded bellows have minimum radius0.26 versus outer radius0.172. These fixtures are not represented as factory E60 airboxes.
