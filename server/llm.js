/**
 * 校脉 · LLM 客户端
 * ------------------------------------------------------------------
 * 走 OpenAI 兼容协议，支持流式（SSE）。默认接入阿里云 MaaS 的
 * deepseek-v4-flash-0731（首字延迟约 180ms）。
 *
 * 密钥优先级：
 *   1) .env 的 LLM_API_KEY
 *   2) ~/.dsh/.credentials.yaml 的 ALIYUN_API_KEY（本机开发便利）
 * 未配置时不报错，由上层回退到本地检索引擎。
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function fromCredFile() {
  try {
    const raw = readFileSync(join(homedir(), '.dsh', '.credentials.yaml'), 'utf8');
    const m = /ALIYUN_API_KEY:\s*(\S+)/.exec(raw);
    return m ? m[1] : null;
  } catch { return null; }
}

export const LLM = {
  baseURL: process.env.LLM_BASE_URL || 'https://ws-oa9yt2mxo7oaz9p1.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
  model: process.env.LLM_MODEL || 'deepseek-v4-flash-0731',
  apiKey: process.env.LLM_API_KEY || fromCredFile(),
  timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 60000),
  /** 关闭深度思考：首字延迟从 ~2.8s 降到 ~1.2s，校园问答不需要长链推理 */
  disableThinking: process.env.LLM_THINKING !== 'on',
};

export function llmReady() {
  return Boolean(LLM.apiKey);
}

/** 健康探测（不发真实推理，仅验证鉴权与连通） */
export async function llmPing() {
  if (!LLM.apiKey) return { ok: false, reason: 'no-key' };
  const t0 = Date.now();
  try {
    const res = await fetch(`${LLM.baseURL}/models`, {
      headers: { Authorization: `Bearer ${LLM.apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, reason: `http-${res.status}` };
    return { ok: true, latency: Date.now() - t0, model: LLM.model };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

/**
 * 流式对话。逐块回调文本增量。
 * @param {object} opts
 * @param {Array<{role:string,content:string}>} opts.messages
 * @param {(chunk:string)=>void} opts.onDelta
 * @param {(reasoning:string)=>void} [opts.onReasoning]
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<{text:string, usage:any, finishReason:string}>}
 */
export async function streamChat({ messages, onDelta, onReasoning, signal, temperature = 0.6, maxTokens = 1600 }) {
  if (!LLM.apiKey) throw new Error('LLM_NOT_CONFIGURED');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error('LLM_TIMEOUT')), LLM.timeoutMs);
  const onAbort = () => ctrl.abort(new Error('CLIENT_ABORT'));
  if (signal) {
    if (signal.aborted) ctrl.abort(new Error('CLIENT_ABORT'));
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  let res;
  try {
    res = await fetch(`${LLM.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LLM.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: LLM.model,
        messages,
        stream: true,
        temperature,
        max_tokens: maxTokens,
        ...(LLM.disableThinking ? { thinking: { type: 'disabled' } } : {}),
      }),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
    throw e;
  }

  if (!res.ok) {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
    const body = await res.text().catch(() => '');
    throw new Error(`LLM_HTTP_${res.status}: ${body.slice(0, 300)}`);
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let reasoning = '';
  let finishReason = 'stop';
  let usage = null;

  try {
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let json;
        try { json = JSON.parse(payload); } catch { continue; }
        const choice = json.choices?.[0];
        if (!choice) { if (json.usage) usage = json.usage; continue; }
        if (choice.finish_reason) finishReason = choice.finish_reason;
        const d = choice.delta || {};
        if (d.reasoning_content) {
          reasoning += d.reasoning_content;
          if (onReasoning) onReasoning(d.reasoning_content);
        }
        if (d.content) {
          text += d.content;
          onDelta(d.content);
        }
        if (json.usage) usage = json.usage;
      }
    }
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }

  return { text, reasoning, usage, finishReason };
}

/** 非流式一次性调用（用于标题生成、分类等辅助任务） */
export async function chatOnce({ messages, temperature = 0.3, maxTokens = 400 }) {
  let out = '';
  const r = await streamChat({
    messages, temperature, maxTokens, onDelta: (d) => { out += d; },
  });
  return r.text || out;
}
