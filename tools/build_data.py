"""Bereitet die Rohkataloge auf.  Aufruf: python3 build_data.py <rohdaten-ordner> <ziel-ordner>
Weltkoordinaten: heliozentrisch, Ekliptik J2000, Achsen (x, z, -y), also +Y = Nordpol der Ekliptik."""
import sys,csv,json
import numpy as np
raw,out=sys.argv[1:3]
D=np.pi/180; EPS=23.4392911*D
def world(ra,dec,r):
    ra,dec,r=(np.asarray(v,float) for v in(ra,dec,r)); ra=ra*D;dec=dec*D
    x=r*np.cos(dec)*np.cos(ra);y=r*np.cos(dec)*np.sin(ra);z=r*np.sin(dec)
    return eq(x,y,z)
def eq(x,y,z): return np.stack([x,-np.sin(EPS)*y+np.cos(EPS)*z,-(np.cos(EPS)*y+np.sin(EPS)*z)],-1)
# Planck 2018, flach: H0=67.66, Om=0.3111, Or=9.1e-5
zz=np.concatenate([np.linspace(0,12,24001)]);Om,Or=.3111,9.1e-5
E=np.sqrt(Or*(1+zz)**4+Om*(1+zz)**3+1-Om-Or);c=299792.458
DC=np.concatenate([[0],np.cumsum((1/E[1:]+1/E[:-1])/2*np.diff(zz))])*c/67.66
dist=lambda z:np.interp(z,zz,DC)
def save(name,rows,fmt):
    with open(f'{out}/{name}','w') as f:
        for r in rows: f.write(','.join(k%v for k,v in zip(fmt,r)).replace('-0.000,','0,')+'\n')
    print(name,len(rows))
# Sterne (HYG)
rows=[];named=[]
want={'Proxima Centauri','Rigil Kentaurus','Toliman',"Barnard's Star",'Sirius','Procyon','Altair','Vega','Arcturus','Aldebaran','Betelgeuse','Rigel','Antares','Polaris','Deneb','Canopus','Capella','Fomalhaut','Spica','Regulus','Pollux','Castor','Alcyone','Achernar','Mizar','Bellatrix'}
for r in csv.DictReader(open(raw+'/hyg.csv')):
    d=float(r['dist'])
    if d<=0 or d>=5000: continue
    m=float(r['mag'])
    p=eq(float(r['x']),float(r['y']),float(r['z']));ci=float(r['ci'] or .6)
    if r['proper'] in want: named.append(dict(name=r['proper'],p=[round(float(v),5) for v in p],d=d,M=float(r['absmag']),ci=ci,sp=r['spect']))
    if m<8.6 or d<40: rows.append((*p,float(r['absmag']),ci))
save('stars.csv',rows,('%.3f','%.3f','%.3f','%.2f','%.2f'))
json.dump(named,open(out+'/named_stars.json','w'),indent=0);print(len(named),sorted(want-{n['name'] for n in named}))
# Nahe Galaxien (UNGC, gemessene Entfernungen) + 2MRS (Rotverschiebung)
rows=[];tab=0
for l in open(raw+'/ungc.tsv'):
    if l.startswith('#'): continue
    f=[s.strip() for s in l.rstrip('\n').split('\t')]
    if f[0]=='Name': tab+=1
    if tab!=1 or len(f)<6 or not f[1][:1].isdigit(): continue
    h=[float(v) for v in f[1].split()];g=f[2];s=-1 if g[0]=='-' else 1;q=[float(v) for v in g.strip('+-').split()]
    if not f[5] or float(f[5])<=0: continue
    d=float(f[5]);B=float(f[3] or 16);t=float(f[4] or 9)
    if d<.05: continue
    rows.append((*world((h[0]+h[1]/60+h[2]/3600)*15,s*(q[0]+q[1]/60+q[2]/3600),d),B-5*np.log10(d*1e5),0 if t<2 else 1))
n=len(rows);a=[]
for l in open(raw+'/2mrs_vizier.cfa.harvard.edu.tsv'):
    f=[s.strip() for s in l.split('\t')]
    try: a.append([float(v) for v in f[:4]])
    except ValueError: pass
a=np.array(a)
gp=world([192.85948],[27.12825],[1])[0];gc=world([266.40499],[-28.93617],[1])[0];gl=np.cross(gp,gc)
u=world(a[:,0],a[:,1],np.ones(len(a)));l=np.arctan2(u@gl,u@gc);b=np.arcsin(u@gp)
v=a[:,3]+300*np.sin(l)*np.cos(b)      # Bezug: Schwerpunkt der Lokalen Gruppe
ok=v>760;a=a[ok];v=v[ok];u=u[ok];d=dist(v/c)
rng=np.random.default_rng(1)
rows+=[(*(u[i]*d[i]),a[i,2]-5*np.log10(d[i]*1e5)+3.6,int(rng.random()<.6)) for i in range(len(a))]
save('galaxies.csv',rows,('%.3f','%.3f','%.3f','%.1f','%d'));print('UNGC',n)
# SDSS
rows=[]
for k,name in enumerate(('sdss_gal','sdss_qso')):
    a=np.array([[float(v) for v in l.split(',')] for l in open(f'{raw}/{name}.csv') if l[:1].isdigit()])
    if k==0: a=a[rng.permutation(len(a))[:60000]]
    p=world(a[:,0],a[:,1],dist(a[:,2]));rows+=[(*q,k) for q in p]
save('sdss.csv',rows,('%.1f','%.1f','%.1f','%d'));print('fernster Quasar Mpc',max(np.linalg.norm(r[:3]) for r in rows))
# Kleinkoerper
rows=[]
for k,name in enumerate(('mba','tno')):
    for r in json.load(open(f'{raw}/{name}.json'))['data']:
        try: v=[float(x) for x in r[1:8]]
        except TypeError: continue
        if v[1]>=.98: continue
        if k and (float(r[8])>7.3): continue
        n=.01720209895/v[0]**1.5/D
        rows.append((*v[:5],(v[5]+n*(2461400.5-v[6]))%360,k))
save('asteroids.csv',rows,('%.4g','%.4f','%.2f','%.2f','%.2f','%.2f','%d'))
