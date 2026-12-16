import { esc, get, icon, navigate, debounce } from './core.js';
import { art } from './art.js';

export function bindServiceSearch(form) {
  const input = form.querySelector('input');
  const results = form.querySelector('.search-hits');
  function hide() {
    results.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }

  // Submit still works when the suggestions endpoint is unavailable.
  form.onsubmit = (e) => {
    e.preventDefault();
    const kw = input.value.trim();
    navigate(kw ? '/hall?keyword=' + encodeURIComponent(kw) : '/hall');
  };
  const suggest = debounce(async () => {
    const kw = input.value.trim();
    if (!kw || document.activeElement !== input) return;
    let services;
    const query = encodeURIComponent(kw);
    try {
      ({ services } = await get('/services?keyword=' + query));
    } catch {
      return;
    }
    if (kw !== input.value.trim() || document.activeElement !== input || !form.isConnected) return;
    results.innerHTML =
      services
        .slice(0, 4)
        .map(
          (s) => `
      <a href="#/hall/${encodeURIComponent(s.code)}">
        ${art(s.code, s.category_code)}<span>${esc(s.name)}</span><small>${esc(s.duration)}</small>${icon('chevronRight', 14)}
      </a>`
        )
        .join('') +
      `<a href="#/kb?keyword=${query}">${icon('book', 20)}
        <span>在知识库搜索“${esc(kw)}”</span>${icon('arrowRight', 16)}
      </a>`;
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }, 200);

  input.oninput = () => {
    hide();
    suggest();
  };
  input.onfocus = (e) => {
    if (!form.contains(e.relatedTarget)) suggest();
  };
  form.addEventListener('focusout', (e) => {
    if (!form.contains(e.relatedTarget)) hide();
  });
  form.onkeydown = (e) => {
    if (e.isComposing || results.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      hide();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const options = [input, ...results.querySelectorAll('a')];
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    options[(options.indexOf(e.target) + delta + options.length) % options.length].focus();
  };
}
