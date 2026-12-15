import { spawn } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
const BASE="http://127.0.0.1:5188"; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const exe="C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const profile=join(process.cwd(),"screenshots",".p-final"); rmSync(profile,{recursive:true,force:true});
const b=spawn(exe,["--headless=new","--remote-debugging-port=9350",`--user-data-dir=${profile}`,"--no-first-run","--disable-gpu","--hide-scrollbars","--window-size=1600,1000","about:blank"],{stdio:"ignore"});
let page=null; for(let i=0;i<50;i++){await sleep(250);try{const r=await fetch("http://127.0.0.1:9350/json/list");const l=await r.json();page=l.find(t=>t.type==="page");if(page)break;}catch{}}
const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pend=new Map(); const errs=[];
const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text); if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")errs.push(m.params.args.map(a=>a.value??a.description??"").join(" "));});
await new Promise(r=>ws.addEventListener("open",r)); await send("Runtime.enable"); await send("Page.enable");
const ev=async(x)=>{const r=await send("Runtime.evaluate",{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result?.value;};
const shot=async(n)=>{const r=await send("Page.captureScreenshot",{format:"png"});writeFileSync(join("screenshots",n+".png"),Buffer.from(r.data,"base64"));};
await send("Page.navigate",{url:`${BASE}/#/login`}); await sleep(900);
await ev(`(async()=>{await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({account:"2022010142",password:"123456"})});return 1})()`);
const go=async(hash,wait)=>{await send("Page.navigate",{url:`${BASE}/#${hash}`});await sleep(500);await ev("location.reload()");await sleep(wait);};
await go("/dashboard",1800); await shot("final-01-dashboard");
await go("/campus",2400); await shot("final-02-campus-empty");
// 选起终点并规划
const click=async(c)=>{await ev(`(()=>{const el=document.querySelector('[data-code="${c}"]'); if(!el) return 0; el.dispatchEvent(new MouseEvent('click',{bubbles:true})); return 1})()`);await sleep(420);};
await click("gate-west"); await click("bld-library");
await ev(`document.querySelector('#planBtn')?.click()`); await sleep(2600); await shot("final-03-campus-route");
// 另一条路线：宿舍南区到体育馆
await ev(`(()=>{document.querySelector('#clearBtn').click();return 1})()`); await sleep(400);
await click("dorm-south"); await click("gym");
await ev(`document.querySelector('#planBtn')?.click()`); await sleep(2400); await shot("final-04-campus-route2");
const r=(await ev("document.querySelector('#resultBlock').innerText")).split("\n").slice(0,6).join(" ");
console.log("route2:", r);
await go("/agents",1400); await shot("final-05-agents");
await go("/hall",1500); await shot("final-06-hall");
console.log("errors:", errs.length?errs.slice(0,2).join(" || "):"none");
ws.close(); b.kill(); await sleep(300); rmSync(profile,{recursive:true,force:true}); process.exit(0);
