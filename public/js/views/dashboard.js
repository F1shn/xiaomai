import { art, ticketArt } from '../art.js';
import { esc, h, icon, get, navigate, fmtDate, fromNow, num } from '../core.js';
import { state } from '../store.js';

const STATUS_CLASS = {
  submitted: 'chip--warn', accepted: 'chip--info', processing: 'chip--info',
  need_info: 'chip--warn', done: 'chip--success', closed: 'chip--neutral', canceled: 'chip--neutral',
};

const shortcuts = [
  ['grade-report','成绩单打印'], ['dorm-repair','宿舍报修'], ['scholarship-apply','奖学金申请'], ['campus-net','校园网报修'],
  ['leave-apply','请假销假'], ['resume-clinic','简历门诊'], ['anti-fraud','反诈上报'], ['library-seat','图书馆预约'],
];
function heroHtml(user, stats) {
  const hour = new Date().getHours();
  const greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const date = new Intl.DateTimeFormat('zh-CN', {month:'long',day:'numeric',weekday:'long'}).format(new Date());
  return `<section class="horizon">
    <div class="date-line">${icon('calendar',16)} ${date}<i></i>郑州升达经贸管理学院</div>
    <h1>${greet}，<span>${esc(user.name || '同学')}</span>！</h1>
    <a class="pending" href="#/tickets" id="pendingCopy">${pendingHtml(stats?.pending)}</a>
    <form id="findService" class="ask-field">${icon('search',22)}<input type="search" maxlength="100" placeholder="今天想办什么事？" aria-label="查找校园服务"><button class="btn btn--primary">找服务 ${icon('arrowRight',17)}</button></form>
    <a class="location-stamp" href="#/campus">${icon('mapPin',17)} 龙湖校区 ${icon('chevronRight',14)}</a>
  </section>`;
}

function pendingHtml(n) {
  return n ? `你有 <strong>${Number(n)}</strong> 项工单正在办理中 ${icon('chevronRight',15)}` : '暂无待办工单，查看办理记录 ' + icon('chevronRight',15);
}

function statsHtml(platform) {
  const items = [
    { v: platform?.services ?? '—', l: '在线服务事项' },
    { v: platform?.finished ?? '—', l: '已办结工单' },
    { v: platform?.articles ?? '—', l: '知识库文章' },
    { v: platform?.agents ?? '—', l: '校园智能体' },
  ];
  return items.map((i) => `<div class="hero__stat"><b>${esc(String(i.v))}</b><span>${i.l}</span></div>`).join('');
}

export async function dashboardView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page dashboard">
    ${heroHtml(state.user || {}, state.stats)}
    <div class="home-grid">
      <section class="paper shortcuts"><div class="section-head"><h2>常用服务</h2><a class="link" href="#/hall">全部服务 ${icon('chevronRight',14)}</a></div>
        <div id="quickGrid">${shortcuts.map(([code,label])=>`<a href="#/hall/${code}" class="quick">${art(code)}<b>${label}</b></a>`).join('')}</div>
      </section>
      <div class="destinations">
        <a class="destination explore" href="#/campus"><div><h2>校园地图</h2><p>查地点 · 规划步行路线</p><b>去探索 ${icon('arrowRight',16)}</b></div>${art('campus')}</a>
        <a class="destination meet" href="#/agents"><div><h2>智能问答</h2><p>认识你的校园 AI 助手</p><b>找助手 ${icon('arrowRight',16)}</b></div>${art('orbit')}</a>
      </div>
      <section class="paper bulletins"><div class="section-head"><h2>校园公告</h2><a class="link" href="#/kb">知识库 ${icon('chevronRight',14)}</a></div>
        <div id="annList"><div class="skeleton" style="height:160px"></div></div></section>
      <section class="paper progress-box"><div class="section-head"><h2>办理进度</h2><a class="link" href="#/tickets">我的工单 ${icon('chevronRight',14)}</a></div>
        <div id="recentTickets"><div class="skeleton" style="height:130px"></div></div></section>
      <section class="paper popular"><div class="section-head"><h2>热门服务</h2><a class="link" href="#/hall">办事大厅 ${icon('chevronRight',14)}</a></div><div id="hotServices"></div></section>
      <section class="paper prompts"><div class="section-head"><h2>问问校园星</h2><span id="heroEngine"></span></div><div id="recommend"></div></section>
    </div>
    <footer id="heroStats"></footer>
  </div>`;
  const dashboard = view.querySelector('.dashboard');
  dashboard.querySelector('#findService').onsubmit = e => {
    e.preventDefault();
    navigate('/hall?keyword=' + encodeURIComponent(e.currentTarget.querySelector('input').value.trim()));
  };
  let data;
  try {
    data = await get('/portal/dashboard');
  } catch (e) {
    if (!dashboard.isConnected) return;
    dashboard.querySelector('#annList').textContent = '暂无公告数据';
    dashboard.querySelector('#recentTickets').innerHTML = `<div class="empty">${icon('alert', 28)}<b>数据加载失败</b><span>${esc(e.message)}</span></div>`;
    return;
  }

  if (!dashboard.isConnected) return;
  dashboard.querySelector('#pendingCopy').innerHTML = pendingHtml(data.pending);
  dashboard.querySelector('#heroStats').innerHTML = statsHtml(data.platform);

  // AI 引擎状态
  get('/chat/status').then((r) => {
    const el = document.querySelector('#heroEngine');
    if (!el) return;
    el.className = `hero__engine is-${r.ready ? 'on' : 'off'}`;
    el.innerHTML = `${icon('spark', 10)}${r.ready ? 'AI 在线' : '本地检索'}`;
  }).catch(() => {});

  // 最近工单
  const rt = document.querySelector('#recentTickets');
  if (!data.myTickets.length) {
    rt.innerHTML = `<div class="empty">${icon('inbox', 30)}<b>还没有工单</b><span>从办事大厅选一项服务，提交后可以在这里追踪进度。</span>
      <a class="btn btn--sm btn--primary" href="#/hall">去办事大厅</a></div>`;
  } else {
    rt.innerHTML = `<div class="rows">${data.myTickets.map((t) => `
      <a class="row-item" href="#/tickets/${t.id}">
        ${ticketArt(t)}
        <div class="row-item__main">
          <b>${esc(t.title)}</b>
          <span>${esc(t.service_name || '通用咨询')}　·　${esc(fromNow(t.created_at))}</span>
        </div>
        <span class="chip ${STATUS_CLASS[t.status] || 'chip--neutral'}">${esc(t.status_label)}</span>
      </a>`).join('')}</div>`;
  }

  // 热门服务
  dashboard.querySelector('#hotServices').innerHTML = data.hotServices.slice(0,4).map((s,i)=>`
    <a href="#/hall/${esc(s.code)}" class="hot-service"><em>0${i+1}</em>${art(s.code,s.category_code)}
      <div><b>${esc(s.name)}</b><span>${esc(s.duration)}　·　${num(s.hot)} 人办理</span></div>${icon('chevronRight',15)}</a>`).join('');

  // 公告
  const ann = document.querySelector('#annList');
  if (!data.announcements.length) {
    ann.innerHTML = `<div class="empty">${icon('bell', 28)}<b>暂无公告</b></div>`;
  } else {
    ann.innerHTML = data.announcements.map((a) => `
      <button class="ann" data-id="${a.id}" title="${esc(a.summary)}">
        <span class="notice-type ${a.pinned ? 'pinned' : ''}">${a.pinned ? '置顶' : esc(a.category)}</span>
        <b>${esc(a.title)}</b><time>${esc(String(a.published_at).slice(5,10))}</time>
      </button>`).join('');
    ann.querySelectorAll('[data-id]').forEach((el) => {
      el.addEventListener('click', () => openAnnouncement(Number(el.dataset.id)));
    });
  }

  // 推荐问题
  const rec = document.querySelector('#recommend');
  rec.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px">
      ${data.recommend.map((r) => `
        <button class="suggest" style="text-align:left;white-space:normal;padding:9px 12px" data-q="${esc(r.question)}">
          ${icon('chat', 12)} ${esc(r.question)}
        </button>`).join('')}
    </div>
    <div class="divider"></div>
    <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--label-tertiary)">
      ${icon('spark', 14)} <span>答案由知识库检索生成，附引用来源</span>
    </div>`;
  rec.querySelectorAll('[data-q]').forEach((el) => {
    el.addEventListener('click', () => navigate(`/agents/campus-star?q=${encodeURIComponent(el.dataset.q)}`));
  });

  return null;
}

async function openAnnouncement(id) {
  const { openModal } = await import('../core.js');
  const { markdown } = await import('../core.js');
  const { announcement } = await get(`/portal/announcements/${id}`);
  const body = h('div');
  body.innerHTML = `<div class="article-body">${markdown(announcement.content)}</div>`;
  openModal({
    title: announcement.title,
    subtitle: `${announcement.source}　·　${fmtDate(announcement.published_at)}　·　阅读 ${announcement.views}`,
    body,
    wide: true,
    footer: h('button', { class: 'btn', text: '关闭', onclick: () => import('../core.js').then((m) => m.closeModal()) }),
  });
}
