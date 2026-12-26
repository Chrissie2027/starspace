import urllib.request,urllib.parse,json,re,sys,time
JD=2461400.5
def q(cmd,center,typ):
    p=dict(format='text',COMMAND=f"'{cmd}'",EPHEM_TYPE=f"'{typ}'",CENTER=f"'500@{center}'",TLIST=f"'{JD}'",OUT_UNITS="'KM-S'",OBJ_DATA="'NO'",REF_PLANE="'ECLIPTIC'")
    if typ=='VECTORS': p['VEC_TABLE']="'2'"
    u='https://ssd.jpl.nasa.gov/api/horizons.api?'+urllib.parse.urlencode(p)
    for k in range(3):
        try:
            t=urllib.request.urlopen(u,timeout=20).read().decode()
            b=t.split('$$SOE')[1].split('$$EOE')[0]
            return {k:float(v) for k,v in re.findall(r'\b([A-Z]{1,2})\s*=\s*([-+0-9.E]+)',b)}
        except Exception as e: err=str(e); time.sleep(1)
    print('FAIL',cmd,err,file=sys.stderr)
el={'mercury':('1',10),'venus':('2',10),'emb':('3',10),'mars':('4',10),'jupiter':('5',10),'saturn':('6',10),'uranus':('7',10),'neptune':('8',10),'pluto':('9',10),
'ceres':('1;',10),'eris':('136199;',10),'sedna':('90377;',10),'haumea':('136108;',10),'makemake':('136472;',10),'halley':('90000030',10),
'phobos':('401',499),'deimos':('402',499),'io':('501',599),'europa':('502',599),'ganymede':('503',599),'callisto':('504',599),
'mimas':('601',699),'enceladus':('602',699),'tethys':('603',699),'dione':('604',699),'rhea':('605',699),'titan':('606',699),'iapetus':('608',699),
'miranda':('705',799),'ariel':('701',799),'umbriel':('702',799),'titania':('703',799),'oberon':('704',799),'triton':('801',899),'charon':('901',999)}
vec={'voyager1':('-31',10),'voyager2':('-32',10),'newhorizons':('-98',10),'pioneer10':('-23',10),'jwst':('-170',399),'moon':('301',399),'earth':('399',10)}
out={'epoch':JD,'elements':{},'vectors':{}}
for k,(c,z) in el.items(): out['elements'][k]=q(c,z,'ELEMENTS')
for k,(c,z) in vec.items(): out['vectors'][k]=q(c,z,'VECTORS')
json.dump(out,open(sys.argv[1],'w'),indent=1)
print({k:(v and v.get('A',v.get('X'))) for d in('elements','vectors') for k,v in out[d].items()})
