/**
 * 校脉 · 端到端冒烟测试
 * 覆盖：健康检查 → 登录 → 工作台 → 服务 → 建单 → 流转 → 评价 → 智能体 → 知识库 → 管理后台
 * 运行：node scripts/smoke.js
 */
const BASE = process.env.SMOKE_BASE || 'http://127.0.0.1:5188';

let pass = 0;
let fail = 0;
const failures = [];

function ok(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; failures.push(name); console.log(`  ✗ ${name} ${extra}`); }
}

async function req(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json; charset=utf-8';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  const setCookie = res.headers.getSetCookie?.() || [];
  return { status: res.status, data, cookie: setCookie.map((c) => c.split(';')[0]).join('; ') };
}

async function login(account, password) {
  const r = await req('/api/auth/login', { method: 'POST', body: { account, password } });
  return { cookie: r.cookie, user: r.data?.user, status: r.status };
}

async function main() {
  console.log('\n═══ 校脉 端到端冒烟测试 ═══\n');

  console.log('【1】基础连通');
  const health = await req('/api/health');
  ok('健康检查 200', health.status === 200);
  ok('数据库已连接', health.data?.ok === true, JSON.stringify(health.data));

  const page = await fetch(`${BASE}/`);
  const html = await page.text();
  ok('首页 HTML 返回', page.status === 200 && html.includes('校脉'));
  ok('样式表可访问', (await fetch(`${BASE}/css/app.css`)).status === 200);
  ok('前端入口可访问', (await fetch(`${BASE}/js/app.js`)).status === 200);
  ok('字体资源可访问', (await fetch(`${BASE}/assets/montserrat-regular.woff2`)).status === 200);

  console.log('\n【2】认证');
  const bad = await login('2022010142', 'wrongpass');
  ok('错误密码被拒绝', bad.status === 401);

  const stu = await login('2022010142', '123456');
  ok('学生登录成功', stu.status === 200 && !!stu.user);
  ok('返回中文姓名正确', stu.user?.name === '林知远', stu.user?.name);
  ok('会话 Cookie 已下发', !!stu.cookie);

  const me = await req('/api/auth/me', { cookie: stu.cookie });
  ok('/auth/me 返回用户', me.data?.user?.account === '2022010142');
  ok('/auth/me 返回工单统计', typeof me.data?.stats?.total === 'number');

  const unauth = await req('/api/tickets?scope=mine');
  ok('未登录访问工单返回 401', unauth.status === 401);

  console.log('\n【3】工作台与大厅');
  const dash = await req('/api/portal/dashboard', { cookie: stu.cookie });
  ok('工作台聚合接口正常', dash.status === 200);
  ok('工作台含平台统计', dash.data?.platform?.services > 0);
  ok('工作台含公告', Array.isArray(dash.data?.announcements) && dash.data.announcements.length > 0);
  ok('工作台含推荐问题', Array.isArray(dash.data?.recommend) && dash.data.recommend.length > 0);

  const cats = await req('/api/services/categories', { cookie: stu.cookie });
  ok('服务分类 6 类', cats.data?.categories?.length === 6, String(cats.data?.categories?.length));

  const svcs = await req('/api/services', { cookie: stu.cookie });
  ok('服务事项 ≥ 20 项', svcs.data?.services?.length >= 20, String(svcs.data?.services?.length));

  const filtered = await req('/api/services?category=it', { cookie: stu.cookie });
  ok('按分类筛选有效', filtered.data?.services?.every((s) => s.category_code === 'it'));

  const kw = await req('/api/services?keyword=报修', { cookie: stu.cookie });
  ok('关键词搜索有效', kw.data?.services?.length > 0);

  const detail = await req('/api/services/dorm-repair', { cookie: stu.cookie });
  ok('服务详情含材料清单', Array.isArray(detail.data?.service?.materials) && detail.data.service.materials.length > 0);
  ok('服务详情含流程步骤', Array.isArray(detail.data?.service?.steps) && detail.data.service.steps.length > 0);
  ok('服务详情含表单 schema', Array.isArray(detail.data?.service?.form_schema) && detail.data.service.form_schema.length > 0);

  console.log('\n【4】工单全流程');
  const create = await req('/api/tickets', {
    method: 'POST', cookie: stu.cookie,
    body: {
      serviceCode: 'cert-reissue',
      title: '冒烟测试：补办学生证',
      content: '用于自动化验证的工单，请忽略。',
      formData: { type: '学生证补办', reason: '卡片消磁' },
      priority: 'normal',
    },
  });
  ok('创建工单成功', create.status === 201 && !!create.data?.ticket);
  const tid = create.data?.ticket?.id;
  ok('工单编号格式正确', /^XM\d{8}\d{3}$/.test(create.data?.ticket?.ticket_no || ''), create.data?.ticket?.ticket_no);
  ok('新建工单状态为待受理', create.data?.ticket?.status === 'submitted');

  const mine = await req('/api/tickets?scope=mine', { cookie: stu.cookie });
  ok('我的工单列表包含新工单', mine.data?.tickets?.some((t) => t.id === tid));

  const tdetail = await req(`/api/tickets/${tid}`, { cookie: stu.cookie });
  ok('工单详情可读取', tdetail.status === 200);
  ok('流转轨迹含派单记录', tdetail.data?.events?.some((e) => e.action === 'dispatch'));

  const stuAccept = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: stu.cookie, body: { action: 'accept' } });
  ok('学生不能受理工单（403）', stuAccept.status === 403);

  const comment = await req(`/api/tickets/${tid}/comment`, { method: 'POST', cookie: stu.cookie, body: { note: '补充：已上传照片' } });
  ok('学生可追加说明', comment.status === 200);

  const urge = await req(`/api/tickets/${tid}/urge`, { method: 'POST', cookie: stu.cookie, body: {} });
  ok('学生可催办', urge.status === 200);

  const staff = await login('T2019007', '123456');
  ok('教职工登录成功', staff.status === 200 && staff.user?.role === 'staff');

  const sdetail = await req(`/api/tickets/${tid}`, { cookie: staff.cookie });
  ok('教职工可查看非本人工单', sdetail.status === 200);
  ok('教职工具备受理权限', sdetail.data?.can?.dispatch === true);

  const accept = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: staff.cookie, body: { action: 'accept', note: '已受理' } });
  ok('受理工单成功', accept.status === 200 && accept.data?.ticket?.status === 'accepted');

  const invalid = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: staff.cookie, body: { action: 'accept' } });
  ok('非法规避状态机被拒绝', invalid.status === 400);

  const process2 = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: staff.cookie, body: { action: 'process', note: '开始制证' } });
  ok('开始办理成功', process2.data?.ticket?.status === 'processing');

  const needInfo = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: staff.cookie, body: { action: 'need_info', note: '请补充白底照片' } });
  ok('要求补充材料成功', needInfo.data?.ticket?.status === 'need_info');

  const resume = await req(`/api/tickets/${tid}/comment`, { method: 'POST', cookie: stu.cookie, body: { note: '照片已重新上传' } });
  ok('补充后自动恢复办理中', resume.data?.ticket?.status === 'processing', resume.data?.ticket?.status);

  const finish = await req(`/api/tickets/${tid}/action`, { method: 'POST', cookie: staff.cookie, body: { action: 'finish', note: '已补办完成，请到 A208 领取' } });
  ok('办结成功', finish.data?.ticket?.status === 'done');
  ok('办结时间已写入', !!finish.data?.ticket?.finished_at);

  const rate = await req(`/api/tickets/${tid}/rate`, { method: 'POST', cookie: stu.cookie, body: { rating: 5, text: '测试评价' } });
  ok('学生可评价', rate.status === 200);

  const reRate = await req(`/api/tickets/${tid}/rate`, { method: 'POST', cookie: stu.cookie, body: { rating: 4 } });
  ok('重复评价被拒绝', reRate.status === 400);

  const after = await req(`/api/tickets/${tid}`, { cookie: stu.cookie });
  ok('评价已保存', after.data?.ticket?.rating === 5, String(after.data?.ticket?.rating));
  ok('轨迹含全部流转节点', after.data?.events?.length >= 8, String(after.data?.events?.length));

  console.log('\n【5】智能体');
  const agents = await req('/api/agents', { cookie: stu.cookie });
  ok('六大赛道智能体齐备', agents.data?.agents?.length === 6, String(agents.data?.agents?.length));
  ok('智能体含系统提示词', agents.data?.agents?.every((a) => a.system_prompt && a.system_prompt.length > 30));

  const sess = await req('/api/agents/campus-star/sessions', { method: 'POST', cookie: stu.cookie, body: {} });
  ok('创建会话成功', sess.status === 201);
  const sid = sess.data?.session?.id;
  ok('会话含开场白', sess.data?.messages?.length === 1);

  const q1 = await req(`/api/agents/sessions/${sid}/messages`, { method: 'POST', cookie: stu.cookie, body: { content: '补办学生证需要哪些材料？' } });
  ok('办事类提问得到回答', q1.status === 200 && q1.data?.message?.content?.length > 60);
  ok('回答命中正确服务', /学生证/.test(q1.data?.message?.content || ''), (q1.data?.message?.content || '').slice(0, 40));
  ok('回答带引用', q1.data?.message?.citations?.length > 0);
  ok('回答带一键建单动作', q1.data?.message?.actions?.some((a) => a.type === 'create_ticket'));

  const q2 = await req(`/api/agents/sessions/${sid}/messages`, { method: 'POST', cookie: stu.cookie, body: { content: '宿舍水管漏水怎么报修？' } });
  ok('第二问仍可作答', q2.status === 200 && q2.data?.message?.content?.length > 60);

  const q3 = await req('/api/agents/campus-star/sessions', { method: 'POST', cookie: stu.cookie, body: {} });
  const sid3 = q3.data.session.id;
  const askSafety = await req(`/api/agents/sessions/${sid3}/messages`, { method: 'POST', cookie: stu.cookie, body: { content: '刷单返利是诈骗吗' } });
  ok('反诈提问有答案', /诈骗|刷单/.test(askSafety.data?.message?.content || ''));

  const greet = await req(`/api/agents/sessions/${sid3}/messages`, { method: 'POST', cookie: stu.cookie, body: { content: '你好' } });
  ok('问候返回人设开场白', greet.status === 200 && greet.data.message.content.length > 20);

  const longQ = await req(`/api/agents/sessions/${sid3}/messages`, { method: 'POST', cookie: stu.cookie, body: { content: 'x'.repeat(2500) } });
  ok('超长提问被拒绝', longQ.status === 400);

  const sessions = await req('/api/agents/campus-star/sessions', { cookie: stu.cookie });
  ok('会话列表可读取', sessions.status === 200 && sessions.data?.sessions?.length >= 1);

  const stu2 = await login('2022010143', '123456');
  const cross = await req(`/api/agents/sessions/${sid}`, { cookie: stu2.cookie });
  ok('跨用户会话不可越权访问', cross.status === 404);

  console.log('\n【6】知识库');
  const kbList = await req('/api/kb', { cookie: stu.cookie });
  ok('知识库文章 ≥ 12 篇', kbList.data?.articles?.length >= 12, String(kbList.data?.articles?.length));
  ok('知识库含热门文章', kbList.data?.hot?.length > 0);

  const kbSearch = await req('/api/kb/search?q=反诈', { cookie: stu.cookie });
  ok('知识库检索有结果', kbSearch.data?.results?.length > 0);

  const kbCats = await req('/api/kb/categories', { cookie: stu.cookie });
  ok('知识库分类统计正常', kbCats.data?.categories?.length > 4);

  const article = await req(`/api/kb/${kbList.data.articles[0].id}`, { cookie: stu.cookie });
  ok('文章详情可读', article.status === 200 && article.data?.article?.content?.length > 100);
  ok('文章含相关阅读', Array.isArray(article.data?.related));

  const helpful = await req(`/api/kb/${kbList.data.articles[0].id}/helpful`, { method: 'POST', cookie: stu.cookie, body: {} });
  ok('点赞有用生效', helpful.status === 200);

  const faqs = await req('/api/kb/hot-faqs', { cookie: stu.cookie });
  ok('热门问答 ≥ 10 条', faqs.data?.faqs?.length >= 10);

  console.log('\n【7】大赛');
  const contest = await req('/api/portal/contest', { cookie: stu.cookie });
  ok('大赛队伍数据可读', contest.data?.teams?.length >= 10);
  ok('存在已评分队伍', contest.data?.teams?.some((t) => t.score_total !== null));
  const ranked = contest.data.teams.filter((t) => t.rank_no);
  ok('排名已生成', ranked.length > 0 && ranked[0].rank_no === 1);
  ok('评分按权重合成', (() => {
    const t = contest.data.teams.find((x) => x.score_total !== null);
    if (!t) return false;
    const calc = t.score_idea * 0.25 + t.score_tech * 0.30 + t.score_complete * 0.20 + t.score_speech * 0.15 + t.score_safety * 0.10;
    return Math.abs(calc - Number(t.score_total)) < 0.02;
  })());

  console.log('\n【8】管理后台');
  const forbid = await req('/api/admin/overview', { cookie: stu.cookie });
  ok('学生访问后台被拒绝（403）', forbid.status === 403);

  const admin = await login('admin', 'admin123');
  ok('管理员登录成功', admin.status === 200 && admin.user?.role === 'admin');

  const ov = await req('/api/admin/overview', { cookie: admin.cookie });
  ok('后台总览可读', ov.status === 200);
  ok('总览含工单卡片', ov.data?.cards?.tickets_total > 0);
  ok('总览含趋势数据', Array.isArray(ov.data?.trend));
  ok('总览含状态分布', ov.data?.byStatus?.length > 0);
  ok('总览含承办人工作量', ov.data?.workload?.length > 0);

  const at = await req('/api/admin/tickets?size=5', { cookie: admin.cookie });
  ok('后台工单列表可读', at.data?.tickets?.length > 0);

  const asvc = await req('/api/admin/services', { cookie: admin.cookie });
  ok('后台服务列表可读', asvc.data?.services?.length >= 20);

  const upd = await req(`/api/admin/services/${asvc.data.services[0].id}`, { method: 'PATCH', cookie: admin.cookie, body: { hot: 99 } });
  ok('服务更新成功', upd.status === 200);

  const akb = await req('/api/admin/kb', { cookie: admin.cookie });
  ok('后台知识库列表可读', akb.data?.articles?.length >= 12);

  const addKb = await req('/api/admin/kb', {
    method: 'POST', cookie: admin.cookie,
    body: { title: '冒烟测试文章', category: '智慧校园', summary: '测试', content: '# 测试\n\n这是自动化测试写入的文章。', tags: ['测试'] },
  });
  ok('新建知识库文章成功', addKb.status === 201);
  const delKb = await req(`/api/admin/kb/${addKb.data.id}`, { method: 'DELETE', cookie: admin.cookie });
  ok('下线知识库文章成功', delKb.status === 200);

  const au = await req('/api/admin/users', { cookie: admin.cookie });
  ok('后台用户列表可读', au.data?.users?.length >= 14);

  const act = await req('/api/admin/contest', { cookie: admin.cookie });
  ok('后台大赛列表可读', act.data?.teams?.length >= 10);

  const target = act.data.teams.find((t) => t.team_no === 'XM-T011');
  if (target) {
    const score = await req(`/api/admin/contest/${target.id}`, {
      method: 'PATCH', cookie: admin.cookie,
      body: { score_idea: 80, score_tech: 85, score_complete: 82, score_speech: 78, score_safety: 88 },
    });
    ok('后台评分保存成功', score.status === 200 && score.data?.team?.score_total > 0);
    const expect = 80 * 0.25 + 85 * 0.3 + 82 * 0.2 + 78 * 0.15 + 88 * 0.1;
    ok('总分计算准确', Math.abs(Number(score.data.team.score_total) - expect) < 0.02,
      `${score.data.team.score_total} vs ${expect}`);
  } else {
    ok('找到待评分队伍', false);
  }

  const audit = await req('/api/admin/audit', { cookie: admin.cookie });
  ok('审计日志可读', audit.data?.logs?.length > 0);

  const fbs = await req('/api/admin/feedbacks', { cookie: admin.cookie });
  ok('反馈列表可读', Array.isArray(fbs.data?.feedbacks));

  const fb = await req('/api/portal/feedback', { method: 'POST', body: { type: 'bug', content: '自动化测试反馈内容' } });
  ok('公开反馈接口可提交', fb.status === 201);

  console.log('\n【9】安全与边界');
  const badJson = await fetch(`${BASE}/api/tickets`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: stu.cookie }, body: '{bad',
  });
  ok('非法 JSON 不返回 500', badJson.status < 500, String(badJson.status));

  const notFound = await req('/api/nonexistent', { cookie: stu.cookie });
  ok('未知接口返回 404', notFound.status === 404);

  const xss = await req('/api/tickets', {
    method: 'POST', cookie: stu.cookie,
    body: { title: '<script>alert(1)</script>测试标题', content: '内容内容内容内容', serviceCode: 'dorm-repair' },
  });
  ok('含脚本标记的工单可创建', xss.status === 201);
  const xssRead = await req(`/api/tickets/${xss.data.ticket.id}`, { cookie: stu.cookie });
  ok('工单原样存储（前端转义）', xssRead.data?.ticket?.title?.includes('<script>'));
  await req(`/api/tickets/${xss.data.ticket.id}/action`, { method: 'POST', cookie: stu.cookie, body: { action: 'cancel' } });

  const badRate = await req(`/api/tickets/${tid}/rate`, { method: 'POST', cookie: stu.cookie, body: { rating: 9 } });
  ok('越界评分被拒绝', badRate.status === 400);

  const logouts = await req('/api/auth/logout', { method: 'POST', cookie: stu.cookie });
  ok('登出成功', logouts.status === 200);

  console.log('\n════════════════════════════════');
  console.log(`  通过 ${pass} 项　失败 ${fail} 项`);
  if (fail) {
    console.log('\n  失败项：');
    failures.forEach((f) => console.log(`   - ${f}`));
  }
  console.log('════════════════════════════════\n');
}

main().then(() => {
  process.exitCode = fail ? 1 : 0;
  setTimeout(() => { process.exit(fail ? 1 : 0); }, 150);
}).catch((e) => {
  console.error('\n测试异常终止：', e);
  process.exit(1);
});
