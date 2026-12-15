/**
 * 校脉 Xiaomai · 增量脚本：新增「校园社区」分类与两项服务
 * ------------------------------------------------------------------
 * 新增分类：community 校园社区
 * 新增服务：campus-forum 学校论坛、secondhand-market 旧物交易
 *
 * 特性：幂等（重复运行不会产生重复数据），不影响原有 21 项服务与数据。
 * 运行：node database/add-community-services.js
 */
import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(join(__dirname, '..', '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!m) continue;
      const val = m[2].replace(/^['"]|['"]$/g, '');
      if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    }
  } catch { /* .env 可选 */ }
}
loadEnv();

const cfg = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'xiaomai',
  charset: 'utf8mb4',
};
const J = (v) => (v == null ? null : JSON.stringify(v));

const category = ['community', '校园社区', 'chat', 'iris', 7];

const services = [
  {
    code: 'campus-forum', name: '学校论坛',
    summary: '校园交流主线：学子专区、课程讨论、社团活动与校园 misc 一帖聚合，实名认证、文明发言。',
    dept: '校团委 · 校园新媒体中心', location: '线上（校脉 App / 网页端）', phone: '0371-6243 6120',
    duration: '即时', online: 1, hot: 88,
    description: '学校论坛是面向全校师生的实名交流社区，设有「学子专区」「课程与考研」「社团与活动」「校园互助」「失物招领」等板块。发帖需通过校园身份认证，遵守《校园网络文明公约》，禁止广告、人身攻击与不实信息。举报内容由校新媒体中心在 24 小时内审核处理。优质帖有机会被推荐至校园头条。',
    materials: [
      { name: '校园统一身份认证', note: '使用学号/工号登录，无需额外材料', required: true },
      { name: '发帖内容', note: '标题不超过 40 字，正文不超过 2000 字', required: true },
      { name: '配图（可选）', note: '单张不超过 5MB，禁止外链', required: false },
    ],
    steps: [
      { title: '认证登录', desc: '使用校园统一身份认证进入论坛' },
      { title: '选择板块', desc: '按主题进入对应讨论区' },
      { title: '发布帖子', desc: '填写标题与正文，可附图，提交后即时可见' },
      { title: '互动交流', desc: '回复、点赞、收藏，优质内容推荐上头条' },
    ],
    form: [
      { key: 'board', label: '发帖板块', type: 'select', required: true, options: ['学子专区', '课程与考研', '社团与活动', '校园互助', '失物招领'] },
      { key: 'title', label: '帖子标题', type: 'text', required: true, placeholder: '一句话概括你想讨论的内容' },
      { key: 'detail', label: '正文内容', type: 'textarea', required: true, placeholder: '写下你的观点或问题，文明发言，不超过 2000 字' },
      { key: 'anonymous', label: '是否匿名', type: 'radio', required: true, options: ['实名', '匿名'] },
    ],
    faq: [
      { q: '论坛需要实名吗？', a: '发帖需通过校园统一身份认证；可选择对站内用户匿名显示，但后台仍保留实名记录以保障社区秩序。' },
      { q: '发布违规内容会怎样？', a: '广告、人身攻击、不实信息等违规内容将被下架，情节严重者按《校园网络文明公约》限制发帖权限。' },
      { q: '帖子多久能上校园头条？', a: '编辑部每日遴选优质原创帖推荐至头条，一般 1-2 个工作日内完成审核。' },
    ],
    tags: ['社区互动', '实名认证'],
  },
  {
    code: 'secondhand-market', name: '旧物交易',
    summary: '校园闲置交易平台：教材、数码、单车、生活用品自由流转，校内当面验货，安全又实惠。',
    dept: '学生处 · 学生资助管理中心', location: '线上交易 + 校内指定交换点', phone: '0371-6243 6720',
    duration: '即时发布', online: 1, hot: 95,
    description: '旧物交易是校园绿色循环平台，支持教材教辅、数码电子、自行车、宿舍生活用品等闲置物品发布与求购。所有卖家均通过校园认证，鼓励校内当面验货交易；平台提供交易担保与纠纷协调，禁止售卖违禁品与虚假信息。毕业季设有「毕业季闲置专场」。',
    materials: [
      { name: '校园统一身份认证', note: '卖家需实名认证后方可发布', required: true },
      { name: '物品实拍图', note: '至少 1 张实物照片，禁止盗图', required: true },
      { name: '物品描述', note: '成色、原价、期望价、交易地点', required: true },
    ],
    steps: [
      { title: '发布闲置', desc: '选择分类，填写物品信息并上传实拍图' },
      { title: '买家联系', desc: '站内私信沟通价格与交易时间' },
      { title: '当面验货', desc: '在校内指定交换点或公共区域当面交易' },
      { title: '完成评价', desc: '交易完成后互评，信用累积' },
    ],
    form: [
      { key: 'type', label: '发布类型', type: 'radio', required: true, options: ['出售闲置', '求购物品'] },
      { key: 'category', label: '物品分类', type: 'select', required: true, options: ['教材教辅', '数码电子', '自行车', '生活用品', '其他'] },
      { key: 'itemName', label: '物品名称', type: 'text', required: true, placeholder: '例如：高等数学教材 / 九成新台灯' },
      { key: 'condition', label: '物品成色', type: 'select', required: true, options: ['全新', '九成新', '八成新', '有使用痕迹'] },
      { key: 'price', label: '期望价格（元）', type: 'number', required: true, placeholder: '请填写数字，如 30' },
      { key: 'tradePlace', label: '交易地点', type: 'text', required: true, placeholder: '例如：图书馆门口 / 生活馆' },
    ],
    faq: [
      { q: '如何保证交易安全？', a: '建议在校内公共区域当面验货交易，确认物品无误后再付款；平台对纠纷提供协调，禁止提前向陌生账户转账。' },
      { q: '可以免费赠送吗？', a: '可以，将价格填为 0 并在描述中注明「免费自取」即可。' },
      { q: '哪些物品禁止交易？', a: '管制刀具、违规电器、处方药、烟酒及一切违禁品禁止发布，违规将被下架并限制发布权限。' },
    ],
    tags: ['绿色循环', '毕业季热门'],
  },
];

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    const [v] = await conn.query('SELECT VERSION() AS v');
    console.log(`\n校脉 · 新增校园社区服务`);
    console.log('------------------------------------');
    console.log(`已连接 MySQL ${v[0].v}\n`);

    // 1) 分类：存在则复用，不存在则插入
    const [catRows] = await conn.query('SELECT id FROM service_categories WHERE code = ?', [category[0]]);
    let catId;
    if (catRows.length) {
      catId = catRows[0].id;
      await conn.query('UPDATE service_categories SET name=?, icon=?, hue=?, sort=? WHERE id=?',
        [category[1], category[2], category[3], category[4], catId]);
      console.log(`· 分类「${category[1]}」已存在，复用（id=${catId}）`);
    } else {
      const [r] = await conn.query(
        'INSERT INTO service_categories (code,name,icon,hue,sort) VALUES (?,?,?,?,?)', category);
      catId = r.insertId;
      console.log(`✓ 新增分类「${category[1]}」（id=${catId}）`);
    }

    // 2) 服务：按 code 幂等插入
    for (const s of services) {
      const [exist] = await conn.query('SELECT id FROM services WHERE code = ?', [s.code]);
      const values = [
        catId, s.code, s.name, s.summary, s.description, s.dept,
        s.location, s.phone, s.online ?? 1, s.duration, '免费', '全体在校生',
        J(s.materials), J(s.steps), J(s.form), J(s.faq || []), J(s.tags || []), s.hot || 0,
      ];
      if (exist.length) {
        await conn.query(
          `UPDATE services SET category_id=?, name=?, summary=?, description=?, department=?,
             location=?, phone=?, online=?, duration=?, fee=?, audience=?, materials=?, steps=?,
             form_schema=?, faq=?, tags=?, hot=?, status=1 WHERE id=?`,
          [...values, exist[0].id]);
        console.log(`· 服务「${s.name}」已存在，已更新（id=${exist[0].id}）`);
      } else {
        await conn.query(
          `INSERT INTO services
            (category_id, code, name, summary, description, department, location, phone,
             online, duration, fee, audience, materials, steps, form_schema, faq, tags, hot)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, values);
        console.log(`✓ 新增服务「${s.name}」（${s.code}）`);
      }
    }

    const [cnt] = await conn.query('SELECT COUNT(*) AS c FROM services WHERE status=1');
    console.log(`\n完成。当前启用服务共 ${cnt[0].c} 项。`);
    console.log(`服务地址：http://127.0.0.1:${process.env.PORT || 5188}/#/hall\n`);
  } catch (e) {
    console.error('✗ 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
}

main();
