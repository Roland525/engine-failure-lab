# Release playability redesign

User intent: urgently improve the actual playable engine game for release, including the previously deferred gearbox, more meaningful experiments/failures, clear thermal evidence, substantially different sound, and restart attempts after nonseizing failure. Keep direct free play and three views; no coins or new engines.

Approach: a five-speed drivetrain is part of the same engine simulation and visible assembly. Gear, clutch, brake, speed, shaft phase and load are coherent live state, recorded in replay. Bearing/rod/piston failures can seize; valve/gasket/turbo faults reduce compression/torque and permit restarting, with damage retained. Distinct faults accumulate until repair. Low oil and missing cooling create progressive, observable distress and different failures within playable time.

Visuals: remove schematic moving flow strips/dots from all three views; retain physical pipes, compact exhaust effects and grounded spills. Valve stems bend in guides with local contact marks rather than rigid sideways spins. Gearbox exposes actual shafts, constant-mesh gear pairs and selector hardware in internals. Engine-metal thermal range -40..150°C; exhaust/turbo -40..850°C, both explained on screen with live readings.

Sound: replace stationary resonator/organ timbre with combustion transients and filtered turbulent exhaust, per-cylinder firing/misfire, mechanical loading, distinct starter and persistent damaged operation. Stop/seizure cannot leave an engine drone after shaft stop. Explicit repair resets events; seeking never does.

UI: primary starter/gas/stop/repair; visible speed, gear selection/up/down, clutch/brake hold; S/W/Q/E/C/B shortcuts. Conditions offer optional one-click prepared experiments, all editable, each explicit fresh reset. Live mechanical condition and oil inventory explain symptoms before a failure. No forced slowdown after fault. Report distinguishes jammed from restartable, and preserves replay.

Shared contracts: EngineState adds seized,activeCylinders,starterEngaged,gear,speedKph,clutch,brake,gearboxTemp,driveTorque,drivelineAngle,faults. Engine.setGear(n), clutch/brake mutable control values. Existing Setup/save format stays compatible.

Acceptance: meaningful unit/scenario checks and browser verification for shifts/clutch/brake, low-oil distress, no-coolant heating, thermal readings/colors, overspeed valve fault followed by restart, severe seizure stop sound, replay/reset/multiple faults, and desktop/portrait/landscape usability. Produce a local production build/release bundle; no claim of published hosting without a destination.
