import { art, questionBox } from '../art.js';
import {
  esc, h, icon, get, post, api, del, navigate, fmtDate, fromNow, toast,
  openModal, closeModal, markdown, hueStyle, loadingRow, streamChat,
} from '../core.js';
import { state } from '../store.js';

/* ============================================================
   智能体列表
   ============================================================ */
export async function agentsView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page ai-page">
    <section class="sky-lab">
      <div><h1>校园智能问答</h1><p>直接向校园星提问，或选择下方的专项助手。</p>
        ${questionBox('申请奖学金要准备哪些材料？')}</div>
    </section>
    <div class="section-head"><h2>校园助手</h2><span id="engineChip"></span></div>
    <div id="agentGrid">${loadingRow('正在加载助手…')}</div>
  </div>`;
  const examples = {
    'study-star': '能用一个例子解释递归是怎么工作的吗？',
    'campus-star': '宿舍水管漏水，怎么报修和跟进进度？',
    'code-star': '帮我分析这段 Java 代码的时间复杂度。',
    'safe-star': '收到要求注销校园贷的短信，该怎么处理？',
    'career-star': '没有实习经历，简历里该怎么写课程项目？',
    'scene-star': '如何从一周的用电记录中发现异常？',
  };
  const grid = view.querySelector('#agentGrid');

  get('/chat/status').then((r) => {
    const chip = document.querySelector('#engineChip');
    if (!chip) return;
    chip.className = `chip ${r.ready ? 'chip--success' : 'chip--warn'}`;
    chip.innerHTML = r.ready
      ? `${icon('spark', 11)}AI 实时回答`
      : `${icon('info', 11)}本地知识库模式`;
  }).catch(() => {});

  let agents = [];
  try {
    const r = await get('/agents');
    agents = r.agents;
  } catch (e) {
    grid.innerHTML = `<div class="empty">${icon('alert', 30)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    return;
  }

  grid.innerHTML = `<div class="agent-grid">${agents.map((a, i) => `
    <div class="agent-card" data-code="${esc(a.code)}" role="link" style="--i:${i}" tabindex="0">
      <div class="agent-card__head">
        ${art(a.code,'campus-star')}
        <div style="flex:1;min-width:0">
          <b>${esc(a.name)}</b>
          <span>${esc(a.track)}</span>
        </div>
      </div>
      <p>${esc(examples[a.code] || a.tagline || a.description)}</p>
      <div class="agent-card__foot">
        ${(a.skills || []).slice(0, 3).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}
        <span class="agent-card__go">${icon('arrowRight', 13)}</span>
      </div>
    </div>`).join('')}</div>`;

  grid.querySelectorAll('[data-code]').forEach((el) => {
    const go = () => navigate(`/agents/${el.dataset.code}`);
    el.addEventListener('click', go);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  return null;
}

/* ============================================================
   智能体对话（真实 AI + SSE 流式）
   ============================================================ */
export async function agentChatView({ params, query }) {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page">${loadingRow('加载智能体…')}</div>`;

  let agent;
  try {
    const r = await get(`/agents/${encodeURIComponent(params.code)}`);
    agent = r.agent;
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 32)}<b>智能体不存在</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/agents">返回列表</a></div></div>`;
    return null;
  }

  let sessionId = null;
  let messages = [];
  let streaming = false;
  let abortCtrl = null;

  view.innerHTML = `<div class="page conversation">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:14px;font-size:12.5px">
      <a href="#/agents" style="color:var(--label-tertiary)">智能问答</a>
      <span style="color:var(--label-caption)">${icon('chevronRight', 12)}</span>
      <span style="color:var(--label-secondary)">${esc(agent.name)}</span>
      <span class="chip chip--outline" id="chatEngine" style="margin-left:auto"></span>
    </div>
    <div class="chat-layout">
      <aside class="sess-panel">
        <div class="sess-panel__head">
          <b>对话记录</b>
          <button class="icon-btn" id="newSessionBtn" title="新建对话" style="width:26px;height:26px">${icon('plus', 14)}</button>
        </div>
        <div class="sess-list" id="sessList"></div>
        <div style="padding:10px;border-top:1px solid var(--border-l1)">
          <a class="btn btn--sm btn--block btn--ghost" href="#/agents">${icon('grid', 13)}切换助手</a>
        </div>
      </aside>

      <section class="chat-main">
        <div class="chat-head">
          ${art(agent.code,'campus-star')}
          <div class="chat-head__meta">
            <b>${esc(agent.name)}</b>
            <span>${esc(agent.tagline)}</span>
          </div>
          <span class="chip chip--outline">${esc(agent.track)}</span>
          <button class="btn btn--sm" id="showHistory" aria-expanded="false">历史</button><button class="icon-btn" id="agentInfoBtn" title="查看提示词与能力">${icon('info', 16)}</button>
        </div>

        <div class="chat-scroll" id="chatScroll"></div>

        <div class="composer">
          <div class="composer__box">
            <textarea id="chatInput" rows="1" aria-label="向助手提问" placeholder="请输入你的问题…"></textarea>
            <button class="composer__send" id="sendBtn" title="发送">${icon('send', 15)}</button>
          </div>
          <div class="composer__hint">
            <span>${icon('info', 11)} 回答仅供参考，办理要求以承办部门最新通知为准</span>
            <span id="charCount">0 / 2000</span>
          </div>
        </div>
      </section>
    </div>
  </div>`;

  const historyButton = view.querySelector('#showHistory');
  const panel = view.querySelector('.sess-panel');
  historyButton.onclick = () => historyButton.setAttribute('aria-expanded', String(panel.classList.toggle('revealed')));
  panel.addEventListener('click', e => {
    if (e.target.closest('.sess-item,#newSessionBtn') && !e.target.closest('.del')) {
      panel.classList.remove('revealed');
      historyButton.setAttribute('aria-expanded','false');
    }
  });
  const scroll = view.querySelector('#chatScroll');
  const input = view.querySelector('#chatInput');
  const sendBtn = view.querySelector('#sendBtn');
  const sessList = view.querySelector('#sessList');

  get('/chat/status').then((r) => {
    const el = view.querySelector('#chatEngine');
    if (!el) return;
    el.className = `chip ${r.ready ? 'chip--success' : 'chip--warn'}`;
    el.innerHTML = r.ready ? `${icon('spark', 11)}AI 实时生成` : `${icon('info', 11)}本地检索`;
  }).catch(() => {});

  /* ---------------- 会话列表 ---------------- */
  async function loadSessions() {
    try {
      const r = await get(`/agents/${agent.code}/sessions`);
      if (!r.sessions.length) {
        sessList.innerHTML = `<div style="padding:18px 10px;text-align:center;font-size:11.5px;color:var(--label-caption)">还没有对话记录</div>`;
        return;
      }
      sessList.innerHTML = r.sessions.map((s) => `
        <div class="sess-item ${s.id === sessionId ? 'is-active' : ''}" data-sid="${s.id}">
          ${icon('chat', 13)}<span>${esc(s.title)}</span>
          <button class="del" data-del="${s.id}" title="删除">${icon('x', 12)}</button>
        </div>`).join('');
      sessList.querySelectorAll('[data-sid]').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('[data-del]')) return;
          openSession(Number(el.dataset.sid));
        });
      });
      sessList.querySelectorAll('[data-del]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          try {
            await del(`/agents/sessions/${btn.dataset.del}`);
            if (Number(btn.dataset.del) === sessionId) { sessionId = null; messages = []; paint(); }
            toast('已删除', 'success');
            loadSessions();
          } catch (err) { toast(err.message, 'error'); }
        });
      });
    } catch {
      sessList.innerHTML = `<div style="padding:14px;font-size:11.5px;color:var(--label-caption)">未登录，无法保存记录</div>`;
    }
  }

  async function createSession() {
    const r = await post(`/agents/${agent.code}/sessions`, { title: '新的对话' });
    sessionId = r.session.id;
    messages = r.messages;
    paint();
    await loadSessions();
  }

  async function openSession(id) {
    if (streaming) return toast('请等待当前回答完成', 'error');
    const r = await get(`/agents/sessions/${id}`);
    sessionId = id;
    messages = r.messages;
    paint();
    loadSessions();
  }

  /* ---------------- 渲染 ---------------- */
  function bubbleHtml(m, idx) {
    const isUser = m.role === 'user';
    if (isUser) {
      return `<div class="msg msg--user">
        <div class="msg__ava">${esc((state.user?.name || '我').slice(-1))}</div>
        <div class="msg__body">
          <div class="msg__name">${esc(state.user?.name || '我')}</div>
          <div class="bubble">${esc(m.content).replace(/\n/g, '<br>')}</div>
        </div>
      </div>`;
    }
    const citations = m.citations || [];
    const actions = m.actions || [];
    return `<div class="msg msg--ai" data-idx="${idx}">
      ${art(agent.code,'campus-star')}
      <div class="msg__body">
        <div class="msg__name">${esc(agent.name)}${m.latency_ms ? `　·　<span class="msg__latency">${(m.latency_ms / 1000).toFixed(1)}s</span>` : ''}</div>
        <div class="bubble md-body">${markdown(m.content)}</div>
        ${citations.length ? `<div class="citations${citations.length > 3 ? ' is-compact' : ''}">
          ${citations.map((c) => `
            <div class="citation" data-cite='${esc(JSON.stringify(c))}'>
              <span class="citation__ico">${icon(c.type === 'service' ? 'grid' : c.type === 'faq' ? 'chat' : 'book', 13)}</span>
              <div style="flex:1;min-width:0">
                <b>${esc(c.title)}</b>
                <span>${esc(c.snippet || '')}</span>
              </div>
              <span class="citation__tag">${c.type === 'service' ? '服务' : c.type === 'faq' ? '问答' : '知识库'}</span>
            </div>`).join('')}
          ${citations.length > 3 ? `<button class="citations__more" data-more>
            ${icon('layers', 11)}还有 ${citations.length - 3} 条引用</button>` : ''}
        </div>` : ''}
        ${actions.length ? `<div class="msg-actions">
          ${actions.map((a) => {
            if (a.type === 'create_ticket') {
              return `<button class="btn btn--sm btn--primary" data-act="ticket" data-code="${esc(a.serviceCode)}" data-name="${esc(a.serviceName)}">${icon('file', 13)}${esc(a.label)}</button>`;
            }
            return `<a class="btn btn--sm" href="#/hall/${esc(a.serviceCode)}">${icon('book', 13)}${esc(a.label || '查看指南')}</a>`;
          }).join('')}
        </div>` : ''}
      </div>
    </div>`;
  }

  function paint() {
    if (!messages.length) {
      scroll.innerHTML = `<div class="chat-hero">
        ${art(agent.code,'campus-star')}
        <h2>${esc(agent.name)}</h2>
        <p>${esc(agent.tagline)}</p>
        <div class="bubble md-body chat-hero__greet">${markdown(agent.greeting || '')}</div>
        <div class="suggest-row">
          ${(agent.starters || []).map((s) => `<button class="suggest" data-seed="${esc(s)}">${icon('spark', 11)}${esc(s)}</button>`).join('')}
        </div>
      </div>`;
    } else {
      scroll.innerHTML = messages.map(bubbleHtml).join('');
    }
    bindMessageEvents();
    if (messages.length) scrollToBottom();
    else scroll.scrollTop = 0;
  }

  function scrollToBottom(smooth = true) {
    scroll.scrollTo({ top: scroll.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }

  function bindMessageEvents() {
    scroll.querySelectorAll('[data-seed]').forEach((el) => {
      el.addEventListener('click', () => send(el.dataset.seed));
    });
    scroll.querySelectorAll('[data-more]').forEach((el) => {
      el.addEventListener('click', () => {
        const wrap = el.closest('.citations');
        wrap.classList.remove('is-compact');
        el.remove();
      });
    });
    scroll.querySelectorAll('[data-cite]').forEach((el) => {
      el.addEventListener('click', () => {
        const c = JSON.parse(el.dataset.cite);
        if (c.type === 'service') navigate(`/hall/${c.code}`);
        else if (c.type === 'kb') navigate(`/kb/${c.id}`);
        else toast(c.snippet || c.title, 'info', 4200);
      });
    });
    scroll.querySelectorAll('[data-act="ticket"]').forEach((el) => {
      el.addEventListener('click', () => {
        import('./hall.js').then((m) => {
          get(`/services/${el.dataset.code}`).then((r) => {
            m.openApplyModal(r.service, {
              title: `${r.service.name}申请`,
              content: `通过「${agent.name}」咨询后提交。`,
              source: 'agent',
            });
          });
        });
      });
    });
  }

  /* ---------------- 发送（SSE 流式） ---------------- */
  async function send(text) {
    const content = String(text || input.value).trim();
    if (!content || streaming) return;
    if (content.length > 2000) return toast('单次提问不超过 2000 字', 'error');

    if (!sessionId) {
      try {
        const r = await post(`/agents/${agent.code}/sessions`, { title: content.slice(0, 28) });
        sessionId = r.session.id;
        messages = r.messages;
      } catch (e) { toast(e.message, 'error'); return; }
    }

    streaming = true;
    sendBtn.disabled = true;
    sendBtn.innerHTML = icon('x', 14);
    sendBtn.title = '停止生成';
    input.value = '';
    input.style.height = 'auto';
    view.querySelector('#charCount').textContent = '0 / 2000';

    messages.push({ role: 'user', content });
    paint();

    // 流式占位气泡
    const tempId = `stream-${Date.now()}`;
    scroll.insertAdjacentHTML('beforeend', `<div class="msg msg--ai is-streaming" id="${tempId}">
      ${art(agent.code,'campus-star')}
      <div class="msg__body">
        <div class="msg__name">${esc(agent.name)}</div>
        <div class="bubble md-body"></div>
        <div class="stream-meta"><span class="typing"><i></i><i></i><i></i></span><span class="stream-stat"></span></div>
      </div>
    </div>`);
    scrollToBottom();

    const tempEl = document.getElementById(tempId);
    const bubbleEl = tempEl.querySelector('.bubble');
    const metaEl = tempEl.querySelector('.stream-meta');
    const statEl = tempEl.querySelector('.stream-stat');

    let acc = '';
    let citations = [];
    let actions = [];
    let firstTokenMs = null;
    let doneInfo = null;

    abortCtrl = new AbortController();
    const startedAt = performance.now();

    try {
      await streamChat('/chat/stream', {
        body: { agentCode: agent.code, sessionId, content },
        signal: abortCtrl.signal,
        onEvent: (event, data) => {
          if (event === 'meta') {
            if (data.sessionId && !sessionId) sessionId = data.sessionId;
          } else if (event === 'citations') {
            citations = data.citations;
          } else if (event === 'first_token') {
            firstTokenMs = data.ms;
            statEl.textContent = `首个字 ${(data.ms / 1000).toFixed(1)}s`;
            metaEl.querySelector('.typing')?.remove();
          } else if (event === 'delta') {
            acc += data.text;
            bubbleEl.innerHTML = markdown(acc);
            // 打字过程中轻量跟随，避免每次全量重排
            if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 160) scrollToBottom(false);
          } else if (event === 'actions') {
            actions = data.actions;
          } else if (event === 'error') {
            toast(data.message, 'error');
          } else if (event === 'done') {
            doneInfo = data;
          }
        },
      });

      const latency = doneInfo?.latency || Math.round(performance.now() - startedAt);
      const msg = {
        role: 'assistant', content: acc,
        citations, actions, latency_ms: latency,
      };
      messages.push(msg);

      // 用正式气泡替换流式占位
      tempEl.outerHTML = bubbleHtml(msg, messages.length - 1);
      bindMessageEvents();
      scrollToBottom();
      await loadSessions();
    } catch (e) {
      if (e.name === 'AbortError') {
        if (acc) {
          const msg = { role: 'assistant', content: acc, citations, actions, latency_ms: Math.round(performance.now() - startedAt) };
          messages.push(msg);
          tempEl.outerHTML = bubbleHtml(msg, messages.length - 1);
          bindMessageEvents();
        } else {
          tempEl.remove();
        }
        toast('已停止生成', 'info');
      } else {
        tempEl.remove();
        toast(e.message || '生成失败', 'error');
      }
    } finally {
      streaming = false;
      abortCtrl = null;
      sendBtn.innerHTML = icon('send', 15);
      sendBtn.title = '发送';
      sendBtn.disabled = input.value.trim().length === 0;
      input.focus();
    }
  }

  /* ---------------- 输入 ---------------- */
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(140, input.scrollHeight)}px`;
    view.querySelector('#charCount').textContent = `${input.value.length} / 2000`;
    sendBtn.disabled = input.value.trim().length === 0 && !streaming;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!streaming) send();
    }
  });
  sendBtn.addEventListener('click', () => {
    if (streaming) { abortCtrl?.abort(); return; }
    send();
  });
  sendBtn.disabled = true;

  view.querySelector('#newSessionBtn').addEventListener('click', async () => {
    if (streaming) return toast('请等待当前回答完成', 'error');
    try { await createSession(); input.focus(); } catch (e) { toast(e.message, 'error'); }
  });

  view.querySelector('#agentInfoBtn').addEventListener('click', () => {
    const body = h('div');
    body.innerHTML = `
      <div style="font-size:12.5px;color:var(--label-secondary);line-height:1.8;margin-bottom:14px">${esc(agent.description)}</div>
      <div class="divider"></div>
      <div style="font-size:12px;font-weight:600;margin-bottom:8px">能力标签</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">
        ${(agent.skills || []).map((s) => `<span class="chip chip--accent">${esc(s)}</span>`).join('')}
      </div>
      <div style="font-size:12px;font-weight:600;margin-bottom:8px">检索范围</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">
        ${((agent.kb_scope?.categories) || []).map((c) => `<span class="chip chip--outline">${esc(c === '*' ? '全部知识库' : c)}</span>`).join('')}
      </div>
      <div style="font-size:12px;font-weight:600;margin-bottom:8px">系统提示词（工程化配置，参赛队可对照）</div>
      <pre style="background:var(--xm-ink-900);color:#E8E3D9;padding:14px;border-radius:10px;font-size:11.5px;line-height:1.7;overflow:auto;max-height:240px;white-space:pre-wrap">${esc(agent.system_prompt || '')}</pre>`;
    openModal({
      title: `${agent.name} · 能力说明`,
      subtitle: agent.track,
      body,
      wide: true,
      footer: h('button', { class: 'btn', text: '知道了', onclick: closeModal }),
    });
  });

  await loadSessions();
  paint();

  if (query.q) setTimeout(() => send(query.q), 150);
  else if (matchMedia('(pointer:fine)').matches) input.focus({preventScroll:true});

  return null;
}
