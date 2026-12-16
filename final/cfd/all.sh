#!/bin/bash
# all.sh: rebuild every mesh and run of the fuselage study, then write ../cfd.js. About an hour on four cores.
set -e
D=$(cd "$(dirname "$0")" && pwd);cd "$D"
./mkcase.sh 1.4 m2; ./mkcase.sh 1.96 m3; ./mkcase.sh 2.744 m4
./run.sh m2 70 r2_70 2500 & ./run.sh m3 70 r3_70 3500 & ./run.sh m4 70 r4_70 2000 & wait
./run.sh m4 40 r4_40 2000 & ./run.sh m4 100 r4_100 2000 & wait
python3 post.py r4_70 70 1 dump
python3 ../tools/cfd_table.py . ../cfd.js
