# Body force from written OpenFOAM fields (pressure + wall shear with the wall-function nut), wedge scaled to 360 degrees.
import sys,os,re,math,numpy as np
case=sys.argv[1];rho=1.204;nu=1.511e-5;wedge=5.0
def rd(path):
  t=open(path).read();t=re.sub(r'//.*','',t);i=t.index('FoamFile');j=t.index('}',i);return t[j+1:]
def lst(path,typ=float):
  t=rd(path);m=re.search(r'(\d+)\s*\(',t);n=int(m.group(1));body=t[m.end():]
  return n,body
pm=case+'/constant/polyMesh/'
n,b=lst(pm+'points');P=np.array(re.findall(r'\(([^()]*)\)',b)[:n],float).reshape(-1,3) if False else np.array([list(map(float,x.split())) for x in re.findall(r'\(([^()]*)\)',b)[:n]])
n,b=lst(pm+'faces');F=[list(map(int,x.split())) for x in re.findall(r'\d+\(([^()]*)\)',b)[:n]]
n,b=lst(pm+'owner');O=np.array(b.split()[:n],int)
n,b=lst(pm+'neighbour');N=np.array(b.split()[:n],int)
bd=rd(pm+'boundary');m=re.search(r'body\s*\{([^}]*)\}',bd);st=int(re.search(r'startFace\s+(\d+)',m.group(1)).group(1));nf=int(re.search(r'nFaces\s+(\d+)',m.group(1)).group(1))
def fgeo(fi):
  pts=P[F[fi]];c0=pts.mean(0);S=np.zeros(3);C=np.zeros(3);A=0
  for k in range(len(pts)):
    a,b2=pts[k],pts[(k+1)%len(pts)];s=0.5*np.cross(a-c0,b2-c0);ar=np.linalg.norm(s);S+=s;C+=ar*(a+b2+c0)/3;A+=ar
  return S,(C/A if A>0 else c0)
# cells that own body faces: centroid by pyramid decomposition
cells=set(O[st:st+nf]);cf={c:[] for c in cells}
for fi in range(len(O)):
  if O[fi] in cf: cf[O[fi]].append(fi)
for fi in range(len(N)):
  if N[fi] in cf: cf[N[fi]].append(fi)
cc={}
for c,fl in cf.items():
  geos=[fgeo(f) for f in fl];est=np.mean([g[1] for g in geos],0);V=0;C=np.zeros(3)
  for (S,fc),f in zip(geos,fl):
    sgn=1 if O[f]==c else -1;pv=sgn*np.dot(S,fc-est)/3;V+=pv;C+=pv*(0.75*fc+0.25*est)
  cc[c]=C/V
def field(t,name):
  txt=open(f'{case}/{t}/{name}').read();m=re.search(r'internalField\s+nonuniform\s+List<(\w+)>\s*(\d+)\s*\(',txt)
  n=int(m.group(2));rest=txt[m.end():]
  if m.group(1)=='vector':v=np.array([list(map(float,x.split())) for x in re.findall(r'\(([^()]*)\)',rest[:rest.index('boundaryField')])[:n]])
  else:v=np.array(rest[:rest.index(')')].split()[:n],float)
  bf=txt[txt.index('boundaryField'):];mb=re.search(r'body\s*\{(.*?)\n\s*\}',bf,re.S);bv=None
  if mb and 'nonuniform' in mb.group(1):
    q=mb.group(1);k=q.index('(',q.index('nonuniform'));bv=np.array(q[k+1:q.index(')',k)].split()[:nf],float)
  return v,bv
def force(t):
  p,_=field(t,'p');U,_=field(t,'U');_,nutw=field(t,'nut');Fp=np.zeros(3);Fv=np.zeros(3);yp=[]
  for i in range(nf):
    fi=st+i;S,fc=fgeo(fi);c=O[fi];A=np.linalg.norm(S);n=S/A;Fp+=rho*p[c]*S
    d=np.dot(fc-cc[c],n);d=abs(d);u=U[c]-np.dot(U[c],n)*n;nue=nu+(nutw[i] if nutw is not None else 0);tau=rho*nue*u/d;Fv+=tau*A
    ut=math.sqrt(np.linalg.norm(tau)/rho);yp.append(d*ut/nu)
  k=360/wedge;return Fp[0]*k,Fv[0]*k,np.array(yp)
times=sorted([d for d in os.listdir(case) if re.fullmatch(r'[0-9.e+-]+',d) and d!='0'],key=float)
U0=float(sys.argv[2]) if len(sys.argv)>2 else 70
for t in times[-int(sys.argv[3]) if len(sys.argv)>3 else -1:]:
  fp,fv,yp=force(t);q=0.5*rho*U0*U0
  print(f'{t} Fpress {fp:.4f} N Fvisc {fv:.4f} N total {fp+fv:.4f} N CdA {(fp+fv)/q*1e4:.3f} cm2 y+ {yp.min():.1f}-{np.median(yp):.1f}-{yp.max():.1f}')
# optional: surface distribution along the body for the last time (x, r, Cp, Cf) -> <case>/surface.csv
if len(sys.argv)>4 and sys.argv[4]=='dump':
  t=times[-1];p,_=field(t,'p');U,_=field(t,'U');_,nutw=field(t,'nut');q=0.5*U0*U0;rows=[]
  for i in range(nf):
    fi=st+i;S,fc=fgeo(fi);c=O[fi];A=np.linalg.norm(S);n=S/A;d=abs(np.dot(fc-cc[c],n))
    u=U[c]-np.dot(U[c],n)*n;nue=nu+(nutw[i] if nutw is not None else 0);tx=nue*u[0]/d
    rows.append((fc[0],math.hypot(fc[1],fc[2]),p[c]/q,tx/q,n[0]))
  rows.sort();f=open(case+'/surface.csv','w');f.write('x_m,r_m,Cp,Cf_x,nx\n')
  for r in rows:f.write('%.5f,%.5f,%.5f,%.6f,%.4f\n'%r)
  print('wrote',case+'/surface.csv',len(rows))
