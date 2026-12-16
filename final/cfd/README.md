# Fuselage drag study, OpenFOAM

What made `../cfd.js`, the table the drag model uses for the fuselage (with its base). Nothing in that file is typed in by hand.

## What it is

- Body: the Cronus fuselage alone, the same profile as `phys.js` (`rB`) and `aero.js`: 70 mm elliptical nose, 95 mm diameter, 17° boattail from 430 mm to a 26 mm flat base at 540 mm. No pods, arms, rotors, wing or fins.
- Flow: steady, incompressible RANS (`simpleFoam`, SIMPLEC), k-ω SST, `nutUSpaldingWallFunction` on the wall, zero incidence, air at 1.204 kg/m³ and ν = 1.511 × 10⁻⁵ m²/s, inlet turbulence 0.1 %.
- Mesh: 2D quadrilateral mesh from gmsh (`mkgeo.py`), boundary-layer block of 12 mm on the body, a refined wake box, extruded by `extrudeMesh` into a 5° wedge. Domain 1.2 m ahead, 3.0 m behind, 1.2 m out.
- Forces: `post.py` integrates pressure and wall shear from the written fields (the `forces` function object crashes in the Ubuntu build of v1912, so it is not used) and scales the wedge to 360°. The wall shear uses the wall-function turbulent viscosity on the wall faces.
- Grid study: meshes m2, m3 and m4 (refinement about 1.37 each way) at 70 m/s; `tools/cfd_table.py` works out the observed order, the Richardson extrapolate and the grid convergence index (Roache, safety factor 1.25, Celik et al. 2008 for unequal ratios). The speed table (40, 70, 100 m/s) is from m4, the finest.

## Install (Ubuntu 24.04)

    sudo apt-get install openfoam gmsh     # OpenFOAM v1912 and gmsh 4.12 from the universe repository
    pip install numpy

## Run

    ./all.sh                               # every mesh and run, then ../cfd.js

or step by step:

    ./mkcase.sh 2.744 m4                   # mesh level 2.744 into case m4 (checkMesh summary printed)
    ./run.sh m4 70 r4_70 2000              # run at 70 m/s, at most 2000 iterations
    python3 post.py r4_70 70 3 dump        # forces at the last 3 written steps, surface Cp and Cf to r4_70/surface.csv
    python3 ../tools/cfd_table.py . ../cfd.js

Each run stops when the initial residuals fall below 10⁻⁶ (pressure) and 10⁻⁷ (velocity, k, ω).

## Limits

Axisymmetric and at zero incidence only. Wall functions with y⁺ of about 3 to 70 rather than a resolved boundary layer. The flow stays attached down the boattail in this RANS solution and the base pressure comes out slightly above ambient; a real base is likely to see suction, and steady RANS is weakest there. No measurement of this body exists, so the results are not validated.
