import { art } from '../art.js';
import { icon } from '../core.js';

const features = [
  ['hall', '办事大厅', '出发前确认材料、地点和办理时限。支持线上办理的事项，可直接提交申请。'],
  ['tickets', '工单进度', '查看每一步的处理记录，补交材料、回复经办人，或在办结后评价服务。'],
  ['agents', '智能问答', '用自己的话描述问题。校园星会检索校内资料，你可以继续追问或查看引用。'],
  ['campus', '校园地图', '选择起点和终点，比较步行路线，也可以按类别查找教学楼和生活设施。'],
  ['forum', '校园论坛', '按话题浏览动态，分享学习经验、发起活动，或向同学求助。'],
  ['market', '旧物交易', '发布闲置，按分类和价格查找物品，在站内与买卖双方约定交易地点。'],
];

export async function aboutView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page story">
    <div class="about-intro">
      <div class="postmark"><img src="/assets/mark.svg" alt=""><b>校脉</b><span>XIAOMAI</span></div>
      <h1>关于校脉</h1>
      <p>从查找办事窗口到追踪申请进度，校脉把升达师生日常用到的服务放在一起。项目由郑州升达经贸管理学院信息工程学院学生团队开发，参加「电信杯」星辰超级智能体大赛校园星赛道。</p>
    </div>
    <div class="section-head"><h2>探索校园服务</h2></div>
    <div class="svc-grid">
      ${features.map(([key,title,desc]) => `
        <a class="card card--pad" href="#/${key}">
          ${art(key)}<b>${title} ${icon('arrowRight',16)}</b>
          <p>${desc}</p>
        </a>`).join('')}
    </div>
    <div class="section-head"><h2>关于演示数据</h2></div>
    <div class="card card--pad">
      <p>示例账号、工单和联系方式用于展示操作流程。站内办事指南和智能问答供参考，实际材料、金额和时限请以承办部门最新通知为准。</p>
      <p>校园主视觉由 AI 生成。地图为校区示意图，步行路线请结合现场指引使用。</p>
    </div>

    <div class="section-head"><h2>主办与共建</h2></div>
    <div class="card card--pad">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;font-size:12.5px;color:var(--label-secondary);line-height:1.85">
        <div><b style="display:block;color:var(--label-primary);margin-bottom:4px">主办单位</b>
          郑州升达经贸管理学院信息工程学院<br>中国电信股份有限公司郑州分公司</div>
        <div><b style="display:block;color:var(--label-primary);margin-bottom:4px">协办单位</b>
          学生处、就业指导中心<br>创新创业学院、信息处</div>
        <div><b style="display:block;color:var(--label-primary);margin-bottom:4px">技术保障</b>
          TeleAgent 星辰超级智能体平台<br>中国电信龙湖分公司</div>
      </div>
    </div>

    <div style="height:36px"></div>
    <div style="text-align:center;font-size:11.5px;color:var(--label-caption);line-height:1.9">
      校脉 Xiaomai Campus<br>
      校园服务中枢 · 信息工程学院 × 中国电信郑州分公司
    </div>
  </div>`;
  return null;
}
