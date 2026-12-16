import { art } from '../art.js';
import {
  esc, h, icon, get, post, patch, api, del, navigate, fmtDate, fromNow, num,
  toast, openModal, closeModal, loadingRow, confirmDialog, hueStyle,
} from '../core.js';
import { state, isStaff } from '../store.js';

const TABS = [
  { k: 'overview', label: '数据总览', icon: 'trend' },
  { k: 'tickets', label: '工单管理', icon: 'inbox' },
  { k: 'services', label: '服务维护', icon: 'grid' },
  { k: 'kb', label: '知识库', icon: 'book' },
  { k: 'users', label: '用户', icon: 'users' },
  { k: 'contest', label: '大赛评审', icon: 'trophy' },
  { k: 'audit', label: '审计与反馈', icon: 'shieldCheck' },
];

const STATUS_LABEL = {
  submitted: '待受理', accepted: '已受理', processing: '办理中',
  need_info: '待补充', done: '已办结', closed: '已关闭', canceled: '已取消',
};
const STATUS_CLS = {
  submitted: 'chip--warn', accepted: 'chip--info', processing: 'chip--info',
  need_info: 'chip--warn', done: 'chip--success', closed: 'chip--neutral', canceled: 'chip--neutral',
};

export async function adminView({ query }) {
  if (!isStaff()) {
    const view = document.querySelector('#view');
    view.innerHTML = `<div class="page"><div class="empty">${icon('shield', 34)}<b>没有访问权限</b>
      <span>运营后台仅对教职工与管理员开放。如需访问请联系信息处。</span>
      <a class="btn btn--sm" href="#/dashboard">返回工作台</a></div></div>`;
    return null;
  }

  const view = document.querySelector('#view');
  let tab = query.tab || 'overview';

  view.innerHTML = `<div class="page operations">
    <div class="page-head">
      ${art('admin')}
      <div class="page-head__row">
        <div>
          <h1>运营后台</h1>
          <p>跟进工单处理情况，维护服务目录和知识库。</p>
        </div>
        <span class="chip chip--outline">${icon('shieldCheck', 11)}${esc(state.user.role === 'admin' ? '管理员' : '教职工')}权限</span>
      </div>
    </div>
    <div class="operations-body"><div class="tab-bar" id="tabBar"></div>
    <div id="tabBody">${loadingRow()}</div></div>
  </div>`;

  const bar = view.querySelector('#tabBar');
  const body = view.querySelector('#tabBody');

  const renderTabs = () => {
    bar.innerHTML = TABS.map((t) => `<button class="tab ${tab === t.k ? 'is-active' : ''}" data-tab="${t.k}">
      ${icon(t.icon, 13)}<span style="margin-left:5px">${t.label}</span></button>`).join('');
    bar.querySelectorAll('[data-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        tab = el.dataset.tab;
        renderTabs();
        load();
      });
    });
  };

  const load = async () => {
    body.innerHTML = loadingRow();
    try {
      if (tab === 'overview') await renderOverview(body);
      else if (tab === 'tickets') await renderTickets(body);
      else if (tab === 'services') await renderServices(body);
      else if (tab === 'kb') await renderKB(body);
      else if (tab === 'users') await renderUsers(body);
      else if (tab === 'contest') await renderContest(body);
      else if (tab === 'audit') await renderAudit(body);
    } catch (e) {
      body.innerHTML = `<div class="empty">${icon('alert', 30)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  };

  renderTabs();
  await load();
  return null;
}

/* ============================================================
   数据总览
   ============================================================ */
async function renderOverview(root) {
  const d = await get('/admin/overview');
  const c = d.cards;
  // Grouping by day excludes zero counts. Keep the timeline evenly spaced.
  const dates = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
  const trend = Array.from({length:14}, (_,i) => {
    const day = dates.format(Date.now() - (13-i)*86400000).slice(5);
    return {day, c:Number(d.trend.find(row => row.day === day)?.c || 0)};
  });
  const maxTrend = Math.max(1, ...d.trend.map((t) => Number(t.c)));
  const maxSvc = Math.max(1, ...d.byService.map((s) => Number(s.cnt)));
  const maxCat = Math.max(1, ...d.byCategory.map((s) => Number(s.cnt)));
  const maxAgent = Math.max(1, ...d.agentUsage.map((s) => Number(s.calls)));

  root.innerHTML = `
    <div class="stat-grid">
      ${[
        { l: '工单总量', v: num(c.tickets_total), f: `待处理 ${c.tickets_open} · 已办结 ${c.tickets_done}`, ic: 'inbox' },
        { l: '平均办结时长', v: c.avg_hours ? `${c.avg_hours}h` : '—', f: '从提交到办结', ic: 'clock' },
        { l: '服务满意度', v: c.avg_rating ? `${c.avg_rating} / 5` : '—', f: `${c.students} 名学生在册`, ic: 'star' },
        { l: '智能体对话', v: num(c.questions), f: `${c.sessions} 个会话`, ic: 'chat' },
        { l: '知识库文章', v: num(c.articles), f: '办事指南与政策解读', ic: 'book' },
        { l: '参赛队伍', v: num(c.teams), f: 'TeleAgent 大赛', ic: 'trophy' },
      ].map((s) => `
        <div class="stat-card">
          <div class="stat-card__label">${icon(s.ic, 13)}${s.l}</div>
          <div class="stat-card__value">${esc(String(s.v))}</div>
          <div class="stat-card__foot">${esc(s.f)}</div>
        </div>`).join('')}
    </div>

    <div class="split" style="margin-top:20px">
      <div>
        <div class="section-head" style="margin-top:0"><h2>近 14 天工单量</h2></div>
        <div class="card card--pad">
          ${d.trend.length ? `<div class="trend-chart">
            ${trend.map((t) => `<div class="trend-bar" title="${t.day} · ${t.c} 张工单">
              <i style="height:${(t.c / maxTrend) * 78}%;min-height:0"></i>
              <span>${esc(t.day)}</span>
            </div>`).join('')}
          </div>` : '<div class="empty"><span>暂无数据</span></div>'}
        </div>

        <div class="section-head"><h2>按服务分类</h2></div>
        <div class="card card--pad">
          <div class="bar-chart">
            ${d.byCategory.map((s) => `
              <div class="bar-row">
                <span class="bar-row__label">${esc(s.name)}</span>
                <span class="bar-row__track"><i class="bar-row__fill" style="width:${(Number(s.cnt) / maxCat) * 100}%"></i></span>
                <span class="bar-row__val">${s.cnt}</span>
              </div>`).join('')}
          </div>
        </div>

        <div class="section-head"><h2>高频服务</h2></div>
        <div class="card card--pad">
          <div class="bar-chart">
            ${d.byService.length ? d.byService.map((s) => `
              <div class="bar-row" style="grid-template-columns:130px minmax(0,1fr) 34px">
                <span class="bar-row__label">${esc(s.name)}</span>
                <span class="bar-row__track"><i class="bar-row__fill" style="width:${(Number(s.cnt) / maxSvc) * 100}%"></i></span>
                <span class="bar-row__val">${s.cnt}</span>
              </div>`).join('') : '<div class="empty"><span>暂无工单</span></div>'}
          </div>
        </div>
      </div>

      <div>
        <div class="section-head" style="margin-top:0"><h2>工单状态分布</h2></div>
        <div class="card card--pad">
          <div class="bar-chart">
            ${d.byStatus.map((s) => {
              const total = d.byStatus.reduce((a, b) => a + Number(b.c), 0) || 1;
              return `<div class="bar-row" style="grid-template-columns:74px minmax(0,1fr) 40px">
                <span class="bar-row__label">${esc(STATUS_LABEL[s.status] || s.status)}</span>
                <span class="bar-row__track"><i class="bar-row__fill" style="width:${(Number(s.c) / total) * 100}%"></i></span>
                <span class="bar-row__val">${s.c}</span>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="section-head"><h2>智能体调用量</h2></div>
        <div class="card card--pad">
          <div class="bar-chart">
            ${d.agentUsage.map((s) => `
              <div class="bar-row" style="grid-template-columns:64px minmax(0,1fr) 48px">
                <span class="bar-row__label">${esc(s.name)}</span>
                <span class="bar-row__track"><i class="bar-row__fill" style="width:${(Number(s.calls) / maxAgent) * 100}%"></i></span>
                <span class="bar-row__val">${num(s.calls)}</span>
              </div>`).join('')}
          </div>
        </div>

        <div class="section-head"><h2>承办人工作量</h2></div>
        <div class="card">
          <div class="rows">
            ${d.workload.map((w) => `
              <div class="row-item">
                <div class="row-item__main">
                  <b>${esc(w.name)}</b><span>${esc(w.department || '—')}</span>
                </div>
                <span class="chip ${Number(w.open) > 0 ? 'chip--warn' : 'chip--neutral'}">在办 ${w.open || 0}</span>
                <span class="chip chip--outline">办结 ${w.done || 0}</span>
              </div>`).join('') || '<div class="empty"><span>暂无数据</span></div>'}
          </div>
        </div>
      </div>
    </div>`;
}

/* ============================================================
   工单管理
   ============================================================ */
async function renderTickets(root) {
  root.innerHTML = `
    <div class="toolbar">
      <input class="input" id="atKw" placeholder="搜索编号 / 标题 / 申请人" />
      <select class="select" id="atStatus">
        <option value="">全部状态</option>
        ${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
      <span class="chip chip--outline" id="atCount"></span>
    </div>
    <div class="card" style="overflow:auto" id="atWrap">${loadingRow()}</div>`;

  const load = async () => {
    const kw = root.querySelector('#atKw').value.trim();
    const st = root.querySelector('#atStatus').value;
    const qs = new URLSearchParams({ size: '60' });
    if (kw) qs.set('keyword', kw);
    if (st) qs.set('status', st);
    root.querySelector('#atWrap').innerHTML = loadingRow();
    const d = await get(`/admin/tickets?${qs.toString()}`);
    root.querySelector('#atCount').textContent = `共 ${d.total} 张`;
    if (!d.tickets.length) {
      root.querySelector('#atWrap').innerHTML = `<div class="empty"><b>没有工单</b></div>`;
      return;
    }
    root.querySelector('#atWrap').innerHTML = `
      <table class="data-table">
        <thead><tr>
          <th>编号</th><th>标题</th><th>服务</th><th>申请人</th>
          <th>承办人</th><th>状态</th><th>提交</th><th style="width:60px"></th>
        </tr></thead>
        <tbody>
          ${d.tickets.map((t) => `
            <tr>
              <td class="mono">${esc(t.ticket_no)}</td>
              <td style="max-width:280px">
                <div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}</div>
                ${t.priority !== 'normal' ? `<span class="chip ${t.priority === 'urgent' ? 'chip--danger' : 'chip--warn'}" style="height:18px;font-size:10px;margin-top:3px">${t.priority === 'urgent' ? '紧急' : '较急'}</span>` : ''}
              </td>
              <td style="color:var(--label-secondary)">${esc(t.service_name || '—')}</td>
              <td>${esc(t.requester_name)}<div style="font-size:10.5px;color:var(--label-caption)">${esc(t.requester_account)}</div></td>
              <td>${esc(t.assignee_name || '—')}</td>
              <td><span class="chip ${STATUS_CLS[t.status] || ''}">${esc(STATUS_LABEL[t.status] || t.status)}</span></td>
              <td style="color:var(--label-tertiary);font-size:11.5px">${esc(fromNow(t.created_at))}</td>
              <td><a class="btn btn--sm btn--ghost" href="#/tickets/${t.id}">处理</a></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
  };

  root.querySelector('#atStatus').addEventListener('change', load);
  let t;
  root.querySelector('#atKw').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 320); });
  await load();
}

/* ============================================================
   服务维护
 ============================================================ */
async function renderServices(root) {
  const d = await get('/admin/services');
  root.innerHTML = `
    <div class="toolbar">
      <span class="chip chip--outline">共 ${d.services.length} 项服务</span>
      <button class="btn btn--sm" id="svcRefresh">${icon('refresh', 13)}刷新</button>
    </div>
    <div class="card" style="overflow:auto">
      <table class="data-table">
        <thead><tr>
          <th>服务名称</th><th>分类</th><th>承办部门</th><th>时限</th>
          <th>热度</th><th>线上</th><th>上线</th><th style="width:70px"></th>
        </tr></thead>
        <tbody>
          ${d.services.map((s) => `
            <tr data-sid="${s.id}">
              <td><div style="font-weight:500">${esc(s.name)}</div>
                <div style="font-size:11px;color:var(--label-caption);max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.summary)}</div></td>
              <td><span class="chip chip--outline">${esc(s.category_name)}</span></td>
              <td style="color:var(--label-secondary)">${esc(s.department)}</td>
              <td>${esc(s.duration)}</td>
              <td style="font-variant-numeric:tabular-nums">${s.hot}</td>
              <td><label class="switch"><input type="checkbox" data-tgl="online" ${s.online ? 'checked' : ''}><span class="switch__track"></span></label></td>
              <td><label class="switch"><input type="checkbox" data-tgl="status" ${s.status ? 'checked' : ''}><span class="switch__track"></span></label></td>
              <td><button class="btn btn--sm btn--ghost" data-edit="${s.id}">${icon('edit', 13)}</button></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  root.querySelectorAll('[data-tgl]').forEach((el) => {
    el.addEventListener('change', async () => {
      const tr = el.closest('tr');
      const id = tr.dataset.sid;
      const key = el.dataset.tgl;
      try {
        await patch(`/admin/services/${id}`, { [key]: el.checked ? 1 : 0 });
        toast('已更新', 'success');
      } catch (e) { toast(e.message, 'error'); el.checked = !el.checked; }
    });
  });

  root.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = d.services.find((x) => x.id === Number(btn.dataset.edit));
      const body = h('div');
      body.innerHTML = `
        <div class="field"><label>服务名称</label><input class="input" name="name" value="${esc(s.name)}"></div>
        <div class="field"><label>简介</label><textarea class="textarea" name="summary" style="min-height:64px">${esc(s.summary)}</textarea></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
          <div class="field"><label>承办部门</label><input class="input" name="department" value="${esc(s.department)}"></div>
          <div class="field"><label>办理时限</label><input class="input" name="duration" value="${esc(s.duration)}"></div>
          <div class="field"><label>办理地点</label><input class="input" name="location" value="${esc(s.location || '')}"></div>
          <div class="field"><label>咨询电话</label><input class="input" name="phone" value="${esc(s.phone || '')}"></div>
          <div class="field"><label>热度权重</label><input class="input" type="number" name="hot" value="${s.hot}"></div>
        </div>`;
      openModal({
        title: `编辑服务 · ${s.name}`,
        body,
        footer: [
          h('button', { class: 'btn', text: '取消', onclick: closeModal }),
          h('button', {
            class: 'btn btn--primary', text: '保存',
            onclick: async () => {
              const data = {};
              body.querySelectorAll('[name]').forEach((i) => { data[i.name] = i.value; });
              try {
                await patch(`/admin/services/${s.id}`, data);
                closeModal(); toast('已保存', 'success');
                renderServices(root);
              } catch (e) { toast(e.message, 'error'); }
            },
          }),
        ],
      });
    });
  });

  root.querySelector('#svcRefresh').addEventListener('click', () => renderServices(root));
}

/* ============================================================
   知识库
 ============================================================ */
async function renderKB(root) {
  const d = await get('/admin/kb');
  root.innerHTML = `
    <div class="toolbar">
      <span class="chip chip--outline">共 ${d.articles.length} 篇</span>
      <button class="btn btn--sm btn--primary" id="kbAdd">${icon('plus', 13)}新建文章</button>
    </div>
    <div class="card" style="overflow:auto">
      <table class="data-table">
        <thead><tr><th>标题</th><th>分类</th><th>作者</th><th>阅读</th><th>有用</th><th>更新</th><th>状态</th><th style="width:80px"></th></tr></thead>
        <tbody>
          ${d.articles.map((a) => `
            <tr>
              <td style="max-width:340px"><div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.title)}</div></td>
              <td><span class="chip chip--outline">${esc(a.category)}</span></td>
              <td style="color:var(--label-secondary)">${esc(a.author)}</td>
              <td style="font-variant-numeric:tabular-nums">${num(a.views)}</td>
              <td style="font-variant-numeric:tabular-nums">${a.helpful}</td>
              <td style="font-size:11.5px;color:var(--label-tertiary)">${esc(fmtDate(a.updated_at))}</td>
              <td><span class="chip ${a.status ? 'chip--success' : 'chip--neutral'}">${a.status ? '已发布' : '已下线'}</span></td>
              <td style="display:flex;gap:4px">
                <a class="btn btn--sm btn--ghost" href="#/kb/${a.id}">${icon('eye', 13)}</a>
                ${a.status ? `<button class="btn btn--sm btn--ghost" data-del="${a.id}">${icon('trash', 13)}</button>` : ''}
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  root.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: '下线文章', message: '下线后前台不再展示，确定继续？', okText: '下线', danger: true }))) return;
      try { await del(`/admin/kb/${btn.dataset.del}`); toast('已下线', 'success'); renderKB(root); } catch (e) { toast(e.message, 'error'); }
    });
  });

  root.querySelector('#kbAdd').addEventListener('click', () => {
    const body = h('div');
    body.innerHTML = `
      <div class="field"><label>标题 <span class="req">*</span></label><input class="input" name="title" placeholder="一句话概括"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div class="field"><label>分类 <span class="req">*</span></label>
          <select class="select" name="category">
            ${['学籍教务', '奖助学金', '后勤生活', '网络信息', '就业创业', '安全治理', '学业辅导', '技术实践', '智慧校园']
              .map((c) => `<option>${c}</option>`).join('')}
          </select></div>
        <div class="field"><label>标签（逗号分隔）</label><input class="input" name="tags" placeholder="如 高频,办事"></div>
      </div>
      <div class="field"><label>摘要</label><input class="input" name="summary" placeholder="80 字以内，用于列表与检索"></div>
      <div class="field"><label>正文（Markdown） <span class="req">*</span></label>
        <textarea class="textarea" name="content" style="min-height:220px;font-family:var(--font-mono);font-size:12.5px" placeholder="# 标题&#10;&#10;支持 Markdown 语法"></textarea></div>`;
    openModal({
      title: '新建知识库文章',
      wide: true,
      body,
      footer: [
        h('button', { class: 'btn', text: '取消', onclick: closeModal }),
        h('button', {
          class: 'btn btn--primary', text: '发布',
          onclick: async () => {
            const g = (n) => body.querySelector(`[name=${n}]`).value.trim();
            if (!g('title') || !g('content')) return toast('标题与正文为必填', 'error');
            try {
              await post('/admin/kb', {
                title: g('title'), category: g('category'), summary: g('summary'),
                content: g('content'), tags: g('tags') ? g('tags').split(/[,，]/).map((s) => s.trim()).filter(Boolean) : [],
              });
              closeModal(); toast('已发布', 'success'); renderKB(root);
            } catch (e) { toast(e.message, 'error'); }
          },
        }),
      ],
    });
  });
}

/* ============================================================
   用户
 ============================================================ */
async function renderUsers(root) {
  const d = await get('/admin/users');
  const roleLabel = { student: '学生', staff: '教职工', admin: '管理员' };
  root.innerHTML = `
    <div class="toolbar"><span class="chip chip--outline">共 ${d.users.length} 个账号</span></div>
    <div class="card" style="overflow:auto">
      <table class="data-table">
        <thead><tr><th>姓名</th><th>账号</th><th>身份</th><th>学院 / 部门</th><th>积分</th><th>最近登录</th><th>状态</th></tr></thead>
        <tbody>
          ${d.users.map((u) => `
            <tr>
              <td><div style="display:flex;align-items:center;gap:8px">
                <span class="avatar" style="width:24px;height:24px;font-size:10.5px">${esc((u.name || '?').slice(-2))}</span>
                <span style="font-weight:500">${esc(u.name)}</span></div></td>
              <td class="mono">${esc(u.account)}</td>
              <td><span class="chip ${u.role === 'admin' ? 'chip--accent' : u.role === 'staff' ? 'chip--info' : 'chip--neutral'}">${roleLabel[u.role]}</span></td>
              <td style="color:var(--label-secondary)">${esc(u.college || u.department || '—')}</td>
              <td style="font-variant-numeric:tabular-nums">${u.points}</td>
              <td style="font-size:11.5px;color:var(--label-tertiary)">${esc(u.last_login_at ? fromNow(u.last_login_at) : '—')}</td>
              <td><label class="switch"><input type="checkbox" data-uid="${u.id}" ${u.status ? 'checked' : ''}><span class="switch__track"></span></label></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  root.querySelectorAll('[data-uid]').forEach((el) => {
    el.addEventListener('change', async () => {
      try {
        await patch(`/admin/users/${el.dataset.uid}`, { status: el.checked ? 1 : 0 });
        toast(el.checked ? '账号已启用' : '账号已停用', 'success');
      } catch (e) { toast(e.message, 'error'); el.checked = !el.checked; }
    });
  });
}

/* ============================================================
   大赛评审
 ============================================================ */
async function renderContest(root) {
  const d = await get('/admin/contest');
  root.innerHTML = `
    <div class="toolbar">
      <span class="chip chip--outline">评分权重：创意 25% · 技术 30% · 完整度 20% · 答辩 15% · 安全 10%</span>
    </div>
    <div class="card" style="overflow:auto">
      <table class="data-table">
        <thead><tr>
          <th>队伍</th><th>赛道</th><th>作品</th>
          <th>创意</th><th>技术</th><th>完整</th><th>答辩</th><th>安全</th>
          <th>总分</th><th>排名</th><th></th>
        </tr></thead>
        <tbody id="ctBody">
          ${d.teams.map((t) => `
            <tr data-tid="${t.id}">
              <td><div style="font-weight:500">${esc(t.name)}</div>
                <div style="font-size:10.5px;color:var(--label-caption)">${esc(t.leader)} · ${esc(t.advisor || '无指导')}</div></td>
              <td><span class="chip chip--outline">${esc(t.track)}</span></td>
              <td style="max-width:220px;font-size:11.5px;color:var(--label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.project)}</td>
              ${['score_idea', 'score_tech', 'score_complete', 'score_speech', 'score_safety'].map((k) => `
                <td><input class="input" style="width:56px;padding:4px 6px;font-size:12px" data-k="${k}" value="${t[k] ?? ''}" placeholder="—"></td>`).join('')}
              <td style="font-weight:600;font-variant-numeric:tabular-nums;color:var(--accent)">${t.score_total ?? '—'}</td>
              <td>${t.rank_no ? `<span class="rank-no ${t.rank_no === 1 ? 'top1' : t.rank_no === 2 ? 'top2' : t.rank_no === 3 ? 'top3' : ''}">${t.rank_no}</span>` : '—'}</td>
              <td><button class="btn btn--sm btn--primary" data-save="${t.id}">保存</button></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  root.querySelectorAll('[data-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tr = btn.closest('tr');
      const body = {};
      tr.querySelectorAll('[data-k]').forEach((i) => {
        if (i.value !== '') body[i.dataset.k] = Number(i.value);
      });
      if (!Object.keys(body).length) return toast('请至少填写一项评分', 'error');
      btn.disabled = true; btn.textContent = '保存中';
      try {
        await patch(`/admin/contest/${tr.dataset.tid}`, body);
        toast('评分已保存，排名已更新', 'success');
        renderContest(root);
      } catch (e) { toast(e.message, 'error'); btn.disabled = false; btn.textContent = '保存'; }
    });
  });
}

/* ============================================================
   审计与反馈
 ============================================================ */
async function renderAudit(root) {
  const [audits, fbs] = await Promise.all([get('/admin/audit?size=40'), get('/admin/feedbacks')]);
  root.innerHTML = `
    <div class="split">
      <div>
        <div class="section-head" style="margin-top:0"><h2>操作审计<span class="count">最近 ${audits.logs.length} 条</span></h2></div>
        <div class="card" style="overflow:auto">
          <table class="data-table">
            <thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>详情</th></tr></thead>
            <tbody>
              ${audits.logs.map((l) => `
                <tr>
                  <td style="font-size:11px;color:var(--label-tertiary);white-space:nowrap">${esc(fmtDate(l.created_at, true))}</td>
                  <td>${esc(l.actor)}</td>
                  <td><span class="chip chip--outline" style="font-size:10px">${esc(l.action)}</span></td>
                  <td style="font-size:11px;color:var(--label-tertiary)">${esc(l.target_type || '—')}${l.target_id ? `#${esc(l.target_id)}` : ''}</td>
                  <td style="font-size:11.5px;color:var(--label-secondary);max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.detail || '')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="section-head" style="margin-top:0"><h2>用户反馈<span class="count">${fbs.feedbacks.length} 条</span></h2></div>
        <div class="card">
          <div class="rows">
            ${fbs.feedbacks.map((f) => `
              <div class="row-item" style="align-items:flex-start" data-fb="${f.id}">
                <div class="row-item__main">
                  <b style="white-space:normal;font-size:12.5px">${esc(f.content)}</b>
                  <span>${esc(f.user_name || '匿名')} · ${esc(fromNow(f.created_at))}${f.contact ? ` · ${esc(f.contact)}` : ''}</span>
                </div>
                <span class="chip ${f.handled ? 'chip--success' : 'chip--warn'}">${f.handled ? '已处理' : '待处理'}</span>
              </div>`).join('') || '<div class="empty"><span>暂无反馈</span></div>'}
          </div>
        </div>
      </div>
    </div>`;

  root.querySelectorAll('[data-fb]').forEach((el) => {
    el.addEventListener('click', async () => {
      try {
        await patch(`/admin/feedbacks/${el.dataset.fb}`, { handled: 1 });
        toast('已标记为已处理', 'success');
        renderAudit(root);
      } catch (e) { toast(e.message, 'error'); }
    });
  });
}
