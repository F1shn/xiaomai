import { art, ticketTitle, ticketArt } from '../art.js';
import { esc, h, icon, get, fromNow, num, openModal, closeModal, toast } from '../core.js';
import { state, isStaff } from '../store.js';
import { bindServiceSearch } from '../service-search.js';
import { renderAnnouncements, showAllAnnouncements } from '../announcements.js';

const statusClass = {
  submitted: 'warn',
  accepted: 'info',
  processing: 'info',
  need_info: 'warn',
  done: 'success',
};
const defaultCodes = [
  'grade-report',
  'dorm-repair',
  'scholarship-apply',
  'campus-net',
  'leave-apply',
  'resume-clinic',
  'anti-fraud',
  'library-seat',
];
const labels = {
  'grade-report': '成绩单打印',
  'dorm-repair': '宿舍报修',
  'scholarship-apply': '奖学金申请',
  'campus-net': '校园网络',
  'leave-apply': '请假销假',
  'resume-clinic': '简历门诊',
  'anti-fraud': '反诈上报',
  'library-seat': '图书馆预约',
  'card-recharge': '校园一卡通',
  'loan-confirm': '贷款回执',
  'work-study': '勤工助学',
  'course-change': '选课退课',
  'cert-reissue': '证件补办',
  'dorm-change': '宿舍调换',
  'email-account': '校园邮箱',
  'express-pickup': '快递查询',
  'intern-recommend': '实习推荐',
  'lab-safety': '实验室安全',
  'lost-found': '失物招领',
  'startup-incubator': '创业孵化',
  'system-access': '权限申请',
};

function pendingHtml(n) {
  return n
    ? `${isStaff() ? '当前共有' : '你有'} <strong>${Number(n)}</strong> 项工单尚未办结 ${icon('chevronRight', 15)}`
    : '暂无待办工单，查看办理记录 ' + icon('chevronRight', 15);
}

function heroHtml() {
  const now = new Date();
  const hour = now.getHours();
  const greet =
    hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const date = now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<section class="horizon">
    <div class="date-line">${icon('calendar', 17)} ${date}　${now.toLocaleDateString('zh-CN', { weekday: 'long' })}</div>
    <h1>${greet}，${esc(state.user?.name || '同学')}</h1>
    <a class="pending" href="#/tickets" id="pendingCopy">${pendingHtml(state.stats?.pending)}</a>
    <form id="findService" class="ask-field" role="search">
      ${icon('search', 22)}
      <input type="search" maxlength="100" placeholder="搜索服务或承办部门" aria-controls="searchHits" aria-expanded="false" autocomplete="off" aria-label="查找校园服务">
      <button class="btn btn--primary">找服务 ${icon('arrowRight', 17)}</button>
      <div id="searchHits" class="search-hits" aria-label="匹配的服务" hidden></div>
    </form>
    <a class="location-stamp" href="#/campus">${icon('mapPin', 16)} 龙湖校区 ${icon('chevronRight', 13)}</a>
  </section>`;
}

// Keep a separate set of shortcuts for each account on this device.
function shortcuts(root) {
  const storageKey = 'xm:shortcuts:' + state.user.id;
  const grid = root.querySelector('#quickGrid');
  let selected = defaultCodes;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (
      Array.isArray(saved) &&
      saved.length &&
      saved.length <= 8 &&
      saved.every((c) => Object.hasOwn(labels, c))
    )
      selected = saved;
  } catch {
    /* Storage may be unavailable in private browsing. */
  }

  function paint() {
    grid.innerHTML = selected
      .map((code) => `<a href="#/hall/${code}" class="quick">${art(code)}<b>${labels[code]}</b></a>`)
      .join('');
  }
  paint();
  root.querySelector('#editQuick').onclick = async () => {
    let services;
    try {
      ({ services } = await get('/services'));
    } catch (e) {
      toast(e.message, 'error');
      return;
    }
    if (!root.isConnected) return;
    const codes = new Set(services.map((s) => s.code));
    const chosen = new Set(selected.filter((code) => codes.has(code)));
    const list = h('div', { class: 'shortcut-picker' });
    const save = h('button', { class: 'btn btn--primary' });
    const update = () => {
      save.textContent = `保存（${chosen.size}/8）`;
      save.disabled = !chosen.size;
      list
        .querySelectorAll('button')
        .forEach((btn) => btn.setAttribute('aria-pressed', String(chosen.has(btn.dataset.code))));
    };
    for (const [code, name] of Object.entries(labels).filter(([code]) => codes.has(code))) {
      list.append(
        h('button', {
          dataset: { code },
          html: art(code) + name,
          onclick: () => {
            if (chosen.has(code)) chosen.delete(code);
            else if (chosen.size === 8) return toast('最多选择 8 项，请先取消一项');
            else chosen.add(code);
            update();
          },
        })
      );
    }
    update();
    save.onclick = () => {
      selected = [...chosen];
      paint();
      try {
        localStorage.setItem(storageKey, JSON.stringify(selected));
      } catch {
        toast('浏览器未允许存储，刷新后将恢复默认设置');
      }
      closeModal();
    };
    openModal({
      title: '编辑常用服务',
      subtitle: '按选择顺序显示，保存在这台设备上',
      body: list,
      wide: true,
      footer: [
        h('button', {
          class: 'btn',
          text: '恢复默认',
          onclick: () => {
            chosen.clear();
            defaultCodes.filter((code) => codes.has(code)).forEach((code) => chosen.add(code));
            update();
          },
        }),
        save,
      ],
    });
  };
}

export async function dashboardView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page dashboard">
    ${heroHtml()}
    <div class="home-grid">
      <section class="paper shortcuts">
        <div class="section-head"><h2>常用服务</h2>
          <button class="link" id="editQuick">${icon('edit', 15)} 编辑</button>
          <a class="link" href="#/hall">全部服务 ${icon('chevronRight', 14)}</a>
        </div>
        <div id="quickGrid"></div>
      </section>
      <section class="paper bulletins">
        <div class="section-head"><h2>校园公告</h2><button class="link" id="allNews">全部公告 ${icon('chevronRight', 14)}</button></div>
        <div class="news-list" id="annList"><div class="skeleton" style="height:180px"></div></div>
      </section>
      <section class="paper progress-box">
        <div class="section-head"><h2>办理进度</h2><a class="link" href="#/tickets">${isStaff() ? '工单中心' : '我的工单'} ${icon('chevronRight', 14)}</a></div>
        <div id="recentTickets"><div class="skeleton" style="height:180px"></div></div>
      </section>
      <div class="destinations">
        <a class="destination meet" href="#/agents"><h2>智能问答 ${icon('arrowRight', 20)}</h2><p>咨询办事流程与材料要求</p></a>
        <a class="destination explore" href="#/campus"><h2>校园地图 ${icon('arrowRight', 20)}</h2><p>查找地点，规划步行路线</p></a>
      </div>
      <section class="paper popular"><div class="section-head"><h2>热门服务</h2><a class="link" href="#/hall">办事大厅 ${icon('chevronRight', 14)}</a></div><div id="hotServices"></div></section>
      <section class="paper prompts"><div class="section-head"><h2>常见问题</h2><a class="link" href="#/kb">知识库 ${icon('chevronRight', 14)}</a></div><div id="recommend"></div></section>
    </div>
    <footer id="heroStats"></footer>
  </div>`;

  const root = view.firstElementChild;
  const $ = (selector) => root.querySelector(selector);
  shortcuts(root);
  $('#allNews').onclick = showAllAnnouncements;
  bindServiceSearch($('#findService'));

  let data;
  try {
    data = await get('/portal/dashboard');
  } catch (e) {
    $('#annList').textContent = '公告加载失败，请稍后重试';
    $('#recentTickets').textContent = e.message;
    return;
  }
  if (!root.isConnected) return;
  $('#pendingCopy').innerHTML = pendingHtml(data.pending);
  renderAnnouncements($('#annList'), data.announcements);

  $('#recentTickets').innerHTML = data.myTickets.length
    ? data.myTickets
        .slice(0, 3)
        .map(
          (t) => `
    <a class="row-item" href="#/tickets/${t.id}">
      ${ticketArt(t)}
      <div class="row-item__main">
        <b>${esc(ticketTitle(t))}</b>
        <span>${esc(t.ticket_no)} · ${esc(fromNow(t.updated_at || t.created_at))}</span>
      </div>
      <span class="chip chip--${statusClass[t.status] || 'neutral'}">${esc(t.status_label)}</span>
    </a>`
        )
        .join('')
    : `<div class="empty">${icon('inbox', 32)}<b>还没有提交过工单</b>
      <a class="btn btn--sm btn--primary" href="#/hall">去办事大厅</a></div>`;

  $('#hotServices').innerHTML = data.hotServices
    .slice(0, 4)
    .map(
      (s, i) => `
    <a href="#/hall/${esc(s.code)}" class="hot-service"><em>0${i + 1}</em>
      <b>${esc(s.name)}</b><span>${num(s.hot)} 次办理</span>${icon('chevronRight', 15)}</a>`
    )
    .join('');
  $('#recommend').innerHTML = data.recommend
    .map(
      (r) => `
    <a class="suggest" href="#/agents/campus-star?q=${encodeURIComponent(r.question)}">
      ${icon('chat', 16)} ${esc(r.question)} ${icon('arrowRight', 16)}
    </a>`
    )
    .join('');
  const { services, finished, articles, agents } = data.platform;
  $('#heroStats').innerHTML = [
    [services, '项在线服务'],
    [finished, '张已办结工单'],
    [articles, '篇知识库文章'],
    [agents, '个校园助手'],
  ]
    .map(([n, label]) => `<span><b>${num(n)}</b>${label}</span>`)
    .join('');
}
