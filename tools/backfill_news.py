"""Rechnet vergangene Nachrichtentage nach, mit den Funktionen des Projekts Weltstimmung (wird nur gelesen).
Aufruf: <Weltstimmung>/.venv/bin/python -B tools/backfill_news.py <Weltstimmung-Ordner> <Zwischenspeicher> <ziel.json> 2026-12-24 [...]"""
import json,shutil,sys
from datetime import date
from pathlib import Path
home,cache,out=map(Path,sys.argv[1:4]);sys.path.insert(0,str(home))
import fetch
cache.mkdir(parents=True,exist_ok=True)
for d in sys.argv[4:]:                       # vorhandene Dateien mitbenutzen, aber nie dort schreiben
    for s in ('','_uebersetzt'):
        n=f"events_{d.replace('-','')}{s}.parquet"
        if (home/'data'/n).exists() and not (cache/n).exists(): shutil.copy2(home/'data'/n,cache/n)
fetch.DATA_DIR=cache
from themen import topics
from palette import relative_scale
old=json.loads(out.read_text()) if out.exists() else [];PAL=[[-1.0,[0.22,0.2,1.0]],[-0.45,[0.15,0.62,1.0]],[0.0,[1.0,0.84,0.5]],[0.45,[1.0,0.48,0.22]],[1.0,[1.0,0.22,0.58]]]
res=[]
for d in sys.argv[4:]:
    df=fetch.load_day(date.fromisoformat(d),True)
    g=df.groupby(df.minute//15);t=[]
    for x in topics(df):
        r=df.iloc[x['event']];t.append(dict(title=x['title'],place=x['place']['de'] if isinstance(x['place'],dict) else x['place'],media=int(x['media']),tone=float(x['tone']),lon=round(float(r.lon)),t=round((int(r.minute)+7.5)/1440,5)))
    res.append(dict(palette=PAL,mood='',date=d,end=1,n=len(df),count=[int(v) for v in g.size().reindex(range(96),fill_value=0)],tone=[float(v) for v in g.tone.mean().reindex(range(96)).fillna(0).round(3)],scale=[float(v) for v in relative_scale(df.tone.to_numpy())],topics=t))
    print(d,len(df),[x['title'] for x in t],flush=True)
res+=[o for o in old if o['date'] not in {r['date'] for r in res}];res.sort(key=lambda r:r['date'])
out.write_text(json.dumps(res[-5:],ensure_ascii=False))
