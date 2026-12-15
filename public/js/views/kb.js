import { art } from '../art.js';
import {
  esc, h, icon, get, post, navigate, fmtDate, fromNow, num, toast,
  openModal, closeModal, markdown, loadingRow, debounce,
} from '../core.js';
import { state } from '../store.js';

/* ============================================================
   知识库首页
   ============================================================ */
export async function kbView({ query }) {
  const view = document.querySelector('#view');
  const keyword = query.keyword || '';
  const category = query.category || '';

  view.innerHTML = `<div class="page library">
    <header class="library-heading"><div><h1>校园知识库</h1>
    <label class="query-line">${icon('search',20)}
      <input class="input" id="kbSearch" type="search" placeholder="搜索：成绩单、反诈、助学贷款、实验室…" value="${esc(keyword)}" style="flex:1;max-width:420px" />
    </label></div>${art('shelf')}
    <button class="btn" id="fbBtn">${icon('chat',15)}提交反馈</button></header>
    <div class="cat-tabs" id="kbCats"></div>
    <div class="split">
      <section><div class="section-head"><h2>指南与政策</h2><span id="kbCount"></span></div><div id="kbList">${loadingRow('加载文章…')}</div></section>
      <div>
        <div class="section-head" style="margin-top:0"><h2>热门问答</h2></div>
        <div class="card" id="hotFaqs"><div class="skeleton" style="height:160px;margin:14px"></div></div>
        <div class="section-head"><h2>阅读最多</h2></div>
        <div class="card" id="hotArticles"><div class="skeleton" style="height:120px;margin:14px"></div></div>
      </div>
    </div>
  </div>`;

  let cats = [];
  try {
    const r = await get('/kb/categories');
    cats = r.categories;
  } catch { /* ignore */ }

  const catsEl = view.querySelector('#kbCats');
  const renderCats = (active) => {
    catsEl.innerHTML = [
      `<button class="cat-tab ${!active ? 'is-active' : ''}" data-cat="">全部</button>`,
      ...cats.map((c) => `<button class="cat-tab ${active === c.category ? 'is-active' : ''}" data-cat="${esc(c.category)}">
        ${esc(c.category)}<span class="n">${c.c}</span></button>`),
    ].join('');
    catsEl.querySelectorAll('.cat-tab').forEach((el) => {
      el.addEventListener('click', () => {
        renderCats(el.dataset.cat);
        load(el.dataset.cat,view.querySelector('#kbSearch').value.trim());
      });
    });
  };
  renderCats(category);

  let version = 0;
  async function load(cat = '', kw = '') {
    if (!catsEl.isConnected) return;
    const request = ++version;
    const list = view.querySelector('#kbList');
    list.innerHTML = loadingRow('检索中…');
    const qs = new URLSearchParams();
    if (cat) qs.set('category', cat);
    if (kw) qs.set('keyword', kw);
    qs.set('size', '20');
    try {
      const r = await get(`/kb?${qs.toString()}`);
      if (version !== request || !catsEl.isConnected) return;
      view.querySelector('#kbCount').textContent = `共 ${r.total} 篇`;

      // 热文
      const hot = view.querySelector('#hotArticles');
      hot.innerHTML = r.hot.map((a, i) => `
        <a class="row-item" href="#/kb/${a.id}">
          <span class="rank-no" style="width:20px;height:20px;font-size:10.5px">${i + 1}</span>
          <div class="row-item__main"><b style="font-size:12.5px;white-space:normal">${esc(a.title)}</b>
            <span>${esc(a.category)} · ${num(a.views)} 次阅读</span></div>
        </a>`).join('') || '<div class="empty" style="padding:20px"><span>暂无数据</span></div>';

      if (!r.articles.length) {
        list.innerHTML = `<div class="empty">${icon('search', 30)}<b>没有匹配的文章</b>
          <span>试试更换关键词，或直接问校园智能体。</span>
          <a class="btn btn--sm" href="#/agents/campus-star">去问校园星</a></div>`;
        return;
      }
      list.innerHTML = `<div class="kb-list">${r.articles.map((a) => `
        <a class="kb-item" href="#/kb/${a.id}" data-id="${a.id}">
          <div class="kb-item__top">
            <span class="chip chip--accent">${esc(a.category)}</span>
            ${(a.tags || []).slice(0, 2).map((t) => `<span class="chip chip--outline">${esc(t)}</span>`).join('')}
          </div>
          <h3>${esc(a.title)}</h3>
          <p>${esc(a.summary)}</p>
          <div class="kb-item__meta">
            <span>${icon('user', 11)} ${esc(a.author)}</span>
            <span>${icon('eye', 11)} ${num(a.views)}</span>
            <span>${icon('check', 11)} ${a.helpful} 人觉得有用</span>
            <span style="margin-left:auto">${esc(fmtDate(a.updated_at))}</span>
          </div>
        </a>`).join('')}</div>`;
    } catch (e) {
      list.innerHTML = `<div class="empty">${icon('alert', 30)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  }

  // 热门问答
  try {
    const r = await get('/kb/hot-faqs');
    const el = view.querySelector('#hotFaqs');
    el.innerHTML = `<div style="padding:6px 4px">${r.faqs.slice(0, 6).map((f, i) => `
      <div class="faq-item" data-faq="${i}">
        <button class="faq-q" style="padding:11px 14px;font-size:12.5px">${esc(f.question)}${icon('chevronDown', 13)}</button>
        <div class="faq-a" style="padding:0 14px 12px">${esc(f.answer)}</div>
      </div>`).join('')}</div>`;
    el.querySelectorAll('[data-faq]').forEach((d) => {
      d.querySelector('.faq-q').addEventListener('click', () => d.classList.toggle('open'));
    });
  } catch { /* ignore */ }

  const searchEl = view.querySelector('#kbSearch');
  searchEl.addEventListener('input', debounce(() => {
    const active = catsEl.querySelector('.cat-tab.is-active')?.dataset.cat || '';
    load(active, searchEl.value.trim());
  }, 300));

  view.querySelector('#fbBtn').addEventListener('click', openFeedback);

  await load(category, keyword);
  return null;
}

/* ============================================================
   文章详情
   ============================================================ */
export async function articleView({ params }) {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page">${loadingRow('加载文章…')}</div>`;

  let data;
  try {
    data = await get(`/kb/${params.id}`);
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 32)}<b>文章不存在</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/kb">返回知识库</a></div></div>`;
    return;
  }
  const a = data.article;

  view.innerHTML = `<div class="page reading">
    <div style="display:flex;align-items:center;gap:6px;margin-bottom:18px;font-size:12.5px">
      <a href="#/kb" style="color:var(--label-tertiary)">知识库</a>
      <span style="color:var(--label-caption)">${icon('chevronRight', 12)}</span>
      <a href="#/kb?category=${encodeURIComponent(a.category)}" style="color:var(--label-tertiary)">${esc(a.category)}</a>
    </div>

    <div style="margin-bottom:26px">
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
        <span class="chip chip--accent">${esc(a.category)}</span>
        ${(a.tags || []).map((t) => `<span class="chip chip--outline">${esc(t)}</span>`).join('')}
      </div>
      <h1 style="font-size:27px;letter-spacing:-0.025em;line-height:1.35">${esc(a.title)}</h1>
      <p style="margin-top:10px;font-size:14px;color:var(--label-secondary);line-height:1.7">${esc(a.summary)}</p>
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:16px;font-size:12px;color:var(--label-tertiary);padding-bottom:16px;border-bottom:1px solid var(--border-l1)">
        <span>${icon('user', 12)} ${esc(a.author)}</span>
        <span>${icon('eye', 12)} ${num(a.views)} 次阅读</span>
        <span>${icon('clock', 12)} 更新于 ${esc(fmtDate(a.updated_at))}</span>
      </div>
    </div>

    <div class="split">
      <article class="article-body" id="articleBody">${markdown(String(a.content).replace(/^#\s+.*\r?\n+/, ''))}</article>
      <aside>
        <div class="card card--pad" style="position:sticky;top:8px">
          <div style="font-size:12px;color:var(--label-tertiary);margin-bottom:10px">这篇文章有帮助吗？</div>
          <button class="btn btn--block btn--sm" id="helpfulBtn">${icon('check', 13)}有帮助</button>
          <div id="helpfulTip" style="display:none;margin-top:8px;font-size:11.5px;color:var(--state-success)">感谢反馈，已记录</div>
          <div class="divider"></div>
          <div style="font-size:12px;color:var(--label-tertiary);margin-bottom:8px">还有疑问？</div>
          <a class="btn btn--block btn--sm btn--primary" href="#/agents/campus-star?q=${encodeURIComponent(a.title)}">${icon('chat', 13)}问校园星</a>
        </div>
        ${data.related.length ? `
        <div class="card" style="margin-top:14px">
          <div class="info-card__head" style="background:transparent">相关阅读</div>
          <div style="padding:4px 8px 10px">
            ${data.related.map((r) => `
              <a class="sess-item" href="#/kb/${r.id}" style="align-items:flex-start;padding:8px 8px">
                <span style="white-space:normal">${esc(r.title)}</span>
              </a>`).join('')}
          </div>
        </div>` : ''}
      </aside>
    </div>
  </div>`;

  view.querySelector('#helpfulBtn').addEventListener('click', async () => {
    try {
      await post(`/kb/${a.id}/helpful`, {});
      view.querySelector('#helpfulTip').style.display = 'block';
      view.querySelector('#helpfulBtn').disabled = true;
    } catch (e) { toast(e.message, 'error'); }
  });

  return null;
}

/* ============================================================
   反馈弹窗
   ============================================================ */
export function openFeedback() {
  const body = h('div');
  body.innerHTML = `
    <div class="field">
      <label>反馈类型</label>
      <div class="radio-row" id="fbType">
        <label class="radio-opt is-checked"><input type="radio" name="t" value="idea" checked>功能建议</label>
        <label class="radio-opt"><input type="radio" name="t" value="bug">问题反馈</label>
        <label class="radio-opt"><input type="radio" name="t" value="content">内容纠错</label>
        <label class="radio-opt"><input type="radio" name="t" value="other">其他</label>
      </div>
    </div>
    <div class="field">
      <label>具体内容 <span class="req">*</span></label>
      <textarea class="textarea" name="content" placeholder="描述你遇到的问题或建议，我们会逐条跟进"></textarea>
    </div>
    <div class="field">
      <label>联系方式（可选）</label>
      <input class="input" name="contact" placeholder="手机号或邮箱，便于回访" />
    </div>`;
  body.querySelectorAll('#fbType .radio-opt').forEach((l) => {
    l.addEventListener('click', () => {
      body.querySelectorAll('#fbType .radio-opt').forEach((x) => x.classList.remove('is-checked'));
      l.classList.add('is-checked');
    });
  });

  openModal({
    title: '提交反馈',
    subtitle: '反馈将由校脉运营组处理，一般 2 个工作日内回复',
    body,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '提交',
        onclick: async (e) => {
          const content = body.querySelector('[name=content]').value.trim();
          if (content.length < 4) return toast('请填写反馈内容', 'error');
          const type = body.querySelector('input[name=t]:checked')?.value || 'idea';
          const contact = body.querySelector('[name=contact]').value.trim();
          e.currentTarget.disabled = true;
          try {
            await post('/portal/feedback', { type, content, contact });
            closeModal();
            toast('反馈已提交，感谢你的建议', 'success');
          } catch (err) {
            toast(err.message, 'error');
            e.currentTarget.disabled = false;
          }
        },
      }),
    ],
  });
}
