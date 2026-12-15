const BASE = "http://127.0.0.1:5188";
const login = await fetch(`${BASE}/api/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ account: "2022010142", password: "123456" }),
});
const cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
const res = await fetch(`${BASE}/api/chat/stream`, {
  method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
  body: JSON.stringify({ agentCode: "campus-star", content: "补办学生证要带什么？大概多久能拿到？" }),
});
console.log("status", res.status, "engine", res.headers.get("x-xiaomai-engine"));
const reader = res.body.getReader(); const dec = new TextDecoder();
let buf = "", text = "", events = [];
const t0 = Date.now(); let firstAt = 0;
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buf += dec.decode(value, { stream: true });
  let i;
  while ((i = buf.indexOf("\n\n")) >= 0) {
    const block = buf.slice(0, i); buf = buf.slice(i + 2);
    const ev = /^event: (.+)$/m.exec(block); const dt = /^data: (.+)$/m.exec(block);
    if (!ev || !dt) continue;
    events.push(ev[1]);
    const data = JSON.parse(dt[1]);
    if (ev[1] === "delta") { if (!firstAt) firstAt = Date.now() - t0; text += data.text; }
    if (ev[1] === "done") console.log("done:", JSON.stringify(data));
    if (ev[1] === "citations") console.log("citations:", data.citations.length);
  }
}
console.log("首字", firstAt, "ms | 总长", text.length, "字 | 事件", [...new Set(events)].join(","));
console.log("----"); console.log(text);
