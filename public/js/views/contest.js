import { art } from '../art.js';
import { esc, h, icon, get, navigate, fmtDate, loadingRow, toast, openModal, closeModal } from '../core.js';

const TRACKS = [
  { code: 'study', name: '学业星', sub: '专业课智能助教', icon: 'book', hue: 'iris',
    desc: '课程答疑、知识点梳理、习题讲解、考前自测，支撑课堂学习与自主复习。' },
  { code: 'code', name: '码力星', sub: '软件实训智能体', icon: 'code', hue: 'sage',
    desc: 'Java / Web / 数据库 / 移动开发实训：代码解读、缺陷检测、重构建议、项目预审。' },
  { code: 'safe', name: '安全星', sub: '网络与数据安全', icon: 'shield', hue: 'rose',
    desc: '代码安全审计、数据合规自查、校园电信反诈、个人信息保护科普。' },
  { code: 'career', name: '职途星', sub: 'AI 求职就业助手', icon: 'briefcase', hue: 'amber',
    desc: '技术简历诊断、编程面试模拟、岗位匹配、笔试刷题、求职避坑指导。' },
  { code: 'scene', name: '场景星', sub: '智慧校园 AI+ 场景', icon: 'pulse', hue: 'sky',
    desc: '结合物联网感知数据与校园运维，面向能耗、巡检、环境监测等场景。电信重点孵化赛道。' },
  { code: 'campus', name: '校园星', sub: '校园事务办事助手', icon: 'compass', hue: 'clay',
    desc: '整合教务、后勤、奖助等办事流程、材料清单与常见咨询，轻量化办事问答（适合低年级入门）。' },
];

const SCHEDULE = [
  { date: '11.26 – 11.30', title: '宣传报名', desc: '发布通知、校内宣讲、报名系统开放，收集参赛队伍信息' },
  { date: '12.03', title: '赛前培训', desc: '智能体原理、TeleAgent 平台操作、校园场景案例演示；发放试用账号' },
  { date: '12.05 – 12.16', title: '作品创作', desc: '需求调研与作品创作，答疑通道与技术交流群全程支持' },
  { date: '12.17', title: '初赛评审', desc: '提交作品说明材料，材料评审产生 20 支晋级队伍' },
  { date: '12.24', title: '现场决赛', desc: '实操演示 + 方案讲解 + 专家答辩，现场打分并颁奖' },
];

// The event is scheduled in China Standard Time. Only mark the actual event days.
const today = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit',year:'numeric' }).format(new Date());
for (const stage of SCHEDULE) {
  const dates = stage.date.split(' – ').map(d => '2026-' + d.replace('.', '-'));
  stage.state = today > dates.at(-1) ? 'done' : today < dates[0] ? 'upcoming' : 'active';
}

const CRITERIA = [
  { name: '创意与主题', weight: 25, desc: '选题契合校园场景，立意新颖，有明确的现实需求与价值' },
  { name: '技术实现', weight: 30, desc: '智能体功能完整、运行流畅、操作简便，展示规范' },
  { name: '作品完整度', weight: 20, desc: '作品结构完整，方案设计科学合理，成果可落地、可推广' },
  { name: '表达与答辩', weight: 15, desc: 'PPT 呈现清晰，讲解流畅，答辩逻辑严密，回答问题到位' },
  { name: '安全与合规', weight: 10, desc: '内容健康，注重隐私保护与数据安全，符合相关要求' },
];

const AWARDS = [
  { name: '一等奖', n: '1 名', prize: '获奖证书 + 价值 3000 元奖品（电信云 pad+、花卷聆记等）', cls: 'top1' },
  { name: '二等奖', n: '3 名', prize: '获奖证书 + 价值 1500 元奖品（花卷聆记、随身虹 IFI 等）', cls: 'top2' },
  { name: '三等奖', n: '6 名', prize: '获奖证书 + 价值 1000 元奖品（随身 WIFI 充电宝 + TeleAgent 会员半年）', cls: 'top3' },
  { name: '优秀奖', n: '10 名', prize: '获奖证书 + 随身 WIFI 充电宝（10000mAh / 22.5W 快充）', cls: '' },
  { name: '优秀指导老师奖', n: '10 名', prize: '获奖证书 + 随身 WIFI 充电宝', cls: '' },
  { name: '创新实践证书', n: '若干', prize: '参赛证书（所有参赛人员）', cls: '' },
];

export async function contestView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page contest-page">
    <header class="festival">
      <div><strong>电信杯　/　TELEAGENT</strong>
        <h1>星辰超级智能体大赛</h1>
        <p>郑州升达经贸管理学院信息工程学院 × 中国电信郑州分公司</p>
        <div class="festival-actions">
          <a class="btn" href="#/agents">${icon('chat', 14)}体验赛道助手</a>
          <button class="btn btn--primary" id="signupBtn">${icon('file', 14)}${SCHEDULE[0].state === 'done' ? '报名说明' : '报名参赛'}</button>
        </div>
      </div>
    </header>

    <div class="card card--pad" style="background:linear-gradient(180deg,#fff,var(--xm-paper-50))">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;background:var(--border-l1);border-radius:12px;overflow:hidden;border:1px solid var(--border-l1)">
        ${[
          ['主办单位', '信息工程学院 · 中国电信郑州分公司'],
          ['参赛对象', '全体在校学生，专业不限'],
          ['组队方式', '每队 ≤ 3 人，可跨年级跨学院'],
          ['决赛时间', '2026 年 12 月 24 日'],
        ].map(([k, v]) => `<div style="background:#fff;padding:14px 16px">
          <div style="font-size:11px;color:var(--label-caption);margin-bottom:4px">${k}</div>
          <div style="font-size:13px;font-weight:500">${esc(v)}</div>
        </div>`).join('')}
      </div>
    </div>

    <div class="section-head"><h2>六大赛道</h2><span class="chip chip--outline">点击体验对应智能体</span></div>
    <div class="track-grid" id="trackGrid"></div>

    <div class="section-head"><h2>赛程安排</h2></div>
    <div class="card card--pad">
      <div class="timeline">
        ${SCHEDULE.map((s, i) => `
          <div class="tl-item ${s.state === 'active' ? 'is-last' : ''}" style="padding-bottom:${i === SCHEDULE.length - 1 ? '0' : '20px'}">
            <div class="tl-rail">
              <span class="tl-dot" style="${s.state === 'active' ? 'background:var(--accent);box-shadow:0 0 0 1px var(--accent-border);width:11px;height:11px' : s.state === 'done' ? 'background:var(--xm-clay-300)' : ''}"></span>
              <span class="tl-line"></span>
            </div>
            <div class="tl-body">
              <div class="tl-body__head">
                <b>${esc(s.title)}</b>
                <span class="chip chip--outline">${esc(s.date)}</span>
                ${s.state === 'active' ? '<span class="chip chip--accent">进行中</span>' : ''}
              </div>
              <p>${esc(s.desc)}</p>
            </div>
          </div>`).join('')}
      </div>
    </div>

    <div class="split" style="margin-top:8px">
      <div>
        <div class="section-head"><h2>评审标准</h2><span class="chip chip--outline">满分 100 分</span></div>
        <div class="card card--pad">
          <div class="bar-chart">
            ${CRITERIA.map((c) => `
              <div class="bar-row" style="grid-template-columns:78px minmax(0,1fr) 38px">
                <span class="bar-row__label">${esc(c.name)}</span>
                <span class="bar-row__track"><i class="bar-row__fill" style="width:${c.weight * 3.2}%"></i></span>
                <span class="bar-row__val">${c.weight}%</span>
              </div>
              <div style="font-size:11.5px;color:var(--label-tertiary);margin:-4px 0 4px 88px">${esc(c.desc)}</div>`).join('')}
          </div>
        </div>
      </div>
      <div>
        <div class="section-head"><h2>奖项设置</h2></div>
        <div class="card">
          <div class="rows">
            ${AWARDS.map((a) => `
              <div class="row-item" style="align-items:flex-start">
                <span class="rank-no ${a.cls}" style="width:26px;height:26px;flex:0 0 auto;margin-top:2px">${esc(a.n.replace(/[^0-9]/g, '') || '证')}</span>
                <div class="row-item__main">
                  <b>${esc(a.name)}<span style="font-weight:400;color:var(--label-tertiary);font-size:11.5px"> · ${esc(a.n)}</span></b>
                  <span style="white-space:normal">${esc(a.prize)}</span>
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>
    </div>

    <div class="section-head"><h2>决赛排行榜</h2><span class="chip chip--outline" id="rankNote">加载中…</span></div>
    <div class="card" id="rankWrap" style="overflow:auto">${loadingRow('加载队伍数据…')}</div>

    <div class="card card--pad" style="margin-top:24px;background:var(--accent-soft);border-color:var(--accent-border)">
      <div style="display:flex;gap:12px;align-items:flex-start">
        ${icon('info', 18)}
        <div style="font-size:12.5px;color:var(--xm-clay-700);line-height:1.75">
          <b style="display:block;margin-bottom:4px">关于本平台与大赛的关系</b>
          你现在使用的「校脉」正是本次大赛 <b>校园星</b> 赛道的示范作品：它把 21 项校园服务的材料清单、办理流程与表单结构化，
          并通过知识库检索 + 智能体编排实现"说一句话就能办事"。六大赛道的智能体均可在「智能问答」中体验，
          其系统提示词与检索范围对参赛队伍公开，可作为作品的对照基线。
        </div>
      </div>
    </div>
  </div>`;

  // 赛道卡片
  document.querySelector('#trackGrid').innerHTML = TRACKS.map((t) => `
    <div class="track-card" data-track="${t.code}" style="cursor:pointer">
      <div class="track-card__top">
        ${art(t.code+'-star')}
        <div><b>${esc(t.name)}</b><div style="font-size:11px;color:var(--label-tertiary)">${esc(t.sub)}</div></div>
      </div>
      <p>${esc(t.desc)}</p>
      <div class="track-card__n" id="tc_${t.code}">—</div>
    </div>`).join('');
  document.querySelectorAll('[data-track]').forEach((el) => {
    el.addEventListener('click', () => {
      const map = { study: 'study-star', code: 'code-star', safe: 'safe-star', career: 'career-star', scene: 'scene-star', campus: 'campus-star' };
      navigate(`/agents/${map[el.dataset.track]}`);
    });
  });

  document.querySelector('#signupBtn').addEventListener('click', () => {
    openModal({
      title: '大赛报名',
      subtitle: '报名时间为 2026 年 11 月 26 日至 30 日',
      body: `<div style="font-size:13px;color:var(--label-secondary);line-height:1.85">
        <p style="margin-bottom:12px">${SCHEDULE[0].state === 'done' ? '本届报名已结束。' : ''}线上报名需提交以下材料。</p>
        <ul style="padding-left:20px;margin-bottom:14px">
          <li>作品主题方向（六大赛道之一）</li>
          <li>团队成员信息（≤ 3 人，含主创人员）</li>
          <li>指导教师（1 名，可选）</li>
          <li>作品名称与一句话简介</li>
        </ul>
        <div class="mat" style="align-items:center">
          ${icon('external', 15)}
          <div style="flex:1"><b>报名链接</b><span>https://f.wps.cn/g/C4TJ7XEw/</span></div>
          <a class="btn btn--sm btn--primary" href="https://f.wps.cn/g/C4TJ7XEw/" target="_blank" rel="noopener">${SCHEDULE[0].state === 'done' ? '查看原表' : '去报名'}</a>
        </div>
        <div class="mat" style="align-items:center;margin-top:8px">
          ${icon('file', 15)}
          <div style="flex:1"><b>作品上传</b><span>https://f.wps.cn/g/YaYatOG5/</span></div>
          <a class="btn btn--sm" href="https://f.wps.cn/g/YaYatOG5/" target="_blank" rel="noopener">去上传</a>
        </div>
        <div class="divider"></div>
        <div style="font-size:12px;color:var(--label-tertiary);line-height:1.9">
          咨询联系人：李虎 17335773066（电话/微信）<br>
          刘老师 17398983233<br>
          活动最终解释权归主办单位所有。
        </div>
      </div>`,
      footer: h('button', { class: 'btn', text: '关闭', onclick: closeModal }),
    });
  });

  // 排行榜
  try {
    const r = await get('/portal/contest');
    const scored = r.teams.filter((t) => t.score_total !== null);
    document.querySelector('#rankNote').textContent = `${r.teams.length} 支队伍报名 · ${scored.length} 支已评分`;

    // 各赛道队伍数
    const byTrack = {};
    r.teams.forEach((t) => { byTrack[t.track_code] = (byTrack[t.track_code] || 0) + 1; });
    TRACKS.forEach((t) => {
      const el = document.getElementById(`tc_${t.code}`);
      if (el) el.textContent = `${byTrack[t.code] || 0} 支队伍参赛`;
    });

    if (!r.teams.length) {
      document.querySelector('#rankWrap').innerHTML = `<div class="empty"><b>暂无队伍数据</b></div>`;
      return;
    }

    document.querySelector('#rankWrap').innerHTML = `
      <table class="rank-table">
        <thead><tr>
          <th style="width:56px">排名</th><th>队伍 / 作品</th><th>赛道</th>
          <th>主创</th><th>指导教师</th>
          <th style="width:120px">综合得分</th><th style="width:90px">阶段</th>
        </tr></thead>
        <tbody>
          ${r.teams.map((t, i) => {
            const scored_ = t.score_total !== null;
            const rank = t.rank_no || '—';
            const cls = t.rank_no === 1 ? 'top1' : t.rank_no === 2 ? 'top2' : t.rank_no === 3 ? 'top3' : '';
            return `<tr>
              <td><span class="rank-no ${cls}">${scored_ ? rank : '—'}</span></td>
              <td>
                <div style="font-weight:500">${esc(t.name)}</div>
                <div style="font-size:11.5px;color:var(--label-tertiary);margin-top:2px">${esc(t.project)}</div>
              </td>
              <td><span class="chip chip--outline">${esc(t.track)}</span></td>
              <td>${esc(t.leader)}</td>
              <td>${esc(t.advisor || '—')}</td>
              <td>
                ${scored_ ? `<div style="display:flex;align-items:center;gap:8px">
                  <span style="font-variant-numeric:tabular-nums;font-weight:600">${Number(t.score_total).toFixed(1)}</span>
                  <span class="score-bar"><i style="width:${Number(t.score_total)}%"></i></span>
                </div>` : '<span style="color:var(--label-caption);font-size:11.5px">未评分</span>'}
              </td>
              <td><span class="chip ${t.stage === 'final' ? 'chip--accent' : t.stage === 'prelim' ? 'chip--info' : 'chip--neutral'}">
                ${{ final: '决赛', prelim: '初赛', signup: '已报名', award: '已获奖' }[t.stage] || t.stage}</span></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    document.querySelector('#rankWrap').innerHTML = `<div class="empty"><b>加载失败</b><span>${esc(e.message)}</span></div>`;
  }

  return null;
}

function hueBg(hue) {
  return { clay: 'background:var(--xm-clay-50);color:var(--xm-clay-500)',
    iris: 'background:var(--xm-iris-100);color:var(--xm-iris-500)',
    sage: 'background:var(--xm-sage-100);color:var(--xm-sage-500)',
    rose: 'background:var(--xm-rose-100);color:var(--xm-rose-500)',
    amber: 'background:var(--xm-amber-100);color:var(--xm-amber-500)',
    sky: 'background:var(--xm-sky-100);color:var(--xm-sky-500)' }[hue] || 'background:var(--xm-clay-50);color:var(--xm-clay-500)';
}
