import {
  esc, h, icon, get, post, patch, navigate, toast, fmtDate, fromNow,
  openModal, closeModal, loadingRow, debounce,
} from '../core.js';
import { state } from '../store.js';

const CATEGORIES = ['全部', '教材教辅', '数码电子', '自行车', '生活用品', '服饰美妆', '运动户外', '其他'];
const CONDITIONS = ['全新', '九成新', '八成新', '有使用痕迹'];

const money = (n) => `¥${Number(n || 0).toFixed(2).replace(/\.00$/, '')}`;
const firstImage = (item) => (item.images && item.images[0]) || '/assets/item.svg';

/* ============================================================
   商品大厅
   ============================================================ */
export async function marketView({ query }) {
  const view = document.querySelector('#view');
  let keyword = query.keyword || '';
  let category = query.category || '全部';
  let sort = query.sort || 'new';

  view.innerHTML = `<div class="page market-page">
    <div class="market-hero">
      <div class="market-hero__text">
        <h1>旧物交易</h1>
        <p>在站内沟通价格和地点，建议在校内公共场所当面验货。</p>
      </div>
      <div class="market-hero__actions" style="display:flex;gap:10px;align-items:center">
        <button class="btn btn--lg mk-msg-entry" id="mkMsgEntry">
          ${icon('chat', 17)} 我的消息 <span class="mk-msg-entry__badge" id="mkMsgEntryBadge" style="display:none">0</span>
        </button>
        <button class="btn btn--primary btn--lg" id="mkPublish">${icon('plus', 16)} 发布闲置</button>
      </div>
    </div>
    <div class="market-toolbar">
      <label class="query-line">${icon('search', 18)}<input class="input" id="mkSearch" aria-label="搜索闲置" type="search" placeholder="搜索教材、台灯等闲置物品" value="${esc(keyword)}" /></label>
      <select class="select" id="mkSort">
        <option value="new" ${sort === 'new' ? 'selected' : ''}>最新发布</option>
        <option value="price_asc" ${sort === 'price_asc' ? 'selected' : ''}>价格从低到高</option>
        <option value="price_desc" ${sort === 'price_desc' ? 'selected' : ''}>价格从高到低</option>
      </select>
    </div>
    <div class="market-cats" id="mkCats">
      ${CATEGORIES.map((c) => `<button class="mk-cat ${c === category ? 'is-on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    <div class="market-tabs">
      <button class="mk-tab is-on" data-tab="all">全部闲置</button>
      <button class="mk-tab" data-tab="mine">我发布的</button>
      <button class="mk-tab" data-tab="chats">交易消息 ${icon('chat', 13)} <span class="mk-tab__badge" id="mkChatBadge" style="display:none">0</span></button>
    </div>
    <div id="mkContent">${loadingRow('正在加载商品…')}</div>
  </div>`;

  const content = view.querySelector('#mkContent');
  let activeTab = 'all';

  async function syncChatBadge() {
    try {
      const r = await get('/market/chats');
      const n = r.unreadTotal || 0;
      [['#mkChatBadge', view], ['#mkMsgEntryBadge', view]].forEach(([sel, root]) => {
        const badge = root.querySelector(sel);
        if (!badge) return;
        badge.textContent = n > 99 ? '99+' : String(n);
        badge.style.display = n > 0 ? '' : 'none';
      });
    } catch { /* 未登录忽略 */ }
  }
  syncChatBadge();

  let request = 0;
  async function loadItems() {
    const version = ++request;
    content.innerHTML = loadingRow('正在加载商品…');
    try {
      const q = new URLSearchParams();
      if (keyword) q.set('keyword', keyword);
      if (category !== '全部') q.set('category', category);
      if (sort) q.set('sort', sort);
      if (activeTab === 'mine') q.set('mine', '1');
      const data = await get(`/market/items?${q}`);
      if (version !== request || !content.isConnected) return;
      if (!data.items.length) {
        const filtered = keyword || category !== '全部';
        content.innerHTML = `<div class="empty">${icon(filtered ? 'search' : 'package', 34)}
          <b>${filtered ? '没有匹配的物品' : activeTab === 'mine' ? '还没有发布过闲置' : '暂时没有在售物品'}</b>
          <span>${filtered ? '换个关键词，或清除筛选条件再看看。' : '拍下物品，写清成色和价格。售价填 0 元即可免费赠送。'}</span>
          ${filtered ? '<a class="btn btn--sm" href="#/market">清除筛选</a>' : `<button class="btn btn--primary btn--sm" id="mkEmptyPub">${icon('plus', 16)} 发布闲置</button>`}</div>`;
        content.querySelector('#mkEmptyPub')?.addEventListener('click', openPublish);
        return;
      }
      content.innerHTML = `<div class="goods-grid">${data.items.map((it) => `
        <article class="goods-card" data-id="${it.id}" tabindex="0" role="link">
          <div class="goods-card__img"><img src="${esc(firstImage(it))}" alt="" loading="lazy" />
            <span class="goods-card__cond">${esc(it.condition)}</span>
          </div>
          <div class="goods-card__body">
            <h3>${esc(it.title)}</h3>
            <div class="goods-card__price">${money(it.price)}</div>
            <div class="goods-card__meta">
              <span>${icon('mapPin', 12)}${esc(it.location || '校内交易')}</span>
              <span>${icon('eye', 12)}${Number(it.views || 0)}</span>
            </div>
            <div class="goods-card__foot">
              <span class="goods-card__seller">${esc(it.seller_name)}</span>
              <span class="goods-card__time">${fromNow ? fromNow(it.created_at) : esc(it.created_at)}</span>
            </div>
          </div>
        </article>`).join('')}</div>`;
      content.querySelectorAll('.goods-card').forEach((el) => {
        const go = () => navigate(`/market/item/${el.dataset.id}`);
        el.addEventListener('click', go);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      });
    } catch (e) {
      if (version !== request) return;
      content.innerHTML = `<div class="empty">${icon('alert', 32)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  }

  async function loadChats() {
    const version = ++request;
    content.innerHTML = loadingRow('正在加载沟通…');
    try {
      const data = await get('/market/chats');
      if (version !== request || !content.isConnected) return;
      if (!data.chats.length) {
        content.innerHTML = `<div class="empty" style="padding:54px 20px">${icon('chat', 40)}<b>还没有沟通记录</b><span>看中商品后点进详情，就能和卖家聊价格、约地点</span></div>`;
        return;
      }
      content.innerHTML = `<div class="chat-list">${data.chats.map((c) => `
        <div class="chat-row ${c.unread ? 'is-unread' : ''}" data-chat="${c.chat_id}" tabindex="0" role="link">
          <img class="chat-row__img" src="${esc(c.item_images?.[0] || '/assets/item.svg')}" alt="" />
          <div class="chat-row__main">
            <div class="chat-row__top"><b>${esc(c.item_title)}</b><span>${money(c.price)}</span></div>
            <div class="chat-row__sub">与${esc(c.partnerView)}沟通 · ${esc(fromNow ? fromNow(c.last_at) : c.last_at)}</div>
            ${c.last_content ? `<div class="chat-row__preview">${esc(c.last_content)}</div>` : ''}
          </div>
          ${c.unread ? `<em class="chat-row__badge">${c.unread}</em>` : ''}
          ${icon('chevronRight', 16)}
        </div>`).join('')}</div>`;
      content.querySelectorAll('.chat-row').forEach((el) => {
        const go = () => navigate(`/market/chat/${el.dataset.chat}`);
        el.addEventListener('click', go);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      });
    } catch (e) {
      if (version !== request) return;
      content.innerHTML = `<div class="empty">${icon('alert', 32)}<b>加载失败</b><span>${esc(e.message)}</span></div>`;
    }
  }

  // 事件绑定
  view.querySelector('#mkPublish').addEventListener('click', openPublish);
  const msgEntry = view.querySelector('#mkMsgEntry');
  if (msgEntry) msgEntry.addEventListener('click', () => {
    activeTab = 'chats'; syncTabs(); loadChats();
    view.querySelector('.market-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  const doSearch = debounce((v) => {
    if (activeTab !== 'all') return;
    keyword = v;
    const qs = new URLSearchParams();
    if (v) qs.set('keyword', v);
    if (category !== '全部') qs.set('category', category);
    if (sort !== 'new') qs.set('sort', sort);
    history.replaceState(null, '', `#/market${qs.toString() ? '?' + qs : ''}`);
    loadItems();
  }, 300);
  view.querySelector('#mkSearch').addEventListener('input', (e) => {
    if (activeTab !== 'all') { activeTab = 'all'; syncTabs(); }
    doSearch(e.target.value.trim());
  });
  view.querySelector('#mkSort').addEventListener('change', (e) => {
    sort = e.target.value;
    if (activeTab !== 'all') { activeTab = 'all'; syncTabs(); }
    const qs = new URLSearchParams();
    if (keyword) qs.set('keyword', keyword);
    if (category !== '全部') qs.set('category', category);
    if (e.target.value !== 'new') qs.set('sort', e.target.value);
    history.replaceState(null, '', `#/market${qs.toString() ? '?' + qs : ''}`);
    loadItems();
  });
  view.querySelectorAll('.mk-cat').forEach((btn) => {
    btn.addEventListener('click', () => {
      view.querySelectorAll('.mk-cat').forEach((b) => b.classList.remove('is-on'));
      btn.classList.add('is-on');
      category = btn.dataset.cat;
      const qs = new URLSearchParams();
      if (keyword) qs.set('keyword', keyword);
      if (category !== '全部') qs.set('category', category);
      if (sort !== 'new') qs.set('sort', sort);
      history.replaceState(null, '', `#/market${qs.toString() ? '?' + qs : ''}`);
      if (activeTab !== 'all') { activeTab = 'all'; syncTabs(); }
      loadItems();
    });
  });
  function syncTabs() {
    view.querySelectorAll('.mk-tab').forEach((t) => t.classList.toggle('is-on',
      (t.dataset.tab === 'all' && activeTab === 'all') || (t.dataset.tab === activeTab)));
  }
  view.querySelectorAll('.mk-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      if (activeTab === 'mine') {
        keyword = '';
        category = '全部';
        view.querySelector('#mkSearch').value = '';
        view.querySelectorAll('.mk-cat').forEach(b => b.classList.toggle('is-on', b.dataset.cat === category));
        history.replaceState(null, '', sort === 'new' ? '#/market' : '#/market?sort=' + encodeURIComponent(sort));
      }
      syncTabs();
      if (activeTab === 'chats') loadChats(); else loadItems();
    });
  });

  await loadItems();
}

/* ============================================================
   发布闲置弹窗
   ============================================================ */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const MAX = 1000;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          const r = Math.min(MAX / width, MAX / height);
          width = Math.round(width * r); height = Math.round(height * r);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function openPublish() {
  if (!state.user) {
    toast('请先登录后再发布', 'error');
    navigate('/login');
    return;
  }
  const photos = []; // {dataUrl, url}
  const body = h('div', { class: 'mk-publish' });
  body.innerHTML = `
    <div class="field"><label>商品标题 <span class="req">*</span></label>
      <input class="input" name="title" maxlength="80" placeholder="例如：九成新高等数学教材（同济版）" /></div>
    <div class="mk-form-row">
      <div class="field"><label>分类 <span class="req">*</span></label>
        <select class="select" name="category">${CATEGORIES.filter((c) => c !== '全部').map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label>成色</label>
        <select class="select" name="condition">${CONDITIONS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>预估售价（元）<span class="req">*</span></label>
      <input class="input" name="price" type="number" min="0" step="0.01" placeholder="0 表示免费赠送" /></div>
    <div class="field"><label>交易地点</label>
      <input class="input" name="location" placeholder="例如：图书馆门口 / 生活馆" /></div>
    <div class="field"><label>商品描述</label>
      <textarea class="textarea" name="description" placeholder="成色细节、原价、入手渠道等，越详细越容易成交"></textarea></div>
    <div class="field"><label>商品照片 <span class="req">*</span>（最多 9 张，第一张为封面）</label>
      <div class="mk-photos" id="mkPhotos"></div>
      <label class="mk-upload">
        ${icon('plus', 20)}<span>拍照 / 选图</span>
        <input type="file" accept="image/*" id="mkFile" hidden />
      </label>
    </div>`;

  const photosBox = body.querySelector('#mkPhotos');
  const fileInput = body.querySelector('#mkFile');
  function renderPhotos() {
    photosBox.innerHTML = photos.map((p, i) => `
      <div class="mk-photo"><img src="${esc(p.dataUrl)}" alt="" />${i === 0 ? '<span class="mk-cover">封面</span>' : ''}
        <button type="button" class="mk-photo__del" data-i="${i}" aria-label="删除">${icon('x', 12)}</button></div>`).join('');
    photosBox.querySelectorAll('.mk-photo__del').forEach((b) => {
      b.addEventListener('click', () => { photos.splice(Number(b.dataset.i), 1); renderPhotos(); });
    });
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
    fileInput.value = '';
    renderPhotos();
  });

  openModal({
    title: '发布闲置',
    subtitle: '拍张照、标个价，让好物遇见需要的人',
    body,
    wide: true,
    footer: [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }),
      h('button', {
        class: 'btn btn--primary', text: '确认发布',
        onclick: async (e) => {
          const val = (n) => body.querySelector(`[name=${n}]`).value.trim();
          const title = val('title');
          const price = val('price');
          if (!title) return toast('请填写商品标题', 'error');
          if (price === '' || Number(price) < 0) return toast('请填写正确的售价', 'error');
          if (!photos.length) return toast('请至少上传一张商品照片', 'error');
          const submitButton = e.currentTarget;
          submitButton.disabled = true;
          try {
            await post('/market/items', {
              title, price: Number(price), category: val('category'), condition: val('condition'),
              location: val('location'), description: val('description'), images: photos.map((p) => p.url),
            });
            closeModal();
            toast('发布成功，已上架商品大厅', 'success');
            navigate('/market');
          } catch (err) {
            toast(err.message, 'error');
            submitButton.disabled = false;
          }
        },
      }),
    ],
  });
  renderPhotos();
}

/* ============================================================
   商品详情
   ============================================================ */
export async function itemDetailView({ params }) {
  const view = document.querySelector('#view');
  view.innerHTML = loadingRow('正在加载商品…');
  let data;
  try {
    data = await get(`/market/items/${params.id}`);
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 34)}<b>加载失败</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/market">返回商品大厅</a></div></div>`;
    return;
  }
  const it = data.item;
  const imgs = it.images && it.images.length ? it.images : ['/assets/item.svg'];

  view.innerHTML = `<div class="page market-detail">
    <a class="mk-back" href="#/market">${icon('chevronRight', 14)} 返回商品大厅</a>
    <div class="mk-detail-grid">
      <div class="mk-gallery">
        <div class="mk-gallery__main"><img id="mkMainImg" src="${esc(imgs[0])}" alt="" /></div>
        ${imgs.length > 1 ? `<div class="mk-gallery__thumbs">${imgs.map((src, i) => `
          <img class="${i === 0 ? 'is-on' : ''}" src="${esc(src)}" data-src="${esc(src)}" alt="" />`).join('')}</div>` : ''}
      </div>
      <div class="mk-detail-info">
        <div class="mk-detail__cat">${icon('grid', 13)} ${esc(it.category)} · ${esc(it.condition)}</div>
        <h1>${esc(it.title)}</h1>
        <div class="mk-detail__price">${money(it.price)}</div>
        <div class="mk-detail__facts">
          <div>${icon('mapPin', 15)}<span>交易地点</span><b>${esc(it.location || '校内当面交易')}</b></div>
          <div>${icon('user', 15)}<span>卖家</span><b>${esc(it.seller_name)}</b></div>
          <div>${icon('eye', 15)}<span>浏览</span><b>${Number(it.views || 0)} 次</b></div>
        </div>
        ${it.description ? `<div class="mk-detail__desc"><h3>商品描述</h3><p>${esc(it.description)}</p></div>` : ''}
        <div class="mk-detail__tip">${icon('shieldCheck', 15)} 建议在校内公共区域当面验货，确认无误后再付款。</div>
        <div class="mk-detail__actions">
          ${data.isOwner
            ? `<button class="btn btn--primary btn--lg" id="mkOffShelf">${icon('x', 16)} 下架商品</button>`
            : `<button class="btn btn--primary btn--lg" id="mkChat">${icon('chat', 16)} ${data.chatId ? '继续沟通' : '和卖家聊聊'}</button>`}
        </div>
      </div>
    </div>
  </div>`;

  const main = view.querySelector('#mkMainImg');
  view.querySelectorAll('.mk-gallery__thumbs img').forEach((t) => {
    t.addEventListener('click', () => {
      main.src = t.dataset.src;
      view.querySelectorAll('.mk-gallery__thumbs img').forEach((x) => x.classList.remove('is-on'));
      t.classList.add('is-on');
    });
  });
  const chatBtn = view.querySelector('#mkChat');
  if (chatBtn) chatBtn.addEventListener('click', async () => {
    try {
      const r = await post('/market/chats', { itemId: it.id });
      navigate(`/market/chat/${r.chatId}`);
    } catch (err) { toast(err.message, 'error'); }
  });
  const offBtn = view.querySelector('#mkOffShelf');
  if (offBtn) offBtn.addEventListener('click', async () => {
    try {
      await patch(`/market/items/${it.id}/status`, {});
      toast('商品已下架', 'success');
      navigate('/market');
    } catch (err) { toast(err.message, 'error'); }
  });
}

/* ============================================================
   聊天页
   ============================================================ */
export async function chatView({ params }) {
  const view = document.querySelector('#view');
  const chatId = params.id;
  view.innerHTML = loadingRow('正在打开对话…');
  let data;
  try {
    data = await get(`/market/chats/${chatId}/messages`);
  } catch (e) {
    view.innerHTML = `<div class="page"><div class="empty">${icon('alert', 34)}<b>加载失败</b><span>${esc(e.message)}</span>
      <a class="btn btn--sm" href="#/market">返回商品大厅</a></div></div>`;
    return;
  }
  const item = data.item;
  let timer = null;

  view.innerHTML = `<div class="page mk-chat-page">
    <a class="mk-back" href="#/market">${icon('chevronRight', 14)} 返回商品大厅</a>
    <div class="mk-chat">
      <div class="mk-chat__head">
        <img src="${esc((item?.images || [])[0] || '/assets/item.svg')}" alt="" />
        <div><b>${esc(item?.title || '商品沟通')}</b><span>${item ? money(item.price) : ''} · ${icon('shieldCheck', 12)} 议价与约地点请在此沟通</span></div>
      </div>
      <div class="mk-chat__body" id="mkMsgs"></div>
      <form class="mk-chat__input" id="mkSendForm">
        <input class="input" id="mkMsgInput" maxlength="1000" placeholder="和对方聊聊价格、交易时间地点…" autocomplete="off" />
        <button class="btn btn--primary" type="submit">${icon('send', 15)} 发送</button>
      </form>
    </div>
  </div>`;

  const box = view.querySelector('#mkMsgs');
  function render() {
    const msgs = data.messages || [];
    if (!msgs.length) {
      box.innerHTML = `<div class="mk-chat__empty">${icon('chat', 30)}<span>打个招呼吧，聊聊价格和交易地点</span></div>`;
      return;
    }
    box.innerHTML = msgs.map((m) => {
      const mine = Number(m.sender_id) === Number(state.user?.id);
      return `<div class="mk-msg ${mine ? 'is-mine' : ''}">
        <div class="mk-msg__who">${esc(m.sender_name)} · ${esc(fromNow ? fromNow(m.created_at) : m.created_at)}</div>
        <div class="mk-msg__bubble">${esc(m.content)}</div>
      </div>`;
    }).join('');
    box.scrollTop = box.scrollHeight;
  }
  async function refresh() {
    try {
      data = await get(`/market/chats/${chatId}/messages`);
      render();
    } catch { /* 忽略轮询抖动 */ }
  }
  render();
  // 进入会话后消息已标记已读，同步铃铛角标
  window.dispatchEvent(new Event('xm:notices-changed'));

  const form = view.querySelector('#mkSendForm');
  const input = view.querySelector('#mkMsgInput');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = input.value.trim();
    if (!content) return;
    input.value = '';
    try {
      await post(`/market/chats/${chatId}/messages`, { content });
      await refresh();
      window.dispatchEvent(new Event('xm:notices-changed'));
    } catch (err) { toast(err.message, 'error'); }
  });

  timer = setInterval(refresh, 4000);
  return {
    cleanup() { if (timer) clearInterval(timer); },
  };
}
