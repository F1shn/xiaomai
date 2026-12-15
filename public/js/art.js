// Artwork is local. Unknown services created by staff inherit the category illustration.
const categories = {academic:'grade-report', aid:'scholarship-apply', life:'dorm-change', it:'campus-net', career:'resume-clinic', safety:'anti-fraud'};
const names = new Set([
  'about',
  'admin',
  'anti-fraud',
  'awards',
  'bird',
  'campus-net',
  'campus-star',
  'campus',
  'cap',
  'card-recharge',
  'career-star',
  'cert-reissue',
  'code-star',
  'contest',
  'course-change',
  'dashboard',
  'desk',
  'dorm-change',
  'dorm-repair',
  'email-account',
  'express-pickup',
  'grade-report',
  'hall',
  'intern-recommend',
  'kb',
  'lab-safety',
  'leave-apply',
  'library-seat',
  'loan-confirm',
  'lost-found',
  'orbit',
  'resume-clinic',
  'safe-star',
  'scene-star',
  'scholarship-apply',
  'shelf',
  'startup-incubator',
  'study-star',
  'system-access',
  'tickets',
  'tower',
  'work-study',
]);
export function art(key, fallback = 'tickets') {
  const name = names.has(key) ? key : (categories[fallback] || (names.has(fallback) ? fallback : 'tickets'));
  return `<img class="art" src="/assets/studio/${name}.svg" alt="" draggable="false">`;
}
export function ticketArt(t) {
  if (names.has(t.service_code)) return art(t.service_code);
  const title = `${t.service_name || ''} ${t.title || ''}`;
  const match = [['实习','intern-recommend'],['简历','resume-clinic'],['校园网','campus-net'],['宿舍','dorm-repair'],['图书馆','library-seat'],['请假','leave-apply'],['成绩单','grade-report'],['奖学金','scholarship-apply']].find(([keyword])=>title.includes(keyword));
  return art(match?.[1]);
}
export function questionBox(placeholder) {
  return `<form class="ask-field"><span>${art('campus-star')}</span><input required maxlength="2000" placeholder="${placeholder}" aria-label="向校园星提问"><button class="btn btn--primary">问一问 <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M6 5h13v13"/></svg></button></form>`;
}
