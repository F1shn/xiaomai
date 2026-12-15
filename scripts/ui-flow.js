/**
 * 交互巡检：在无头浏览器里真实点击一遍关键流程
 * 1) 学生登录 → 2) 智能体提问并渲染回答 → 3) 服务详情打开办理弹窗 → 4) 提交工单
 * 运行：node scripts/ui-flow.js
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.CHECK_BASE || 'http://127.0.0.1:5188';
const OUT = join(process.cwd(), 'screenshots');
const PORT = 9334;
const CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name} ${extra}`); }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const exe = CANDIDATES.find((p) => existsSync(p));
  if (!exe) { console.error('未找到浏览器'); process.exit(1); }

  const profile = join(OUT, '.profile-flow');
  rmSync(profile, { recursive: true, force: true });
  const browser = spawn(exe, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1440,900', 'about:blank',
  ], { stdio: 'ignore' });

  let page = null;
  for (let i = 0; i < 40; i += 1) {
    await sleep(250);
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch { /* retry */ }
  }
  if (!page) { console.error('浏览器未就绪'); browser.kill(); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();
  const errors = [];

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  await send('Runtime.enable');
  await send('Page.enable');

  const evaluate = async (expr, awaitPromise = true) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result?.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.data, 'base64'));
  };
  const nav = async (hash, wait = 1200) => {
    await send('Page.navigate', { url: `${BASE}/#${hash}` });
    await sleep(400);
    await evaluate('location.reload()').catch(() => {});
    await sleep(wait);
  };

  console.log('\n═══ 校脉 交互巡检 ═══\n');

  console.log('【1】登录页与真实登录');
  await nav('/login', 1200);
  ok('登录页渲染', await evaluate("!!document.querySelector('#loginForm')"));
  await evaluate(`(() => {
    const f = document.querySelector('#loginForm');
    f.account.value = '2022010142';
    f.password.value = '123456';
    f.requestSubmit();
    return true;
  })()`);
  await sleep(1800);
  ok('登录后跳转工作台', (await evaluate('location.hash')) === '#/dashboard');
  ok('顶栏显示真实姓名', (await evaluate("document.querySelector('.user-chip__meta b')?.textContent")) === '林知远');
  await shot('flow-01-after-login');

  console.log('\n【2】智能体对话');
  await nav('/agents/campus-star', 1400);
  ok('对话页渲染', await evaluate("!!document.querySelector('#chatInput')"));
  ok('开场建议问题存在', (await evaluate("document.querySelectorAll('.suggest').length")) >= 3);
  await evaluate(`(() => {
    const s = [...document.querySelectorAll('.suggest')].find(e => e.textContent.includes('学生证'));
    s.click();
    return true;
  })()`);
  await sleep(9000);
  const bubbleText = await evaluate("document.querySelector('.msg--ai:last-child .bubble')?.innerText || ''");
  ok('AI 回答已渲染', bubbleText.length > 80, `${bubbleText.length} 字`);
  ok('回答含材料清单', /材料|准备/.test(bubbleText));
  ok('引用卡片已渲染', (await evaluate("document.querySelectorAll('.citation').length")) > 0);
  ok('一键建单按钮已渲染', (await evaluate("document.querySelectorAll('[data-act=ticket]').length")) > 0);
  ok('Markdown 结构化渲染', (await evaluate(
    "document.querySelectorAll('.msg--ai .bubble h1, .msg--ai .bubble h2, .msg--ai .bubble h3, .msg--ai .bubble ul, .msg--ai .bubble ol, .msg--ai .bubble strong').length",
  )) > 0);
  await shot('flow-02-chat-answer');

  console.log('\n【3】一键建单弹窗');
  await evaluate("document.querySelector('[data-act=ticket]').click()");
  await sleep(1200);
  ok('办理弹窗已打开', await evaluate("!!document.querySelector('.modal')"));
  ok('弹窗含表单字段', (await evaluate("document.querySelectorAll('.modal .field').length")) > 2);
  await shot('flow-03-apply-modal');
  await evaluate("document.querySelector('.modal .icon-btn').click()");
  await sleep(400);
  ok('弹窗可关闭', await evaluate("!document.querySelector('.modal')"));

  console.log('\n【4】办事大厅与提交工单');
  await nav('/hall/dorm-repair', 1400);
  ok('服务详情渲染', await evaluate("!!document.querySelector('#applyBtn')"));
  await evaluate("document.querySelector('#applyBtn').click()");
  await sleep(900);
  ok('详情页办理弹窗打开', await evaluate("!!document.querySelector('.modal')"));
  const filled = await evaluate(`(() => {
    const m = document.querySelector('.modal');
    const set = (sel, v) => { const el = m.querySelector(sel); if (el) { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); } };
    const inputs = m.querySelectorAll('.form-wrap [name]');
    inputs.forEach((el) => {
      if (el.tagName === 'SELECT') el.selectedIndex = 1;
      else if (el.type === 'radio') { if (!el.checked) el.checked = true; }
      else el.value = el.type === 'number' ? '1' : (el.type === 'date' ? '2026-12-18' : '12 号楼 305');
    });
    const title = m.querySelector('[name=__title]');
    if (title) title.value = 'UI 巡检：寝室门锁损坏';
    const content = m.querySelector('[name=__content]');
    if (content) content.value = '门锁无法正常反锁，需要维修师傅上门更换锁芯。';
    return inputs.length;
  })()`);
  ok('表单已填充', filled >= 2, `${filled} 个字段`);
  await shot('flow-04-filled-form');
  const submitted = await evaluate(`(() => {
    const btns = [...document.querySelectorAll('.modal__foot .btn')];
    const btn = btns.find(b => b.textContent.includes('提交'));
    if (!btn) return 'no-btn';
    btn.click();
    return 'clicked';
  })()`);
  ok('提交按钮可点击', submitted === 'clicked', submitted);
  await sleep(2000);
  ok('提交后跳转工单详情', /#\/tickets\/\d+/.test(await evaluate('location.hash')), await evaluate('location.hash'));
  const detailText = await evaluate("document.querySelector('#view').innerText || ''");
  ok('工单详情渲染流转轨迹', /流转轨迹/.test(detailText));
  ok('工单详情含提交内容', /门锁/.test(detailText));
  await shot('flow-05-ticket-created');

  console.log('\n【5】知识库与大赛');
  await nav('/kb/8', 1300);
  const artText = await evaluate("document.querySelector('.article-body')?.innerText || ''");
  ok('文章正文渲染', artText.length > 300, `${artText.length} 字`);
  ok('文章含表格或列表', (await evaluate("document.querySelectorAll('.article-body table, .article-body ul, .article-body ol').length")) > 0);
  await shot('flow-06-article');

  await nav('/contest', 1600);
  const rankText = await evaluate("document.querySelector('#rankWrap')?.innerText || ''");
  ok('决赛排行榜渲染', rankText.length > 200);
  ok('排行榜含得分', /\d+\.\d/.test(rankText));
  await shot('flow-07-contest-rank');

  console.log('\n【6】控制台错误');
  ok('无运行时异常', errors.length === 0, errors.slice(0, 3).join(' | '));

  ws.close();
  browser.kill();
  await sleep(400);
  rmSync(profile, { recursive: true, force: true });

  console.log(`\n════════════════════`);
  console.log(`  通过 ${pass} 项　失败 ${fail} 项`);
  console.log('════════════════════\n');
  process.exitCode = fail ? 1 : 0;
  setTimeout(() => process.exit(fail ? 1 : 0), 150);
}

main().catch((e) => { console.error(e); process.exit(1); });
