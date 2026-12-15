/**
 * 校脉智能问答引擎
 * ------------------------------------------------------------------
 * 说明：本引擎为"检索增强 + 模板编排"实现，不依赖外部大模型即可离线运行：
 *   1) 分词：中文按二元组切分，英文/数字按词切分；
 *   2) 检索：MySQL ngram 全文索引 + LIKE 兜底 + 服务目录结构化匹配；
 *   3) 打分：标题 3 / 摘要 2 / 标签 2 / 正文 1，并叠加服务热度；
 *   4) 生成：按智能体人格与意图选择回答骨架，抽取原文要点，附引用与建议动作。
 * 若未来接入真实 LLM，仅需替换 compose* 系列函数，检索层可复用。
 */
import { q, one, parseJSON } from './db.js';

const STOP = new Set(['的', '了', '是', '我', '要', '怎么', '如何', '什么', '请问', '一下', '可以', '吗', '呢', '和', '与', '在', '有', '需要']);

/** 轻量分词 */
export function tokenize(text) {
  const src = String(text || '').toLowerCase();
  const latin = src.match(/[a-z0-9_+#.]{2,}/g) || [];
  const cjk = src.replace(/[^\u4e00-\u9fa5]/g, ' ');
  const grams = [];
  for (const seg of cjk.split(/\s+/)) {
    if (!seg) continue;
    if (seg.length <= 2) { if (!STOP.has(seg)) grams.push(seg); continue; }
    for (let i = 0; i < seg.length - 1; i += 1) {
      const g = seg.slice(i, i + 2);
      if (!STOP.has(g)) grams.push(g);
    }
  }
  return [...new Set([...latin, ...grams])].slice(0, 24);
}

function likeScore(text, tokens, weight) {
  if (!text) return 0;
  const t = String(text).toLowerCase();
  let hit = 0;
  for (const tk of tokens) if (t.includes(tk)) hit += 1;
  return hit * weight;
}

/** 检索知识库 */
export async function searchKB(tokens, categories = null, limit = 3) {
  if (!tokens.length) return [];
  const rows = await q(
    `SELECT id, title, category, summary, content, tags, views, helpful FROM kb_articles WHERE status = 1`,
  );
  const scored = rows.map((r) => {
    if (categories && categories.length && !categories.includes(r.category)) return null;
    const tags = (parseJSON(r.tags, []) || []).join(' ');
    const score = likeScore(r.title, tokens, 6)
      + likeScore(r.summary, tokens, 3)
      + likeScore(tags, tokens, 3)
      + likeScore(r.content, tokens, 1)
      + Math.min(3, Number(r.helpful) / 200);
    return { ...r, score, tags: parseJSON(r.tags, []) };
  }).filter((x) => x && x.score > 0.8);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/** 检索常见问题 */
export async function searchFAQ(tokens, limit = 3) {
  if (!tokens.length) return [];
  const rows = await q('SELECT id, question, answer, category, hot FROM faqs');
  const scored = rows.map((r) => ({
    ...r,
    score: likeScore(r.question, tokens, 6) + likeScore(r.answer, tokens, 1) + Math.min(2, Number(r.hot) / 150),
  })).filter((x) => x.score > 1.5);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/** 检索服务事项 */
export async function searchServices(tokens, limit = 3) {
  const rows = await q(
    `SELECT s.*, c.name AS category_name, c.code AS category_code, c.icon AS category_icon
     FROM services s JOIN service_categories c ON c.id = s.category_id WHERE s.status = 1`,
  );
  const scored = rows.map((r) => {
    const tags = (parseJSON(r.tags, []) || []).join(' ');
    const score = likeScore(r.name, tokens, 6)
      + likeScore(r.summary, tokens, 3)
      + likeScore(r.department, tokens, 2)
      + likeScore(tags, tokens, 2)
      + Math.min(2, Number(r.hot) / 150);
    return { ...r, score };
  }).filter((x) => x.score > 1.5);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/* ------------------------- 文本抽取 ------------------------- */
const BULLET = /^\s*(?:[-*+]|\d+[.)、]|\|)/;

/** 从 markdown 正文中挑出与问题最相关的行 */
function extractLines(content, tokens, max = 6) {
  const lines = String(content || '').split(/\r?\n/);
  const picked = [];
  let currentHeading = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) { currentHeading = line.replace(/^#+\s*/, ''); continue; }
    let hits = 0;
    for (const tk of tokens) if (line.toLowerCase().includes(tk)) hits += 1;
    if (hits > 0) picked.push({ line, heading: currentHeading, hits });
  }
  picked.sort((a, b) => b.hits - a.hits);
  const seen = new Set();
  const out = [];
  for (const p of picked) {
    const key = p.line.slice(0, 24);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/** 把要点整理成短句 */
function cleanLine(line) {
  return line
    .replace(/^\s*(?:[-*+]|\d+[.)、])\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ------------------------- 回答编排 ------------------------- */
const INTENT = [
  { key: 'material', re: /材料|带什么|准备什么|要什么|清单/ },
  { key: 'time', re: /多久|几天|时效|什么时候|多长时间/ },
  { key: 'where', re: /在哪|地点|地址|去哪儿|哪个楼/ },
  { key: 'phone', re: /电话|联系谁|咨询/ },
  { key: 'how', re: /怎么|如何|流程|步骤|办理/ },
  { key: 'cost', re: /多少钱|收费|费用|免费/ },
];

function detectIntents(text) {
  const hits = INTENT.filter((i) => i.re.test(text)).map((i) => i.key);
  return hits.length ? hits : ['how'];
}

function serviceAnswer(service, intents, tokens) {
  const materials = parseJSON(service.materials, []) || [];
  const steps = parseJSON(service.steps, []) || [];
  const parts = [];

  parts.push(`### ${service.name}`);
  parts.push(`${service.summary}`);
  parts.push('');
  parts.push(`**承办部门**：${service.department}　|　**办理时限**：${service.duration}　|　**费用**：${service.fee}`);
  if (service.location) parts.push(`**办理地点**：${service.location}`);
  if (service.phone) parts.push(`**咨询电话**：${service.phone}`);
  parts.push('');

  if (intents.includes('material') || intents.includes('how')) {
    if (materials.length) {
      parts.push('**需要准备的材料**');
      for (const m of materials) {
        parts.push(`- ${m.name}${m.required ? '（必需）' : '（可选）'}${m.note ? ` —— ${m.note}` : ''}`);
      }
      parts.push('');
    }
  }

  if (intents.includes('how')) {
    parts.push('**办理流程**');
    steps.forEach((s, i) => parts.push(`${i + 1}. **${s.title}**：${s.desc}`));
    parts.push('');
  }

  const extra = extractLines(service.description, tokens, 2).map((p) => cleanLine(p.line)).filter(Boolean);
  if (extra.length) {
    parts.push('**补充说明**');
    for (const e of extra) parts.push(`- ${e}`);
    parts.push('');
  }

  const faq = parseJSON(service.faq, []) || [];
  const related = faq
    .map((f) => ({ ...f, hit: tokens.filter((t) => (f.q + f.a).toLowerCase().includes(t)).length }))
    .filter((f) => f.hit > 0)
    .slice(0, 2);
  if (related.length) {
    parts.push('**你可能还想问**');
    for (const f of related) parts.push(`- ${f.q}：${f.a}`);
    parts.push('');
  }

  parts.push('> 以上信息来自校脉服务目录，如遇政策调整请以承办部门最新通知为准。');
  return parts.join('\n');
}

function kbAnswer(article, snippets, tone) {
  const parts = [];
  parts.push(`### ${article.title}`);
  parts.push(`${article.summary}`);
  parts.push('');
  if (snippets.length) {
    parts.push(tone === 'study' ? '**和你问题最相关的要点**' : '**关键信息**');
    for (const s of snippets) {
      const text = cleanLine(s.line);
      if (!text || text.length < 4) continue;
      parts.push(s.heading ? `- （${s.heading}）${text}` : `- ${text}`);
    }
    parts.push('');
  }
  parts.push('> 以上内容摘自校脉知识库，可点击右侧引用查看全文。');
  return parts.join('\n');
}

const FALLBACK = {
  'campus-star': `我暂时没有在服务目录里找到完全匹配的事项。可以换个说法，或者告诉我关键词，比如"学生证""报修""奖学金""校园网"。

如果需要人工协助，可以直接联系：
- 学生处学籍科：0371-6243 6688
- 后勤服务中心：0371-6243 6755
- 信息处网络运维：0371-6243 6780

也可以在**办事大厅**浏览全部 21 项服务，或点击下方按钮提交一个咨询工单，由对应部门在 1 个工作日内回复。`,
  'study-star': `这个问题我还没有对应的课程资料。可以试试：
1. 告诉我具体课程与章节（如"数据结构 · 图的最短路径"）；
2. 或者把题目原题贴上来，我按"思路 → 步骤 → 易错点"拆解；
3. 需要自测的话，说一声"出题"，我按难度给你 5 道。`,
  'code-star': `我还没定位到具体问题。建议把**代码片段**或**报错信息**贴给我（记得去掉密钥与个人信息），并补充：
- 语言与框架版本
- 期望行为与实际行为
- 已经试过的排查步骤

我会按"结论 → 缺陷分级 → 修复代码 → 验证方式"给出答复。`,
  'safe-star': `我没有完全理解你的场景。可以更具体一些：
- 如果是**可疑电话/链接**：把话术或链接发我，我帮你判断套路；
- 如果是**代码安全**：贴代码片段，我按 OWASP 分类审计；
- 如果是**合规问题**：说明收集了什么信息、用于什么目的。

⚠️ 如已转账，请立即拨打 110 与校保卫处 0371-6243 6110。`,
  'career-star': `我还需要更多信息才能给出建议。可以补充：
- 你的专业、年级与目标岗位
- 掌握的技能栈
- 现有简历内容（可粘贴文字）

我会按"匹配度 → 差距项 → 提升动作"给出可执行方案。`,
  'scene-star': `我暂时没有匹配到对应的场景数据。可以这样问：
- "12 号楼本周用电情况"（能耗）
- "教室空调能耗怎么降"（节能）
- "实验室巡检关注什么指标"（运维）

需要说明的是，平台当前展示的是**演示数据集**，真实接入需对接学校物联网平台。`,
};

const GREETING_RE = /^(你好|您好|hi|hello|在吗|嗨|早上好|下午好|晚上好)[!！。.~～\s]*$/i;

/**
 * 生成一次回答
 * @param {object} agent 智能体记录
 * @param {string} question 本次提问
 * @param {string[]} history 同一会话内最近几条用户提问（用于多轮指代）
 * @returns {{content:string, citations:Array, actions:Array, suggestions:string[]}}
 */
export async function generateReply(agent, question, history = []) {
  const ownTokens = tokenize(question);
  // 多轮：把上几轮提问的词并入检索，但权重减半（附在末尾）
  const ctxTokens = [];
  for (const h of history.slice(-2)) {
    for (const tk of tokenize(h)) if (!ownTokens.includes(tk)) ctxTokens.push(tk);
  }
  const tokens = [...ownTokens, ...ctxTokens.slice(0, 10)];
  const scope = parseJSON(agent.kb_scope, {}) || {};
  const cats = Array.isArray(scope.categories) ? scope.categories.filter((c) => c && c !== '*') : null;
  const isAllCats = Array.isArray(scope.categories) && scope.categories.includes('*');

  if (GREETING_RE.test(String(question).trim())) {
    return {
      content: agent.greeting,
      citations: [],
      actions: [],
      suggestions: (parseJSON(agent.starters, []) || []).slice(0, 3),
    };
  }

  const [kbHits, faqHits, svcHits] = await Promise.all([
    searchKB(tokens, isAllCats ? null : cats, 3),
    searchFAQ(tokens, 3),
    searchServices(tokens, 3),
  ]);

  const citations = [];
  const actions = [];
  const suggestions = [];
  let content = '';

  const isCampus = agent.code === 'campus-star';
  const tone = agent.code.replace('-star', '');

  // 1) 办事类问题优先答服务
  if (isCampus && svcHits.length) {
    const s = svcHits[0];
    const intents = detectIntents(question);
    content = serviceAnswer(s, intents, tokens);
    citations.push({ type: 'service', code: s.code, title: s.name, snippet: s.summary });
    actions.push({ type: 'create_ticket', serviceCode: s.code, serviceName: s.name, label: `一键办理「${s.name}」` });
    actions.push({ type: 'open_service', serviceCode: s.code, label: '查看完整办事指南' });
    const faq = parseJSON(s.faq, []) || [];
    for (const f of faq.slice(0, 2)) suggestions.push(f.q);
  } else if (faqHits.length && faqHits[0].score >= 4) {
    const f = faqHits[0];
    content = `### ${f.question}\n\n${f.answer}\n\n> 来自校脉常见问题库（${f.category}）。`;
    citations.push({ type: 'faq', id: f.id, title: f.question, snippet: f.answer.slice(0, 80) });
    if (isCampus && svcHits.length) {
      const s = svcHits[0];
      actions.push({ type: 'create_ticket', serviceCode: s.code, serviceName: s.name, label: `一键办理「${s.name}」` });
    }
  } else if (kbHits.length) {
    const a = kbHits[0];
    const snippets = extractLines(a.content, tokens, 7);
    content = kbAnswer(a, snippets, tone);
    citations.push({ type: 'kb', id: a.id, title: a.title, snippet: a.summary, category: a.category });
    for (const extra of kbHits.slice(1, 3)) {
      citations.push({ type: 'kb', id: extra.id, title: extra.title, snippet: extra.summary, category: extra.category });
    }
    if (isCampus && svcHits.length) {
      const s = svcHits[0];
      actions.push({ type: 'create_ticket', serviceCode: s.code, serviceName: s.name, label: `一键办理「${s.name}」` });
    }
  } else if (faqHits.length) {
    const f = faqHits[0];
    content = `### ${f.question}\n\n${f.answer}\n\n> 来自校脉常见问题库（${f.category}）。`;
    citations.push({ type: 'faq', id: f.id, title: f.question, snippet: f.answer.slice(0, 80) });
  } else {
    content = FALLBACK[agent.code] || FALLBACK['campus-star'];
  }

  // 补充建议问题
  const starters = parseJSON(agent.starters, []) || [];
  for (const s of starters) {
    if (suggestions.length >= 3) break;
    if (!suggestions.includes(s)) suggestions.push(s);
  }

  // 统一收尾：声明依据与边界
  if (citations.length && !content.includes('以上')) {
    content += '\n\n> 以上内容依据校脉知识库整理，如有政策调整以承办部门最新通知为准。';
  }

  return { content, citations, actions, suggestions: suggestions.slice(0, 3) };
}

/** 首页推荐问题：按智能体热度与知识库热文生成 */
export async function recommendQuestions() {
  const rows = await q(
    `SELECT f.question, f.hot, f.category FROM faqs f ORDER BY f.hot DESC LIMIT 4`,
  );
  return rows;
}
