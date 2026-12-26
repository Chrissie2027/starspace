import { chromium } from '/home/claudebox/n8n/node_modules/playwright-core/index.mjs'; import os from 'node:os';
const b = await chromium.launch({ executablePath: os.homedir()+'/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome', args:['--ignore-gpu-blocklist','--use-angle=gl-egl','--enable-gpu'] });
const p = await b.newPage({ viewport:{width:1280,height:800} }); p.on('pageerror',e=>console.log('PAGEERR',e.message)); p.on('console',m=>m.type()=='error'&&console.log(m.text().slice(0,800)));
await p.goto('http://localhost:8123/'); await p.waitForSelector('body[data-ready]',{timeout:30000});
for (const j of ["0","__app.go('earth')","__app.tour(3)","__app.tour(8)","__app.tour(12)"]) {
 const t=Date.now(); const r = await Promise.race([p.evaluate(async j=>{eval(j);const a=__app;let n=0;while(a.rig.trip&&n++<400)a.rig.update(.05,{d:1e8});
  const g=a.uni.r.getContext(),px=new Uint8Array(4);let cpu=0;let t0=performance.now();for(let i=0;i<12;i++)a.step(.016);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);t0=performance.now();for(let i=0;i<5;i++){const c=performance.now();a.step(.016);cpu+=performance.now()-c;g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px)}
  return {trip:n,cpu:(cpu/5).toFixed(1),frame:((performance.now()-t0)/5).toFixed(1)}},j),new Promise(r=>setTimeout(()=>r('TIMEOUT'),9000))]); console.log(j,JSON.stringify(r),Date.now()-t); if(r==='TIMEOUT')break; }
b.close(); setTimeout(()=>process.exit(),1500);
