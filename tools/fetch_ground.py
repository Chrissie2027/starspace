"""Luft- und Satellitenbilder rund um den Menschen (Tempelhofer Feld, Berlin), ineinander geschachtelt.  Aufruf: fetch_ground.py <ziel>
Geoportal Berlin, TrueDOP 2024 (dl-de/zero-2-0); Sentinel-2 cloudless 2016 von EOX (CC BY 4.0)."""
import math,sys,urllib.parse,urllib.request,json
from concurrent.futures import ThreadPoolExecutor
LAT,LON=52.4738,13.4022
T=[(160,'b'),(700,'b'),(3000,'b'),(11000,'b'),(60000,'e'),(260000,'e'),(1100000,'e')]
def get(k):
    w,s=T[k];dy=w/111195/2;dx=dy/math.cos(math.radians(LAT))
    base,layer,ver=(('https://gdi.berlin.de/services/wms/truedop_2024','truedop_2024','1.1.1') if s=='b' else ('https://tiles.maps.eox.at/wms','s2cloudless','1.1.1'))
    q=dict(SERVICE='WMS',REQUEST='GetMap',VERSION=ver,LAYERS=layer,STYLES='',SRS='EPSG:4326',BBOX=f'{LON-dx},{LAT-dy},{LON+dx},{LAT+dy}',WIDTH=1024,HEIGHT=1024,FORMAT='image/jpeg')
    b=urllib.request.urlopen(base+'?'+urllib.parse.urlencode(q),timeout=50).read()
    if b[:2]!=b'\xff\xd8': return k,b[:300]
    open(f'{sys.argv[1]}/ground{k}.jpg','wb').write(b);return k,len(b)
with ThreadPoolExecutor(3) as p:
    for r in p.map(get,range(len(T))): print(r)
