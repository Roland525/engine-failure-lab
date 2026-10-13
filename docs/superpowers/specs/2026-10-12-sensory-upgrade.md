# Sensory and causal quality upgrade

The player wants the engine to sound convincing and the oil to be visible doing
its job, then visibly escape after sustained high-rpm limiter abuse. Preserve the
existing Russian interface, mobile workbench, deterministic simulation, replay,
progression and version-1 setup saves. No paid assets or new dependencies.

Oil is a physical runtime inventory distinct from the rebuild fill setting.
Snapshots carry throttle, oil level, spilled volume, breach severity and onset,
current spray, crankcase pressure and accumulated limiter stress. Brief limiter
hits and a conservative low-rpm limiter remain safe. Sustained high-rpm abuse
raises pressure, damages sealing, ejects oil, lowers supply pressure and can
eventually cause lubricant starvation. A wet rod/piston rupture has a short oil
burst; a dry engine cannot produce oil. Repair resets the inventory and spill.

The renderer shows sump level, feed galleries, crank-journal film, piston cooling
jets, cam lubrication and drains. External fountains, droplets, splashes and
reflective pools must be visible in the normal view. Effects reconstruct from
snapshot state/time, rather than accumulated render time. Instance budgets stay
bounded; mobile layout and retained exploded transforms still work.

Audio uses procedural cylinder/exhaust pulses, load response, starter, mechanical
texture, turbo and limiter/failure transients with controlled headroom. Pause,
mute and replay must behave consistently, including worklet-unavailable browsers.
Materials gain subtle cast/brushed surface variation and balanced studio lighting.

Two direct experiments expose the effects without manual setup. Oil telemetry
explains supply/film/pressure and warns about prolonged limiter abuse and leakage.
Acceptance is an integrated, playable, reviewed release with real browser visual
checks, objective audio rendering checks, deterministic tests and a production
build. A candid quality assessment records remaining limitations; an engineering
simulation or an unbounded claim of perfection is not the acceptance criterion.
