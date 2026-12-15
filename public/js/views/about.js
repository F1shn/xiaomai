import { art } from '../art.js';
import { esc, h, icon, get, post, navigate, fmtDate, num, hueStyle, loadingRow } from '../core.js';

const FEATURES = [
  { icon: 'grid', title: '一网通办', desc: '21 项校园服务结构化：材料清单、办理流程、表单字段、时效承诺，全部可在线提交。' },
  { icon: 'chat', title: '智能问答', desc: '6 个赛道智能体基于知识库检索作答，附引用来源，可直接一键建单。' },
  { icon: 'layers', title: '工单流转', desc: '受理 → 办理 → 补充材料 → 办结 → 评价，全链路留痕，超时可催办。' },
  { icon: 'shieldCheck', title: '安全合规', desc: '口令 scrypt 加盐哈希、签名会话令牌、管理操作全量审计。' },
];

export async function aboutView() {
  const view = document.querySelector('#view');
  view.innerHTML = `<div class="page story">
    <div class="page-head">
      ${art('bird')}
      <h1>关于校脉</h1>
      <p>校脉是郑州升达经贸管理学院信息工程学院在校学生团队的作品，也是「电信杯·TeleAgent 星辰超级智能体大赛」校园星赛道的示范实现。</p>
    </div>

    <div class="about-intro">
      <h1 style="font-size:22px">在升达，<em>遇见校脉</em></h1>
      <p>我们相信校园服务的问题不在"没有流程"，而在"流程散落在十几个地方、没人说清要带什么"。校脉做的事很简单：把流程收拢、把材料写清、把进度透明，再用智能体把门槛降到一句话。</p>
    </div>

    <div class="section-head"><h2>校脉能做什么</h2></div>
    <div class="svc-grid">
      ${FEATURES.map((f,i) => `
        <div class="card card--pad">
          ${art(['hall','campus-star','tickets','anti-fraud'][i])}
          <b style="font-size:13.5px">${esc(f.title)}</b>
          <p style="font-size:12.5px;color:var(--label-secondary);margin-top:6px;line-height:1.7">${esc(f.desc)}</p>
        </div>`).join('')}
    </div>

    <div class="section-head"><h2>技术实现</h2></div>
    <div class="split split--even">
      <div class="card card--pad">
        <div style="font-size:13px;font-weight:600;margin-bottom:10px">架构</div>
        <ul style="font-size:12.5px;color:var(--label-secondary);line-height:2;padding-left:18px">
          <li>后端：Node.js + Express，RESTful API</li>
          <li>数据库：MySQL 8.0，14 张表，外键约束 + 全文索引</li>
          <li>前端：原生 ES Modules，零构建、零框架依赖</li>
          <li>检索：中文二元组分词 + 字段加权打分</li>
          <li>鉴权：scrypt 加盐哈希 + HMAC 签名令牌</li>
        </ul>
      </div>
      <div class="card card--pad">
        <div style="font-size:13px;font-weight:600;margin-bottom:10px">设计</div>
        <ul style="font-size:12.5px;color:var(--label-secondary);line-height:2;padding-left:18px">
          <li>龙湖风景、钟楼和天鹅形象贯穿页面</li>
          <li>每个服务事项都有独立的插画</li>
          <li>桌面使用横向导航，手机使用底部导航</li>
          <li>校园地图按缩放层级显示地标</li>
        </ul>
      </div>
    </div>

    <div class="section-head"><h2>数据说明</h2></div>
    <div class="card card--pad">
      <div style="font-size:12.5px;color:var(--label-secondary);line-height:1.9">
        平台内所有学生姓名、学号、工单内容、成绩与联系方式均为<b>虚构演示数据</b>，不包含任何真实师生信息。
        知识库文章由平台团队依据公开的校园办事常识与政策要点整理，涉及具体金额与时限时均标注"以承办部门最新通知为准"。
        智能体根据站内资料回答，具体模式以问答页的状态为准。
      </div>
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
      校脉 Xiaomai Campus · v1.0<br>
      校园服务中枢 · 信息工程学院 × 中国电信郑州分公司
    </div>
  </div>`;
  return null;
}
