# Instrumented engine sandbox

User request: make the existing game visibly understandable and mechanically convincing: dashboard instruments and warning lamps, ignition key, physical pedals and H-pattern shifter, loaded shifts, battery and visible starter, progressive oil starvation, gradual metal heating, clear component damage and cursor temperatures. Keep the single engine and free sandbox; no currency.

## Mechanics
Retain the six existing catastrophic failures and add controllable faults for ignition misfire, coolant leak, oil leak, charging failure and clutch slip. These are component conditions with symptoms and repair, not another collection of instant seizures. Conditions are adjustable while running. Ambient range −80…120°C represents extreme sandbox experiments, not vehicle certification.

Battery charge and connection govern voltage and starter speed/current; running alternator charges it unless disabled. Oil pressure loss must leave a transient lubrication film: film decays, local bearing temperature/wear rise, then damage can jam the crank. Gas and exhaust metal have different thermal response; the displayed surface temperature is metal. A gear selection needs the clutch at driving speed, takes finite time and interrupts transmitted torque. Clutch slip creates heat and reduced drive. Preserve deterministic snapshots and restartable non-seized failures.

## Presentation
Visible analogue RPM and road-speed gauges, numeric readings and warning lamps for oil, coolant, battery, check engine and hand/foot brake. Key positions OFF/ON/START with spring return. Three holdable pedals and an H-pattern gear control, keyboard controls preserved. Exact temperatures appear at the cursor over identifiable engine surfaces. Oil puddle sits under the engine on the stand. A visible starter pinion/rotor and battery with cables explain cranking. Failed bearing and other failed components have local flashing red markers, scoring/deformation and a readable selected-component inspection view. Improve metal contrast, fine geometry and canvas resolution without disguising low detail with blur.

## Technical basis and limits
- DENSO, https://www.denso-am.eu/news/starter-troubleshooting : charged battery around 12.6V, typical cranking 200–250 RPM and approximately 9.6V minimum at 20–25°C; cold viscous oil and circuit resistance reduce cranking speed. Model values are gameplay calibration, not a specific vehicle's service specification.
- MAHLE, https://www.mahle-aftermarket.com/na/en/support/installation-tips/bearings-failure-prevention.jsp : the oil film separates bearing and shaft; insufficient lubrication leads to surface damage and heat. Pressure is not itself the remaining film.
- SAE/university cold-start measurements, https://eprints.whiterose.ac.uk/id/eprint/2041/1/2005-01-3896Orion_UDTC_thermal.pdf : exhaust gas and wall metal are measured separately and wall thermal inertia matters. Use separate gas and metal temperatures.

## Acceptance
Battery disconnected cannot crank; low charge cranks slowly. Normal starter operation is visible. Removing oil from a running lubricated engine does not immediately jam it, and continued loaded operation progresses through warning, wear, heating, then failure. Exhaust metal cannot jump hundreds of degrees in one second. Clutch-down shift briefly removes wheel torque and changes RPM/load after engagement; clutch-up loaded shift is rejected with feedback. Damaged components remain locatable during restart and replay. Desktop and mobile controls fit without covering the engine or requiring scrolling for primary play.
