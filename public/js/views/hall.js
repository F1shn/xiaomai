import { art } from '../art.js';
import {
  esc, h, icon, get, navigate, fmtDate, num, hueStyle, openModal, closeModal,
  buildForm, readForm, validateForm, toast, post, debounce, markdown, loadingRow,
} from '../core.js';
import { state } from '../store.js';

/* ============================================================
   办事大厅
   ============================================================ */
export async function hallView({ query }) {
  const view = document.querySelector('#view');
  const activeCat = query.category || '';
  const keyword = query.keyword || '';

  view.innerHTML = `<div class="page hall-page">
    <header class="service-banner">
      <div><h1>办事大厅</h1><p>查看所需材料和办理时限，在线提交申请。</p></div>
      <label class="query-line">${icon('search',21)}
      <input class="input" id="kwInput" type="search" placeholder="搜索服务名称或承办部门" value="${esc(keyword)}" />
      </label>
    </header>
    <div class="directory">
    <aside id="catTabs" class="cat-tabs"></aside>
    <section><div class="toolbar">
      <h2 id="categoryName">全部服务</h2>
      <select class="select" id="sortSel">
        <option value="hot">按热度排序</option>
        <option value="new">按更新时间排序</option>
      </select>
      <span class="chip chip--outline" id="countChip">加载中…</span>
    </div>
    <div id="svcList">${loadingRow()}</div></section></div>
  </div>`;

  const page = view.querySelector('.hall-page');
  let categories = [];
  try {
    const r = await get('/services/categories');
    if (!page.isConnected) return;
    categories = r.categories;
  } catch (e) {
    document.querySelector('#svcList').innerHTML = `<div class="empty">${icon('alert', 30)}<b>分类加载失败</b><span>${esc(e.message)}</span></div>`;
    return;
  }

  const tabs = document.querySelector('#catTabs');
  const totalCount = categories.reduce((s, c) => s + Number(c.service_count), 0);
  tabs.innerHTML = [
    `<button class="cat-tab ${!activeCat ? 'is-active' : ''}" data-cat="">${art('hall')}<span>全部服务</span><span class="n">${totalCount}</span></button>`,
    ...categories.map((c) => `
      <button class="cat-tab ${activeCat === c.code ? 'is-active' : ''}" data-cat="${esc(c.code)}">
        ${art(null,c.code)}<span>${esc(c.name)}</span><span class="n">${c.service_count}</span>
      </button>`),
  ].join('');

  let version = 0;
  const load = async () => {
    if (!page.isConnected) return;
    const request = ++version;
    const cat = document.querySelector('.cat-tab.is-active')?.dataset.cat || '';
    const kw = document.querySelector('#kwInput').value.trim();
    const sort = document.querySelector('#sortSel').value;
    const qs = new URLSearchParams();
    if (cat) qs.set('category', cat);
    if (kw) qs.set('keyword', kw);
    if (sort) qs.set('sort', sort);
    const list = document.querySelector('#svcList');
    list.innerHTML = loadingRow('正在检索服务…');
    try {
      const r = await get(`/services?${qs.toString()}`);
      if (!page.isConnected || request !== version) return;
      page.querySelector('#categoryName').textContent = categories.find(c => c.code === cat)?.name || '全部服务';
      page.querySelector('#countChip').textContent = `共 ${r.services.length} 项`;
      if (!r.services.length) {
        list.innerHTML = `<div class="empty">${icon('search', 32)}<b>没有找到匹配的服务</b>
          <span>试试更短的关键词，或向校园星描述你的需求。</span>
          <a class="btn btn--sm" href="#/agents/campus-star">去问校园星</a></div>`;
        return;
      }
      list.innerHTML = `<div class="svc-grid">${r.services.map((s) => `
        <div class="svc-card" role="link" data-code="${esc(s.code)}" tabindex="0">
          <div class="svc-card__top">
            ${art(s.code,s.category_code)}
            <div class="svc-card__title">
              <b title="${esc(s.name)}">${esc(s.name.replace(/（水电\/门窗\/网络）$/, ''))}</b>
              <span>${esc(s.department)}</span>
            </div>
          </div>
          <p>${esc(s.summary)}</p>
          <div class="svc-card__foot">
            <span class="chip">${icon('clock', 11)}${esc(s.duration)}</span>
            ${s.online ? `<span class="chip chip--success">${icon('check', 11)}可线上办理</span>` : ''}
            ${icon('arrowRight',17)}
          </div>
        </div>`).join('')}</div>`;
      list.querySelectorAll('[data-code]').forEach((el) => {
        const go = () => navigate(`/hall/${el.dataset.code}`);
        el.addEventListener('click', go);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      });
    } catch (e) {
      if (request !== version) return;
      list.innerHTML = `<div class="empty">${icon('alert', 30)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  };

  tabs.querySelectorAll('.cat-tab').forEach((el) => {
    el.addEventListener('click', () => {
      tabs.querySelectorAll('.cat-tab').forEach((t) => t.classList.remove('is-active'));
      el.classList.add('is-active');
      load();
    });
  });
  document.querySelector('#kwInput').addEventListener('input', debounce(load, 280));
  document.querySelector('#sortSel').addEventListener('change', load);

  await load();
  return null;
}

/* ============================================================
   服务详情
   ============================================================ */
export async function serviceDetailView({ params }) {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page">${loadingRow('加载服务详情…')}</div>`;

  let data;
  try {
    data = await get(`/services/${encodeURIComponent(params.code)}`);
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 32)}<b>服务不存在</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/hall">返回办事大厅</a></div></div>`;
    return;
  }
  const s = data.service;

  const materials = s.materials || [];
  const steps = s.steps || [];
  const faq = s.faq || [];

  view.innerHTML = `<div class="page">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:16px;font-size:12.5px">
      <a href="#/hall" style="color:var(--label-tertiary)">办事大厅</a>
      <span style="color:var(--label-caption)">${icon('chevronRight', 12)}</span>
      <a href="#/hall?category=${encodeURIComponent(s.category_code)}" style="color:var(--label-tertiary)">${esc(s.category_name)}</a>
      <span style="color:var(--label-caption)">${icon('chevronRight', 12)}</span>
      <span style="color:var(--label-secondary)">${esc(s.name)}</span>
    </div>

    <div class="detail-head">
      ${art(s.code,s.category_code)}
      <div style="flex:1;min-width:0">
        <h1>${esc(s.name)}</h1>
        <p>${esc(s.summary)}</p>
        <div class="detail-head__meta">
          <span class="chip chip--outline">${icon('building', 11)}${esc(s.department)}</span>
          <span class="chip chip--outline">${icon('clock', 11)}${esc(s.duration)}</span>
          <span class="chip chip--outline">${icon('users', 11)}${esc(s.audience)}</span>
          ${s.online ? `<span class="chip chip--success">${icon('check', 11)}支持在线办理</span>` : ''}
        </div>
      </div>
      <button class="btn btn--primary btn--lg" id="applyBtn">${icon('file', 15)}在线办理</button>
    </div>

    <div class="detail-cols">
      <div>
        <div class="info-card">
          <div class="info-card__head">${icon('info', 14)}事项说明</div>
          <div class="info-card__body"><p>${esc(s.description || s.summary)}</p></div>
        </div>

        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('file', 14)}材料清单<span class="chip chip--outline" style="margin-left:auto">${materials.filter((m) => m.required).length} 项必需</span></div>
          <div class="info-card__body">
            ${materials.length ? `<div class="mat-list">${materials.map((m, i) => `
              <div class="mat">
                <span class="mat__mark ${m.required ? 'on' : ''}">${m.required ? icon('check', 10) : ''}</span>
                <div><b>${esc(m.name)}${m.required ? '' : '<span style="color:var(--label-caption);font-weight:400"> （可选）</span>'}</b>
                ${m.note ? `<span>${esc(m.note)}</span>` : ''}</div>
              </div>`).join('')}</div>` : '<p>本事项无需额外材料。</p>'}
          </div>
        </div>

        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('layers', 14)}办理流程</div>
          <div class="info-card__body">
            <div class="steps">
              ${steps.map((st, i) => `
                <div class="step">
                  <div class="step__rail"><span class="step__num">${i + 1}</span><span class="step__line"></span></div>
                  <div class="step__body"><b>${esc(st.title)}</b><span>${esc(st.desc)}</span></div>
                </div>`).join('')}
            </div>
          </div>
        </div>

        ${faq.length ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('chat', 14)}常见问题</div>
          <div class="info-card__body" style="padding:6px 18px">
            ${faq.map((f, i) => `
              <div class="faq-item" data-faq="${i}">
                <button class="faq-q">${esc(f.q)}${icon('chevronDown', 14)}</button>
                <div class="faq-a">${esc(f.a)}</div>
              </div>`).join('')}
          </div>
        </div>` : ''}
      </div>

      <div>
        <div class="info-card">
          <div class="info-card__head">${icon('building', 14)}办理信息</div>
          <div class="info-card__body">
            <dl class="meta-list">
              <div class="meta-list__row"><dt>承办部门</dt><dd>${esc(s.department)}</dd></div>
              ${s.location ? `<div class="meta-list__row"><dt>办理地点</dt><dd>${esc(s.location)}</dd></div>` : ''}
              ${s.phone ? `<div class="meta-list__row"><dt>咨询电话</dt><dd><a href="tel:${esc(s.phone)}" style="color:var(--accent)">${esc(s.phone)}</a></dd></div>` : ''}
              <div class="meta-list__row"><dt>办理时限</dt><dd>${esc(s.duration)}</dd></div>
              <div class="meta-list__row"><dt>费用</dt><dd>${esc(s.fee)}</dd></div>
              <div class="meta-list__row"><dt>服务对象</dt><dd>${esc(s.audience)}</dd></div>
            </dl>
            <div class="divider"></div>
            <button class="btn btn--primary btn--block" id="applyBtn2">${icon('file', 14)}立即在线办理</button>
            <button class="btn btn--block" style="margin-top:8px" id="askAgentBtn">${icon('chat', 14)}让校园星帮我准备</button>
          </div>
        </div>

        ${data.related.length ? `
        <div class="info-card" style="margin-top:16px">
          <div class="info-card__head">${icon('layers', 14)}同类服务</div>
          <div class="info-card__body" style="padding:8px 10px">
            ${data.related.map((r) => `
              <a class="sess-item" href="#/hall/${esc(r.code)}" style="padding:9px 10px">
                <span>${esc(r.name)}</span>${icon('chevronRight', 12)}
              </a>`).join('')}
          </div>
        </div>` : ''}
      </div>
    </div>
  </div>`;

  // FAQ 折叠
  view.querySelectorAll('[data-faq]').forEach((el) => {
    el.querySelector('.faq-q').addEventListener('click', () => el.classList.toggle('open'));
  });

  const openApply = () => openApplyModal(s);
  view.querySelector('#applyBtn').addEventListener('click', openApply);
  view.querySelector('#applyBtn2').addEventListener('click', openApply);
  view.querySelector('#askAgentBtn').addEventListener('click', () => {
    navigate(`/agents/campus-star?q=${encodeURIComponent(`${s.name}需要准备哪些材料？办理流程是什么？`)}`);
  });

  return null;
}

/* ============================================================
   在线办理弹窗
   ============================================================ */
export function openApplyModal(service, preset = {}) {
  if (!state.user) {
    toast('请先登录后再办理', 'error');
    navigate('/login');
    return;
  }
  const fields = service.form_schema || [];
  const body = h('div');

  const head = h('div', {
    style: { display: 'flex', gap: '10px', alignItems: 'center', padding: '10px 12px', background: 'var(--accent-soft)', borderRadius: '10px', marginBottom: '16px' },
  });
  head.innerHTML = `${icon('info', 15)}<div style="font-size:12.5px;color:var(--xm-clay-700);line-height:1.6">
    提交后由 <b>${esc(service.department)}</b> 受理，承诺 <b>${esc(service.duration)}</b> 内响应。
    办理进度可在「我的工单」实时查看。</div>`;
  body.append(head);

  const formEl = fields.length
    ? buildForm(fields, preset.formData || {})
    : h('p', { style: { fontSize: '13px', color: 'var(--label-secondary)' }, text: '本事项无需填写表单，直接在下方描述你的需求即可。' });
  body.append(formEl);

  // 通用字段
  const generic = h('div');
  generic.innerHTML = `
    <div class="divider"></div>
    <div class="field">
      <label>工单标题 <span class="req">*</span></label>
      <input class="input" name="__title" placeholder="一句话说明你要办什么" value="${esc(preset.title || (service.name.endsWith('申请') ? service.name : `${service.name}申请`))}" />
    </div>
    <div class="field">
      <label>补充说明 <span class="req">*</span></label>
      <textarea class="textarea" name="__content" placeholder="补充具体情况，便于承办人员快速处理">${esc(preset.content || '')}</textarea>
    </div>
    <div class="field">
      <label>紧急程度</label>
      <div class="radio-row" id="__priority">
        <label class="radio-opt is-checked"><input type="radio" name="__pri" value="normal" checked>普通</label>
        <label class="radio-opt"><input type="radio" name="__pri" value="high">较急</label>
        <label class="radio-opt"><input type="radio" name="__pri" value="urgent">紧急</label>
      </div>
    </div>`;
  body.append(generic);
  generic.querySelectorAll('.radio-opt').forEach((l) => {
    l.addEventListener('click', () => {
      generic.querySelectorAll('.radio-opt').forEach((x) => x.classList.remove('is-checked'));
      l.classList.add('is-checked');
    });
  });

  const modal = openModal({
    title: `在线办理 · ${service.name}`,
    subtitle: `${service.category_name} · ${service.department}`,
    body,
    wide: fields.length > 4,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '提交工单',
        onclick: async (e) => {
          const btn = e.currentTarget;
          const data = fields.length ? readForm(body, fields) : {};
          const invalid = fields.length ? validateForm(fields, data) : null;
          if (invalid) return toast(invalid, 'error');

          const title = body.querySelector('[name=__title]').value.trim();
          const content = body.querySelector('[name=__content]').value.trim();
          if (title.length < 4) return toast('工单标题至少 4 个字', 'error');
          if (content.length < 6) return toast('请补充问题描述（至少 6 个字）', 'error');
          const priority = body.querySelector('input[name=__pri]:checked')?.value || 'normal';

          btn.disabled = true;
          btn.textContent = '提交中…';
          try {
            const r = await post('/tickets', {
              serviceCode: service.code,
              title,
              content,
              formData: data,
              priority,
              source: preset.source || 'web',
            });
            closeModal();
            toast('工单已提交，可在「我的工单」追踪进度', 'success');
            navigate(`/tickets/${r.ticket.id}`);
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
            btn.textContent = '提交工单';
          }
        },
      }),
    ],
  });
  return modal;
}
