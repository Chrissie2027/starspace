"""Andromeda von oben: schräge Himmelsaufnahmen auf die Scheibenebene zurückgerechnet.  build_andromeda.py <ordner mit fuv,w1,w3.fits> <ziel.webp>
GALEX FUV (junge Sterne), WISE 3,4 µm (alte Sterne, nur als gemitteltes Profil), WISE 12 µm (Staub). Hauptachse waagrecht, rechts = Südwest, oben = Nordwest."""
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1:3]; N, HALF, R25, INC = 2048, 1.05, 1.7337, np.cos(np.radians(77))   # R25 in Grad = 23,3 kpc bei 0,77 Mpc
def fits(p):
    b = open(p, 'rb').read(); h = {}; i = 0
    while True:
        k = b[i:i+80].decode('ascii', 'replace'); i += 80
        if k.startswith('END'): break
        if k[8] == '=': h[k[:8].strip()] = k[10:].split('/')[0].strip()
    i = -(-i//2880)*2880; w, l = int(h['NAXIS1']), int(h['NAXIS2'])
    return np.nan_to_num(np.frombuffer(b, {-32: '>f4', -64: '>f8'}[int(h['BITPIX'])], w*l, i).reshape(l, w).astype('f4')[::-1])
def median(a, step, r=2):       # Median über ein (2r+1)²-Raster mit Schrittweite step, blockweise
    p = np.pad(a, r*step, mode='edge'); o = np.empty_like(a)
    for y in range(0, a.shape[0], 200):
        h = min(200, a.shape[0]-y); o[y:y+h] = np.median(np.stack([p[y+j*step:y+j*step+h, i*step:i*step+a.shape[1]] for j in range(2*r+1) for i in range(2*r+1)]), 0)
    return o
def nostars(a, k, floor):       # Vordergrundsterne: Punkte weit über ihrer Umgebung ersetzen
    m = median(a, 4); return np.where(a > k*m+floor, m, a)
q = np.linspace(-HALF, HALF, N, endpoint=False)+HALF/N; X, Y = np.meshgrid(q, q[::-1]); R = np.hypot(X, Y)      # X = Südwest, Y = Nordwest
def sample(a):
    s = a.shape[1]/3.64; x = X*R25*s+a.shape[1]/2-.5; y = -Y*R25*INC*s+a.shape[0]/2-.5
    x = np.clip(x, 0, a.shape[1]-1.01); y = np.clip(y, 0, a.shape[0]-1.01); i, j = x.astype(int), y.astype(int); u, v = (x-i).astype('f4'), (y-j).astype('f4')
    return (a[j, i]*(1-u)+a[j, i+1]*u)*(1-v)+(a[j+1, i]*(1-u)+a[j+1, i+1]*u)*v
def profile(a):                 # Median je Ring
    e = np.linspace(0, 1.1, 90); k = np.digitize(R[::3, ::3].ravel(), e); v = a[::3, ::3].ravel(); p = np.array([np.median(v[k == i]) if (k == i).any() else np.nan for i in range(1, 90)])
    ok = np.isfinite(p); return np.interp(R, ((e[1:]+e[:-1])/2)[ok], p[ok])
F, W3, W1 = fits(f'{src}/fuv.fits'), fits(f'{src}/w3.fits'), fits(f'{src}/w1.fits')
fuv = sample(F)-.0008; w3 = sample(nostars(W3-271, 1.7, 6)); old = profile(sample(W1)); old = np.clip(old-np.interp(1.05, [0, 1.1], [0, 0])-old[R > 1.03].mean(), 0, None)
# Begleiter M32 und heller Stern: durch die Nachbarschaft ersetzen
for x, y, r, shift in ((.188, -.61, .04, 100), (.777, .635, .12, 260)):
    m = np.clip(2-np.hypot(X-x, (Y-y)*.3)/r, 0, 1); fuv = fuv*(1-m)+np.roll(fuv, shift, 1)*m; w3 = w3*(1-m)+np.roll(w3, shift, 1)*m
y = np.clip(fuv, 0, None)/.0085; d = np.clip(w3, 0, None)/45; o = old/np.interp(.25, R[N//2, N//2:], old[N//2, N//2:]); core = np.exp(-(R/.07)**2)
young = 1.25*y**.85*(1-core*.8); o = np.minimum(o, 2.6)**1.1*.36; dust = np.exp(-1.5*np.clip(d, 0, 1.6)*(1-core)*np.clip(1.4-o, .3, 1))
hii = np.clip(y-1.2, 0, 2)*np.clip(d-.35, 0, 1)
c = np.stack([o*1.0*dust**.75+young*.36+hii*.6, o*.80*dust+young*.60+hii*.10, o*.56*dust**1.25+young*1.0+hii*.25], -1)
c = 1-np.exp(-1.25*c); c *= np.clip((1.03-R)/.2, 0, 1)[..., None]**1.2
Image.fromarray((np.clip(c, 0, 1)**(1/1.25)*255+.5).astype('u1')).save(out, quality=88, method=5); print('ok', c.mean((0, 1)))
