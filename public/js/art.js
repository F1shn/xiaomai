import { icon } from './core.js';

// Shared artwork for service cards, navigation, tickets and assistant conversations.
const glyphs = {
  academic: 'cap',
  aid: 'medal',
  life: 'home2',
  it: 'network',
  career: 'briefcase',
  safety: 'shieldCheck',
  community: 'users',
  'grade-report': 'transcript',
  'dorm-repair': 'tools',
  'campus-net': 'network',
  'scholarship-apply': 'medal',
  'leave-apply': 'planner',
  'resume-clinic': 'resume',
  'anti-fraud': 'shieldCheck',
  'library-seat': 'openBook',
  'card-recharge': 'card',
  'loan-confirm': 'checklist',
  'work-study': 'briefcase',
  'course-change': 'swap',
  'cert-reissue': 'card',
  'dorm-change': 'building',
  'email-account': 'mail',
  'express-pickup': 'package',
  'intern-recommend': 'briefcase',
  'lab-safety': 'alert',
  'lost-found': 'search',
  'startup-incubator': 'trend',
  'system-access': 'lock',
  'campus-forum': 'users',
  'secondhand-market': 'package',
  'campus-star': 'stars',
  'study-star': 'cap',
  'code-star': 'code',
  'safe-star': 'shieldCheck',
  'scene-star': 'pulse',
  'career-star': 'briefcase',
  agents: 'stars',
  tickets: 'checklist',
  dashboard: 'home',
  kb: 'openBook',
  hall: 'grid',
  market: 'package',
  forum: 'chat',
  about: 'info',
  admin: 'layers',
  campus: 'route',
  contest: 'trophy',
  orbit: 'stars',
  awards: 'trophy',
  shelf: 'openBook',
  desk: 'grid',
};
export function art(key, fallback = 'tickets') {
  const glyph = Object.hasOwn(glyphs, key)
    ? glyphs[key]
    : Object.hasOwn(glyphs, fallback)
      ? glyphs[fallback]
      : 'file';
  return icon(glyph, 24, 'art glyph-' + glyph);
}
// Older requests could have a duplicate suffix added by the form.
export function ticketTitle(t) {
  return t.title === t.service_name + '申请' && t.service_name?.endsWith('申请') ? t.service_name : t.title;
}
export function ticketArt(t) {
  if (Object.hasOwn(glyphs, t.service_code)) return art(t.service_code);
  const title = `${t.service_name || ''} ${t.title || ''}`;
  const match = [
    ['调换', 'dorm-change'],
    ['实习', 'intern-recommend'],
    ['简历', 'resume-clinic'],
    ['校园网', 'campus-net'],
    ['宿舍', 'dorm-repair'],
    ['图书馆', 'library-seat'],
    ['请假', 'leave-apply'],
    ['成绩单', 'grade-report'],
    ['奖学金', 'scholarship-apply'],
  ].find(([keyword]) => title.includes(keyword));
  return art(match?.[1]);
}
export function questionBox(placeholder) {
  return `<form class="ask-field"><span>${art('campus-star')}</span><input required maxlength="2000" placeholder="${placeholder}" aria-label="向校园星提问"><button class="btn btn--primary">提问 <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M6 5h13v13"/></svg></button></form>`;
}
