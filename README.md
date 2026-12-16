# Dart: compressed-air boosted racing drone

A small, fast drone (about 1.9 kg, four 7 in props) with a 0.8 L, 310 bar high-pressure air tank that fires out of a tail nozzle for a short burst of extra thrust. Props alone reach about 280 km/h; firing the air boost at top speed pushes it to about 390 km/h for roughly 3.5 seconds (simulated).

## Folders

| Folder | What's in it |
| --- | --- |
| `concept/` | The original design page: feasibility, the Dart concept and the first speed simulation (`sim.js`). |
| `data/` | Simulation results: `sim-race.mp4` (race video of props-only vs boosted), `sim-chart.png` (speed chart) and `final-sim-boost-3s.mp4` (a recorded flight in the Final sim, air boost fired 3 s after launch, peaking near 350 km/h). |
| `production/` | Build plan: an interactive 3D model with a label and rough cost on every part (`m3d.js`). |
| `final/` | Combined design and physics sim with a boost button. `phys.js` is the flight physics (thrust, drag, gravity, wind, battery sag over the flight, tank blowdown, plus the two rivals: a props-only drone and a single-use solid-motor drone), `final.js` is the 3D scene with all three drones racing, the air-path diagram and charts, and `booster.js` is the animated deep dive into the compressed-air booster. |

## Opening the pages

Each folder's `index.html` is a self-contained page. Open it in a browser (double-click it, or run `python3 -m http.server` in the repo root and visit `http://localhost:8000/final/`). The 3D pages load three.js from a CDN, so they need an internet connection.

## Key numbers

- Mass: about 1.89 kg built
- Props: 4 x 7 in high-pitch, about 110 N static thrust
- Air: 0.8 L tank at 310 bar, 40 bar regulator, 3.5 mm nozzle throat
- Drag area (CdA): about 0.0055 m²
- Build cost: roughly $1,120 (rough USD estimate)

Speeds are from simulation, not flight tests.

## Showcase page

`index.html` in the repo root is a one-page showcase (key numbers, race video, links to the sim, 3D model and concept) for sharing, for example on LinkedIn. `linkedin-card.png` (1200 x 627) is its preview image. To put it online with GitHub Pages: Settings → Pages → Source "Deploy from a branch" → `main` / root. It will be at `https://sergebruh.github.io/dart-boost-drone/`. GitHub Pages needs the repo to be public on a free plan.
