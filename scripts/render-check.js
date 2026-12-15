/**
 * 前端渲染巡检：无头浏览器 + CDP
 * 逐个路由加载页面，收集控制台错误与未捕获异常，并输出截图。
 * 运行：node scripts/render-check.js
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.CHECK_BASE || 'http://127.0.0.1:5188';
const OUT = join(process.cwd(), 'screenshots');
const PORT = 9333;
const CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ROUTES = [
  { name: '01-login', path: '/#/login', wait: 1000, guest: true },
  { name: '02-register', path: '/#/register', wait: 1000, guest: true },
  { name: '03-dashboard', path: '/#/dashboard', wait: 1400 },
  { name: '04-hall', path: '/#/hall', wait: 1300 },
  { name: '05-service-detail', path: '/#/hall/dorm-repair', wait: 1200 },
  { name: '06-tickets', path: '/#/tickets', wait: 1300 },
  { name: '07-ticket-detail', path: '/#/tickets/1', wait: 1300 },
  { name: '08-agents', path: '/#/agents', wait: 1200 },
  { name: '09-agent-chat', path: '/#/agents/campus-star', wait: 1300 },
  { name: '10-kb', path: '/#/kb', wait: 1300 },
  { name: '11-kb-article', path: '/#/kb/1', wait: 1300 },
  { name: '12-contest', path: '/#/contest', wait: 1400 },
  { name: '13-about', path: '/#/about', wait: 1000 },
  { name: '14-campus', path: '/#/campus', wait: 2200 },
  { name: '15-admin', path: '/#/admin', wait: 1800 },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const exe = (await Promise.all(CANDIDATES.map(async (p) => {
    try { const { accessSync } = await import('node:fs'); accessSync(p); return p; } catch { return null; }
  }))).find(Boolean);
  if (!exe) { console.error('未找到浏览器'); process.exit(1); }
  console.log('浏览器：', exe);

  const profile = join(OUT, '.profile');
  rmSync(profile, { recursive: true, force: true });
  const browser = spawn(exe, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,900',
    'about:blank',
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 40; i += 1) {
    await sleep(250);
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await r.json();
      if (targets.find((t) => t.type === 'page')) break;
    } catch { /* retry */ }
  }
  if (!targets) { console.error('浏览器未就绪'); browser.kill(); process.exit(1); }

  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  const errors = [];
  const warnings = [];

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push(`[exception] ${d.text} ${d.exception?.description || ''}`.slice(0, 300));
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (msg.params.type === 'error') errors.push(`[console] ${text}`.slice(0, 300));
      else if (msg.params.type === 'warning') warnings.push(text.slice(0, 200));
    }
    if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') errors.push(`[log:${e.source}] ${e.text}`.slice(0, 300));
    }
  });

  await new Promise((resolve) => ws.addEventListener('open', resolve));
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');

  const results = [];

  async function visit(rt) {
    errors.length = 0;
    warnings.length = 0;
    await send('Page.navigate', { url: `${BASE}${rt.path}` });
    await sleep(500);
    await send('Runtime.evaluate', { expression: 'location.reload()' });
    await sleep(rt.wait);

    const probe = await send('Runtime.evaluate', {
      expression: `(() => {
        const v = document.querySelector('#view');
        return {
          empty: !!v?.querySelector('.empty'),
          emptyText: v?.querySelector('.empty b')?.textContent || '',
          textLen: (v?.innerText || '').length,
          hasSkeleton: !!v?.querySelector('.skeleton'),
          hash: location.hash,
        };
      })()`,
      returnByValue: true,
    });
    const info = probe.result?.value || {};
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(OUT, `${rt.name}.png`), Buffer.from(shot.data, 'base64'));

    const bad = info.empty || info.textLen < 80 || errors.length > 0;
    results.push({ route: rt.name, ...info, errors: [...errors] });
    console.log(`${bad ? '✗' : '✓'} ${rt.name.padEnd(18)} 文本 ${String(info.textLen).padStart(5)} 字符`
      + `${info.empty ? ` | 空态: ${info.emptyText}` : ''}`
      + `${errors.length ? ` | 错误 ${errors.length}` : ''}`);
    errors.forEach((e) => console.log(`    ${e}`));
  }

  // 先以游客身份访问登录 / 注册
  for (const rt of ROUTES.filter((r) => r.guest)) await visit(rt);

  async function loginAs(account, password) {
    await send('Page.navigate', { url: `${BASE}/#/dashboard` });
    await sleep(900);
    const r = await send('Runtime.evaluate', {
      expression: `(async () => {
        const r = await fetch('/api/auth/login', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({account:'${account}', password:'${password}'})
        });
        return r.status;
      })()`,
      awaitPromise: true, returnByValue: true,
    });
    console.log(`登录 ${account}：`, r.result?.value);
  }

  await loginAs('2022010142', '123456');
  for (const rt of ROUTES.filter((r) => !r.guest && r.path !== '/#/admin')) await visit(rt);

  await loginAs('admin', 'admin123');
  for (const rt of ROUTES.filter((r) => r.path === '/#/admin')) await visit(rt);

  ws.close();
  browser.kill();
  await sleep(400);
  rmSync(profile, { recursive: true, force: true });

  const failed = results.filter((r) => r.empty || r.textLen < 80 || r.errors.length);
  console.log(`\n巡检完成：${results.length} 个路由，${failed.length} 个存在问题`);
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
