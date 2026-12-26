import { chromium } from '/home/claudebox/n8n/node_modules/playwright-core/index.mjs'; import os from 'node:os';
const b = await chromium.launch({ executablePath: os.homedir()+'/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome', args:['--ignore-gpu-blocklist','--use-angle=gl-egl','--enable-gpu'] });
const p = await b.newPage({viewport:{width:1280,height:800}}); p.on('pageerror',e=>console.log('PAGEERR',e.message)); await p.goto(process.env.URL||'http://localhost:8080/'); await p.waitForSelector('body[data-ready]');
for(const i of [0,1,2,7,12,16]){ await p.evaluate(i=>{__app.tour(i);for(let k=0;k<500&&__app.rig.trip;k++)__app.rig.update(.05,{d:1e8})},i); await p.waitForTimeout(3000);
 console.log('Station',i+1,await p.evaluate(()=>new Promise(r=>{let n=0,t=performance.now();const f=()=>{if(++n==60)r({fps:Math.round(60000/(performance.now()-t)),aufloesung:+__app.uni.q.toFixed(2)});else requestAnimationFrame(f)};requestAnimationFrame(f)})));
 if(i==12)await p.screenshot({path:process.argv[2]+'/mw.png'}); }
await p.click('#tEnd'); console.log('Karte:',await p.textContent('#cName'),'|',(await p.textContent('#cFacts')).slice(0,60)); await b.close();
