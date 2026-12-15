import {
  esc, h, icon, get, post, del, navigate, toast, fromNow,
  openModal, closeModal, loadingRow, initials, debounce,
} from '../core.js';
import { state } from '../store.js';

const TOPICS_FALLBACK = ['校园日常', '课程学习', '社团活动', '二手闲置', '考研考证', '求助问答', '美食探店', '运动健康'];
let TOPICS = TOPICS_FALLBACK;

const avatar = (name, cls = '') =>
  `<div class="fm-avatar ${cls}">${esc(initials(name || '同学'))}</div>`;

/* ============================================================
   信息流（朋友圈式）
   ============================================================ */
export async function forumView({ query }) {
  const view = document.querySelector('#view');
  const topic = query.topic || '全部';
  const mine = query.mine === '1';

  view.innerHTML = `<div class="page forum-page">
    <div class="forum-head">
      <div>
        <h1>${icon('users', 24)} 校园论坛</h1>
        <p>分享日常、交流学习、结识同好。发布内容会自动审核，让社区更清爽。</p>
      </div>
    </div>
    <div class="fm-layout">
      <div class="fm-main">
        <div class="fm-composer" id="fmComposer">
          ${avatar(state.user?.name)}
          <button class="fm-composer__input" id="fmOpenPublish">这一刻，想分享点什么？</button>
          <button class="fm-composer__btn" id="fmOpenPublish2" title="发布动态">${icon('edit', 18)}</button>
        </div>
        <div class="fm-topics" id="fmTopics"></div>
        <div id="fmFeed">${loadingRow('正在加载动态…')}</div>
      </div>
      <aside class="fm-side">
        <div class="fm-side__card">
          <b>${icon('shieldCheck', 15)} 社区公约</b>
          <p>友善发言、拒绝广告与人身攻击。发布前自动审核，违规内容将被拦截。</p>
        </div>
        <div class="fm-side__card">
          <b>${icon('spark', 15)} 热门话题</b>
          <div class="fm-side__tags" id="fmSideTags"></div>
        </div>
      </aside>
    </div>
  </div>`;

  const feed = view.querySelector('#fmFeed');
  const topicsBox = view.querySelector('#fmTopics');
  const sideTags = view.querySelector('#fmSideTags');
  let activeTopic = topic;

  function renderTopics() {
    const all = ['全部', ...TOPICS];
    topicsBox.innerHTML = all.map((t) =>
      `<button class="fm-topic ${t === activeTopic ? 'is-on' : ''}" data-topic="${esc(t)}">${esc(t)}</button>`).join('');
    topicsBox.querySelectorAll('.fm-topic').forEach((b) => {
      b.addEventListener('click', () => {
        activeTopic = b.dataset.topic;
        renderTopics();
        loadFeed();
      });
    });
    sideTags.innerHTML = TOPICS.slice(0, 6).map((t) =>
      `<button class="fm-side__tag" data-topic="${esc(t)}"># ${esc(t)}</button>`).join('');
    sideTags.querySelectorAll('.fm-side__tag').forEach((b) => {
      b.addEventListener('click', () => {
        activeTopic = b.dataset.topic; renderTopics(); loadFeed();
        view.scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  async function loadFeed() {
    feed.innerHTML = loadingRow('正在加载动态…');
    try {
      const qs = new URLSearchParams();
      if (activeTopic !== '全部') qs.set('topic', activeTopic);
      if (mine) qs.set('mine', '1');
      const data = await get(`/forum/posts?${qs}`);
      if (Array.isArray(data.topics) && data.topics.length) TOPICS = data.topics;
      renderTopics();
      if (!data.posts.length) {
        feed.innerHTML = `<div class="empty" style="padding:54px 20px">${icon('users', 40)}
          <b>${mine ? '你还没有发布动态' : '这里还很安静'}</b>
          <span>${mine ? '点上面的输入框，分享你的第一条动态' : '成为第一个分享校园生活的人吧'}</span></div>`;
        return;
      }
      feed.innerHTML = data.posts.map(postCard).join('');
      bindCards();
    } catch (e) {
      feed.innerHTML = `<div class="empty">${icon('alert', 32)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  }

  function postCard(p) {
    const imgs = p.images || [];
    const grid = imgs.length ? `<div class="fm-images fm-images--${Math.min(imgs.length, 9)}">
      ${imgs.map((src) => `<img src="${esc(src)}" alt="" loading="lazy" />`).join('')}</div>` : '';
    return `<article class="fm-card" data-id="${p.id}">
      <div class="fm-card__head">
        ${avatar(p.author_name)}
        <div class="fm-card__who">
          <b>${esc(p.author_name)}</b>
          <span>${esc(fromNow ? fromNow(p.created_at) : p.created_at)} · ${esc(p.topic)}</span>
        </div>
        ${p.mine ? `<button class="fm-card__del" data-del="${p.id}" title="删除">${icon('trash', 15)}</button>` : ''}
      </div>
      ${p.content ? `<div class="fm-card__text">${esc(p.content)}</div>` : ''}
      ${grid}
      <div class="fm-card__interact">
        <button class="fm-act ${p.liked ? 'is-liked' : ''}" data-like="${p.id}">
          ${icon('star', 15)} <span>${p.likes_count || 0}</span>
        </button>
        <button class="fm-act" data-comment="${p.id}">
          ${icon('chat', 15)} <span>${p.comments_count || 0}</span>
        </button>
      </div>
      <div class="fm-card__comments" id="fmComments-${p.id}" style="display:none"></div>
    </article>`;
  }

  function bindCards() {
    feed.querySelectorAll('[data-like]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!state.user) { toast('请先登录', 'error'); return navigate('/login'); }
        try {
          const r = await post(`/forum/posts/${b.dataset.like}/like`, {});
          b.classList.toggle('is-liked', r.liked);
          b.querySelector('span').textContent = r.likes_count;
        } catch (e) { toast(e.message, 'error'); }
      });
    });
    feed.querySelectorAll('[data-comment]').forEach((b) => {
      b.addEventListener('click', () => toggleComments(b.dataset.comment));
    });
    feed.querySelectorAll('[data-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!await confirmDel()) return;
        try {
          await del(`/forum/posts/${b.dataset.del}`);
          toast('已删除', 'success'); loadFeed();
        } catch (e) { toast(e.message, 'error'); }
      });
    });
  }

  async function toggleComments(pid) {
    const box = feed.querySelector(`#fmComments-${pid}`);
    if (!box) return;
    if (box.style.display !== 'none') { box.style.display = 'none'; return; }
    box.style.display = 'block';
    box.innerHTML = loadingRow('加载评论…');
    try {
      const data = await get(`/forum/posts/${pid}`);
      const list = data.comments || [];
      box.innerHTML = `
        ${list.length ? `<div class="fm-comments__list">${list.map((c) => `
          <div class="fm-comment">
            ${avatar(c.user_name, 'fm-avatar--sm')}
            <div><b>${esc(c.user_name)}</b><span>${esc(c.content)}</span></div>
          </div>`).join('')}</div>` : '<div class="fm-comments__empty">还没有评论，来说两句吧</div>'}
        <form class="fm-comment__form">
          <input class="input" maxlength="500" placeholder="写下你的评论…" autocomplete="off" />
          <button class="btn btn--primary btn--sm" type="submit">发送</button>
        </form>`;
      box.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = box.querySelector('input');
        const text = input.value.trim();
        if (!text) return;
        try {
          await post(`/forum/posts/${pid}/comments`, { content: text });
          toast('评论成功', 'success');
          toggleCommentsRefresh(pid);
        } catch (err) { toast(err.message, 'error'); }
      });
    } catch (e) {
      box.innerHTML = `<div class="fm-comments__empty">加载失败：${esc(e.message)}</div>`;
    }
  }
  async function toggleCommentsRefresh(pid) {
    const box = feed.querySelector(`#fmComments-${pid}`);
    if (!box) return;
    const data = await get(`/forum/posts/${pid}`);
    const card = feed.querySelector(`.fm-card[data-id="${pid}"]`);
    const cntBtn = card?.querySelector('[data-comment] span');
    if (cntBtn) cntBtn.textContent = (data.comments || []).length;
    const list = data.comments || [];
    box.innerHTML = `<div class="fm-comments__list">${list.map((c) => `
      <div class="fm-comment">${avatar(c.user_name, 'fm-avatar--sm')}
        <div><b>${esc(c.user_name)}</b><span>${esc(c.content)}</span></div></div>`).join('')}</div>
      <form class="fm-comment__form"><input class="input" maxlength="500" placeholder="写下你的评论…" autocomplete="off" />
      <button class="btn btn--primary btn--sm" type="submit">发送</button></form>`;
    box.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = box.querySelector('input');
      const text = input.value.trim();
      if (!text) return;
      try { await post(`/forum/posts/${pid}/comments`, { content: text }); toggleCommentsRefresh(pid); }
      catch (err) { toast(err.message, 'error'); }
    });
  }

  function confirmDel() {
    return new Promise((resolve) => {
      const body = h('div', { html: '<p style="margin:0">确定删除这条动态吗？此操作不可恢复。</p>' });
      openModal({ title: '删除动态', body,
        footer: [
          h('button', { class: 'btn', text: '取消', onclick: () => { closeModal(); resolve(false); } }),
          h('button', { class: 'btn btn--danger', text: '删除', onclick: () => { closeModal(); resolve(true); } }),
        ] });
    });
  }

  // 发布入口
  const openers = [view.querySelector('#fmOpenPublish'), view.querySelector('#fmOpenPublish2')].filter(Boolean);
  openers.forEach((b) => b.addEventListener('click', openPublish));
  try {
    const t = await get('/forum/topics');
    if (Array.isArray(t.topics) && t.topics.length) TOPICS = t.topics;
  } catch { /* 用默认话题 */ }
  renderTopics();
  await loadFeed();
}

/* ============================================================
   发布动态弹窗（内容自动审核）
   ============================================================ */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const MAX = 1080;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          const r = Math.min(MAX / width, MAX / height);
          width = Math.round(width * r); height = Math.round(height * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function openPublish() {
  if (!state.user) { toast('请先登录后再发布', 'error'); return navigate('/login'); }
  const photos = [];
  const body = h('div', { class: 'fm-publish' });
  body.innerHTML = `
    <div class="fm-publish__me">${avatar(state.user.name)}<div><b>${esc(state.user.name)}</b>
      <span>公开 · 全校可见</span></div></div>
    <textarea class="textarea fm-publish__text" name="content" maxlength="2000" placeholder="分享你的校园生活、想法或疑问…（发布前将自动审核）"></textarea>
    <div class="fm-publish__topic"><span>话题</span>
      <select class="select" name="topic">${TOPICS.map((t) => `<option>${esc(t)}</option>`).join('')}</select></div>
    <div class="fm-publish__photos" id="fmPhotos"></div>
    <label class="fm-publish__upload">${icon('plus', 18)} 添加图片（最多9张）
      <input type="file" accept="image/*" id="fmFile" hidden /></label>
    <div class="fm-publish__note">${icon('shieldCheck', 14)} 发布前自动检测违规内容，正常动态无需审核即时公开</div>`;

  const photosBox = body.querySelector('#fmPhotos');
  const fileInput = body.querySelector('#fmFile');
  function renderPhotos() {
    photosBox.innerHTML = photos.map((p, i) => `
      <div class="fm-photo"><img src="${esc(p.dataUrl)}" alt="" />
        <button type="button" class="fm-photo__del" data-i="${i}">${icon('x', 12)}</button></div>`).join('');
    photosBox.querySelectorAll('.fm-photo__del').forEach((b) =>
      b.addEventListener('click', () => { photos.splice(Number(b.dataset.i), 1); renderPhotos(); }));
  }
  fileInput.addEventListener('change', async (e) => {
    const files = [...e.target.files].slice(0, 9 - photos.length);
    for (const f of files) {
      try {
        toast('正在处理图片…');
        const dataUrl = await compressImage(f);
        const res = await post('/market/upload', { dataUrl });
        photos.push({ dataUrl, url: res.url });
      } catch (err) { toast(err.message, 'error'); }
    }
    fileInput.value = ''; renderPhotos();
  });

  openModal({
    title: '发布动态', subtitle: '分享此刻，让校园看见', wide: true,
    body,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '发布',
        onclick: async (e) => {
          const content = body.querySelector('[name=content]').value.trim();
          const topic = body.querySelector('[name=topic]').value;
          if (!content && !photos.length) return toast('写点什么或添加图片吧', 'error');
          e.currentTarget.disabled = true;
          try {
            await post('/forum/posts', { content, topic, images: photos.map((p) => p.url) });
            closeModal();
            toast('发布成功，已自动审核通过', 'success');
            navigate('/forum');
            setTimeout(() => location.reload(), 120);
          } catch (err) {
            toast(err.message, 'error');
            e.currentTarget.disabled = false;
          }
        },
      }),
    ],
  });
  renderPhotos();
}
