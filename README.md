# Cronus: compressed-air boosted racing drone

Cronus (first called Dart) is a design and physics simulation of a small, fast tailsitter drone: four 7 in props on a 540 mm body, with two side booster pods that each hold a 0.4 L, 300 bar compressed-air tank and fire through a 2.5 mm throat nozzle for a burst of extra thrust.

<p>
  <img src="media/images/cronus.jpg" alt="Cronus standing on its legs: blue fuselage, four props and a booster pod on each side" width="42%">
  <img src="media/images/boosters.jpg" alt="The two compressed-air boosters with the valves open: tank, regulator, ball valve and nozzle" width="56%">
</p>

*Renders from the app: Cronus on its stand, and its two air boosters firing.*

## Try it

<a href="https://sergebruh.github.io/Cronus-Defence-drone-with-compressed-air-boosters/cronus.html"><img src="https://img.shields.io/badge/Play_Cronus-open_the_simulator-3d95ff?style=for-the-badge&labelColor=020c16" alt="Play Cronus: open the simulator"></a>

Or download [`cronus.html`](cronus.html) (the Download raw file button on that page) and double-click it. It is the whole simulator in one file, about 1.7 MB, and runs offline in a desktop browser (tested in Chrome): fly it, fire the boosters, race the course, open the booster cutaway, run the studies and the 67 checks.

Cronus has not been built or flown. Every speed and force in this repository comes from simulation.

## Key numbers (current model, December 2026)

| Quantity | Value |
| --- | --- |
| Mass | 1.86 kg dry of air, 2.16 kg with both tanks full |
| Peak speed, props only | 239 km/h |
| Peak speed, both boosters fired from cruise | 322 km/h |
| Impulse per booster | 57 N·s over about 4.9 s |
| Drag area at 250 km/h | 96.5 cm² (component build-up, OpenFOAM fuselage) |
| Tests | 67 checks, all passing (`node final/test/run.js`) |

How these were worked out, what was tested and what still needs real measurements: [docs/simulation-methodology.md](docs/simulation-methodology.md).

## Folders

| Folder | What's in it |
| --- | --- |
| [`final/`](final/) | The current app: 6-DOF flight sim, race course, booster cutaway, AR export, parameter studies, verification checks. Start here. See [final/README.md](final/README.md). |
| [`final/cfd/`](final/cfd/) | OpenFOAM case scripts and results for the fuselage drag study. |
| [`final/test/`](final/test/) | Test suite, regression baseline and the latest test report. |
| [`firmware/`](firmware/) | ArduPilot parameters and the Lua boost-valve script, with a bench test and a test harness. |
| [`docs/`](docs/) | Write-ups: simulation methodology, phase 1 audit, coding guide, UK parts list (CSV). |
| [`brand/`](brand/) | Cronus logo, black and white, PNG and SVG. |
| [`blueprints/`](blueprints/) | Engineering drawings: general arrangement, booster assembly, exploded view and parts list (PDF and PNG). |
| [`media/`](media/) | Images and videos of the current Cronus, captured from the app. |
| [`concept/`](concept/) | The original concept page and first speed simulation (Dart era). |
| [`production/`](production/) | The first build plan: interactive 3D model with parts (Dart era). |

The Dart-era folders are kept for history; their numbers are from the first, simpler model.

## Running the app

```
cd final
python3 -m http.server 8000
```

Then open http://localhost:8000/. This multi-file version loads three.js from a CDN. To rebuild the single-file `cronus.html` after changing the app: `python3 final/tools/bundle.py`.
