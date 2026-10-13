# Engine Failure Lab Implementation Plan
Execution: native autonomous implementation authorized by the objective.
Goal: complete playable browser vertical slice.
Architecture: fixed-step simulation → snapshot history → renderer/audio/UI; data tables own presets, failures, challenges and parts.
Spec: ../specs/2026-10-11-engine-lab-design.md
1. Add behavioral simulation tests, run failing suite, implement types/data/model, verify seven requested scenarios and finite state.
2. Add persistence/replay/progression tests, implement bounded history, validated saves and data-driven challenge rewards.
3. Build procedural engine/workshop, animation, diagnostic materials, failure effects and orbit controls.
4. Wire all controls, setup, menus, HUD, bounded charts/log, replay, audio and debug actions.
5. Run full checks and Playwright browser interactions/screenshots; repair failures, document exact controls and limitations.
Review focus: malformed saves, frame stalls, repeated failure rewards, replay mutation, cold start recovery.
