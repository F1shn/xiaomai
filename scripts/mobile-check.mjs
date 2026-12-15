import { spawn } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const BASE="http://127.0.0.1:5188"; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const exe="C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const profile=join(process.cwd(),"screenshots",".p-mob"); rmSync(profile,{recursive:true,force:true});
const b=spawn(exe,["--headless=new","--remote-debugging-port=9360",`--user-data-dir=${profile}`,"--no-first-run","--disable-gpu","--hide-scrollbars","--window-size=420,900","about:blank"],{stdio:"ignore"});
let page=null; for(let i=0;i<50;i++){await sleep(250);try{const r=await fetch("http://127.0.0.1:9360/json/list");const l=await r.json();page=l.find(t=>t.type==="page");if(page)break;}catch{}}
const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pend=new Map();
const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);}});
await new Promise(r=>ws.addEventListener("open",r)); await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
const ev=async(x)=>{const r=await send("Runtime.evaluate",{expression:x,awaitPromise:true,returnByValue:true});return r.result?.value;};
const shot=async(n)=>{const r=await send("Page.captureScreenshot",{format:"png"});writeFileSync(join("screenshots",n+".png"),Buffer.from(r.data,"base64"));};
await send("Page.navigate",{url:`${BASE}/#/login`}); await sleep(900);
await ev(`(async()=>{await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({account:"2022010142",password:"123456"})});return 1})()`);
for (const [n,h,w] of [["m2-campus","/campus",2600],["m2-dashboard","/dashboard",1800],["m2-agents","/agents",1500]]) {
  await send("Page.navigate",{url:`${BASE}/#${h}`}); await sleep(500); await ev("location.reload()"); await sleep(w);
  const over = await ev("document.documentElement.scrollWidth > window.innerWidth + 2");
  console.log(n, "横向溢出:", over);
  await shot(n);
}
ws.close(); b.kill(); await sleep(300); rmSync(profile,{recursive:true,force:true}); process.exit(0);
