# Tests

`checks.js` holds every check: regression against `baseline.json`, then verification. Each check has a kind:
Analytical (closed-form solution), Numerical (conservation, convergence, symmetry, determinism, bookkeeping),
Reference data (CoolProp values from the reference equation of state for air), Other models (an independent model of
the same thing) or Regression (unchanged against the recorded reference, to 0.01 %). None compares with measurements:
no Cronus has been built or flown.

The same file runs in two places:

    node test/run.js            # in Node, from the repository's final/ folder
    node test/run.js --json     # also writes test/report.json with every check, its kind, result and detail
    node test/run.js --record   # writes a new baseline; only after a deliberate model change, explained in the commit

and in the browser, from the Model page (Verification and validation, "Run the checks in this browser"), in a worker
(`vvworker.js`) that loads the same modules the pages use.
