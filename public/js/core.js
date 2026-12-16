/* ============================================================
   校脉 · 核心运行时
   零依赖：路由 / 请求 / 图标 / 格式化 / 轻量 Markdown / 交互组件
   ============================================================ */

/* ------------------------------ 请求 ------------------------------ */
export async function api(path, { method = 'GET', body, raw } = {}) {
  const opts = {
    method,
    headers: {},
    credentials: 'same-origin',
  };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, opts);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(data?.error || `请求失败（${res.status}）`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const get = (p) => api(p);
export const post = (p, body) => api(p, { method: 'POST', body });
export const patch = (p, body) => api(p, { method: 'PATCH', body });
export const del = (p) => api(p, { method: 'DELETE' });

/* ------------------------------ SSE 流式对话 ------------------------------ */
/**
 * 以 POST 发起 SSE 请求（EventSource 不支持 POST，故手写解析）。
 * @param {string} path  /chat/stream
 * @param {object} opts  { body, signal, onEvent(event, data) }
 */
export async function streamChat(path, { body, signal, onEvent } = {}) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body || {}),
    credentials: 'same-origin',
    signal,
  });

  if (!res.ok) {
    let msg = `请求失败（${res.status}）`;
    try { const j = await res.json(); msg = j.error || msg; } catch { /* ignore */ }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  if (!res.body) throw new Error('当前浏览器不支持流式响应');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sep;
      while ((sep = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);

        let event = 'message';
        const dataLines = [];
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) continue;
        let payload = null;
        try { payload = JSON.parse(dataLines.join('\n')); } catch { continue; }
        onEvent?.(event, payload);
      }
    }
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
}

/* ------------------------------ 工具 ------------------------------ */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtDate(v, withTime = false) {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return String(v);
  const p = (n) => String(n).padStart(2, '0');
  const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return withTime ? `${base} ${p(d.getHours())}:${p(d.getMinutes())}` : base;
}

export function fromNow(v) {
  if (!v) return '—';
  const d = new Date(String(v).replace(' ', 'T'));
  const diff = Date.now() - d.getTime();
  if (Number.isNaN(diff)) return String(v);
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  const hr = Math.floor(m / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return fmtDate(v);
}

export function num(n) {
  const v = Number(n || 0);
  if (v >= 10000) return `${(v / 10000).toFixed(1)} 万`;
  return v.toLocaleString('zh-CN');
}

export function debounce(fn, ms = 260) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function initials(name = '') {
  const s = String(name).trim();
  if (!s) return '?';
  return s.length <= 2 ? s : s.slice(-2);
}

/* ------------------------------ 图标 ------------------------------ */
const ICONS = {
  transcript: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 16v-3m3 3V9m3 7v-5"/>',
  tools: '<path d="M14 6a5 5 0 0 0-1 5L4 19a1.6 1.6 0 0 0 2 2l8-9a5.3 5.3 0 0 0 7-6l-3.5 3.4-3-3L18 3a5 5 0 0 0-4 3zM5 3l3 2-1 2-2 1-2-3zM7 7l3 3m5 5 5 5"/>',
  openBook: '<path d="M12 6Q8 3 2.5 4.5V19Q8 17.5 12 20q4-2.5 9.5-1V4.5Q16 3 12 6v14M6 9l3 .5M6 13l3 .5"/>',
  medal: '<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7M10 9l1.4 1.4L14 8"/>',
  planner: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4m8-4v4m-7 8 2 2 4-4"/>',
  network: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11.2 11.2 0 0 1 14 0m-11 4a6.4 6.4 0 0 1 8 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/>',
  resume: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="10" cy="10" r="2"/><path d="M7 16c0-4 6-4 6 0m2-7h2m-2 4h2"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20m-16 5h4"/>',
  package: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
  mail: '<rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/>',
  route: '<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  checklist: '<rect x="5" y="4.5" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="4" rx="1" fill="var(--icon-bg, white)"/><path d="M9 11h6m-6 5h4"/>',
  stars: '<path d="M10 4c1 6 2 7 8 8-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-8zm9-2v6m-3-3h6m-3 11v4m-2-2h4"/>',
  more: '<path stroke-width="3" d="M5 12h.01M12 12h.01M19 12h.01"/>',
  pin: '<path d="m8 4 12 0m-10 0-1 8-3 3h14l-3-3-1-8m-3 11v6"/>',

  dining: '<path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 3c-3 0-5 6-5 10h5m0-10v18"/>',
  tree: '<path d="M12 2 6 10h3l-5 7h16l-5-7h3zM12 17v5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  eyeOff: '<path d="m3 3 18 18M9 6Q16 4 22 12l-3 3M6 7l-4 5q6 9 14 5M10 10a3 3 0 0 0 4 4"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5zM5 11v5q7 6 14 0v-5m3-2v6"/>',
  walk: '<circle cx="14" cy="4" r="2"/><path d="m6 13 2-4 5-2 3 5 4 1M13 8l-2 6 4 3 1 5m-5-8-2 5-4 2"/>',
  swap: '<path d="M8 20V4L4 8m12-4v16l4-4"/>',
  fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>',
  chat: '<path d="M20 15.5a2.5 2.5 0 0 1-2.5 2.5H8l-4 3V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5z"/>',
  inbox: '<path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M4 13 6.4 5.6A1.6 1.6 0 0 1 7.9 4.5h8.2a1.6 1.6 0 0 1 1.5 1.1L20 13v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18z"/>',
  book: '<path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6.5A1.5 1.5 0 0 1 5 18.5z"/><path d="M5 16.5h14"/>',
  award: '<circle cx="12" cy="9" r="5"/><path d="M9 13.5 7.5 20l4.5-2.5L16.5 20 15 13.5"/>',
  briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5"/><path d="M3.5 12.5h17"/>',
  shield: '<path d="M12 3.5 19 6v6c0 4-3 6.6-7 8.5-4-1.9-7-4.5-7-8.5V6z"/>',
  home2: '<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M6 9.5V20h12V9.5"/>',
  wifi: '<path d="M4.5 9.5a12 12 0 0 1 15 0"/><path d="M7.5 13a8 8 0 0 1 9 0"/><path d="M10.4 16.4a3.6 3.6 0 0 1 3.2 0"/><circle cx="12" cy="19" r=".9" fill="currentColor" stroke="none"/>',
  compass: '<circle cx="12" cy="12" r="8"/><path d="m15 9-2 4.6L8.5 15l2-4.6z"/>',
  code: '<path d="m8.5 8.5-4 3.5 4 3.5"/><path d="m15.5 8.5 4 3.5-4 3.5"/><path d="m13.5 6-3 12"/>',
  pulse: '<path d="M3.5 12h4l2-5 3.5 10 2.5-5h4.5"/>',
  spark: '<path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7L4.5 11 10.1 9z"/>',
  bell: '<path d="M6.5 9.5a5.5 5.5 0 0 1 11 0v4l1.5 2.5h-14L6.5 13.5z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2M12 18.5v2M4.5 12h2M17.5 12h2M6.7 6.7l1.4 1.4M15.9 15.9l1.4 1.4M17.3 6.7l-1.4 1.4M8.1 15.9l-1.4 1.4"/>',
  logout: '<path d="M14 5.5H6.5A1.5 1.5 0 0 0 5 7v10a1.5 1.5 0 0 0 1.5 1.5H14"/><path d="M16 8.5 19.5 12 16 15.5"/><path d="M10 12h9"/>',
  arrowRight: '<path d="M5 12h13"/><path d="m14 7 5 5-5 5"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  mapPin: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/>',
  phone: '<path d="M6.5 4.5h3l1.5 4-2 1.5a11 11 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2z"/>',
  file: '<path d="M13 4H7.5A1.5 1.5 0 0 0 6 5.5v13A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V9z"/><path d="M13 4v5h5"/>',
  layers: '<path d="m12 3.5 8 4.5-8 4.5-8-4.5z"/><path d="m4 12.5 8 4.5 8-4.5"/>',
  trend: '<path d="M4 17.5 9.5 12l3.5 3.5L20 8"/><path d="M15 8h5v5"/>',
  trophy: '<path d="M8 4.5h8v3a4 4 0 0 1-8 0z"/><path d="M8 5.5H5.5V7a3 3 0 0 0 3 3"/><path d="M16 5.5h2.5V7a3 3 0 0 1-3 3"/><path d="M12 11.5V16"/><path d="M9 19.5h6l-.5-3.5h-5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  star: '<path d="m12 4 2.4 5.2 5.6.7-4.1 3.9 1.1 5.6L12 16.7 6.9 19.4 8 13.8 3.9 9.9l5.7-.7z"/>',
  send: '<path d="M4.5 12 20 4.5 15.5 20l-3.2-5.8z"/><path d="m12.3 14.2 7.7-9.7"/>',
  trash: '<path d="M5.5 7h13"/><path d="M9 7V5h6v2"/><path d="M7 7l.8 12.5h8.4L17 7"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  refresh: '<path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M19.5 4v4.5H15"/>',
  external: '<path d="M14 5h5v5"/><path d="M19 5 10 14"/><path d="M17 13.5V19H5V7h5.5"/>',
  info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5"/><circle cx="12" cy="8.2" r=".9" fill="currentColor" stroke="none"/>',
  shieldCheck: '<path d="M12 3.5 19 6v6c0 4-3 6.6-7 8.5-4-1.9-7-4.5-7-8.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  building: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10 20v-3h4v3"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.6-3 2.8-4.6 6-4.6s5.4 1.6 6 4.6"/><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8"/><path d="M17.5 14.8c2 .6 3.2 2 3.5 4.2"/>',
  alert: '<path d="M12 4.5 21 19.5H3z"/><path d="M12 10v4"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/>',
  db: '<ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6"/><path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  edit: '<path d="M16.5 4.5l3 3L9 18H6v-3z"/>',
  eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
};

export function icon(name, size = 16, cls = '') {
  const body = ICONS[name] || ICONS.spark;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true">${body}</svg>`;
}

/* ------------------------------ Markdown（轻量） ------------------------------ */
function mdInline(s) {
  let out = esc(s);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  out = out.replace(/(https?:\/\/[^\s<）)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return out;
}

export function markdown(src) {
  const lines = String(src ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  let listType = null;
  let inTable = false;
  let tableRows = [];

  const closeList = () => { if (listType) { out.push(`</${listType}>`); listType = null; } };
  const flushTable = () => {
    if (!inTable) return;
    const rows = tableRows.filter((r) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(r));
    if (rows.length) {
      const cells = rows.map((r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim()));
      out.push('<table><thead><tr>' + cells[0].map((c) => `<th>${mdInline(c)}</th>`).join('') + '</tr></thead><tbody>');
      for (const row of cells.slice(1)) {
        out.push('<tr>' + row.map((c) => `<td>${mdInline(c)}</td>`).join('') + '</tr>');
      }
      out.push('</tbody></table>');
    }
    inTable = false; tableRows = [];
  };

  while (i < lines.length) {
    const line = lines[i];

    // 代码块
    if (/^```/.test(line)) {
      closeList(); flushTable();
      const lang = line.slice(3).trim();
      const buf = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i += 1; }
      i += 1;
      out.push(`<pre data-lang="${esc(lang)}"><code>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }

    // 表格
    if (/^\s*\|.*\|\s*$/.test(line)) {
      closeList();
      inTable = true;
      tableRows.push(line);
      i += 1;
      continue;
    } else if (inTable) {
      flushTable();
    }

    // 标题
    const hm = /^(#{1,4})\s+(.*)$/.exec(line);
    if (hm) {
      closeList();
      const lvl = hm[1].length; // 保留原层级，样式按容器分别定义
      out.push(`<h${lvl}>${mdInline(hm[2])}</h${lvl}>`);
      i += 1;
      continue;
    }

    // 引用
    if (/^>\s?/.test(line)) {
      closeList();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i += 1; }
      out.push(`<blockquote>${buf.map(mdInline).join('<br>')}</blockquote>`);
      continue;
    }

    // 分隔线
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) { closeList(); out.push('<hr>'); i += 1; continue; }

    // 任务列表
    const tm = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    if (tm) {
      if (listType !== 'ul') { closeList(); out.push('<ul class="task-list">'); listType = 'ul'; }
      const checked = tm[1].toLowerCase() === 'x';
      out.push(`<li>${checked ? '<span class="tick">✓</span>' : '<span class="tick empty"></span>'}${mdInline(tm[2])}</li>`);
      i += 1;
      continue;
    }

    // 无序列表
    if (/^\s*[-*+]\s+/.test(line)) {
      if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul'; }
      out.push(`<li>${mdInline(line.replace(/^\s*[-*+]\s+/, ''))}</li>`);
      i += 1;
      continue;
    }

    // 有序列表
    if (/^\s*\d+[.)]\s+/.test(line)) {
      if (listType !== 'ol') { closeList(); out.push('<ol>'); listType = 'ol'; }
      out.push(`<li>${mdInline(line.replace(/^\s*\d+[.)]\s+/, ''))}</li>`);
      i += 1;
      continue;
    }

    closeList();

    if (!line.trim()) { i += 1; continue; }

    // 段落（合并连续行；遇到以 ** 开头的行视为独立段落）
    const buf = [line];
    i += 1;
    while (i < lines.length && lines[i].trim()
      && !/^(#{1,4}\s|>|\s*[-*+]\s|\s*\d+[.)]\s|```|\s*\||\*\*)/.test(lines[i])) {
      buf.push(lines[i]); i += 1;
    }
    out.push(`<p>${buf.map(mdInline).join('<br>')}</p>`);
  }
  closeList();
  flushTable();
  return out.join('\n');
}

/* ------------------------------ Toast ------------------------------ */
export function toast(message, type = 'info', ms = 2600) {
  const stack = $('#toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'err' : type === 'success' ? 'ok' : ''}`;
  el.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info', 15)}<span>${esc(message)}</span>`;
  stack.append(el);
  setTimeout(() => {
    el.style.transition = 'opacity .2s, transform .2s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 220);
  }, ms);
}

/* ------------------------------ Modal ------------------------------ */
let modalClose = null;

export function openModal({ title, subtitle, body, footer, wide = false, onMount }) {
  closeModal();
  const root = $('#modalRoot');
  const mask = h('div', { class: 'modal-mask' });
  const box = h('div', { class: `modal${wide ? ' modal--wide' : ''}` });

  const head = h('div', { class: 'modal__head' }, [
    h('div', { style: { flex: '1', minWidth: '0' } }, [
      h('h3', { text: title || '' }),
      subtitle ? h('p', { text: subtitle }) : null,
    ]),
    h('button', { class: 'icon-btn', 'aria-label': '关闭', onclick: closeModal, html: icon('x', 16) }),
  ]);

  const bodyEl = h('div', { class: 'modal__body' });
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof Node) bodyEl.append(body);

  box.append(head, bodyEl);
  if (footer) {
    const footEl = h('div', { class: 'modal__foot' });
    if (typeof footer === 'string') footEl.innerHTML = footer;
    else if (footer instanceof Node) footEl.append(footer);
    else if (Array.isArray(footer)) footer.forEach((f) => footEl.append(f));
    box.append(footEl);
  }
  mask.append(box);
  root.append(mask);

  mask.addEventListener('click', (e) => { if (e.target === mask) closeModal(); });
  const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onKey);
  modalClose = () => {
    document.removeEventListener('keydown', onKey);
    mask.remove();
    modalClose = null;
  };
  if (onMount) onMount(bodyEl, closeModal);
  setTimeout(() => {
    const focusable = box.querySelector('input, textarea, select, button.btn--primary');
    if (focusable) focusable.focus();
  }, 60);
  return { body: bodyEl, close: closeModal };
}

export function closeModal() {
  if (modalClose) modalClose();
}

export function confirmDialog({ title = '确认操作', message = '', okText = '确认', danger = false }) {
  return new Promise((resolve) => {
    const { close } = openModal({
      title,
      body: `<p style="font-size:13.5px;color:var(--label-secondary);line-height:1.7">${esc(message)}</p>`,
      footer: [
        h('button', { class: 'btn', text: '取消', onclick: () => { close(); resolve(false); } }),
        h('button', {
          class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`,
          text: okText,
          onclick: () => { close(); resolve(true); },
        }),
      ],
    });
  });
}

/* ------------------------------ 路由 ------------------------------ */
const routes = [];
let currentCleanup = null;

export function route(pattern, handler) {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:[A-Za-z0-9_]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)'; })}$`);
  routes.push({ re, keys, handler });
}

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', `#${path}`);
  else history.pushState(null, '', `#${path}`);
  render();
}

export function currentPath() {
  const hash = location.hash.replace(/^#/, '');
  return hash || '/dashboard';
}

export function splitPath(path) {
  return path.split('?')[0].split('/').filter(Boolean);
}

export function queryParams() {
  const q = location.hash.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(q));
}

let renderToken = 0;

export async function render() {
  const path = currentPath();
  const token = ++renderToken;
  const view = $('#view');
  if (!view) return;

  if (typeof currentCleanup === 'function') { try { currentCleanup(); } catch { /* noop */ } currentCleanup = null; }

  for (const r of routes) {
    const m = r.re.exec(path.split('?')[0]);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    try {
      const result = await r.handler({ params, query: queryParams() });
      if (token !== renderToken) return;
      if (result && typeof result.cleanup === 'function') currentCleanup = result.cleanup;
    } catch (e) {
      if (token !== renderToken) return;
      console.error(e);
      if (e.status === 401) { location.hash = '#/login'; return; }
      view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 34)}<b>加载失败</b><span>${esc(e.message)}</span>
        <button class="btn btn--sm" onclick="location.reload()">重新加载</button></div></div>`;
    }
    // 通知外壳（导航高亮 / 面包屑）同步，pushState 不会触发 hashchange
    window.dispatchEvent(new CustomEvent('xm:rendered', { detail: { path } }));
    return;
  }
  view.innerHTML = `<div class="page"><div class="empty">${icon('compass', 34)}<b>页面不存在</b><span>请检查地址，或返回工作台。</span>
    <a class="btn btn--sm" href="#/dashboard">返回工作台</a></div></div>`;
  window.dispatchEvent(new CustomEvent('xm:rendered', { detail: { path } }));
}

/* ------------------------------ 骨架屏 ------------------------------ */
export function skeletonCards(n = 6, height = 120) {
  return `<div class="svc-grid">${Array.from({ length: n }).map(() =>
    `<div class="skeleton" style="height:${height}px;border-radius:14px"></div>`).join('')}</div>`;
}

export function loadingRow(text = '加载中…') {
  return `<div class="empty" style="padding:36px 20px"><div class="spinner"></div><span>${esc(text)}</span></div>`;
}

/* ------------------------------ 颜色映射 ------------------------------ */
export const HUE = {
  clay: { bg: 'var(--xm-clay-50)', fg: 'var(--xm-clay-500)' },
  iris: { bg: 'var(--xm-iris-100)', fg: 'var(--xm-iris-500)' },
  sage: { bg: 'var(--xm-sage-100)', fg: 'var(--xm-sage-500)' },
  rose: { bg: 'var(--xm-rose-100)', fg: 'var(--xm-rose-500)' },
  amber: { bg: 'var(--xm-amber-100)', fg: 'var(--xm-amber-500)' },
  sky: { bg: 'var(--xm-sky-100)', fg: 'var(--xm-sky-500)' },
};

export function hueStyle(hue) {
  const c = HUE[hue] || HUE.clay;
  return `background:${c.bg};color:${c.fg}`;
}

/* ------------------------------ 表单构建 ------------------------------ */
export function buildForm(fields, values = {}) {
  const wrap = h('div', { class: 'form-wrap' });
  for (const f of fields) {
    const id = `f_${f.key}`;
    const field = h('div', { class: 'field' });
    const label = h('label', { for: id });
    label.append(document.createTextNode(f.label));
    if (f.required) label.append(h('span', { class: 'req', text: '*' }));
    field.append(label);

    let input;
    if (f.type === 'select') {
      input = h('select', { class: 'select', id, name: f.key });
      input.append(h('option', { value: '', text: f.placeholder || '请选择' }));
      for (const o of f.options || []) input.append(h('option', { value: o, text: o }));
    } else if (f.type === 'textarea') {
      input = h('textarea', { class: 'textarea', id, name: f.key, placeholder: f.placeholder || '' });
    } else if (f.type === 'radio') {
      input = h('div', { class: 'radio-row', id });
      for (const o of f.options || []) {
        const lbl = h('label', { class: 'radio-opt' });
        lbl.append(h('input', { type: 'radio', name: f.key, value: o }));
        lbl.append(document.createTextNode(o));
        input.append(lbl);
      }
    } else {
      input = h('input', {
        class: 'input', id, name: f.key,
        type: f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text',
        placeholder: f.placeholder || '',
      });
    }

    if (values[f.key] !== undefined && values[f.key] !== null) {
      if (f.type === 'radio') {
        const el = input.querySelector(`input[value="${CSS.escape(String(values[f.key]))}"]`);
        if (el) { el.checked = true; el.closest('.radio-opt').classList.add('is-checked'); }
      } else input.value = values[f.key];
    }

    if (f.type === 'radio') {
      input.addEventListener('change', (e) => {
        input.querySelectorAll('.radio-opt').forEach((l) => l.classList.toggle('is-checked', l.contains(e.target) && e.target.checked));
      });
    }

    field.append(input);
    if (f.hint) field.append(h('div', { class: 'hint', text: f.hint }));
    wrap.append(field);
  }
  return wrap;
}

export function readForm(root, fields) {
  const data = {};
  for (const f of fields) {
    if (f.type === 'radio') {
      const el = root.querySelector(`input[name="${f.key}"]:checked`);
      data[f.key] = el ? el.value : '';
    } else {
      const el = root.querySelector(`[name="${f.key}"]`);
      data[f.key] = el ? el.value : '';
    }
  }
  return data;
}

export function validateForm(fields, data) {
  for (const f of fields) {
    if (f.required && (data[f.key] === '' || data[f.key] === null || data[f.key] === undefined)) {
      return `请填写「${f.label}」`;
    }
  }
  return null;
}
