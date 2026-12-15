/**
 * 校脉 Xiaomai · 内容安全审核引擎
 * ------------------------------------------------------------------
 * 第一道防线：本地规则（关键词/模式匹配），即时、离线、零成本。
 *   - 命中违禁词/模式 → 直接拦截发布，返回具体原因。
 *   - 未命中 → 通过。
 * 第二道防线（可选增强）：若配置了大模型 key（llmReady 为真），
 *   再调用 chatOnce 做语义识别，拦截规则库覆盖不到的违规内容。
 *   无 key 时自动跳过，不影响主流程。
 *
 * 设计原则：宁可漏一条擦边，不可误伤正常校园表达。规则聚焦明显违规。
 */
import { llmReady, chatOnce } from './llm.js';

/** 违禁规则：[分类, 正则] —— 命中即拦截 */
const BLOCK_RULES = [
  ['广告引流', /(加.+?(微信|vx|v信|QQ|扣扣|qq群)|微信号?[:：]?\s*[a-zA-Z0-9_-]{6,}|扫码|二维码|私聊.+?群|刷单|刷赞|兼职日结|日入[0-9]|躺赚|返利)/i],
  ['联系方式引流', /(1[3-9]\d{9})/],
  ['辱骂攻击', /(傻[逼bB]|煞笔|尼玛|你妈|妈的|操你|草泥马|fuck|垃圾废物|去死|废物点)/i],
  ['色情低俗', /(裸照|裸体|色情|成人片|av片|约炮|一夜情|上门服务|特殊服务|av在线)/i],
  ['赌博诈骗', /(赌博|博彩|赌球|六合彩|时时彩|贷款|网贷|套现|刷流水|资金盘|杀猪盘)/i],
  ['违禁物品', /(代考|替考|枪手|作弊器|代写论文|卖题|答案出售)/i],
];

/** 需要结合上下文的敏感词（单独出现不一定违规，命中记入语义复核） */
const REVIEW_WORDS = /(政治|敏感|暴力|血腥)/;

const RESULT_PASS = { pass: true, reason: '', engine: 'local' };

/**
 * 审核文本内容
 * @param {string} text 待审文本
 * @param {object} [opts]
 * @param {boolean} [opts.deep=false] 是否启用大模型语义复核（仅 llmReady 时有效）
 * @returns {Promise<{pass:boolean, reason:string, engine:string}>}
 */
export async function moderate(text, opts = {}) {
  const s = String(text || '').trim();
  if (!s) return { pass: false, reason: '内容不能为空', engine: 'local' };
  if (s.length > 2000) return { pass: false, reason: '内容超过 2000 字', engine: 'local' };

  // 第一道防线：本地规则
  for (const [label, re] of BLOCK_RULES) {
    if (re.test(s)) {
      return { pass: false, reason: `内容疑似「${label}」，请修改后发布`, engine: 'local' };
    }
  }

  // 第二道防线：大模型语义识别（可选，配 key 后自动启用）
  if (opts.deep && llmReady()) {
    try {
      const prompt = `你是校园论坛的内容审核员。判断下面这条学生动态是否含有违法违规、色情低俗、人身攻击、广告诈骗、涉政敏感等不应公开的内容。
仅回答 JSON：{"bad": true/false, "reason": "简短原因(≤20字)"}。正常校园表达一律 bad=false。

动态内容：
${s}`;
      const raw = await chatOnce(
        [{ role: 'user', content: prompt }],
        { temperature: 0.1, maxTokens: 120 });
      const m = /\{[\s\S]*?"bad"\s*:\s*(true|false)[\s\S]*?\}/i.exec(raw || '');
      if (m) {
        const bad = m[1].toLowerCase() === 'true';
        if (bad) {
          const rm = /"reason"\s*:\s*"([^"]+)"/.exec(m[0]);
          return { pass: false, reason: `内容审核未通过：${rm ? rm[1] : '含不适宜公开内容'}`, engine: 'ai' };
        }
      }
    } catch { /* AI 识别异常时按本地规则结果放行，不阻断发布 */ }
  }

  return RESULT_PASS;
}

/** 评论审核（更严格的长度，复用同一套规则） */
export async function moderateComment(text, opts = {}) {
  const s = String(text || '').trim();
  if (!s) return { pass: false, reason: '评论不能为空', engine: 'local' };
  if (s.length > 500) return { pass: false, reason: '评论超过 500 字', engine: 'local' };
  return moderate(s, opts);
}

export { BLOCK_RULES, REVIEW_WORDS };
