#!/bin/bash
# run.sh <mesh case> <U m/s> <run name> [iterations]: copy the mesh case, write the inlet, wall and far-field conditions, run simpleFoam
source /usr/share/openfoam/etc/bashrc >/dev/null 2>&1 || true
M=$1;U=$2;R=$3;IT=${4:-3000};D=$(cd "$(dirname "$0")" && pwd);cd "$D";rm -rf $R;cp -r $M $R;rm -rf $R/0;mkdir $R/0
sed -i 's/^\(\s*\)type\(\s*\)patch;/\1type\2patch;/' $R/constant/polyMesh/boundary
python3 - "$R" "$U" "$IT" <<'PY'
import sys,re,math
R,U,IT=sys.argv[1],float(sys.argv[2]),sys.argv[3]
b=open(R+'/constant/polyMesh/boundary').read()
b=re.sub(r'(body\s*\{\s*type\s*)patch;',r'\1wall;',b);open(R+'/constant/polyMesh/boundary','w').write(b)
c=open(R+'/system/controlDict').read().replace('endTime 3000;','endTime %s;'%IT).replace('writeInterval 3000;','writeInterval %s;'%IT);open(R+'/system/controlDict','w').write(c)
I=0.001;k=1.5*(I*U)**2;om=k**0.5/(0.09**0.25*0.01)
H='FoamFile{version 2.0;format ascii;class %s;object %s;}\n'
def f(name,cls,dim,internal,bcs):
  s=H%(cls,name)+'dimensions %s;\ninternalField uniform %s;\nboundaryField{\n'%(dim,internal)
  for p,v in bcs.items(): s+='  %s{%s}\n'%(p,v)
  s+='  "(front|back)"{type wedge;}\n  axis{type zeroGradient;}\n}\n';open(R+'/0/'+name,'w').write(s)
Uv='(%g 0 0)'%U
f('U','volVectorField','[0 1 -1 0 0 0 0]',Uv,{'inlet':'type fixedValue;value uniform %s;'%Uv,'outlet':'type inletOutlet;inletValue uniform (0 0 0);value uniform %s;'%Uv,'top':'type slip;','body':'type noSlip;'})
f('p','volScalarField','[0 2 -2 0 0 0 0]','0',{'inlet':'type zeroGradient;','outlet':'type fixedValue;value uniform 0;','top':'type slip;','body':'type zeroGradient;'})
f('k','volScalarField','[0 2 -2 0 0 0 0]','%g'%k,{'inlet':'type fixedValue;value uniform %g;'%k,'outlet':'type inletOutlet;inletValue uniform %g;value uniform %g;'%(k,k),'top':'type slip;','body':'type kqRWallFunction;value uniform %g;'%k})
f('omega','volScalarField','[0 0 -1 0 0 0 0]','%g'%om,{'inlet':'type fixedValue;value uniform %g;'%om,'outlet':'type inletOutlet;inletValue uniform %g;value uniform %g;'%(om,om),'top':'type slip;','body':'type omegaWallFunction;value uniform %g;'%om})
f('nut','volScalarField','[0 2 -1 0 0 0 0]','0',{'inlet':'type calculated;value uniform 0;','outlet':'type calculated;value uniform 0;','top':'type calculated;value uniform 0;','body':'type nutUSpaldingWallFunction;value uniform 0;'})
PY
simpleFoam -case $R > $R.log 2>&1
echo "done $R $(tail -3 $R.log | head -1)"
