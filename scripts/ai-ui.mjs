import { spawn } from "node:child_process";
import { writeFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
const BASE="http://127.0.0.1:5188"; const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const exe="C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const profile=join(process.cwd(),"screenshots",".p-ai"); rmSync(profile,{recursive:true,force:true});
const b=spawn(exe,["--headless=new","--remote-debugging-port=9342",`--user-data-dir=${profile}`,"--no-first-run","--disable-gpu","--hide-scrollbars","--window-size=1600,1000","about:blank"],{stdio:"ignore"});
let page=null; for(let i=0;i<50;i++){await sleep(250);try{const r=await fetch("http://127.0.0.1:9342/json/list");const l=await r.json();page=l.find(t=>t.type==="page");if(page)break;}catch{}}
const ws=new WebSocket(page.webSocketDebuggerUrl); let id=0; const pend=new Map(); const errs=[];
const send=(m,p={})=>new Promise((res,rej)=>{const i=++id;pend.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params:p}));});
ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} if(m.method==="Runtime.exceptionThrown")errs.push(m.params.exceptionDetails.text+" "+(m.params.exceptionDetails.exception?.description||"")); if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")errs.push(m.params.args.map(a=>a.value??a.description??"").join(" "));});
await new Promise(r=>ws.addEventListener("open",r)); await send("Runtime.enable"); await send("Page.enable");
const ev=async(x)=>{const r=await send("Runtime.evaluate",{expression:x,awaitPromise:true,returnByValue:true}); if(r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result?.value;};
const shot=async(n)=>{const r=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false}); writeFileSync(join("screenshots",n+".png"),Buffer.from(r.data,"base64"));};
await send("Page.navigate",{url:`${BASE}/#/login`}); await sleep(900);
await ev(`(async()=>{await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({account:"2022010142",password:"123456"})});return 1})()`);
await send("Page.navigate",{url:`${BASE}/#/agents`}); await sleep(600); await ev("location.reload()"); await sleep(1500);
await shot("ai-01-agents");
console.log("engine chip:", await ev("document.querySelector('#engineChip')?.textContent"));
await send("Page.navigate",{url:`${BASE}/#/agents/campus-star`}); await sleep(600); await ev("location.reload()"); await sleep(1600);
await shot("ai-02-chat-empty");
// 真实提问
await ev(`(()=>{const t=document.querySelector('#chatInput'); t.value='宿舍水管漏水怎么报修？多久能上门？'; t.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#sendBtn').click(); return 1})()`);
// 观察流式
await sleep(1200);
console.log("streaming caret:", await ev("!!document.querySelector('.is-streaming')"));
console.log("partial len:", await ev("document.querySelector('.is-streaming .bubble')?.innerText.length || 0"));
await shot("ai-03-streaming");
await sleep(6000);
const full = await ev("document.querySelectorAll('.msg--ai .bubble')[document.querySelectorAll('.msg--ai .bubble').length-1].innerText");
console.log("final len:", full.length);
console.log("citations:", await ev("document.querySelectorAll('.citation').length"));
console.log("actions:", await ev("document.querySelectorAll('[data-act=ticket]').length"));
await shot("ai-04-answer");
console.log("errors:", errs.length?errs.slice(0,2).join(" || "):"none");
ws.close(); b.kill(); await sleep(300); rmSync(profile,{recursive:true,force:true}); process.exit(0);
