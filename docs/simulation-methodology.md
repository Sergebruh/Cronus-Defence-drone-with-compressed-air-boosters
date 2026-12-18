# Cronus simulation: methodology, tests and limits

Dec 2026

## Summary

The Final page now runs a six-degree-of-freedom flight model with a real-gas air system, a component drag build-up with an OpenFOAM fuselage study, parameter studies, and 67 verification checks that pass in Node and in the browser. With both boosters fired from cruise, it gives a peak of 322 km/h, against 378 km/h from the model before the upgrade. Cronus has not been built or flown, so none of these results is validated.

- The live page is the Final artifact: [Final](https://claude.ai/artifact/RTYQvCqa77RoCX3gD7R8wi). The code is in the repository’s final/ folder, on main and on final-sim.
- The audit that started the work is a separate doc: [Phase 1 audit](https://claude.ai/artifact/8ZPHLLJ6Ncoc38K5C71uer).
- The work ran in ten phases: audit, modules and tests, 6-DOF, thermodynamics, aerodynamics, OpenFOAM, charts and runs, sweeps and Monte Carlo, verification and validation, and the interface pass.
- The colours, the font, the five tabs, the logo and the splash screen are unchanged. No feature was removed.

## Comparison with the original model

The upgraded model predicts lower speeds than the original, mainly because the drag build-up found far more drag than the old guess and the real-gas tank holds less air. Every number below comes from the simulator at the commit named, flown the same way.

| Quantity | Original (single booster, 15 Dec) | Dual booster, 3-DOF (before phase 3) | Upgraded (phase 9, commit e0b8f8d) |
| --- | --- | --- | --- |
| Peak speed, propellers only | 275 km/h | 266.4 km/h | 238.9 km/h |
| Peak speed, both boosters | 395 km/h | 377.7 km/h | 322.2 km/h |
| Peak speed, left booster with heading hold | not modelled | 314.6 km/h | 267.2 km/h |
| Impulse per booster | 134.7 N·s (one tank) | 67 N·s | 57.3 N·s |
| Peak thrust per booster | 51.7 N (one tank) | not recorded | 23.5 N |
| Burn time | 3.61 s | not recorded | 4.94 s |
| Air charge per tank | not recorded | not recorded | 132.3 g |
| Drag area at 250 km/h | 62 cm² (estimate) | 62 cm² (estimate) | 96.5 cm² (build-up with OpenFOAM fuselage) |
| Race lap, air boost | not modelled | 24.06 s | 25.94 s |
| Race lap, propellers only | not modelled | 26.61 s | 28.24 s |

What moved the numbers, in order of size:

1. **Drag.** The component build-up (phase 5) gives 96 to 98 cm² at 250 km/h against the 62 cm² guess. Round motor arms broadside to the flow are about 42 % of it and motor bells about 22 %.
2. **Air properties.** Real-gas tables (CoolProp, Lemmon 2000), wall heat transfer and regulator droop (phase 4) cut the impulse per booster from 67 to 57.3 N·s.
3. **6-DOF dynamics.** Attitude, rotor mixing and the cascaded controller (phase 3) cost a few km/h through trim drag and control limits.
4. **OpenFOAM fuselage.** The CFD fuselage drag (phase 6) is lower than the handbook value, which gained back about 0.8 km/h. Switching the Aero panel to Handbook reproduces the phase 5 baseline exactly (238.09 km/h).

## Methods by area

Each area below says what the code computes and where it lives. Anything marked as an estimate is a choice of mine, not a measurement.

| Area | Method | File | Status |
| --- | --- | --- | --- |
| Rigid body | 6-DOF: position, velocity, unit quaternion attitude, body rates; full inertia tensor from the 30 part masses; RK4 at 1 ms (timestep study: 1 ms agrees with 0.25 ms to 0.02 km/h) | phys.js (Ph.rigid) | Computed |
| Rotors | Four rotors, thrust and torque from a static thrust law with climb inflow, 50 ms motor lag, X mixer | phys.js | Estimate (no thrust stand data) |
| Flight control | Cascaded controller: guidance solves tilt with predicted lift (Newton), attitude P, rate PI (rateKi 40); heading hold puts yaw before thrust | phys.js | Computed |
| Atmosphere | ISA density and pressure from temperature and field elevation; humidity input | phys.js | Computed |
| Tank gas | Real-gas air from CoolProp 8.1.0 tables (Lemmon 2000), gas phase including metastable; wall heat transfer; flags supersaturation instead of hiding it | airprops.js, phys.js | Computed, heat-transfer coefficient estimated |
| Regulator and valve | Regulator droop, supply-pressure effect and Joule-Thomson; ball-valve overlap area in series with line and throat; Cd 0.98 | phys.js | Estimate (no flow bench data) |
| Nozzle | Isentropic, under-expanded thrust, area ratio 4.47, 2.5 mm throat | phys.js | Computed |
| Drag | Raymer component build-up (fuselage, pods, arms, motor bells, legs, fins, wings, base); fuselage from the OpenFOAM table by default | phys.js (Ph.dragBuild), cfd.js | Computed, form factors from handbook |
| Lift | Helmbold slope with Prandtl-Glauert, horseshoe vortex for the view | phys.js, aero.js | Computed |
| Flow display | Analytical potential flow (line sources, crossflow doublets, actuator discs); labelled analytical, not CFD | aero.js | Computed, inviscid |
| Battery | Pack voltage with internal resistance and state of charge | phys.js | Estimate |
| Studies | Sweeps over 10 inputs; Monte Carlo over 11 estimated inputs, uniform ranges, seeded sampling, Spearman rank correlation; Web Workers | study.js, studies.js | Computed |
| Charts and runs | 23-column history at 20 Hz, zoom, CSV export with metadata, up to 4 saved runs, exact replay from the event log | final.js | Computed |

The invalid-state guard stops a run and marks it failed when a value goes non-finite or out of physical range. It does not clamp or correct the value.

## OpenFOAM fuselage study

The fuselage and base drag area is 7.01 cm² at 70 m/s on the finest mesh, with a grid uncertainty (GCI) of 6.7 %. It is about 15 % below the handbook estimate for the same shape.

Setup: OpenFOAM v1912 (Ubuntu package), simpleFoam, steady incompressible RANS, axisymmetric wedge of the fuselage and tail cone only, meshes from gmsh 4.12. Booster pods, arms, rotors and wings are not in the CFD model; they stay in the handbook build-up. Forces are integrated by final/cfd/post.py because this build’s function objects crash.

| Mesh | Cells | CdA at 70 m/s |
| --- | --- | --- |
| m2 | 14,853 | 7.869 cm² |
| m3 | 27,798 | 7.319 cm² |
| m4 | 52,613 | 7.010 cm² |
| Richardson extrapolation |  | 6.634 cm² |

Observed order 1.88, GCI 6.70 % on the fine mesh and 11.69 % on the medium, asymptotic ratio 0.958 (close to 1, so the meshes are in the asymptotic range).

| Speed | CFD CdA (m4) | Pressure force | Viscous force | Handbook CdA |
| --- | --- | --- | --- | --- |
| 40 m/s | 7.869 cm² | 0.162 N | 0.596 N | 9.04 cm² |
| 70 m/s | 7.010 cm² | 0.431 N | 1.637 N | 8.23 cm² |
| 100 m/s | 6.570 cm² | 0.826 N | 3.129 N | 7.79 cm² |

The simulator interpolates this table in log(speed) and follows the handbook trend outside it. Surface pressure on the nose and parallel body agrees with the analytical model in aero.js to within 0.048 in Cp (rms 0.009).

Caveats I would not hide:

- The pressure residual stalls near 1e-5 on m4, and the m4 runs stopped at their iteration limit (2000 or 3000). Forces had been steady for over 1000 iterations.
- The boattail flow stays attached in this solution and the base Cp is +0.15. A real base usually sits at negative Cp, so the CFD base drag is probably low.
- One turbulence model, no transition model, no wind tunnel check.

## Test report

All 67 checks pass, in Node v22.23.5 (about 10.6 s) and in headless Chrome from the Model page (about 9 s), run on 17 December 2026. None of them is an experimental comparison, because there is no test data yet.

| Kind | Count | What it compares against |
| --- | --- | --- |
| Regression | 32 | Stored baseline (test/baseline.json), tolerance 1e-4 relative |
| Numerical | 21 | Conservation, timestep independence, symmetry, determinism, guards |
| Analytical | 8 | Closed-form results |
| Reference data | 4 | Published property data (CoolProp, ISA, humid air) |
| Other models | 2 | The earlier 3-DOF model and the analytical flow model |
| Experimental | 0 | Nothing yet |

The non-regression checks, as they ran:

| Kind | Check |
| --- | --- |
| Numerical | Mass conservation over one booster blow-down |
| Numerical | Timestep independence (1 ms vs 0.5 ms): impulse, peak speed and path for both and for left boost |
| Numerical | Symmetry: left vs right drift mirrored; both boosters give no yaw or drift |
| Numerical | Determinism: repeated run identical |
| Analytical | Choked mass flow at the nozzle supply pressure; valve and line pass the same flow |
| Analytical | Exit velocity (isentropic times efficiency) and exit Mach number from the area ratio |
| Reference data | Compressibility at 310 bar and 20 °C |
| Reference data | Adiabatic blow-down follows the isentrope (200, 100, 40, 20 bar) |
| Reference data | Joule-Thomson cooling through the regulator to 40 bar |
| Numerical | Energy balance of the tank over a full blow-down |
| Numerical | Heat transfer direction: gas warmer than adiabatic, liner cooler than ambient |
| Reference data | Moist air density (20 °C 50 %, 35 °C 80 %) |
| Analytical | Valve open area from the ball geometry |
| Numerical | Free left boost for 25 s stays finite; guard trips on a non-finite state |
| Numerical | Level cruise at 25 m: mean vertical acceleration near zero |
| Numerical | Drag build-up parts sum to the total, jets fill the pod bases, friction falls with Reynolds number |
| Analytical | Wing lift slope: Helmbold at low speed, compressibility at 100 m/s |
| Numerical | Static stability in pitch and yaw, full and empty tanks |
| Analytical | Torque-free body conserves energy and angular momentum (20 s, near the unstable middle axis) |
| Analytical | Free fall matches the closed form |
| Analytical | Constant yaw moment: rate and angle match M/I t and M/(2I) t² |
| Numerical | OpenFOAM table used at computed speeds, base not counted twice |
| Numerical | Grid study order, extrapolation and GCI reproduce from stored mesh results |
| Other models | OpenFOAM vs analytical surface pressure on the nose and body, within 0.06 |
| Numerical | Study runner gives the flight model’s peak, repeatably, and restores parameters |
| Numerical | Attitude quaternion stays unit length (max error 3.3e-16) |
| Numerical | Inertia and CG agree with the part-by-part build-up (within 2 %, 1 mm) |
| Other models | 6-DOF vs earlier 3-DOF peak speeds within 2 % (238.9 vs 240.6, 322.2 vs 322.3 km/h) |

To rerun: `node test/run.js` from final/ (add `--json report.json` for a file), or press Run checks on the Model page. Browser checks of the interface ran at 1440×900, 1366×768 and 390×844 with no console errors.

## Limitations

The model is internally consistent and checked against theory, but nothing in it has been checked against hardware. Cronus has not been built or flown.

- **No experimental data.** Every result is a prediction. Errors of 10 to 30 % in speed would not surprise me until thrust, flow and drag are measured.
- **Rotor model.** Static thrust law with a simple climb-inflow correction. No blade element model, no advance-ratio data for the chosen propellers at 200+ km/h, where they are far outside their usual range.
- **Drag.** Handbook form factors and interference guesses for arms, motor bells, pods, legs and fins. These dominate the total and the Monte Carlo spread (rank correlation about -0.6 for arms and bells).
- **CFD scope.** Only the axisymmetric fuselage, one RANS model, no pods, arms or rotors, no rotor wake. Base flow likely too optimistic (attached boattail, Cp +0.15).
- **Air system.** Regulator droop, valve Cd, line losses and the wall heat-transfer coefficient are estimates. Two-phase condensation in the jet is flagged, not modelled.
- **Controller.** A page autopilot flies the simulation. ArduPilot itself does not run; only the Lua boost script runs, in a Lua VM with stand-ins for the ArduPilot API.
- **Structure.** Rigid airframe. No arm flex, vibration, fatigue or tank mounting loads.
- **Environment.** Steady wind plus simple gusts, no turbulence model, no ground effect beyond the stand.
- **Monte Carlo.** Input ranges are uniform and set by judgement, not from measured scatter, so the spread shows sensitivity, not a confidence interval.
- **Browser maths.** Results can differ by about 1e-6 between engines, which is why the regression tolerance is 1e-4 relative.

## What needs experimental data

A single static firing of one booster would validate more of the model than any other test, so it should come first. The Model page can load each test’s CSV and lay it over the model.

| Order | Test | What it validates | CSV columns |
| --- | --- | --- | --- |
| 1 | Static firing of one booster on a load cell, with tank and nozzle supply pressure transducers and a tank thermocouple, logged at 1 kHz | Thrust, mass flow, burn time; tank pressure and temperature; fits the wall heat-transfer factor | t\_s, thrust\_N, tank\_pressure\_bar |
| 2 | Bench flow test of the regulator at several flows and inlet pressures | Regulator droop and outlet pressure | (not loadable yet) |
| 3 | Thrust stand at several airspeeds, or the maker’s dynamic thrust data for the chosen prop and motor | Propeller thrust against airspeed | (not loadable yet) |
| 4 | Bench discharge of the pack at the flight current profile | Pack voltage and current | (not loadable yet) |
| 5 | Coast-down from steady speed with logged airspeed, or a wind-tunnel test with arms and pods | Drag area | t\_s, speed\_kmh |
| 6 | Flight log (GPS and airspeed) of a boosted run in still air | Peak speed and boost gain | t\_s, speed\_kmh, height\_m |
| 7 | Flight log of attitude and rates during a one-sided boost | Attitude, heading, sideways drift | (not loadable yet) |
| 8 | Timed laps on a marked course | Race lap times | (not loadable yet) |

Tests 1 to 4 are bench tests and need no flying. Tests 5 to 8 need a flying airframe.

## Files, install and how to run

Everything is in the final/ folder of [the repository](https://github.com/Sergebruh/Cronus-Defence-drone-with-compressed-air-boosters/tree/main/final), on both main and final-sim, with a README that repeats this section. The live app is the [Final artifact](https://claude.ai/artifact/RTYQvCqa77RoCX3gD7R8wi).

| Path | Contents |
| --- | --- |
| index.html | Page and layout of the five tabs |
| phys.js | 6-DOF flight, rotors, controller, air system, drag build-up |
| airprops.js | Real-gas air tables (from tools/air\_table.py) |
| cfd.js | OpenFOAM fuselage table and grid study (from tools/cfd\_table.py) |
| aero.js | Analytical flow model for the view (not CFD) |
| final.js | Flight page, charts, runs, CSV export, replay |
| study.js, studies.js | Sweeps and Monte Carlo |
| vv.js, vvworker.js | Verification page and test-data import |
| test/ | checks.js, run.js, baseline.json, report.json (the run of 17 Dec) |
| tools/ | Table generators |
| cfd/ | OpenFOAM case scripts, results and README |

Run the app locally (workers need HTTP, not a file path):

```
cd final
python3 -m http.server 8000
```

Run the tests:

```
cd final
node test/run.js
```

Dependencies:

- Browser: three.js r128 and OrbitControls from public CDNs; fengari-web.js (Lua VM, MIT) is included.
- Tests: Node 18 or later, no packages (checked on v22.23.5).
- Air tables: Python 3 with CoolProp 8.1.0 and numpy.
- CFD: OpenFOAM v1912 and gmsh 4.12 (`apt-get install openfoam gmsh` on Ubuntu 24.04), numpy; `sh cfd/all.sh` reruns the meshes and cases.
