import { get } from './core.js';

/** 全局会话状态（独立模块，避免与 app.js 形成循环依赖） */
export const state = {
  user: null,
  stats: null,
};

export async function loadSession() {
  try {
    const r = await get('/auth/me');
    state.user = r.user;
    state.stats = r.stats;
  } catch {
    state.user = null;
    state.stats = null;
  }
  return state;
}

export function setUser(user) {
  state.user = user;
}

export function roleLabel(u) {
  if (!u) return '';
  if (u.role === 'admin') return '平台管理员';
  if (u.role === 'staff') return u.department || '教职工';
  return u.class_name || u.major || '在校学生';
}

export function isStaff() {
  return state.user && (state.user.role === 'admin' || state.user.role === 'staff');
}
