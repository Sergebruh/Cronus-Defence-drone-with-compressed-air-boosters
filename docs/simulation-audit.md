# Cronus simulation audit (phase 1)

Dec 2026

## Summary

Cronus is a sound conceptual simulator, but most of its headline numbers rest on estimated coefficients and a flight model with only two rotational states. None of it is verified by automated tests, and none of it is validated, because nothing has been built or flown. The deficiencies below are ranked by how much they could change the results.

1. **No pitch or roll dynamics.** Pitch is commanded and rate-limited, not integrated from moments. Roll does not exist, and only yaw has inertia. A 6-DOF rigid-body model is the biggest single upgrade.
2. **Aerodynamic forces are estimates.** The drag areas, the wing lift coefficient and the side-force terms are guesses. Lift follows attitude through sin²θ rather than an angle of attack. There is no Reynolds or Mach dependence. The potential-flow field on screen does not feed the forces.
3. **The rotor model is empirical and lumped.** It is one thrust law for four props, linear in airspeed. It has no per-rotor forces, reaction torque, motor dynamics or inflow-angle effects.
4. **The propulsion thermodynamics are simplified.** These are all assumed: the blow-down exponent, no heat transfer, real-gas Z only at fill, an ideal regulator, a discharge coefficient of 1, a nozzle efficiency of 0.92 and linear valve flow. Energy is not checked.
5. **No verification.** There is no automated test suite, timestep study, conservation check or invalid-state detection, and the ground contact silently clamps the state.
6. **Some scripted motion.** The Cronus page topple and take-apart and the race-lap attitude are scripted or instantaneous. They are labelled as such, but the 6-DOF model should replace them where motion is claimed as physics.

## How the code fits together

One physics file, phys.js, drives the Flight, Propulsion and Race pages, so every page shows the same model. Everything is plain browser JavaScript with three.js r128 and no build step.

| File | Role | Uses |
| --- | --- | --- |
| phys.js | Flight physics and booster gas model, SI units | nothing |
| aero.js | Analytical potential flow for the visual flow layers | phys.js parameters |
| model.js | 3D airframe, parts table, mass properties | three.js |
| final.js | Flight page: scene, controls, telemetry, firmware mode | phys.js, aero.js, model.js, fengari |
| booster.js | Propulsion page: cutaway, gas field, blow-down charts | phys.js |
| lap.js, course.js | Race course, lap sim and replay | phys.js |
| showcase.js | Cronus landing page animation | phys.js, model.js |
| ar.js, usdz.js | AR file export | model.js |

**Frames.** Flight is in a ground frame: x along the course, y up, z to the right. Attitude is θ (thrust axis from vertical, in the x-y plane) and ψ (rotation about the wing-normal axis). The model files are in millimetres with the nose at x = 0 and +z on the drone’s left.

**Time.** The Flight page runs a fixed 1 ms step through an accumulator, so results do not depend on frame rate. Each frame is clamped to 50 ms, so below 20 fps the simulation runs slower than real time instead of catching up. The Race page steps at 2 ms, and the Propulsion page steps each booster at 1 ms at a fifth of real time.

## Flight dynamics

The flight model is a point mass in the vertical plane plus a yaw degree of freedom. It integrates six translational states (x, y, z and their velocities) and one rotational pair (ψ, r). Pitch θ is a commanded kinematic state.

**Equations in use**

- Translation: m·a = F\_thrust + F\_aero + F\_side + W, with thrust along the body axis tilted by θ and ψ.
- Prop thrust: T\_max = T0 (ρ/1.2) k² (1 − V∞/(Vp k)) · lim, with k = Vbattery/Vref. T0 = 108 N is an estimate.
- Drag: D = q (CdA cos²α + CdA\_side sin²α) + L²/(q·π·AR·0.8·S).
- Lift: L = min(needed, q·S·CL·sin²θ), with CL = 0.5 fixed.
- Yaw: Iz·ṛ = N\_booster + N\_aero + N\_controller. Iz comes from the parts table (0.045 to 0.047 kg·m²).
- Side force: crossflow drag on 20 mm strips, plus slender-body and fin lift terms with a 20° fin stall.
- Battery: open-circuit voltage against charge, resistance rising with discharge and age, momentum-theory power over a fixed 0.60 efficiency.

**Numerical method.** Semi-implicit (symplectic) Euler at 1 ms: velocities update first, then positions use the new velocities. It is deterministic: the physics uses no random numbers.

**Assumptions and limits**

- Pitch follows the controller’s demand at up to 2 rad/s, with no inertia or pitching moment. Moments shown for pitch are worked backwards from the motion.
- No roll at all. The airframe cannot bank, so turns in the Race model use an instantaneous thrust tilt.
- The controller is idealised: it puts thrust exactly where it wants within the limits.
- There are no individual rotors, so no reaction torque, rotor-speed dynamics or gyroscopic terms.
- The wing has no angle of attack: lift depends on θ, not on the airflow angle over the wing.
- Below the stand height the state is clamped (y = y0, vy ≥ 0), which is undocumented ground contact.
- Wind is a 1-D tailwind or headwind with an optional sinusoidal gust, not a turbulence model.

## Propulsion and thermodynamics

Each booster is a lumped tank, an ideal regulator, a valve and a choked converging-diverging nozzle, stepped at 1 ms. The two boosters are independent copies.

**Equations in use**

- Tank: p = p0 (m/m0)^n and T = T0 (m/m0)^(n−1), with n = 1.25 assumed. This stands in for an energy balance with wall heat transfer.
- Initial charge: m0 = p0·V/(Z·R·T0), with Z = 1.08 at 310 bar. After filling, the gas is treated as ideal.
- Regulator: pc = min(p\_tank, p\_set). There is no droop with flow, no lock-up dynamics and no Joule-Thomson cooling.
- Valve: flow scales linearly with opening over 0.10 s. A real ball valve’s flow area is not linear in angle.
- Nozzle: choked flow ṁ = valve·pn·At/c\*, with discharge coefficient 1. Exit velocity is the ideal expansion to ambient times η = 0.92, and F = ṁ·ve. Pressure thrust and over- or under-expansion are folded into that ideal-expansion assumption.
- Intensity: the nozzle supply is k·pc. It has no hardware behind it yet.

**Propulsion page field.** The colours along the passage come from isentropic area-ratio relations at each station. Separation is placed where the static pressure reaches ambient, which is simpler than the usual criterion (separation at roughly 0.3 to 0.4 of ambient). The shock-cell pattern and mixing in the jet are an illustrative formula, not a solution.

**What is not checked.** Nothing confirms that the energy leaving the tank matches the jet’s kinetic energy plus losses. The thermal mass of the tank wall and liner is not modelled, though it matters: it keeps the gas warmer than n = 1.25 suggests in a slow blow-down and cooler in a fast one.

## Aerodynamics and flow visualisation

The flow layers come from a real calculation, but an inviscid one that is not coupled to the forces. The forces themselves come from estimated coefficients.

| Shown | Comes from | Status |
| --- | --- | --- |
| Streamlines, flow section | Potential flow: 40 line sources fitted by least squares (residual under 3 %), crossflow doublets, actuator-disc rotors, one horseshoe vortex | Computed, inviscid, axial flow only (ignores sideslip) |
| Surface Cp | Bernoulli on that field with the Prandtl–Glauert factor | Computed, not valid inside rotor slipstreams |
| Transition marker | Flat-plate Re\_x = 5×10⁵ | Estimate |
| Drag, lift, side force used in flight | CdA, CdA\_side, CL, strip and fin coefficients | Estimates, not derived from the field |
| Air streaks, rotor blur, jet cone | Drawn from airspeed, rotor state and thrust | Illustrative |

**What is missing.** There is no viscous drag build-up (skin friction from Reynolds number, form factors), no boundary layer, separation, wake or vorticity, no compressibility in the forces (Mach 0.31 at 378 km/h, a 5 % effect on q-based terms), and no interference between rotors, wing, pods and body. Wall shear, turbulence quantities and convergence histories cannot honestly be shown without a viscous solver.

## Race, Cronus page and AR

| Feature | What is simulated | What is scripted or simplified |
| --- | --- | --- |
| Race lap | Point mass on a fixed line, 2 ms steps, same props, battery, boosters and drag | Instant attitude, speed envelope from a 6 g load limit (estimate), no wind, single centre-line boost |
| Cronus page | Lift-off and hover: vertical form of the flight model with a height controller | Floating onto its side and the take-apart are scripted and labelled illustrative |
| AR files | The page’s own geometry at full size | Tap animations are scripted (Quick Look behaviours) |

The race lap still fires both boosters together. Differential boost in turns is not modelled.

## Numerics

The 1 ms step is already converged for the quantities the pages report. I ran a timestep study for this audit: 20 s from a 10 s props-only cruise, with the boost fired at 10 s. Peak speed changes by less than 0.02 km/h between 1 ms and 0.25 ms.

| Case | Step | Peak speed, km/h | Distance at 20 s, m | Sideways drift, m |
| --- | --- | --- | --- | --- |
| Props only | 4 ms | 266.39 | 1140.0 | 0 |
| Props only | 1 ms | 266.38 | 1139.5 | 0 |
| Props only | 0.25 ms | 266.38 | 1139.4 | 0 |
| Both boosters | 4 ms | 377.77 | 1246.2 | 0 |
| Both boosters | 1 ms | 377.69 | 1245.7 | 0 |
| Both boosters | 0.25 ms | 377.67 | 1245.6 | 0 |
| Left only, heading hold | 4 ms | 314.69 | 1144.8 | 215.66 |
| Left only, heading hold | 1 ms | 314.63 | 1144.3 | 215.47 |
| Left only, heading hold | 0.25 ms | 314.62 | 1144.2 | 215.42 |

Differences fall roughly in proportion to the step, as expected for a first-order method. No run produced a non-finite value.

**Gaps**

- No runtime check for NaN, negative mass or pressure, or energy drift.
- Frame time is clamped at 50 ms, so a slow device runs in slow motion. That is not shown to the user.
- The ground clamp changes the state without logging it.
- The heavier analyses (race sweep, propulsion blow-down) run on the main thread in time slices rather than in a Web Worker.

## Verification and validation today

Verification is ad hoc and validation is zero. I tested the code while building it with throwaway scripts, which are not kept as a suite. Cronus has not been built or flown, so no result is validated.

Validation would need measurements that only hardware can give:

- Static thrust and current of one motor and prop on a load cell, at several voltages.
- Thrust, chamber pressure and gas temperature from one booster on a test stand, through a full blow-down.
- Drag and side force of the airframe from a wind tunnel, or estimated from coast-down flights.
- Mass, CG and the three moments of inertia from a bifilar or trifilar pendulum.
- Flight logs from the flight controller for speed, attitude and battery during a boost.

## Upgrade plan

Each phase is tested before the next one relies on it, and the current model is kept as a baseline to compare against.

| Phase | What gets built | Needs from outside |
| --- | --- | --- |
| 2 | Physics split into modules, a Node regression suite pinned to today’s results, runtime checks for invalid states | Nothing |
| 3 | 6-DOF rigid body: quaternions, full inertia tensor from the parts table, four rotors with thrust, reaction torque and motor lag, a cascaded attitude controller, RK4 at 1 ms | Nothing; inertia and rotor constants stay estimates until measured |
| 4 | Tank energy balance with wall heat transfer, real-gas properties, regulator droop, discharge coefficient, valve area curve, an energy-conservation check | Published gas data (NIST REFPROP-type fits) |
| 5 | Component drag build-up from Reynolds number, Mach correction, angle-of-attack and sideslip coefficients, sweeps | Textbook methods (Hoerner, Raymer) |
| 6 | OpenFOAM case files (snappyHexMesh, simpleFoam with k-ω SST) for the body, run here at a few speeds and angles, imported as coefficient tables and field slices with residual histories | OpenFOAM v1912 installs in my workspace (checked). Coarse meshes only: about 0.5 to 2 million cells on 4 cores |
| 7 | Charts with zoom, cursor read-out, overlays and CSV export; saved and compared runs | Nothing |
| 8 | Parameter sweeps and Monte Carlo over the estimated inputs in a Web Worker | Nothing |
| 9 | Verification page: analytical checks, timestep and mesh studies, conservation tests, an import slot for test data | Real measurements for validation |
| 10 | Interface pass and full desktop and phone testing | Nothing |

What cannot be done without hardware: any claim of real-world accuracy. The validation slots will stay empty until measurements exist, and the pages will keep saying nothing has been built or flown.
