import { openModal, closeModal, get, h, markdown, esc, fmtDate, toast, icon } from './core.js';

export async function openAnnouncement(id) {
  try {
    const { announcement: a } = await get(`/portal/announcements/${id}`);
    openModal({
      title: a.title,
      subtitle: `${a.source}　·　${fmtDate(a.published_at)}　·　阅读 ${a.views}`,
      body: h('div', { class: 'article-body', html: markdown(a.content) }),
      wide: true,
      footer: h('button', { class: 'btn', text: '关闭', onclick: closeModal }),
    });
  } catch (e) {
    toast(e.message, 'error');
  }
}

export function renderAnnouncements(el, items) {
  if (!items.length) {
    el.innerHTML = `<div class="empty">${icon('bell', 28)}<b>暂无公告</b></div>`;
    return;
  }
  el.innerHTML = items
    .map(
      (a) => `
    <button class="ann" data-id="${Number(a.id)}" title="${esc(a.title)}">
      <span class="notice-type">${esc(a.category)}</span>
      <b>${esc(a.title)}</b>
      ${a.pinned ? `<span class="pinned" title="置顶" aria-label="置顶">${icon('pin', 14)}</span>` : ''}
      <time datetime="${esc(a.published_at.slice(0, 10))}">${esc(a.published_at.slice(5, 10))}</time>
    </button>`
    )
    .join('');
  el.querySelectorAll('[data-id]').forEach((btn) => (btn.onclick = () => openAnnouncement(btn.dataset.id)));
}

export async function showAllAnnouncements() {
  const list = h('div', { class: 'news-list' });
  const more = h('button', { class: 'btn', text: '加载更多' });
  const body = h('div', {}, [list, more]);
  openModal({ title: '校园公告', wide: true, body });
  let page = 1;
  const items = [];
  more.onclick = async () => {
    more.disabled = true;
    try {
      const res = await get('/portal/announcements?page=' + page);
      if (!body.isConnected) return;
      items.push(...res.announcements);
      renderAnnouncements(list, items);
      page++;
      if (items.length >= res.total) more.remove();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      more.disabled = false;
    }
  };
  more.click();
}
