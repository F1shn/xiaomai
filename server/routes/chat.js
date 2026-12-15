/**
 * 校脉 · 真实 AI 对话（RAG + SSE 流式）
 * ------------------------------------------------------------------
 * 架构：
 *   用户提问
 *     ├─ 检索层  知识库 / 常见问题 / 服务目录 → 取 Top-K 作为「资料」
 *     ├─ 提示层  智能体人格 + 资料 + 校规约束 → system prompt
 *     ├─ 生成层  deepseek-v4-flash 流式输出（SSE 逐字推送前端）
 *     └─ 落库    用户消息、助手完整回答、引用、建议动作
 *
 * 未配置 LLM 时自动回退到 server/agent-engine.js 的本地检索引擎，
 * 保证离线环境仍可用（会在响应头标记 X-Xiaomai-Engine）。
 */
import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { requireAuth } from '../auth.js';
import { streamChat, chatOnce, llmReady } from '../llm.js';
import { tokenize, searchKB, searchFAQ, searchServices, generateReply } from '../agent-engine.js';

const router = Router();

/* ============================ 提示词构建 ============================ */

const CAMPUS_FACTS = `校园基本信息（务必准确，不得臆造）：
- 学校全称：郑州升达经贸管理学院，龙湖校区地址为河南省郑州市新郑市龙湖街道文昌路1号
- 学院：信息工程学院、会计学院、金融贸易学院、管理学院、商学院、外国语学院、文法学院、艺术学院、建筑工程学院、体育学院、机电学院、数学与信息科学学院
- 主要楼宇：道镕大楼、万林大楼、淑芳大楼、综合大楼、图书馆、行政大楼、实验实训中心、万兴体育馆
- 生活配套：升达生活馆、第一食堂、第二食堂、校医院、快递服务中心、学生公寓一至四区
- 文化地标：明德讲坛、创办人像广场、艺文广场、音乐厅、黄河母亲像、南湖
- 常用电话：学籍科 0371-6243 6688、学生管理科 0371-6243 6690、资助中心 0371-6243 6720、公寓管理 0371-6243 6755、网络运维 0371-6243 6780、就业中心 0371-6243 6790、保卫处 0371-6243 6110`;

const OUTPUT_RULES = `输出要求：
1. 用 Markdown 组织，善用 **加粗**、有序/无序列表、必要时用表格
2. 回答紧凑务实，不要开场客套（禁止"好的""当然可以"这类空洞开场）
3. 涉及金额、时限、地点、电话必须给出具体数值，不做模糊表述
4. 只使用上面提供的资料与校园常识；资料没覆盖的部分，明确说明"建议致电承办部门核实"，不要编造流程、电话或网址
5. 不要重复用户的问题，直接给答案
6. 若资料中有明确的服务事项，结尾一句话提示可以点击"一键办理"`;

/** 把检索结果整理成 LLM 可读的资料块 */
function buildContext({ svcHits, kbHits, faqHits }) {
  const blocks = [];
  let n = 0;

  for (const s of svcHits) {
    n += 1;
    const materials = parseJSON(s.materials, []) || [];
    const steps = parseJSON(s.steps, []) || [];
    blocks.push(`[资料${n} · 服务事项]
名称：${s.name}
承办部门：${s.department}
办理地点：${s.location || '未注明'}
咨询电话：${s.phone || '未注明'}
办理时限：${s.duration}　费用：${s.fee}　服务对象：${s.audience}
简介：${s.summary}
详细说明：${s.description || ''}
材料清单：${materials.map((m) => `${m.name}${m.required ? '（必需）' : '（可选）'}${m.note ? `：${m.note}` : ''}`).join('；') || '无'}
办理流程：${steps.map((st, i) => `${i + 1}. ${st.title}——${st.desc}`).join(' ')}`);
  }

  for (const f of faqHits) {
    n += 1;
    blocks.push(`[资料${n} · 常见问题]
问：${f.question}
答：${f.answer}`);
  }

  for (const a of kbHits) {
    n += 1;
    // 控制长度，避免 token 爆炸：截取正文前 1400 字
    const body = String(a.content || '').replace(/^#+\s*/gm, '').slice(0, 1400);
    blocks.push(`[资料${n} · 知识库文章]
标题：${a.title}
分类：${a.category}
摘要：${a.summary}
正文节选：
${body}`);
  }

  return blocks.join('\n\n---\n\n');
}

function buildMessages(agent, question, context, history = []) {
  const sys = [
    agent.system_prompt || `你是校园服务助手「${agent.name}」。`,
    '',
    CAMPUS_FACTS,
    '',
    OUTPUT_RULES,
  ];

  if (context) {
    sys.push('', '以下是本次检索到的校脉资料，回答必须以其为主要依据：', '', context);
  } else {
    sys.push('', '本次未检索到直接相关的资料。请基于校园常识给出方向性建议，并说明信息可能不完整，建议致电相关部门核实。');
  }

  const messages = [{ role: 'system', content: sys.join('\n') }];

  // 最近 3 轮对话（用于多轮指代）
  for (const h of history.slice(-6)) {
    messages.push({ role: h.role, content: String(h.content).slice(0, 800) });
  }
  messages.push({ role: 'user', content: question });

  return messages;
}

/* ============================ SSE 工具 ============================ */

function sseInit(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (res.flushHeaders) res.flushHeaders();
}

function sseSend(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/* ============================ 主接口 ============================ */

/**
 * POST /api/chat/stream
 * body: { agentCode, sessionId?, content, regenerate? }
 * 返回 SSE：meta → citations → delta* → actions → done
 */
router.post('/stream', requireAuth, async (req, res, next) => {
  const { agentCode, content } = req.body || {};
  const text = String(content || '').trim();

  if (!text) return res.status(400).json({ error: '请输入内容' });
  if (text.length > 2000) return res.status(400).json({ error: '单次提问不超过 2000 字' });

  let agent;
  try {
    agent = await one('SELECT * FROM agents WHERE code = ?', [agentCode]);
    if (!agent) return res.status(404).json({ error: '智能体不存在' });
  } catch (e) { return next(e); }

  // 会话：无则新建
  let sessionId = Number(req.body.sessionId) || null;
  if (sessionId) {
    const own = await one('SELECT id FROM agent_sessions WHERE id = ? AND user_id = ?', [sessionId, req.user.id]);
    if (!own) sessionId = null;
  }
  if (!sessionId) {
    const r = await q('INSERT INTO agent_sessions (user_id,agent_id,title) VALUES (?,?,?)',
      [req.user.id, agent.id, text.slice(0, 28)]);
    sessionId = r.insertId;
    await q(
      `INSERT INTO agent_messages (session_id,role,content) VALUES (?,'assistant',?)`,
      [sessionId, agent.greeting || ''],
    );
  }

  // 历史（取本轮之前的）
  const historyRows = await q(
    `SELECT role, content FROM agent_messages WHERE session_id = ? ORDER BY id ASC`,
    [sessionId],
  );

  // 保存用户消息
  await q('INSERT INTO agent_messages (session_id,role,content) VALUES (?,"user",?)', [sessionId, text]);

  // 响应头必须在 writeHead/flushHeaders 之前设置，否则会抛 ERR_HTTP_HEADERS_SENT
  res.setHeader('X-Xiaomai-Engine', llmReady() ? 'llm' : 'local');
  sseInit(res);
  sseSend(res, 'meta', {
    sessionId,
    agent: { code: agent.code, name: agent.name, hue: agent.hue, icon: agent.icon },
    engine: llmReady() ? 'llm' : 'local',
    model: llmReady() ? undefined : 'local-retrieval',
  });

  const started = Date.now();
  const clientAbort = new AbortController();
  req.on('close', () => clientAbort.abort());

  try {
    /* ---------- 1. 检索 ---------- */
    const tokens = tokenize(text);
    const scope = parseJSON(agent.kb_scope, {}) || {};
    const cats = Array.isArray(scope.categories) && !scope.categories.includes('*')
      ? scope.categories.filter(Boolean) : null;

    const [svcHits, kbHits, faqHits] = await Promise.all([
      searchServices(tokens, 2),
      searchKB(tokens, cats, 2),
      searchFAQ(tokens, 2),
    ]);

    // 引用卡片
    const citations = [];
    for (const s of svcHits.slice(0, 2)) {
      citations.push({ type: 'service', code: s.code, title: s.name, snippet: s.summary });
    }
    for (const a of kbHits.slice(0, 2)) {
      citations.push({ type: 'kb', id: a.id, title: a.title, snippet: a.summary, category: a.category });
    }
    for (const f of faqHits.slice(0, 1)) {
      citations.push({ type: 'faq', id: f.id, title: f.question, snippet: String(f.answer).slice(0, 90) });
    }
    if (citations.length) sseSend(res, 'citations', { citations });

    // 建议动作
    const actions = [];
    if (svcHits[0]) {
      actions.push({
        type: 'create_ticket', serviceCode: svcHits[0].code,
        serviceName: svcHits[0].name, label: `一键办理「${svcHits[0].name}」`,
      });
      actions.push({
        type: 'open_service', serviceCode: svcHits[0].code, label: '查看完整办事指南',
      });
    }

    /* ---------- 2. 生成 ---------- */
    if (!llmReady()) {
      // 回退：本地引擎（响应头已在 sseInit 前设置，勿在此重复 setHeader）
      const reply = await generateReply(agent, text, historyRows.filter((h) => h.role === 'user').map((h) => h.content));
      // 模拟流式，让前端体验一致
      const chunks = reply.content.match(/[\s\S]{1,6}/g) || [];
      for (const c of chunks) {
        if (clientAbort.signal.aborted) break;
        sseSend(res, 'delta', { text: c });
        await new Promise((r) => setTimeout(r, 12));
      }
      const latency = Date.now() - started;
      const ins = await q(
        `INSERT INTO agent_messages (session_id,role,content,citations,actions,latency_ms) VALUES (?,'assistant',?,?,?,?)`,
        [sessionId, reply.content, JSON.stringify(citations), JSON.stringify(actions), latency],
      );
      if (actions.length) sseSend(res, 'actions', { actions });
      sseSend(res, 'done', { messageId: ins.insertId, latency, engine: 'local' });
      await q('UPDATE agents SET calls = calls + 1 WHERE id = ?', [agent.id]);
      res.end();
      return;
    }

    const context = buildContext({ svcHits, kbHits, faqHits });
    const messages = buildMessages(agent, text, context, historyRows);

    let full = '';
    let reasoning = '';
    let firstTokenAt = null;

    const result = await streamChat({
      messages,
      signal: clientAbort.signal,
      temperature: 0.55,
      maxTokens: 1400,
      onDelta: (d) => {
        if (!firstTokenAt) {
          firstTokenAt = Date.now();
          sseSend(res, 'first_token', { ms: firstTokenAt - started });
        }
        full += d;
        sseSend(res, 'delta', { text: d });
      },
      onReasoning: (r) => { reasoning += r; },
    });

    const latency = Date.now() - started;

    if (!full.trim()) {
      // 模型空返回，兜底
      full = '抱歉，这次没有生成有效内容。可以换一种问法，或直接致电承办部门咨询。';
      sseSend(res, 'delta', { text: full });
    }

    /* ---------- 3. 落库 ---------- */
    const ins = await q(
      `INSERT INTO agent_messages (session_id,role,content,citations,actions,latency_ms) VALUES (?,'assistant',?,?,?,?)`,
      [sessionId, full, JSON.stringify(citations), JSON.stringify(actions), latency],
    );

    // 首轮以提问为标题
    const cnt = await one('SELECT COUNT(*) AS c FROM agent_messages WHERE session_id = ?', [sessionId]);
    if (Number(cnt.c) <= 4) {
      await q('UPDATE agent_sessions SET title = ? WHERE id = ?', [text.slice(0, 28), sessionId]);
    } else {
      await q('UPDATE agent_sessions SET updated_at = NOW() WHERE id = ?', [sessionId]);
    }
    await q('UPDATE agents SET calls = calls + 1 WHERE id = ?', [agent.id]);

    if (actions.length) sseSend(res, 'actions', { actions });
    sseSend(res, 'done', {
      messageId: ins.insertId,
      latency,
      firstTokenMs: firstTokenAt ? firstTokenAt - started : null,
      engine: 'llm',
      usage: result.usage || null,
      reasoningChars: reasoning.length,
    });
    res.end();
  } catch (e) {
    if (clientAbort.signal.aborted) { res.end(); return; }
    console.error('[chat/stream]', e.message);
    try {
      // 出错时回退本地引擎，保证用户始终拿到答案
      const reply = await generateReply(agent, text, []);
      sseSend(res, 'error', { message: 'AI 服务暂时不可用，已切换到本地知识库' });
      sseSend(res, 'delta', { text: reply.content });
      sseSend(res, 'done', { engine: 'fallback', latency: Date.now() - started });
    } catch {
      sseSend(res, 'error', { message: e.message || '生成失败' });
    }
    res.end();
  }
});

/** 非流式（供测试脚本与外部调用） */
router.post('/ask', requireAuth, async (req, res, next) => {
  try {
    const { agentCode, content } = req.body || {};
    const text = String(content || '').trim();
    if (!text) return res.status(400).json({ error: '请输入内容' });
    const agent = await one('SELECT * FROM agents WHERE code = ?', [agentCode]);
    if (!agent) return res.status(404).json({ error: '智能体不存在' });

    const tokens = tokenize(text);
    const [svcHits, kbHits, faqHits] = await Promise.all([
      searchServices(tokens, 2), searchKB(tokens, null, 2), searchFAQ(tokens, 2),
    ]);

    if (!llmReady()) {
      const r = await generateReply(agent, text, []);
      return res.json({ engine: 'local', content: r.content, citations: r.citations });
    }

    const context = buildContext({ svcHits, kbHits, faqHits });
    const messages = buildMessages(agent, text, context, []);
    const t0 = Date.now();
    const out = await chatOnce({ messages, maxTokens: 1200 });
    res.json({ engine: 'llm', content: out, latency: Date.now() - t0 });
  } catch (e) { next(e); }
});

/** 引擎状态 */
router.get('/status', async (_req, res) => {
  res.json({
    ready: llmReady(),
    engine: llmReady() ? 'llm' : 'local',
  });
});

export default router;
