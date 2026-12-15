import { art } from './art.js';
import {
  $, api, get, post, esc, h, icon, navigate, render, route, toast,
  currentPath, openModal, closeModal, initials,
} from './core.js';
import { state, loadSession, roleLabel, isStaff } from './store.js';

/* ============================================================
   导航定义
   ============================================================ */
const mainPages = [
  ['dashboard','首页','首页'], ['hall','办事大厅','办事'], ['campus','校园地图','地图'],
  ['agents','智能问答','问答'], ['tickets','我的工单','工单'], ['kb','知识库','知识库'],
];
const morePages = [['contest','大赛专区'],['about','关于校脉']];

export function renderNav() {
  const pending = state.stats?.pending || 0;
  const more = [...morePages];
  if (isStaff()) more.push(['admin','运营后台']);
  const item = ([key,label,short]) => `<a class="nav-item" data-path="/${key}" href="#/${key}">
    ${art(key === 'agents' ? 'campus-star' : key)}<span>${label}</span><small>${short || label}</small>
    ${key === 'tickets' && pending ? `<em>${Number(pending)}</em>` : ''}</a>`;
  $('#nav').innerHTML = mainPages.map(item).join('') + `
    <details class="nav-more"><summary>更多 ${icon('chevronDown',14)}</summary>
      <div class="more-list">${more.map(item).join('')}</div>
    </details>`;
  syncNavActive();
}

export function syncNavActive() {
  const base = currentPath().split('?')[0].split('/')[1];
  document.querySelectorAll('.nav-item').forEach(el => {
    const on = el.dataset.path === '/' + base;
    el.classList.toggle('is-active', on);
    if (on) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    if (on) document.title = `${el.querySelector('span').textContent} · 校脉`;
  });
  if ($('.nav-more')) $('.nav-more').open = false;
}

export function renderTopbar() {
  const right = $('#topbarRight');
  if (!right) return;
  right.innerHTML = '';
  if (!state.user) {
    right.append(h('a', { class: 'btn btn--primary btn--sm', href: '#/login', text: '登录' }));
    return;
  }
  const bell = h('button', { class: 'icon-btn', 'aria-label': '通知', html: icon('bell', 22), onclick: showNotices });
  const chip = h('button', { class: 'user-chip', type: 'button' });
  chip.append(h('div', { class: 'avatar', text: initials(state.user.name) }));
  const meta = h('div', { class: 'user-chip__meta' });
  meta.append(h('b', { text: state.user.name }));
  meta.append(h('span', { text: roleLabel(state.user) }));
  chip.append(meta, h('span', {class: 'user-arrow', html: icon('chevronDown', 14)}));
  chip.addEventListener('click', (e) => { e.stopPropagation(); showUserMenu(chip); });
  right.append(bell, chip);
}

function showNotices() {
  const notices = [
    { t: '期末考试安排已发布', d: '考试周 1 月 5 日至 16 日，12 月 20 日起可查询考场', tag: '教务' },
    { t: '冬季宿舍安全大检查', d: '12 月 15 日至 20 日，请提前自查违规电器', tag: '后勤' },
    { t: '寒假实习双选会报名开启', d: '1 月 8 日举办，62 家企业参会', tag: '就业' },
  ];
  const body = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } });
  notices.forEach((n) => {
    const row = h('div', { class: 'mat', style: { cursor: 'pointer' } });
    row.innerHTML = `${icon('bell', 15)}<div><b>${esc(n.t)}</b><span>${esc(n.d)}</span></div>
      <span class="chip chip--outline" style="margin-left:auto">${esc(n.tag)}</span>`;
    row.addEventListener('click', () => { closeModal(); navigate('/kb'); });
    body.append(row);
  });
  openModal({
    title: '通知提醒',
    subtitle: '来自教务处、后勤服务中心与就业指导中心',
    body,
    footer: h('button', { class: 'btn', text: '关闭', onclick: closeModal }),
  });
}

function showUserMenu(anchor) {
  document.querySelectorAll('.popover').forEach((p) => p.remove());
  const pop = h('div', { class: 'popover' });
  const head = h('div', { class: 'popover__head' });
  head.innerHTML = `<b>${esc(state.user.name)}</b><span>${esc(state.user.account)} · ${esc(roleLabel(state.user))}</span>`;
  pop.append(head);

  const items = [
    { label: '个人资料', icon: 'user', onClick: openProfile },
    { label: '我的工单', icon: 'inbox', onClick: () => navigate('/tickets') },
    { label: '修改密码', icon: 'shieldCheck', onClick: openPassword },
  ];
  for (const it of items) {
    pop.append(h('button', { class: 'menu-item', html: `${icon(it.icon, 15)}<span>${it.label}</span>`, onclick: () => { pop.remove(); it.onClick(); } }));
  }
  pop.append(h('div', { class: 'divider', style: { margin: '6px 0' } }));
  pop.append(h('button', {
    class: 'menu-item danger',
    html: `${icon('logout', 15)}<span>退出登录</span>`,
    onclick: async () => {
      await post('/auth/logout', {});
      state.user = null; state.stats = null;
      pop.remove();
      toast('已退出登录', 'success');
      renderTopbar(); renderNav();
      navigate('/login');
    },
  }));

  document.body.append(pop);
  // 定位到用户按钮下方
  const rect = anchor.getBoundingClientRect();
  pop.style.top = `${rect.bottom + 8}px`;
  pop.style.right = `${Math.max(12, window.innerWidth - rect.right)}px`;

  setTimeout(() => {
    document.addEventListener('click', function onDoc(e) {
      if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('click', onDoc); }
    });
  }, 0);
}

function openProfile() {
  const u = state.user;
  const fields = [
    ['name', '姓名'], ['college', '学院'], ['major', '专业'],
    ['grade', '年级'], ['class_name', '班级'], ['phone', '手机号'], ['email', '邮箱'],
  ];
  const body = h('div');
  const grid = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' } });
  for (const [k, label] of fields) {
    const f = h('div', { class: 'field' });
    f.append(h('label', { text: label }));
    f.append(h('input', { class: 'input', name: k, value: u[k] ?? '' }));
    grid.append(f);
  }
  body.append(grid);
  openModal({
    title: '个人资料',
    subtitle: `账号 ${u.account} · 校园积分 ${u.points ?? 0}`,
    body,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '保存',
        onclick: async () => {
          const data = {};
          grid.querySelectorAll('input[name]').forEach((i) => { data[i.name] = i.value; });
          try {
            const r = await api('/auth/me', { method: 'PATCH', body: data });
            state.user = { ...state.user, ...r.user };
            renderTopbar(); closeModal(); toast('资料已更新', 'success');
          } catch (e) { toast(e.message, 'error'); }
        },
      }),
    ],
  });
}

function openPassword() {
  const body = h('div');
  body.innerHTML = `
    <div class="field"><label>当前密码</label><input class="input" type="password" name="old"></div>
    <div class="field"><label>新密码</label><input class="input" type="password" name="new"><div class="hint">至少 6 位，建议包含字母与数字</div></div>
    <div class="field"><label>确认新密码</label><input class="input" type="password" name="confirm"></div>`;
  openModal({
    title: '修改密码',
    body,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '确认修改',
        onclick: async () => {
          const oldP = body.querySelector('[name=old]').value;
          const newP = body.querySelector('[name=new]').value;
          const cfm = body.querySelector('[name=confirm]').value;
          if (newP !== cfm) return toast('两次输入的密码不一致', 'error');
          try {
            await post('/auth/password', { oldPassword: oldP, newPassword: newP });
            closeModal(); toast('密码已修改', 'success');
          } catch (e) { toast(e.message, 'error'); }
        },
      }),
    ],
  });
}

/* ============================================================
   渲染后处理（登录页隐藏外壳）
   ============================================================ */
export function postRender() {
  const isAuth = /^#?\/(login|register)/.test(location.hash);
  document.body.classList.remove('is-loading');
  document.body.classList.toggle('is-auth', isAuth);
  syncNavActive();
  if (isAuth) document.title = '欢迎来到校脉 · 郑州升达经贸管理学院';
  const view = $('#view');
  if (view) { view.scrollTop = 0; }
}

/* ============================================================
   启动
   ============================================================ */
async function bootstrap() {
  const [dash, hall, tickets, agents, kb, contest, admin, about, auth, campus] = await Promise.all([
    import('./views/dashboard.js'),
    import('./views/hall.js'),
    import('./views/tickets.js'),
    import('./views/agents.js'),
    import('./views/kb.js'),
    import('./views/contest.js'),
    import('./views/admin.js'),
    import('./views/about.js'),
    import('./views/auth.js'),
    import('./views/campus.js'),
  ]);

  route('/login', auth.loginView);
  route('/register', auth.registerView);
  route('/dashboard', dash.dashboardView);
  route('/hall', hall.hallView);
  route('/hall/:code', hall.serviceDetailView);
  route('/campus', campus.campusView);
  route('/tickets', tickets.ticketsView);
  route('/tickets/:id', tickets.ticketDetailView);
  route('/agents', agents.agentsView);
  route('/agents/:code', agents.agentChatView);
  route('/kb', kb.kbView);
  route('/kb/:id', kb.articleView);
  route('/contest', contest.contestView);
  route('/admin', admin.adminView);
  route('/about', about.aboutView);

  await loadSession();

  if (!state.user && !/^#?\/(login|register)/.test(location.hash)) {
    history.replaceState(null, '', '#/login');
  }
  if (state.user && /^#?\/(login|register)/.test(location.hash)) {
    history.replaceState(null, '', '#/dashboard');
  }
  if (!location.hash) history.replaceState(null, '', state.user ? '#/dashboard' : '#/login');

  renderTopbar();
  renderNav();

  // All routes have distinct hashes, including pushState history entries.
  window.addEventListener('hashchange', render);
  // navigate() 走 pushState，不触发 hashchange，需要由 render 主动通知外壳
  window.addEventListener('xm:rendered', postRender);
  await render();

  const search = $('#globalSearch');
  if (search) {
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && search.value.trim()) {
        navigate(`/kb?keyword=${encodeURIComponent(search.value.trim())}`);
        search.value = '';
      }
    });
  }

  document.addEventListener('click', e => {
    if (!e.target.closest('.nav-more summary')) $('.nav-more').open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $('.nav-more').open = false;
  });
  document.addEventListener('submit', e => {
    if (!e.target.matches('.ask-field')) return;
    e.preventDefault();
    const input = e.target.querySelector('input');
    if (input.value.trim()) navigate('/agents/campus-star?q=' + encodeURIComponent(input.value.trim()));
    else input.focus();
  });

  // 键盘快捷键：/ 聚焦搜索
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.target.closest('input,textarea,select,[contenteditable]') && search?.offsetWidth) {
      e.preventDefault(); search.focus();
    }
  });
}

window.addEventListener('DOMContentLoaded', bootstrap);
