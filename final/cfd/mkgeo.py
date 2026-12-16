# Axisymmetric fuselage of Cronus (body of revolution) for a wedge RANS case. Units m.
import math,sys
lev=float(sys.argv[1])          # refinement factor: cell size scales with 1/lev (study: 1.4, 1.96, 2.744)
out=sys.argv[2]
def rB(mm): return 47.5*math.sqrt(max(0,1-(1-mm/70)**2)) if mm<70 else (47.5 if mm<430 else max(13,47.5-(mm-430)/110*34.5))
pts=[]
xs=[0,0.5,1,2,3,5,7,10,14,18,24,30,40,50,60,70]+list(range(90,430,20))+[430]+list(range(440,541,10))
for mm in xs: pts.append((mm/1000,rB(mm)/1000))
h=0.004/lev          # surface size
H=0.12/lev           # far-field size
g=[]
g.append('SetFactory("Built-in");')
n=0
def P(x,y,s):
  global n;n+=1;g.append(f'Point({n})={{{x},{y},0,{s}}};');return n
body=[P(x,r,h) for x,r in pts]
base_axis=P(0.54,0,h)
X0,X1,R1=-1.2,3.5,1.2
inA=P(X0,0,H);inT=P(X0,R1,H);outT=P(X1,R1,H);outA=P(X1,0,H*0.6)
L=0
def Ln(a,b):
  global L;L+=1;g.append(f'Line({L})={{{a},{b}}};');return L
g.append(f'Spline(1000)={{{",".join(map(str,body))}}};')
lbase=Ln(body[-1],base_axis)
laxis1=Ln(inA,body[0]); laxis2=Ln(base_axis,outA)
lout=Ln(outA,outT); ltop=Ln(outT,inT); lin=Ln(inT,inA)
g.append(f'Curve Loop(1)={{{laxis1},1000,{lbase},{laxis2},{lout},{ltop},{lin}}};')
g.append('Plane Surface(1)={1};')
# boundary layer on the body and base, wake box refinement
fl=0.0004/lev**0.5
g.append(f'Field[1]=BoundaryLayer;Field[1].CurvesList={{1000,{lbase}}};Field[1].Size={fl};Field[1].Ratio=1.18;Field[1].Thickness={0.012};Field[1].Quads=1;Field[1].SizeFar={h};')
g.append('BoundaryLayer Field = 1;')
g.append(f'Field[2]=Box;Field[2].VIn={h*1.5};Field[2].VOut={H};Field[2].XMin=-0.08;Field[2].XMax=1.6;Field[2].YMin=0;Field[2].YMax=0.1;Field[2].Thickness=0.4;')
g.append(f'Field[3]=Distance;Field[3].CurvesList={{1000,{lbase}}};Field[3].Sampling=200;')
g.append(f'Field[4]=Threshold;Field[4].InField=3;Field[4].SizeMin={h};Field[4].SizeMax={H};Field[4].DistMin=0.01;Field[4].DistMax=0.6;')
g.append('Field[5]=Min;Field[5].FieldsList={2,4};Background Field=5;')
g.append('Mesh.MeshSizeExtendFromBoundary=0;Mesh.MeshSizeFromPoints=0;Mesh.MeshSizeFromCurvature=0;')
g.append('Mesh.RecombineAll=1;Mesh.Algorithm=6;Mesh.RecombinationAlgorithm=1;')
# one cell thick in z (linear extrusion); OpenFOAM's extrudeMesh turns the front patch into the wedge
g.append('ex[]=Extrude {0,0,0.01} { Surface{1}; Layers{1}; Recombine; };')
g.append('Physical Surface("front")={1};Physical Surface("back")={ex[0]};')
g.append('Physical Volume("fluid")={ex[1]};')
g.append(f'Physical Surface("axis")={{ex[2],ex[5]}};Physical Surface("body")={{ex[3],ex[4]}};Physical Surface("outlet")={{ex[6]}};Physical Surface("top")={{ex[7]}};Physical Surface("inlet")={{ex[8]}};')
g.append('Mesh.MshFileVersion=2.2;')
open(out,'w').write('\n'.join(g)+'\n')
