import { art } from '../art.js';
import { icon, post, navigate, toast } from '../core.js';
import { loadSession, refreshNotices } from '../store.js';

/* ============================================================
   登录 / 注册
   ============================================================ */
function authShell(formHtml) {
  return `<div class="auth-page">
    <aside class="lake-postcard">
      <div class="postmark"><img src="/assets/mark.svg" alt="" width="44"><b>校脉</b><span>XIAOMAI</span></div>
      <div class="postcard-caption">
        <span class="auth-kicker">LONGHU CAMPUS</span>
        <h1>你好，升达</h1>
        <div>${icon('mapPin', 18)} 郑州升达经贸管理学院 <i></i> 龙湖校区</div>
      </div>
    </aside>
    <div class="auth-form-wrap">
      <div class="auth-form">${formHtml}</div>
      <footer>信息工程学院 <span>×</span> 中国电信郑州分公司</footer>
    </div>
  </div>`;
}

function passwordField(register = false) {
  return `<div class="field"><label for="password">密码${register ? ' *' : ''}</label>
    <div class="password-wrap">${icon('lock', 19)}
      <input id="password" class="input" name="password" type="password" placeholder="${register ? '至少 6 位' : '请输入密码'}" autocomplete="${register ? 'new' : 'current'}-password">
      <button class="icon-btn" id="reveal" type="button" aria-label="显示密码" aria-pressed="false">${icon('eye', 19)}</button>
    </div></div>`;
}
function bindPassword(form) {
  const button = form.querySelector('#reveal');
  button.onclick = () => {
    const visible = form.password.type === 'password';
    form.password.type = visible ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(visible));
    button.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
    button.innerHTML = icon(visible ? 'eyeOff' : 'eye', 19);
  };
}

export async function loginView() {
  const view = document.querySelector('#view');
  view.innerHTML = authShell(`
    <div class="welcome-back"><h2>欢迎回来</h2></div>
    <p>使用学号或工号登录校脉</p>
    <div class="auth-error" role="alert" id="authError"></div>
    <form id="loginForm" autocomplete="on">
      <div class="field">
        <label for="account">学号 / 工号</label>
        <div class="password-wrap">${icon('user', 19)}
          <input class="input" id="account" name="account" placeholder="请输入学号或工号" autocomplete="username" />
        </div>
      </div>
      ${passwordField()}
      <button class="btn btn--primary btn--lg btn--block" type="submit" id="submitBtn">登录 ${icon('arrowRight',18)}</button>
    </form>
    <div class="auth-link">还没有账号？ <a class="auth-tab" data-mode="register" href="#/register">立即注册</a></div>
    <div class="demo-accounts">
      <b>选择演示身份，自动填入账号</b>
      <button type="button" class="demo-row" data-acc="2022010142" data-pwd="123456" title="林知远 · 计科 23-1 · 2022010142">${art('study-star')}学生</button>
      <button type="button" class="demo-row" data-acc="T2019007" data-pwd="123456" title="刘敏 · 学生处 · T2019007">${art('career-star')}教职工</button>
      <button type="button" class="demo-row" data-acc="admin" data-pwd="admin123" title="运营后台 · admin">${art('safe-star')}管理员</button>
    </div>
  `);

  const form = view.querySelector('#loginForm');
  const errEl = view.querySelector('#authError');
  const err = (m) => { errEl.textContent = m; errEl.classList.add('show'); };

  view.querySelectorAll('.demo-row').forEach((row) => {
    row.addEventListener('click', () => {
      view.querySelectorAll('.demo-row').forEach(btn => btn.setAttribute('aria-pressed',String(btn === row)));
      form.account.value = row.dataset.acc;
      form.password.value = row.dataset.pwd;
      errEl.classList.remove('show');
      form.password.focus();
    });
  });

  form.addEventListener('input', () => view.querySelectorAll('.demo-row').forEach(btn => btn.removeAttribute('aria-pressed')));
  bindPassword(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.classList.remove('show');
    const account = form.account.value.trim();
    const password = form.password.value;
    if (!account || !password) return err('请输入账号和密码');
    const btn = view.querySelector('#submitBtn');
    const label = btn.innerHTML;
    btn.disabled = true; btn.textContent = '登录中…';
    try {
      await post('/auth/login', { account, password });
      await loadSession();
      await refreshNotices();
      const mod = await import('../app.js');
      mod.renderTopbar(); mod.renderNav();
      navigate('/dashboard');
    } catch (e2) {
      err(e2.message);
      btn.disabled = false; btn.innerHTML = label;
    }
  });

  if (matchMedia('(pointer: fine)').matches) form.account.focus({preventScroll: true});
  return null;
}

export async function registerView() {
  const view = document.querySelector('#view');
  view.innerHTML = authShell(`
    <a class="auth-tab back-link" data-mode="login" href="#/login">← 返回登录</a>
    <h2>注册校脉</h2>
    <p>请填写学籍信息，带 * 的项目为必填项</p>
    <div class="auth-error" id="authError"></div>
    <form id="regForm">
      <div class="field"><label>学号 <span class="req">*</span></label>
        <input class="input" name="account" placeholder="4-20 位字母或数字" /></div>
      <div class="field"><label>姓名 <span class="req">*</span></label>
        <input class="input" name="name" placeholder="真实姓名" /></div>
      ${passwordField(true)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        <div class="field"><label>学院</label><input class="input" name="college" value="信息工程学院" /></div>
        <div class="field"><label>专业</label><input class="input" name="major" placeholder="如 软件工程" /></div>
        <div class="field"><label>年级</label><input class="input" name="grade" placeholder="如 2024" /></div>
        <div class="field"><label>班级</label><input class="input" name="className" placeholder="如 软工24-1班" /></div>
      </div>
      <button class="btn btn--primary btn--lg btn--block" type="submit" id="submitBtn" style="margin-top:6px">注册并登录</button>
    </form>
  `);

  const form = view.querySelector('#regForm');
  const errEl = view.querySelector('#authError');
  const err = (m) => { errEl.textContent = m; errEl.classList.add('show'); };

  bindPassword(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.classList.remove('show');
    const body = {
      account: form.account.value.trim(),
      name: form.name.value.trim(),
      password: form.password.value,
      college: form.college.value.trim(),
      major: form.major.value.trim(),
      grade: form.grade.value.trim(),
      className: form.className.value.trim(),
    };
    if (!body.account || !body.name || !body.password) return err('学号、姓名、密码为必填');
    const btn = view.querySelector('#submitBtn');
    const label = btn.innerHTML;
    btn.disabled = true; btn.textContent = '注册中…';
    try {
      await post('/auth/register', body);
      await loadSession();
      await refreshNotices();
      const mod = await import('../app.js');
      mod.renderTopbar(); mod.renderNav();
      toast('注册成功，欢迎加入校脉', 'success');
      navigate('/dashboard');
    } catch (e2) {
      err(e2.message);
      btn.disabled = false; btn.innerHTML = label;
    }
  });

  if (matchMedia('(pointer: fine)').matches) form.account.focus({preventScroll: true});
  return null;
}
