"""Aufruf: python3 build_textures.py <rohbilder> <ziel>   (braucht numpy, Pillow, ImageMagick)"""
import sys,subprocess as sp,colorsys
import numpy as np
from PIL import Image
raw,out=sys.argv[1:3]
jobs=[['magick',f'{raw}/8k_earth_daymap.jpg','-strip','-resize','4096x2048','-quality','84',f'{out}/earth_day.jpg'],
['magick',f'{raw}/mw_sky4k.exr','-evaluate','subtract','0.6%','-evaluate','multiply','2.2','-set','colorspace','RGB','-colorspace','sRGB','-strip','-quality','86',f'{out}/milkyway_sky.jpg'],
['magick',f'{raw}/mw_clean.jpg','-strip','-resize','2048x2048','-quality','86',f'{out}/milkyway_top.jpg'],
 # feine Fassungen für große Bildschirme; mw_sky8k.exr = milkyway_2020_8k_gal.exr, je Bildpunkt viermal dunkler als die 4k-Datei
 ['magick',f'{raw}/mw_clean.jpg','-strip','-filter','Lanczos','-resize','4096x4096','-unsharp','0x0.8+0.6+0.01','-define','webp:method=6','-quality','82',f'{out}/milkyway_top4k.webp'],
 ['magick',f'{raw}/mw_sky8k.exr','-evaluate','multiply','8.8','-evaluate','subtract','1.32%','-set','colorspace','RGB','-colorspace','sRGB','-strip','-define','webp:method=4','-quality','60',f'{out}/milkyway_sky8k.webp']]
for a in 'sun mercury moon mars jupiter saturn uranus neptune'.split(): jobs.append(['cp',f'{raw}/2k_{a}.jpg',f'{out}/{a}.jpg'])
jobs+=[['cp',f'{raw}/2k_venus_atmosphere.jpg',f'{out}/venus.jpg'],['cp',f'{raw}/2k_earth_nightmap.jpg',f'{out}/earth_night.jpg'],['cp',f'{raw}/2k_earth_clouds.jpg',f'{out}/earth_clouds.jpg'],['cp',f'{raw}/2k_saturn_ring_alpha.png',f'{out}/saturn_ring.png']]
ps=[sp.Popen(j) for j in jobs]; assert not any(p.wait() for p in ps)
# WMAP-Karte: Mollweide -> Rechteckprojektion, Farbskala Regenbogen -> blau/orange
im=np.asarray(Image.open(f'{raw}/cmb.png').convert('HSV').resize((2048,1024)),float)/255
H,W=1024,2048;lat=(.5-(np.arange(H)+.5)/H)*np.pi;t=lat.copy()
for _ in range(60):
    f=2*t+np.sin(2*t)-np.pi*np.sin(lat);t-=f/np.maximum(2+2*np.cos(2*t),1e-4)*.7
t=np.clip(t,-np.pi/2,np.pi/2)
lon=(np.arange(W)+.5)/W*2-1
x=np.clip(((lon[None]*np.cos(t)[:,None]*.992)+1)/2*W,0,W-1).astype(int);y=np.clip((1-np.sin(t)*.992)/2*H,0,H-1).astype(int)
s=im[y[:,None],x];T=np.clip(1-s[...,0]/.68,0,1);T=np.where(s[...,0]>.5,(T)*.9*np.clip(s[...,2],.2,1),T)
stops=np.array([[8,22,80],[40,96,170],[150,190,205],[236,222,190],[226,140,62],[130,30,14]],float)
k=T*5;rgb=np.stack([np.interp(k,range(6),stops[:,c]) for c in range(3)],-1)
Image.fromarray(rgb.astype('uint8')).save(f'{out}/cmb.jpg',quality=84)
