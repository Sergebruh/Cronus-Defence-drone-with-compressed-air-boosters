# Cronus tests

Run from the folder above this one:

    node test/run.js

It recomputes every regression case and compares it with `baseline.json` (relative tolerance 1e-6), then runs the
verification checks: mass conservation, timestep independence, left/right symmetry, determinism, analytical choked
flow and exit velocity, force balance in level cruise, and the invalid-state guard. Then the six-degree-of-freedom
checks: a torque-free tumbling body keeps its energy and angular momentum, free fall matches the closed form, a constant
moment spins the body up at M/I, the attitude quaternion stays unit length, the inertia tensor agrees with the
part-by-part build-up in model.js, and peak speeds agree with the earlier three-degree-of-freedom model (kept in
phys.js as stepLegacy) within 2 %. Exit code 0 means all passed.

`node test/run.js --record` rewrites the baseline. Do that only after a deliberate model change, and say in the commit
which numbers moved and why. The baseline is a regression reference for this code, not a validated result: Cronus has
not been built or flown.
