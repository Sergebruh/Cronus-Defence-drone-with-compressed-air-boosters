# Cronus tests

Run from the folder above this one:

    node test/run.js

It recomputes every regression case and compares it with `baseline.json` (relative tolerance 1e-6), then runs the
verification checks: mass conservation, timestep independence, left/right symmetry, determinism, analytical choked
flow and exit velocity, force balance in the hover, and the invalid-state guard. Exit code 0 means all passed.

`node test/run.js --record` rewrites the baseline. Do that only after a deliberate model change, and say in the commit
which numbers moved and why. The baseline is a regression reference for this code, not a validated result: Cronus has
not been built or flown.
