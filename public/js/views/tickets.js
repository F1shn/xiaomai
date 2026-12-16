import { art, ticketTitle, ticketArt } from '../art.js';
import {
  esc, h, icon, get, post, navigate, fmtDate, fromNow, toast, openModal, closeModal,
  confirmDialog, loadingRow, hueStyle,
} from '../core.js';
import { state, isStaff } from '../store.js';

const STATUS = {
  submitted: { label: '待受理', cls: 'chip--warn' },
  accepted: { label: '已受理', cls: 'chip--info' },
  processing: { label: '办理中', cls: 'chip--info' },
  need_info: { label: '待补充材料', cls: 'chip--warn' },
  done: { label: '已办结', cls: 'chip--success' },
  closed: { label: '已关闭', cls: 'chip--neutral' },
  canceled: { label: '已取消', cls: 'chip--neutral' },
};

const PRIORITY = {
  low: { label: '低', cls: 'chip--neutral' },
  normal: { label: '普通', cls: 'chip--neutral' },
  high: { label: '较急', cls: 'chip--warn' },
  urgent: { label: '紧急', cls: 'chip--danger' },
};

const ACTION_LABEL = {
  create: '提交工单', accept: '受理', process: '开始办理', need_info: '要求补充材料',
  finish: '办结', close: '关闭', cancel: '取消', reply: '追加说明', rate: '评价',
  urge: '催办', dispatch: '自动派单', assign: '指派', auto_resume: '自动恢复',
};

/* ============================================================
   工单列表
   ============================================================ */
export async function ticketsView() {
  const view = document.querySelector('#view');
  const staff = isStaff();

  view.innerHTML = `<div class="page ticket-desk">
    <header class="ticket-heading">${art('tickets')}<div><h1>${staff ? '工单中心' : '我的工单'}</h1><p>${staff ? '查看服务请求，跟进处理进度' : '跟进办理进度，补充材料或评价服务'}</p></div>
      <a class="btn btn--primary" href="#/hall">${icon('plus',17)}新建工单</a></header>
    ${staff ? `<div class="filter-row" id="scopeRow">
      <button class="pill-btn is-active" data-scope="todo">待我处理</button>
      <button class="pill-btn" data-scope="assigned">指派给我</button>
      <button class="pill-btn" data-scope="all">全部工单</button>
      <button class="pill-btn" data-scope="mine">我提交的</button>
    </div>` : ''}
    <div class="filter-row" id="statusRow"></div>
    <div class="toolbar">
      <input class="input" id="kwInput" type="search" placeholder="搜索工单编号、标题…" />
      <button class="btn btn--sm" id="refreshBtn">${icon('refresh', 13)}刷新</button>
      <span class="chip chip--outline" id="countChip"></span>
    </div>
    <div id="listWrap">${loadingRow('加载工单…')}</div>
  </div>`;

  let scope = staff ? 'todo' : 'mine';
  let status = '';

  const statusButtons = [
    { k: '', label: '全部' },
    { k: 'submitted', label: '待受理' },
    { k: 'accepted', label: '已受理' },
    { k: 'processing', label: '办理中' },
    { k: 'need_info', label: '待补充' },
    { k: 'done', label: '已办结' },
  ];

  const renderStatusRow = (counts = {}) => {
    document.querySelector('#statusRow').innerHTML = statusButtons.map((s) => `
      <button class="pill-btn ${status === s.k ? 'is-active' : ''}" data-status="${s.k}">
        ${s.label}${counts[s.k] ? `<span class="n">${counts[s.k]}</span>` : ''}
      </button>`).join('');
    document.querySelectorAll('#statusRow .pill-btn').forEach((el) => {
      el.addEventListener('click', () => { status = el.dataset.status; load(); });
    });
  };

  const kwInput = view.querySelector('#kwInput');
  let version = 0;
  const load = async () => {
    if (!kwInput.isConnected) return;
    const request = ++version;
    const kw = kwInput.value.trim();
    const qs = new URLSearchParams({ scope });
    if (status) qs.set('status', status);
    if (kw) qs.set('keyword', kw);
    qs.set('size', '50');

    const wrap = document.querySelector('#listWrap');
    wrap.innerHTML = loadingRow();
    try {
      const r = await get(`/tickets?${qs.toString()}`);
      if (!kwInput.isConnected || version !== request) return;
      document.querySelector('#countChip').textContent = `共 ${r.total} 张`;
      renderStatusRow(r.counts);
      if (!r.tickets.length) {
        wrap.innerHTML = `<div class="empty">${icon('inbox', 32)}<b>暂无工单</b>
          <span>${scope === 'mine' ? '从办事大厅选一项服务提交后，这里会显示进度。' : '当前筛选条件下没有工单。'}</span>
          <a class="btn btn--sm btn--primary" href="#/hall">去办事大厅</a></div>`;
        return;
      }
      wrap.innerHTML = `<div class="ticket-grid">${r.tickets.map((t) => {
        const st = STATUS[t.status] || STATUS.submitted;
        const pr = PRIORITY[t.priority] || PRIORITY.normal;
        return `<a class="ticket-card" href="#/tickets/${t.id}" data-id="${t.id}">${ticketArt(t)}
          <div class="ticket-card__top">
            <div class="ticket-card__title">
              <b>${esc(ticketTitle(t))}</b>
              <span>${esc(t.service_name || '通用咨询')}${t.service_department ? ` · ${esc(t.service_department)}` : ''}</span>
            </div>
            <span class="chip ${st.cls}">${st.label}</span>
            ${t.priority !== 'normal' ? `<span class="chip ${pr.cls}">${pr.label}</span>` : ''}
          </div>
          <div class="progress-rail" aria-hidden="true"><i style="width:${({submitted:15,accepted:35,processing:65,need_info:45,done:100,closed:100,canceled:0})[t.status] ?? 0}%"></i></div>
          <div class="ticket-card__meta">
            <span class="row-item__no">${esc(t.ticket_no)}</span>
            ${staff ? `<span>${icon('user', 11)} ${esc(t.requester_name || '—')}</span>` : ''}
            ${t.assignee_name ? `<span>${icon('briefcase', 11)} ${esc(t.assignee_name)}</span>` : ''}
            <span>${icon('clock', 11)} ${esc(fromNow(t.created_at))}</span>
            ${t.rating ? `<span>${icon('star', 11)} ${t.rating}.0</span>` : ''}
            <span style="margin-left:auto;color:var(--accent);display:inline-flex;align-items:center;gap:3px">
              查看详情 ${icon('chevronRight', 12)}
            </span>
          </div>
        </a>`;
      }).join('')}</div>`;
    } catch (e) {
      wrap.innerHTML = `<div class="empty">${icon('alert', 30)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  };

  if (staff) {
    document.querySelectorAll('#scopeRow .pill-btn').forEach((el) => {
      el.addEventListener('click', () => {
        document.querySelectorAll('#scopeRow .pill-btn').forEach((x) => x.classList.remove('is-active'));
        el.classList.add('is-active');
        scope = el.dataset.scope;
        load();
      });
    });
  }
  document.querySelector('#refreshBtn').addEventListener('click', load);
  document.querySelector('#kwInput').addEventListener('input', () => {
    clearTimeout(window.__kwT);
    window.__kwT = setTimeout(load, 300);
  });

  await load();
  return null;
}

/* ============================================================
   工单详情
   ============================================================ */
export async function ticketDetailView({ params }) {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page">${loadingRow('加载工单详情…')}</div>`;

  let data;
  try {
    data = await get(`/tickets/${params.id}`);
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 32)}<b>无法查看该工单</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/tickets">返回工单列表</a></div></div>`;
    return;
  }

  const t = data.ticket;
  const st = STATUS[t.status] || STATUS.submitted;
  const pr = PRIORITY[t.priority] || PRIORITY.normal;

  const formEntries = Object.entries(t.form_data || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined);

  view.innerHTML = `<div class="page">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:16px;font-size:12.5px">
      <a href="#/tickets" style="color:var(--label-tertiary)">${isStaff() ? '工单中心' : '我的工单'}</a>
      <span style="color:var(--label-caption)">${icon('chevronRight', 12)}</span>
      <span style="color:var(--label-secondary)">${esc(t.ticket_no)}</span>
    </div>

    <div class="page-head ticket-heading">${ticketArt(t)}
      <div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap">
        <div style="flex:1;min-width:min(100%,280px)">
          <h1 style="font-size:21px">${esc(ticketTitle(t))}</h1>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <span class="chip ${st.cls}">${st.label}</span>
            <span class="chip ${pr.cls}">${pr.label}</span>
            ${t.service_name ? `<span class="chip chip--outline">${esc(t.service_name)}</span>` : ''}
            <span class="chip chip--outline">${icon('clock', 11)}${esc(fmtDate(t.created_at, true))}</span>
            <span class="row-item__no" style="align-self:center">${esc(t.ticket_no)}</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap" id="actionBar"></div>
      </div>
    </div>

    <div class="detail-cols">
      <div>
        <div class="info-card">
          <div class="info-card__head">${icon('file', 14)}问题描述</div>
          <div class="info-card__body">
            <p>${esc(t.content)}</p>
            ${formEntries.length ? `<div class="divider"></div>
              <dl class="meta-list" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                ${formEntries.map(([k, v]) => `<div class="meta-list__row" style="display:block">
                  <dt style="flex:none;margin-bottom:2px">${esc(labelOf(k, t.service_code))}</dt>
                  <dd style="word-break:break-word">${esc(String(v))}</dd>
                </div>`).join('')}
              </dl>` : ''}
          </div>
        </div>

        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('layers', 14)}流转轨迹<span class="chip chip--outline" style="margin-left:auto">${data.events.length} 条记录</span></div>
          <div class="info-card__body">
            <div class="timeline">
              ${data.events.map((e, i) => `
                <div class="tl-item ${i === data.events.length - 1 ? 'is-last' : ''}">
                  <div class="tl-rail"><span class="tl-dot"></span><span class="tl-line"></span></div>
                  <div class="tl-body">
                    <div class="tl-body__head">
                      <b>${esc(e.actor_name)}</b>
                      <span class="chip chip--outline" style="height:18px;font-size:10px">${esc(ACTION_LABEL[e.action] || e.action)}</span>
                      <time>${esc(fmtDate(e.created_at, true))}</time>
                    </div>
                    ${e.note ? `<p>${esc(e.note)}</p>` : ''}
                  </div>
                </div>`).join('')}
            </div>
          </div>
        </div>

        ${data.can.reply ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('chat', 14)}追加说明</div>
          <div class="info-card__body">
            <textarea class="textarea" id="replyBox" placeholder="补充材料、回应承办人员的问题，或催办说明…"></textarea>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn btn--primary btn--sm" id="replyBtn">${icon('send', 13)}发送</button>
              <span class="hint" style="align-self:center;color:var(--label-caption);font-size:11.5px">发送后承办人员会收到提醒</span>
            </div>
          </div>
        </div>` : ''}

        ${t.status === 'done' && !t.rating && data.can.rate ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('star', 14)}服务评价</div>
          <div class="info-card__body">
            <div class="stars stars--input" id="rateStars" style="font-size:24px;margin-bottom:10px"></div>
            <textarea class="textarea" id="rateText" placeholder="说说这次办理体验（可选）"></textarea>
            <button class="btn btn--primary btn--sm" style="margin-top:10px" id="rateBtn">提交评价</button>
          </div>
        </div>` : ''}

        ${t.rating ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('star', 14)}服务评价</div>
          <div class="info-card__body">
            <div class="stars" style="font-size:18px;margin-bottom:8px">${[1, 2, 3, 4, 5].map((i) =>
              `<span class="star ${i <= t.rating ? 'on' : ''}">${icon('star', 16)}</span>`).join('')}</div>
            ${t.rating_text ? `<p>${esc(t.rating_text)}</p>` : ''}
          </div>
        </div>` : ''}
      </div>

      <div>
        <div class="info-card">
          <div class="info-card__head">${icon('info', 14)}工单信息</div>
          <div class="info-card__body">
            <dl class="meta-list">
              <div class="meta-list__row"><dt>工单编号</dt><dd class="mono" style="font-family:var(--font-mono);font-size:11.5px">${esc(t.ticket_no)}</dd></div>
              <div class="meta-list__row"><dt>提交人</dt><dd>${esc(t.requester_name)}</dd></div>
              ${t.requester_college ? `<div class="meta-list__row"><dt>所属学院</dt><dd>${esc(t.requester_college)}</dd></div>` : ''}
              <div class="meta-list__row"><dt>承办部门</dt><dd>${esc(t.service_department || '待分派')}</dd></div>
              <div class="meta-list__row"><dt>承办人</dt><dd>${esc(t.assignee_name || '待指派')}</dd></div>
              <div class="meta-list__row"><dt>提交时间</dt><dd>${esc(fmtDate(t.created_at, true))}</dd></div>
              ${t.finished_at ? `<div class="meta-list__row"><dt>办结时间</dt><dd>${esc(fmtDate(t.finished_at, true))}</dd></div>` : ''}
              <div class="meta-list__row"><dt>来源</dt><dd>${t.source === 'agent' ? '智能体代为提交' : '网页端'}</dd></div>
            </dl>
            ${t.service_phone ? `<div class="divider"></div>
              <div style="font-size:12px;color:var(--label-tertiary);margin-bottom:6px">承办部门联系方式</div>
              <a class="btn btn--sm btn--block" href="tel:${esc(t.service_phone)}">${icon('phone', 13)}${esc(t.service_phone)}</a>` : ''}
          </div>
        </div>

        ${t.service_name ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('book', 14)}相关服务</div>
          <div class="info-card__body">
            <p style="font-size:12.5px;color:var(--label-secondary);margin-bottom:10px">${esc(t.service_name)}</p>
            <a class="btn btn--sm btn--block" href="#/hall/${esc(t.service_code)}">${icon('external', 13)}查看办事指南</a>
          </div>
        </div>` : ''}
      </div>
    </div>
  </div>`;

  /* ---- 操作栏 ---- */
  const bar = view.querySelector('#actionBar');
  const mkBtn = (label, cls, onClick, ic) => {
    const b = h('button', { class: `btn ${cls}`, html: `${ic ? icon(ic, 14) : ''}<span>${label}</span>` });
    b.addEventListener('click', onClick);
    return b;
  };

  if (data.can.dispatch) {
    bar.append(mkBtn('指派承办人', 'btn--sm', () => openAssign(t, data.assignees), 'users'));
    if (t.status === 'submitted') {
      bar.append(mkBtn('受理', 'btn--sm btn--primary', () => doAction('accept', '已受理该工单'), 'check'));
    }
    if (['accepted', 'need_info'].includes(t.status)) {
      bar.append(mkBtn('开始办理', 'btn--sm btn--primary', () => doAction('process', '开始办理'), 'layers'));
    }
    if (['accepted', 'processing'].includes(t.status)) {
      bar.append(mkBtn('要求补充', 'btn--sm', () => openNote('need_info', '请说明需要补充什么材料'), 'info'));
    }
    if (data.can.finish) {
      bar.append(mkBtn('办结', 'btn--sm btn--primary', () => openNote('finish', '填写办理结果，学生将收到通知'), 'check'));
    }
  }
  if (data.can.cancel) {
    bar.append(mkBtn('取消工单', 'btn--sm btn--danger', async () => {
      if (!(await confirmDialog({ title: '取消工单', message: '取消后无法恢复，确定要继续吗？', okText: '取消工单', danger: true }))) return;
      try { await post(`/tickets/${t.id}/action`, { action: 'cancel', note: '提交人主动取消' }); toast('工单已取消', 'success'); location.reload(); } catch (e) { toast(e.message, 'error'); }
    }, 'x'));
  }
  if (data.events.length && t.status !== 'closed' && t.status !== 'canceled') {
    bar.append(mkBtn('催办', 'btn--sm btn--ghost', async () => {
      try { await post(`/tickets/${t.id}/urge`, {}); toast('已催办，部门负责人将收到提醒', 'success'); location.reload(); } catch (e) { toast(e.message, 'error'); }
    }, 'bell'));
  }

  /* ---- 操作实现 ---- */
  async function doAction(action, note) {
    try {
      await post(`/tickets/${t.id}/action`, { action, note });
      toast('操作成功', 'success');
      window.location.reload();
    } catch (e) { toast(e.message, 'error'); }
  }

  function openNote(action, placeholder) {
    const body = h('div');
    body.innerHTML = `<div class="field"><label>${action === 'finish' ? '办理结果' : '补充说明'}</label>
      <textarea class="textarea" name="note" placeholder="${esc(placeholder)}"></textarea></div>`;
    openModal({
      title: action === 'finish' ? '办结工单' : '要求补充材料',
      subtitle: ticketTitle(t),
      body,
      footer: [
        h('button', { class: 'btn', text: '取消', onclick: closeModal }),
        h('button', {
          class: 'btn btn--primary', text: '确认',
          onclick: async () => {
            const note = body.querySelector('[name=note]').value.trim();
            if (!note) return toast('请填写内容', 'error');
            await doAction(action, note);
          },
        }),
      ],
    });
  }

  function openAssign(ticket, assignees) {
    const body = h('div');
    body.innerHTML = `<div class="field"><label>选择承办人</label>
      <select class="select" name="assignee">
        <option value="">请选择</option>
        ${(assignees || []).map((a) => `<option value="${a.id}">${esc(a.name)}${a.department ? ` · ${esc(a.department)}` : ''}</option>`).join('')}
      </select></div>`;
    openModal({
      title: '指派承办人',
      body,
      footer: [
        h('button', { class: 'btn', text: '取消', onclick: closeModal }),
        h('button', {
          class: 'btn btn--primary', text: '确认指派',
          onclick: async () => {
            const v = body.querySelector('[name=assignee]').value;
            if (!v) return toast('请选择承办人', 'error');
            try {
              await post(`/tickets/${ticket.id}/action`, { action: 'accept', assigneeId: Number(v), note: '已指派承办人' });
              toast('指派成功', 'success'); window.location.reload();
            } catch (e) { toast(e.message, 'error'); }
          },
        }),
      ],
    });
  }

  /* ---- 追加说明 ---- */
  const replyBtn = view.querySelector('#replyBtn');
  if (replyBtn) {
    replyBtn.addEventListener('click', async () => {
      const box = view.querySelector('#replyBox');
      const note = box.value.trim();
      if (note.length < 2) return toast('请输入内容', 'error');
      replyBtn.disabled = true;
      try {
        await post(`/tickets/${t.id}/comment`, { note });
        toast('已发送', 'success');
        window.location.reload();
      } catch (e) { toast(e.message, 'error'); replyBtn.disabled = false; }
    });
  }

  /* ---- 评价 ---- */
  const starsEl = view.querySelector('#rateStars');
  if (starsEl) {
    let value = 0;
    const render = () => {
      starsEl.innerHTML = [1, 2, 3, 4, 5].map((i) =>
        `<span class="star ${i <= value ? 'on' : ''}" data-v="${i}">${icon('star', 22)}</span>`).join('');
      starsEl.querySelectorAll('[data-v]').forEach((el) => {
        el.addEventListener('click', () => { value = Number(el.dataset.v); render(); });
      });
    };
    render();
    view.querySelector('#rateBtn').addEventListener('click', async () => {
      if (!value) return toast('请选择评分', 'error');
      try {
        await post(`/tickets/${t.id}/rate`, { rating: value, text: view.querySelector('#rateText').value.trim() });
        toast('感谢评价，积分 +3', 'success');
        window.location.reload();
      } catch (e) { toast(e.message, 'error'); }
    });
  }

  return null;
}

/* ---- 表单字段中文名映射（简化展示） ---- */
const FIELD_LABELS = {
  dorm: '寝室号', type: '类型', detail: '描述', time: '上门时段',
  copies: '份数', lang: '语种', purpose: '用途', delivery: '领取方式', address: '邮寄地址',
  startAt: '开始时间', endAt: '结束时间', reason: '事由', parentPhone: '家长电话',
  courseCode: '课程代码', action: '操作', gpa: '绩点', rank: '排名', story: '个人事迹',
  code: '回执校验码', amount: '金额', bank: '银行', post: '岗位', freeTime: '可工作时间',
  from: '当前寝室', to: '目标寝室', cardNo: '卡号', area: '区域', date: '日期', slot: '时段',
  no: '运单号', upload: '大件上门', resource: '申请资源', target: '目标', advisor: '指导教师',
  plan: '使用计划', resumeText: '简历要点', skills: '技能标签', city: '城市',
  project: '项目名称', teamSize: '团队人数', room: '房间号', hazard: '隐患类型',
  kind: '登记类型', item: '物品描述', place: '地点', type2: '类型',
};

function labelOf(key, serviceCode) {
  return FIELD_LABELS[key] || key;
}
