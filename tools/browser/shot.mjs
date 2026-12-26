import { chromium } from '/home/claudebox/n8n/node_modules/playwright-core/index.mjs'; import os from 'node:os';
const [,, out, spec, W=1280, H=800] = process.argv;   // spec: name=js;;name=js
const b = await chromium.launch({ executablePath: os.homedir()+'/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome', headless:true, args:['--headless=new','--ignore-gpu-blocklist','--use-angle=gl-egl','--enable-gpu'] });
const p = await b.newPage({ viewport:{width:+W,height:+H} }); p.on('console',m=>['error','warning'].includes(m.type())&&console.log(m.type(),m.text().slice(0,600))); p.on('pageerror',e=>console.log('PAGEERR',e.message));
const t0=Date.now(); await p.goto(process.env.URL||'http://localhost:8123/'); await p.waitForSelector('body[data-ready]',{timeout:40000}).catch(()=>console.log('NOT READY'));
console.log('ready ms',Date.now()-t0, await p.evaluate(()=>{const g=__app.uni.r.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)}));
for (const s of spec.split(';;')) { const i=s.indexOf('='),n=s.slice(0,i),js=s.slice(i+1); try{
 await p.evaluate(js); await p.evaluate(()=>{const a=__app;for(let i=0;i<400&&a.rig.trip;i++)a.rig.update(.05,{d:1e8});for(let i=0;i<4;i++)a.step(.4)}); await p.waitForTimeout(150); await p.screenshot({path:`${out}/${n}.png`}); }catch(e){console.log('ERR',n,e.message.slice(0,300))} }
await b.close();
