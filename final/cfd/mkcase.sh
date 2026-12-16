#!/bin/bash
# mkcase.sh <level> <name>: mesh the fuselage with gmsh, import it, extrude it to a 5 degree wedge, check it.
# Run from anywhere; cases are written next to this script.
set -e
source /usr/share/openfoam/etc/bashrc >/dev/null 2>&1 || true
L=$1;N=$2;D=$(cd "$(dirname "$0")" && pwd);cd "$D"
python3 mkgeo.py $L $N.geo && gmsh -3 $N.geo -o $N.msh -format msh22 > $N.gmsh.log 2>&1
rm -rf base_$N $N; mkdir -p base_$N/system base_$N/constant; cp tmpl/system/controlDict tmpl/system/fvSchemes tmpl/system/fvSolution base_$N/system/
gmshToFoam -case base_$N $N.msh > $N.g2f.log 2>&1
cp -r tmpl $N; sed -i "s#\"BASE\"#\"$D/base_$N\"#" $N/system/extrudeMeshDict
extrudeMesh -case $N > $N.ext.log 2>&1
checkMesh -case $N > $N.check.log 2>&1 || true
grep -E "cells:|Mesh OK|Failed|non-orth|skewness|\*\*\*" $N.check.log | head -12
