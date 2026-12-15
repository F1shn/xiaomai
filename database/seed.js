/**
 * 校脉 Xiaomai · 种子数据
 * 生成一份"能直接演示"的完整数据集：服务目录 / 知识库 / 智能体 / 工单 / 大赛
 * 运行：node database/seed.js
 */
import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';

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
  } catch { /* optional */ }
}
loadEnv();

const hash = (p) => {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(String(p), salt, 32).toString('hex')}`;
};

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'xiaomai',
  charset: 'utf8mb4',
  multipleStatements: true,
  dateStrings: true,
});

const J = (v) => JSON.stringify(v);
const log = (m) => console.log(`  · ${m}`);

console.log('\n[1/8] 清空业务数据');
await conn.query('SET FOREIGN_KEY_CHECKS = 0');
for (const t of ['audit_logs', 'feedbacks', 'contest_teams', 'announcements', 'faqs', 'kb_articles',
  'agent_messages', 'agent_sessions', 'agents', 'ticket_events', 'tickets', 'ticket_seq', 'services',
  'service_categories', 'users']) {
  await conn.query(`TRUNCATE TABLE \`${t}\``);
}
await conn.query('SET FOREIGN_KEY_CHECKS = 1');

/* ============================ 用户 ============================ */
console.log('[2/8] 写入用户（学生 / 教职工 / 管理员）');
const users = [
  // account, name, password, role, college, major, grade, class, dept, points
  ['2022010142', '林知远', '123456', 'student', '信息工程学院', '计算机科学与技术', '2023', '计科23-1班', null, 268],
  ['2022010143', '苏晚晴', '123456', 'student', '信息工程学院', '软件工程', '2023', '软工23-2班', null, 196],
  ['2023010211', '陈牧野', '123456', 'student', '信息工程学院', '人工智能', '2024', '人工智能24-1班', null, 154],
  ['2023010212', '何予安', '123456', 'student', '会计学院', '财务管理', '2024', '财管24-3班', null, 88],
  ['2022010218', '周慕白', '123456', 'student', '信息工程学院', '物联网工程', '2022', '物联网22-1班', null, 312],
  ['2022010219', '沈星野', '123456', 'student', '经贸学院', '国际经济与贸易', '2022', '国贸22-2班', null, 132],
  ['2023010223', '顾清和', '123456', 'student', '信息工程学院', '数据科学与大数据技术', '2024', '大数据24-1班', null, 175],
  ['2021010117', '温屿', '123456', 'student', '信息工程学院', '软件工程', '2022', '软工22-4班', null, 240],
  ['2023010231', '叶司南', '123456', 'student', '艺术学院', '视觉传达设计', '2024', '视传24-2班', null, 64],
  // 教职工
  ['T2019007', '刘敏', '123456', 'staff', null, null, null, null, '学生处 · 学籍科', 0],
  ['T2020011', '张瑞', '123456', 'staff', null, null, null, null, '后勤服务中心 · 公寓管理', 0],
  ['T2018003', '王振海', '123456', 'staff', null, null, null, null, '信息处 · 网络运维', 0],
  ['T2021015', '赵晗', '123456', 'staff', null, null, null, null, '就业指导中心', 0],
  // 管理员
  ['admin', '系统管理员', 'admin123', 'admin', null, null, null, null, '信息工程学院 · 校脉运营组', 0],
];
for (const [account, name, pwd, role, college, major, grade, cls, dept, points] of users) {
  await conn.query(
    `INSERT INTO users (account,name,password_hash,role,college,major,grade,class_name,department,points,phone,email,last_login_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NOW())`,
    [account, name, hash(pwd), role, college, major, grade, cls, dept, points,
      role === 'student' ? '138' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0') : null,
      role === 'admin' ? 'admin@xiaomai.edu.cn' : null],
  );
}
log(`已写入 ${users.length} 个账号（学生统一口令 123456，管理员 admin/admin123）`);

/* ============================ 服务分类 ============================ */
console.log('[3/8] 写入服务分类与服务事项');
const cats = [
  ['academic', '学籍教务', 'book', 'clay', 1],
  ['aid', '奖助学金', 'award', 'amber', 2],
  ['life', '后勤生活', 'home', 'sage', 3],
  ['it', '网络信息', 'wifi', 'sky', 4],
  ['career', '就业创业', 'briefcase', 'iris', 5],
  ['safety', '安全保卫', 'shield', 'rose', 6],
];
for (const [code, name, icon, hue, sort] of cats) {
  await conn.query('INSERT INTO service_categories (code,name,icon,hue,sort) VALUES (?,?,?,?,?)',
    [code, name, icon, hue, sort]);
}
const catId = {};
for (const [code] of cats) {
  const [r] = await conn.query('SELECT id FROM service_categories WHERE code=?', [code]);
  catId[code] = r[0].id;
}

const services = [
  {
    cat: 'academic', code: 'grade-report', name: '成绩单打印（中英文）',
    summary: '在校成绩单原件/复印件申请，中英文双语版本，支持邮寄与自取。',
    dept: '学生处 · 学籍科', location: '行政楼 A 座 208', phone: '0371-6243 6688',
    duration: '2 个工作日', online: 1, hot: 96,
    description: '为在校生及毕业两年内校友提供加盖学校公章的中英文成绩单。用于考研复试、出国申请、实习入职等场景。线上提交后由学籍科统一打印盖章，可自取或顺丰到付邮寄。',
    materials: [
      { name: '校园卡或学生证', note: '用于身份核验', required: true },
      { name: '用途说明', note: '如"考研复试"、"出国申请"，将体现在备注栏', required: true },
      { name: '邮寄地址', note: '仅选择邮寄时需填写', required: false },
    ],
    steps: [
      { title: '在线提交', desc: '填写份数、语种、用途与领取方式' },
      { title: '学籍科审核', desc: '核对学籍状态与是否欠费' },
      { title: '打印盖章', desc: '中英文对照版 + 学校公章' },
      { title: '领取/寄出', desc: '自取至行政楼 A208，或顺丰到付' },
    ],
    form: [
      { key: 'copies', label: '申请份数', type: 'number', required: true, placeholder: '建议 2-5 份' },
      { key: 'lang', label: '语种版本', type: 'select', required: true, options: ['中文', '中英文对照', '英文'] },
      { key: 'purpose', label: '用途', type: 'select', required: true, options: ['考研复试', '出国留学', '实习入职', '评奖评优', '其他'] },
      { key: 'delivery', label: '领取方式', type: 'radio', required: true, options: ['行政楼 A208 自取', '顺丰到付邮寄'] },
      { key: 'address', label: '邮寄地址', type: 'text', required: false, placeholder: '省 / 市 / 区 / 详细地址' },
    ],
    faq: [
      { q: '成绩单可以加急吗？', a: '评奖评优等校内用途可申请当日加急，需在备注中说明并电话联系学籍科。' },
      { q: '英文版和中文版内容一致吗？', a: '课程名与绩点均按学校统一译名表输出，GPA 采用 4.0 制与 5.0 制双列。' },
    ],
    tags: ['高频', '可代办'],
  },
  {
    cat: 'academic', code: 'leave-apply', name: '请假与销假',
    summary: '病假、事假、公假在线申请，辅导员/学院两级审批，销假自动提醒。',
    dept: '学生处 · 学生管理科', location: '行政楼 A 座 205', phone: '0371-6243 6690',
    duration: '1 个工作日', online: 1, hot: 128,
    description: '3 天以内由辅导员审批，3-7 天由学院审批，7 天以上需教务处备案。线上申请自动推送审批人，返校后 24 小时内完成销假。',
    materials: [
      { name: '请假事由说明', note: '病假需附校医院或二级以上医院证明', required: true },
      { name: '家长知情确认', note: '7 天以上请假需家长电话确认', required: false },
    ],
    steps: [
      { title: '提交申请', desc: '填写起止时间、事由、去向' },
      { title: '辅导员审批', desc: '3 天内直接审批' },
      { title: '学院/教务处备案', desc: '超过 3 天逐级上报' },
      { title: '返校销假', desc: '系统自动提醒，逾期影响考勤' },
    ],
    form: [
      { key: 'startAt', label: '开始时间', type: 'date', required: true },
      { key: 'endAt', label: '结束时间', type: 'date', required: true },
      { key: 'type', label: '请假类型', type: 'select', required: true, options: ['病假', '事假', '公假', '实习'] },
      { key: 'reason', label: '请假事由', type: 'textarea', required: true, placeholder: '请说明具体情况与去向' },
      { key: 'parentPhone', label: '家长联系电话', type: 'text', required: false },
    ],
    faq: [
      { q: '请假期间有课怎么办？', a: '系统会自动抄送任课教师，建议同时在企业微信向老师说明。' },
      { q: '忘记销假会怎样？', a: '返校 24 小时内未销假将推送提醒，连续 3 次逾期记入班级考勤档案。' },
    ],
    tags: ['高频', '流程审批'],
  },
  {
    cat: 'academic', code: 'course-change', name: '课程改选与退课',
    summary: '开学两周内的补选、退课、换班申请，实时校验容量与冲突。',
    dept: '教务处 · 教学运行科', location: '行政楼 B 座 101', phone: '0371-6243 6712',
    duration: '1-2 个工作日', online: 1, hot: 74,
    description: '开学第一、二周为改选窗口期。线上申请将由教务系统实时校验课程容量、时间冲突与先修要求，通过后同步更新课表。',
    materials: [
      { name: '改选说明', note: '退课需说明原因，避免影响学分进度', required: true },
    ],
    steps: [
      { title: '查询可选课程', desc: '在教务系统查看余量与时间' },
      { title: '提交改选申请', desc: '选择目标课程与班级' },
      { title: '系统校验', desc: '容量、冲突、先修课自动校验' },
      { title: '课表同步', desc: '通过后 10 分钟内刷新课表' },
    ],
    form: [
      { key: 'courseCode', label: '课程代码', type: 'text', required: true, placeholder: '如 CS2031' },
      { key: 'action', label: '操作类型', type: 'select', required: true, options: ['补选', '退课', '换班'] },
      { key: 'reason', label: '申请说明', type: 'textarea', required: true },
    ],
    faq: [
      { q: '窗口期外还能改吗？', a: '需提交纸质特殊申请，经学院教学副院长签字后交教务处。' },
    ],
    tags: ['限时'],
  },
  {
    cat: 'academic', code: 'cert-reissue', name: '学生证补办 / 在校证明',
    summary: '学生证挂失补办、在校证明与学籍证明开具，电子版可直接下载。',
    dept: '学生处 · 学籍科', location: '行政楼 A 座 208', phone: '0371-6243 6688',
    duration: '3 个工作日', online: 1, hot: 61,
    description: '学生证遗失需先在线挂失（防止被冒用），再申请补办；在校证明支持电子版即时下载，带电子签章，可直接用于实习、考证、签证等场景。',
    materials: [
      { name: '一寸证件照', note: '电子版，白底，JPG', required: true },
      { name: '挂失声明', note: '系统自动生成，确认后生效', required: true },
    ],
    steps: [
      { title: '在线挂失', desc: '立即冻结原证使用权限' },
      { title: '上传照片', desc: '白底一寸电子照' },
      { title: '制证', desc: '3 个工作日后领取' },
      { title: '领取新证', desc: '需本人携身份证领取' },
    ],
    form: [
      { key: 'type', label: '办理类型', type: 'radio', required: true, options: ['学生证补办', '在校证明（电子）', '学籍证明'] },
      { key: 'reason', label: '遗失经过 / 用途', type: 'textarea', required: true },
    ],
    faq: [
      { q: '电子在校证明有法律效力吗？', a: '带有学校电子签章与验真二维码，实习、考证、签证场景均被认可。' },
    ],
    tags: ['电子证照'],
  },
  {
    cat: 'aid', code: 'scholarship-apply', name: '国家励志奖学金申请',
    summary: '面向家庭经济困难且成绩优异学生，一年一评，线上提交材料。',
    dept: '学生资助管理中心', location: '行政楼 A 座 301', phone: '0371-6243 6720',
    duration: '5 个工作日', online: 1, hot: 88,
    description: '国家励志奖学金 5000 元/年，要求已认定为家庭经济困难学生且学年成绩排名专业前 30%，无违纪记录。每年 9-10 月集中申报。',
    materials: [
      { name: '家庭经济困难认定结果', note: '须在有效期内', required: true },
      { name: '上一学年成绩单', note: '系统自动调取，无需上传', required: false },
      { name: '获奖与事迹材料', note: '可选，提升评审竞争力', required: false },
    ],
    steps: [
      { title: '资格自检', desc: '系统校验困难认定与成绩排名' },
      { title: '填写申请', desc: '含个人事迹 800 字以内' },
      { title: '班级评议', desc: '班级民主评议小组打分' },
      { title: '学院与学校公示', desc: '公示 5 个工作日' },
    ],
    form: [
      { key: 'gpa', label: '上一学年平均绩点', type: 'number', required: true },
      { key: 'rank', label: '专业排名', type: 'text', required: true, placeholder: '如 3/120' },
      { key: 'story', label: '个人事迹', type: 'textarea', required: true, placeholder: '800 字以内，突出自强与学业表现' },
    ],
    faq: [
      { q: '和国家奖学金能同时拿吗？', a: '不能。同一学年国家奖学金与国家励志奖学金不可兼得。' },
      { q: '困难认定过期怎么办？', a: '需先重新提交困难认定，通过后再申报奖学金。' },
    ],
    tags: ['资助', '限时申报'],
  },
  {
    cat: 'aid', code: 'loan-confirm', name: '生源地助学贷款回执确认',
    summary: '新生与在校生助学贷款回执录入，学校统一确认后银行放款。',
    dept: '学生资助管理中心', location: '行政楼 A 座 301', phone: '0371-6243 6720',
    duration: '2 个工作日', online: 1, hot: 52,
    description: '学生在生源地办理助学贷款后，须将回执校验码提交学校，由学校在系统中确认，银行才会放款。每年 9 月为集中办理期。',
    materials: [
      { name: '贷款回执校验码', note: '6 位数字，来自生源地资助中心', required: true },
      { name: '身份证号', note: '与贷款合同一致', required: true },
    ],
    steps: [
      { title: '提交回执码', desc: '填写校验码与贷款金额' },
      { title: '学校确认', desc: '资助中心在系统中逐一确认' },
      { title: '银行放款', desc: '确认后 5-10 个工作日到账' },
    ],
    form: [
      { key: 'code', label: '回执校验码', type: 'text', required: true, placeholder: '6 位数字' },
      { key: 'amount', label: '贷款金额（元）', type: 'number', required: true },
      { key: 'bank', label: '贷款银行', type: 'select', required: true, options: ['国家开发银行', '中国银行', '农村商业银行', '其他'] },
    ],
    faq: [
      { q: '回执码弄丢了怎么办？', a: '登录生源地助学贷款学生在线系统可重新查询，或联系当地资助中心。' },
    ],
    tags: ['资助'],
  },
  {
    cat: 'aid', code: 'work-study', name: '勤工助学岗位申请',
    summary: '校内图书馆、实验室、行政助理等勤工岗位，按月发放补贴。',
    dept: '学生资助管理中心', location: '行政楼 A 座 301', phone: '0371-6243 6720',
    duration: '3 个工作日', online: 1, hot: 66,
    description: '校内勤工助学岗位约 200 个，时薪 15-20 元，每月不超过 40 小时。优先面向家庭经济困难学生，需通过岗前培训。',
    materials: [
      { name: '岗位申请表', note: '在线填写即可', required: true },
      { name: '可工作时间段', note: '用于岗位匹配', required: true },
    ],
    steps: [
      { title: '浏览岗位', desc: '查看岗位职责与时间要求' },
      { title: '提交申请', desc: '最多可投 3 个岗位' },
      { title: '用人部门面试', desc: '一般 1 周内安排' },
      { title: '岗前培训与上岗', desc: '培训合格后签订协议' },
    ],
    form: [
      { key: 'post', label: '意向岗位', type: 'select', required: true, options: ['图书馆书库整理', '实验室助理', '行政办公助理', '校园新媒体运营', '迎新志愿服务'] },
      { key: 'freeTime', label: '可工作时间', type: 'text', required: true, placeholder: '如 周二、周四 18:00-21:00' },
    ],
    faq: [
      { q: '勤工助学影响评奖吗？', a: '不影响，反而在综合素质测评中计加分。' },
    ],
    tags: ['资助', '兼职'],
  },
  {
    cat: 'life', code: 'dorm-repair', name: '宿舍报修（水电/门窗/网络）',
    summary: '宿舍设施故障在线报修，48 小时内响应，进度实时可查。',
    dept: '后勤服务中心 · 公寓管理科', location: '各公寓楼一层值班室', phone: '0371-6243 6755',
    duration: '48 小时内', online: 1, hot: 210,
    description: '覆盖水电、门窗、家具、卫浴、空调、网络端口等宿舍设施故障。紧急类（漏水、断电、门锁损坏）2 小时内响应，普通类 48 小时内上门。',
    materials: [
      { name: '故障照片', note: '便于维修师傅提前备件', required: false },
      { name: '寝室号与在寝时间', note: '避免上门无人', required: true },
    ],
    steps: [
      { title: '提交报修', desc: '选择故障类型并上传照片' },
      { title: '派单', desc: '系统按楼栋分派维修师傅' },
      { title: '上门维修', desc: '紧急 2 小时 / 普通 48 小时' },
      { title: '验收评价', desc: '维修完成后确认并评价' },
    ],
    form: [
      { key: 'dorm', label: '寝室号', type: 'text', required: true, placeholder: '如 12 号楼 305' },
      { key: 'type', label: '故障类型', type: 'select', required: true, options: ['水管漏水', '电路跳闸', '门锁损坏', '门窗玻璃', '空调故障', '网络端口', '家具损坏', '其他'] },
      { key: 'detail', label: '故障描述', type: 'textarea', required: true },
      { key: 'time', label: '方便上门时段', type: 'select', required: true, options: ['上午 8:00-12:00', '下午 14:00-18:00', '晚上 18:00-21:00'] },
    ],
    faq: [
      { q: '维修要收费吗？', a: '自然损耗免费；人为损坏按成本价收取材料费。' },
      { q: '半夜漏水怎么办？', a: '请直接拨打公寓值班电话 0371-6243 6755，同时线上报修留痕。' },
    ],
    tags: ['高频', '紧急'],
  },
  {
    cat: 'life', code: 'dorm-change', name: '宿舍调换申请',
    summary: '因作息、健康、专业调整等原因申请调换寝室，需双方同意。',
    dept: '后勤服务中心 · 公寓管理科', location: '行政楼 C 座 102', phone: '0371-6243 6755',
    duration: '5 个工作日', online: 1, hot: 71,
    description: '调换寝室须满足：有空余床位、双方辅导员知晓、原寝室与目标寝室成员无异议。每学期集中受理两次。',
    materials: [
      { name: '调换理由说明', note: '健康原因需附医院证明', required: true },
      { name: '双方寝室成员同意书', note: '线上征集签名', required: true },
    ],
    steps: [
      { title: '提交申请', desc: '填写目标楼栋与寝室' },
      { title: '辅导员知情', desc: '双方辅导员确认' },
      { title: '床位核验', desc: '公寓科核查空余床位' },
      { title: '办理搬迁', desc: '开具调换单，门禁同步更新' },
    ],
    form: [
      { key: 'from', label: '当前寝室', type: 'text', required: true },
      { key: 'to', label: '目标寝室', type: 'text', required: true },
      { key: 'reason', label: '调换理由', type: 'textarea', required: true },
    ],
    faq: [
      { q: '毕业班能调换吗？', a: '毕业学年原则上不再受理，特殊情况需学院出具证明。' },
    ],
    tags: ['流程审批'],
  },
  {
    cat: 'life', code: 'card-recharge', name: '一卡通充值 / 挂失',
    summary: '校园卡在线充值、余额查询、挂失与解挂，食堂超市通用。',
    dept: '后勤服务中心 · 卡务中心', location: '一食堂二层卡务窗口', phone: '0371-6243 6760',
    duration: '即时', online: 1, hot: 185,
    description: '支持微信/支付宝在线充值，充值后需在任意刷卡机贴卡同步。挂失后余额冻结，补卡工本费 15 元。',
    materials: [{ name: '校园卡号', note: '卡面 8 位数字', required: true }],
    steps: [
      { title: '选择金额', desc: '支持 50/100/200/自定义' },
      { title: '在线支付', desc: '微信或支付宝' },
      { title: '贴卡同步', desc: '在食堂刷卡机贴卡 3 秒' },
    ],
    form: [
      { key: 'amount', label: '充值金额（元）', type: 'number', required: true },
      { key: 'cardNo', label: '校园卡号', type: 'text', required: true },
    ],
    faq: [
      { q: '充值后余额没变？', a: '需在刷卡机上贴卡同步，离线状态下余额不会立即到账。' },
      { q: '卡丢了怎么办？', a: '立即在线挂失冻结余额，再申请补卡，工本费 15 元。' },
    ],
    tags: ['高频', '即时'],
  },
  {
    cat: 'life', code: 'library-seat', name: '图书馆座位与研讨间预约',
    summary: '自习座位、小组研讨间在线预约，扫码签到，爽约计入信用。',
    dept: '图书馆 · 读者服务部', location: '图书馆一层总服务台', phone: '0371-6243 6770',
    duration: '即时', online: 1, hot: 230,
    description: '每日 7:00 开放当日与次日预约，单次最长 4 小时。研讨间需 3 人以上，配备投屏与白板。连续 3 次爽约将暂停预约权限 7 天。',
    materials: [{ name: '校园卡', note: '扫码签到使用', required: true }],
    steps: [
      { title: '选择区域', desc: '静音区 / 研讨间 / 电子阅览区' },
      { title: '锁定座位', desc: '生成预约码' },
      { title: '扫码签到', desc: '开始前 15 分钟内签到' },
    ],
    form: [
      { key: 'area', label: '预约区域', type: 'select', required: true, options: ['三层静音自习区', '四层研讨间', '二层电子阅览区'] },
      { key: 'date', label: '日期', type: 'date', required: true },
      { key: 'slot', label: '时段', type: 'select', required: true, options: ['08:00-12:00', '12:00-16:00', '16:00-20:00', '20:00-22:00'] },
    ],
    faq: [
      { q: '忘记签到会怎样？', a: '开始后 15 分钟未签到将自动释放座位，并记录一次爽约。' },
    ],
    tags: ['高频', '即时'],
  },
  {
    cat: 'life', code: 'express-pickup', name: '快递代取与驿站查询',
    summary: '校园驿站包裹查询、错峰代取登记，大件包裹预约上门。',
    dept: '后勤服务中心 · 校园驿站', location: '南门菜鸟驿站 / 东区京东驿站', phone: '0371-6243 6775',
    duration: '即时', online: 1, hot: 143,
    description: '支持输入运单号查询包裹所在驿站与货架号；大件（>20kg）可预约驿站工作人员送到寝室楼下。',
    materials: [{ name: '取件码 / 运单号', note: '短信内 8 位取件码', required: true }],
    steps: [
      { title: '查询包裹', desc: '输入运单号或取件码' },
      { title: '确认驿站', desc: '南门 / 东区 / 西门' },
      { title: '取件或预约上门', desc: '大件可约次日送达楼下' },
    ],
    form: [
      { key: 'no', label: '运单号 / 取件码', type: 'text', required: true },
      { key: 'upload', label: '是否需大件上门', type: 'radio', required: true, options: ['不需要', '需要（>20kg）'] },
    ],
    faq: [
      { q: '包裹滞留多久会被退回？', a: '到站后 5 天未取自动退回，超期前一日会推送提醒。' },
    ],
    tags: ['高频'],
  },
  {
    cat: 'it', code: 'campus-net', name: '校园网开通与故障报修',
    summary: '宿舍宽带开通、账号解绑、网速与掉线故障报修。',
    dept: '信息处 · 网络运维科', location: '图书馆一层信息服务中心', phone: '0371-6243 6780',
    duration: '1 个工作日', online: 1, hot: 198,
    description: '校园网采用 Portal 认证，每账号最多 2 台设备同时在线。开通后 30 分钟内生效。掉线、限速、无法认证等故障请提交报修，运维 1 个工作日内处理。',
    materials: [
      { name: '学号与姓名', note: '用于账号绑定', required: true },
      { name: '寝室楼栋房号', note: '定位接入交换机', required: true },
    ],
    steps: [
      { title: '提交申请', desc: '选择开通/解绑/报修' },
      { title: '运维核查', desc: '检查账号状态与端口' },
      { title: '处理并回访', desc: '远程处理或上门' },
    ],
    form: [
      { key: 'type', label: '业务类型', type: 'select', required: true, options: ['新开通', '账号解绑', '网速异常', '频繁掉线', '无法认证'] },
      { key: 'dorm', label: '寝室号', type: 'text', required: true },
      { key: 'detail', label: '问题描述', type: 'textarea', required: true },
    ],
    faq: [
      { q: '为什么只能登 2 台设备？', a: '为保障带宽公平使用，账号最多绑定 2 个 MAC 地址，可在自助页面解绑。' },
      { q: '晚上特别卡是怎么回事？', a: '21:00-23:00 为用网高峰，建议优先使用有线或 5GHz 频段。' },
    ],
    tags: ['高频', '技术'],
  },
  {
    cat: 'it', code: 'email-account', name: '校园邮箱与软件正版授权',
    summary: '申请 @stu 校园邮箱、Office 365、Matlab、JetBrains 等正版授权。',
    dept: '信息处 · 信息化服务科', location: '图书馆一层信息服务中心', phone: '0371-6243 6782',
    duration: '1 个工作日', online: 1, hot: 92,
    description: '在校生可免费申请校园邮箱（含 1TB OneDrive）、Office 365 A1、Matlab 校园版、JetBrains 全家桶教育授权。授权仅限学习使用，毕业 6 个月后回收。',
    materials: [{ name: '学号', note: '需已完成学籍注册', required: true }],
    steps: [
      { title: '选择资源', desc: '邮箱 / Office / Matlab / IDE' },
      { title: '身份核验', desc: '自动比对学籍库' },
      { title: '开通并邮件通知', desc: '初始密码发至预留手机' },
    ],
    form: [
      { key: 'resource', label: '申请资源', type: 'select', required: true, options: ['校园邮箱', 'Office 365', 'Matlab 校园版', 'JetBrains 教育授权', '全部'] },
      { key: 'reason', label: '用途说明', type: 'text', required: false },
    ],
    faq: [
      { q: '毕业了邮箱还能用吗？', a: '毕业后保留 6 个月，之后转为校友邮箱（容量降为 5GB）。' },
    ],
    tags: ['免费资源'],
  },
  {
    cat: 'it', code: 'system-access', name: '教务/实验系统权限申请',
    summary: '实验室门禁、教务系统教师端、服务器集群账号权限申请。',
    dept: '信息处 · 系统管理科', location: '图书馆一层信息服务中心', phone: '0371-6243 6785',
    duration: '2 个工作日', online: 1, hot: 38,
    description: '面向课程项目、学科竞赛、毕业设计等场景，可申请实验室门禁、GPU 服务器、教务系统扩展权限。需指导教师线上确认。',
    materials: [
      { name: '指导教师确认', note: '系统自动推送给导师审批', required: true },
      { name: '使用计划', note: '说明用途与预计时长', required: true },
    ],
    steps: [
      { title: '填写申请', desc: '选择权限类型与期限' },
      { title: '导师审批', desc: '指导教师线上确认' },
      { title: '开通账号', desc: '邮件通知账号与初始口令' },
    ],
    form: [
      { key: 'target', label: '权限对象', type: 'select', required: true, options: ['实验室门禁', 'GPU 服务器集群', '教务系统扩展权限', '数据库实验环境'] },
      { key: 'advisor', label: '指导教师工号', type: 'text', required: true },
      { key: 'plan', label: '使用计划', type: 'textarea', required: true },
    ],
    faq: [
      { q: 'GPU 服务器怎么用？', a: '开通后通过 SSH 登录，需先阅读《集群使用规范》，禁止挖矿与超长时间占用。' },
    ],
    tags: ['技术'],
  },
  {
    cat: 'career', code: 'resume-clinic', name: '简历门诊（一对一）',
    summary: '就业指导中心老师一对一简历诊断，每次 30 分钟，线上预约。',
    dept: '就业指导中心', location: '大学生活动中心 305', phone: '0371-6243 6790',
    duration: '预约制', online: 1, hot: 112,
    description: '每周二、周四下午开放 8 个名额，由具有企业 HR 经验的老师进行简历诊断，覆盖技术岗与职能岗。可携带纸质或电子简历。',
    materials: [
      { name: '个人简历', note: 'PDF 格式，提前 1 天上传', required: true },
      { name: '目标岗位', note: '如 Java 后端开发、产品经理', required: true },
    ],
    steps: [
      { title: '选择时段', desc: '查看可预约时间' },
      { title: '上传简历', desc: 'PDF，建议 1 页' },
      { title: '现场面谈', desc: '30 分钟逐条诊断' },
      { title: '获取修改建议单', desc: '含评分与改进清单' },
    ],
    form: [
      { key: 'target', label: '目标岗位', type: 'text', required: true, placeholder: '如 Java 后端开发工程师' },
      { key: 'slot', label: '预约时段', type: 'select', required: true, options: ['周二 14:00', '周二 15:00', '周四 14:00', '周四 15:00'] },
      { key: 'resumeText', label: '简历要点（可粘贴）', type: 'textarea', required: false },
    ],
    faq: [
      { q: '可以线上进行吗？', a: '可以，预约时备注"线上"，将通过腾讯会议进行。' },
    ],
    tags: ['就业', '一对一'],
  },
  {
    cat: 'career', code: 'intern-recommend', name: '实习岗位推荐与内推',
    summary: '按专业与技能匹配合作企业实习岗位，支持一键投递。',
    dept: '就业指导中心 · 校企合作办', location: '大学生活动中心 302', phone: '0371-6243 6792',
    duration: '3-5 个工作日', online: 1, hot: 96,
    description: '与 120 余家合作企业（含中国电信、华为生态、本地软件企业）共建实习基地，按技能标签匹配岗位，可申请内推。',
    materials: [
      { name: '简历', note: 'PDF 或在线简历', required: true },
      { name: '技能标签', note: '如 Java / Vue / MySQL / 数据分析', required: true },
    ],
    steps: [
      { title: '完善技能画像', desc: '选择技术栈与意向城市' },
      { title: '系统匹配', desc: '按匹配度推荐 5-10 个岗位' },
      { title: '投递/内推', desc: '一键投递或申请校友内推' },
      { title: '面试跟进', desc: '就业中心跟踪反馈' },
    ],
    form: [
      { key: 'skills', label: '技能标签', type: 'text', required: true, placeholder: '如 Java, SpringBoot, MySQL, Vue' },
      { key: 'city', label: '意向城市', type: 'select', required: true, options: ['郑州', '北京', '上海', '深圳', '杭州', '不限'] },
      { key: 'startAt', label: '可到岗时间', type: 'date', required: true },
    ],
    faq: [
      { q: '大二能投实习吗？', a: '可以，日常实习对年级无硬性要求，暑期实习建议大三起投。' },
    ],
    tags: ['就业'],
  },
  {
    cat: 'career', code: 'startup-incubator', name: '创新创业项目入孵申请',
    summary: '入驻校创新创业孵化基地，享免费工位、导师辅导与启动资金。',
    dept: '创新创业学院', location: '大学生活动中心 401', phone: '0371-6243 6795',
    duration: '7 个工作日', online: 1, hot: 44,
    description: '面向有明确商业计划的在校生团队，入驻周期 6-12 个月，提供免费工位、财税代办、路演辅导，优秀项目可获 5000-20000 元启动资金。',
    materials: [
      { name: '商业计划书', note: '含市场分析、产品方案、财务预测', required: true },
      { name: '团队介绍', note: '3-5 人，跨专业优先', required: true },
    ],
    steps: [
      { title: '提交 BP', desc: 'PDF，10 页以内' },
      { title: '初审', desc: '创新创业学院形式审查' },
      { title: '路演评审', desc: '5 分钟路演 + 3 分钟问答' },
      { title: '签约入孵', desc: '分配工位与导师' },
    ],
    form: [
      { key: 'project', label: '项目名称', type: 'text', required: true },
      { key: 'teamSize', label: '团队人数', type: 'number', required: true },
      { key: 'plan', label: '项目简介', type: 'textarea', required: true },
    ],
    faq: [
      { q: '没有注册公司能入驻吗？', a: '可以，以项目团队形式入驻，注册公司后可转为公司化运营。' },
    ],
    tags: ['创业'],
  },
  {
    cat: 'safety', code: 'anti-fraud', name: '电信诈骗线索上报',
    summary: '遭遇或发现电信诈骗线索一键上报，保卫处 30 分钟内响应。',
    dept: '保卫处 · 治安科', location: '东门保卫处值班室', phone: '0371-6243 6110',
    duration: '30 分钟内响应', online: 1, hot: 156,
    description: '针对刷单返利、冒充公检法、虚假购物、注销校园贷等高发骗局。上报后可申请紧急止付协助，涉及资金损失请立即拨打 110 与 6110。',
    materials: [
      { name: '聊天记录截图', note: '保留对方账号、转账记录', required: false },
      { name: '涉诈账号信息', note: '手机号、微信号、QQ 号', required: false },
    ],
    steps: [
      { title: '一键上报', desc: '填写涉诈类型与经过' },
      { title: '保卫处响应', desc: '30 分钟内联系核实' },
      { title: '联动处置', desc: '必要时协助报警与止付' },
      { title: '回访与提醒', desc: '推送同类骗局预警' },
    ],
    form: [
      { key: 'type', label: '涉诈类型', type: 'select', required: true, options: ['刷单返利', '冒充公检法', '虚假购物', '注销校园贷', '冒充熟人', '游戏交易', '其他'] },
      { key: 'amount', label: '涉及金额（元）', type: 'number', required: false },
      { key: 'detail', label: '事情经过', type: 'textarea', required: true },
      { key: 'urgent', label: '是否已转账', type: 'radio', required: true, options: ['未转账', '已转账，需要紧急协助'] },
    ],
    faq: [
      { q: '被骗的钱能追回吗？', a: '越早上报追回概率越高，30 分钟内止付成功率最高，请立即拨打 110。' },
    ],
    tags: ['紧急', '安全'],
  },
  {
    cat: 'safety', code: 'lab-safety', name: '实验室安全检查与隐患上报',
    summary: '实验室安全隐患随手拍上报，安全巡查记录与整改闭环。',
    dept: '保卫处 · 安全技术科', location: '实验楼 A 座 108', phone: '0371-6243 6112',
    duration: '1 个工作日', online: 1, hot: 41,
    description: '面向实验室用电、消防通道、危化品存放、气瓶固定等隐患。上报后由安全技术科核查，整改完成后闭环反馈。',
    materials: [{ name: '隐患照片', note: '现场照片，注意不要拍摄涉密设备', required: false }],
    steps: [
      { title: '拍照上报', desc: '定位实验室房间号' },
      { title: '安全科核查', desc: '1 个工作日内现场核查' },
      { title: '下发整改单', desc: '明确责任人与期限' },
      { title: '整改闭环', desc: '复查通过后关闭' },
    ],
    form: [
      { key: 'room', label: '实验室房间号', type: 'text', required: true, placeholder: '如 实验楼 A305' },
      { key: 'hazard', label: '隐患类型', type: 'select', required: true, options: ['用电安全', '消防通道', '危化品存放', '气瓶固定', '设备老化', '其他'] },
      { key: 'detail', label: '隐患描述', type: 'textarea', required: true },
    ],
    faq: [
      { q: '上报会泄露我的信息吗？', a: '可选择匿名上报，仅保卫处可见必要信息。' },
    ],
    tags: ['安全'],
  },
  {
    cat: 'safety', code: 'lost-found', name: '失物招领与寻物登记',
    summary: '校园卡、钥匙、电子产品等失物登记与认领，AI 智能匹配。',
    dept: '保卫处 · 校园服务岗', location: '东门 / 图书馆总服务台', phone: '0371-6243 6110',
    duration: '即时', online: 1, hot: 134,
    description: '拾获物品可在线登记（附照片与拾获地点），失主发布寻物信息后系统自动匹配时间与地点相近的记录并推送通知。',
    materials: [{ name: '物品照片', note: '建议遮挡敏感信息', required: false }],
    steps: [
      { title: '登记信息', desc: '拾获 / 寻找二选一' },
      { title: '智能匹配', desc: '按时间、地点、物品关键词匹配' },
      { title: '通知认领', desc: '匹配成功即时推送双方' },
      { title: '线下核验', desc: '到服务岗凭身份领取' },
    ],
    form: [
      { key: 'kind', label: '登记类型', type: 'radio', required: true, options: ['我拾到了物品', '我在寻找物品'] },
      { key: 'item', label: '物品描述', type: 'text', required: true, placeholder: '如 黑色雨伞、AirPods 充电盒' },
      { key: 'place', label: '地点', type: 'text', required: true },
      { key: 'time', label: '时间', type: 'date', required: true },
    ],
    faq: [
      { q: '贵重物品（电脑/手机）怎么处理？', a: '请直接交至东门保卫处值班室登记，不建议线上公开细节。' },
    ],
    tags: ['高频'],
  },
];

for (const s of services) {
  await conn.query(
    `INSERT INTO services
      (category_id, code, name, summary, description, department, location, phone, online, duration, fee, audience, materials, steps, form_schema, faq, tags, hot)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [catId[s.cat], s.code, s.name, s.summary, s.description, s.dept, s.location, s.phone,
      s.online ?? 1, s.duration, '免费', '全体在校生',
      J(s.materials), J(s.steps), J(s.form), J(s.faq || []), J(s.tags || []), s.hot || 0],
  );
}
log(`已写入 ${cats.length} 个分类 / ${services.length} 项服务事项（含材料清单、流程、表单 schema）`);

/* ============================ 智能体 ============================ */
console.log('[4/8] 写入智能体（对应大赛六大赛道）');
const agents = [
  {
    code: 'campus-star', name: '校园星', track: '校园事务办事助手', trackCode: 'campus',
    icon: 'compass', hue: 'clay',
    tagline: '一句话说清需求，直接给你办事路径',
    description: '面向日常办事需求，把教务、后勤、奖助、网络等 21 项服务的材料清单、办理入口、时效与常见问题整合成一句话答案，并支持一键生成工单。',
    greeting: '你好，我是校园星。想办什么事直接告诉我就行，比如「补办学生证要带什么」「宿舍水管漏水怎么报修」。我会帮你把材料、流程、时限一次讲清，还能直接帮你建单。',
    systemPrompt: `你是郑州升达经贸管理学院信息工程学院的校园事务助手「校园星」。
规则：
1. 只依据校脉知识库与服务目录作答，不臆造流程与电话；
2. 回答结构固定为：需要办什么 → 材料清单 → 办理路径 → 时限 → 注意事项；
3. 涉及金额、时限、地点必须给出具体数值；
4. 无法确认时明确说"建议致电承办部门核实"，并给出电话；
5. 结尾如适用，提示"可点击下方按钮一键建单"。`,
    starters: ['补办学生证需要哪些材料？', '宿舍水管漏水怎么报修？', '国家励志奖学金什么时候申报？', '校园网连不上怎么办？'],
    skills: ['服务检索', '材料清单', '流程导航', '一键建单'],
    kbScope: { categories: ['学籍教务', '后勤生活', '网络信息', '奖助学金', '安全保卫'], services: '*' },
    sort: 1,
  },
  {
    code: 'study-star', name: '学业星', track: '专业课智能助教', trackCode: 'study',
    icon: 'book', hue: 'iris',
    tagline: '把课程知识拆成能听懂的一步步',
    description: '面向信息工程学院专业课，提供知识点梳理、习题讲解、考前自测与学习路径规划，覆盖数据结构、操作系统、计算机网络、数据库等核心课程。',
    greeting: '我是学业星，信息工程学院的专业课助教。可以问我知识点、让我出题、或者帮你排复习计划。试试「用生活例子解释 TCP 三次握手」「给我出 5 道数据库范式判断题」。',
    systemPrompt: `你是信息工程学院的专业课助教「学业星」。
规则：
1. 讲解遵循"生活类比 → 定义 → 图示/步骤 → 例题 → 易错点"五段式；
2. 代码与公式使用规范格式；
3. 出题时给出答案与解析，并标注难度；
4. 不直接给出完整作业答案，提供思路与关键步骤引导；
5. 涉及考试范围时提醒以任课教师要求为准。`,
    starters: ['解释一下 TCP 三次握手为什么不是两次', '帮我梳理数据库范式的判断方法', '出 5 道数据结构排序自测题', '操作系统死锁四个必要条件怎么记？'],
    skills: ['知识点梳理', '习题讲解', '自测出题', '复习规划'],
    kbScope: { categories: ['学业辅导'], services: [] },
    sort: 2,
  },
  {
    code: 'code-star', name: '码力星', track: '软件实训智能体', trackCode: 'code',
    icon: 'code', hue: 'sage',
    tagline: '代码解读、缺陷检测、重构建议三合一',
    description: '面向 Java、Web、数据库、移动开发实训，支持代码逐行解读、常见缺陷检测（空指针、SQL 注入、越界）、重构建议与课程项目预审。',
    greeting: '我是码力星。把代码粘给我，或者描述你卡住的地方。我能做代码解读、找 bug、给重构建议，也能按课程项目的评分点做预审。',
    systemPrompt: `你是软件实训助手「码力星」。
规则：
1. 先给结论（这段代码有什么问题/在做什么），再逐点展开；
2. 缺陷按"严重 / 一般 / 建议"分级，并给出修复代码；
3. 安全检查必查：SQL 拼接、硬编码密钥、未校验入参、越权；
4. 重构建议说明"改什么、为什么、收益"；
5. 不生成完整课程项目，只做讲解与审查。`,
    starters: ['帮我看看这段 Java 为什么空指针', '这段 SQL 有注入风险吗？', 'Vue 组件太长了怎么拆', '课程项目预审一般看哪些点？'],
    skills: ['代码解读', '缺陷检测', '重构建议', '项目预审'],
    kbScope: { categories: ['技术实践'], services: ['system-access'] },
    sort: 3,
  },
  {
    code: 'safe-star', name: '安全星', track: '网络与数据安全智能体', trackCode: 'safe',
    icon: 'shield', hue: 'rose',
    tagline: '反诈、合规、隐私，一问就懂',
    description: '聚焦代码安全审计、数据合规自查、校园电信反诈与个人信息保护科普，兼顾安全技术能力与校园平安治理。',
    greeting: '我是安全星。可以帮你判断一段代码的安全风险、做个人信息合规自查，或者识别一个可疑的电话/链接。遇到已经转账的情况，请立刻拨打 110 和 6110。',
    systemPrompt: `你是校园安全助手「安全星」。
规则：
1. 涉诈场景先给"立即止损三步"（停止转账 → 保留证据 → 拨打 110/6110）；
2. 合规判断依据《个人信息保护法》要点，说明"最小必要""告知同意""目的限定"；
3. 代码审计按 OWASP Top 10 归类，给出风险等级与修复方式；
4. 不提供任何攻击工具、绕过手段或可用于入侵的细节；
5. 语气务实，不制造恐慌。`,
    starters: ['这个兼职刷单是真的吗？', '校园 APP 收集我的通讯录合规吗？', '帮我审计这段登录代码', '如何判断钓鱼短信？'],
    skills: ['反诈识别', '合规自查', '代码审计', '隐私科普'],
    kbScope: { categories: ['安全治理'], services: ['anti-fraud', 'lab-safety'] },
    sort: 4,
  },
  {
    code: 'career-star', name: '职途星', track: 'AI求职就业助手', trackCode: 'career',
    icon: 'briefcase', hue: 'amber',
    tagline: '简历诊断、面试模拟、岗位匹配',
    description: '面向就业岗位，提供技术简历诊断、编程面试模拟、岗位匹配、笔试刷题与求职避坑指导，覆盖校招与实习场景。',
    greeting: '我是职途星。把简历贴过来我帮你按 HR 视角打分，或者让我模拟一场技术面试。也可以告诉我你的技能栈，我给你匹配岗位方向。',
    systemPrompt: `你是求职就业助手「职途星」。
规则：
1. 简历诊断输出：总分（100）、四个维度打分（结构/内容/技术亮点/匹配度）、逐条修改建议；
2. 面试模拟一次只问一个问题，根据回答追问；
3. 岗位匹配需说明匹配理由与差距项；
4. 提醒求职避坑（培训贷、押金、虚假高薪）；
5. 不承诺录用结果。`,
    starters: ['帮我诊断这份简历', '模拟一场 Java 后端面试', '我的技能栈适合什么岗位', '校招常见的坑有哪些？'],
    skills: ['简历诊断', '面试模拟', '岗位匹配', '避坑指导'],
    kbScope: { categories: ['就业创业'], services: ['resume-clinic', 'intern-recommend'] },
    sort: 5,
  },
  {
    code: 'scene-star', name: '场景星', track: '智慧校园 AI+场景应用', trackCode: 'scene',
    icon: 'pulse', hue: 'sky',
    tagline: '看数据、读趋势、给运维建议',
    description: '结合物联网感知数据与校园运维，面向能耗、设备巡检、环境监测等智慧场景，输出异常解读与处置建议。电信重点孵化赛道。',
    greeting: '我是场景星，负责智慧校园的"看数说话"。可以问我宿舍用电异常、教室空调能耗、实验室设备巡检这些问题。',
    systemPrompt: `你是智慧校园场景助手「场景星」。
规则：
1. 数据解读遵循"现象 → 可能原因 → 影响 → 处置建议"；
2. 涉及能耗给出对比基准（同比/环比/同类楼栋）；
3. 运维建议区分"立即处理 / 计划处理 / 观察"；
4. 明确说明数据来源与统计口径，数据缺失时如实说明；
5. 涉及安全阈值时提示联系对应值班电话。`,
    starters: ['12 号楼本周用电为什么突增？', '教室空调能耗怎么降下来？', '实验室设备巡检该关注哪些指标？', '帮我解读今天的校园环境数据'],
    skills: ['数据解读', '异常诊断', '能耗分析', '运维建议'],
    kbScope: { categories: ['智慧校园'], services: ['dorm-repair', 'campus-net'] },
    sort: 6,
  },
];
for (const a of agents) {
  await conn.query(
    `INSERT INTO agents (code,name,track,track_code,tagline,description,greeting,system_prompt,starters,skills,kb_scope,hue,icon,calls,sort)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [a.code, a.name, a.track, a.trackCode, a.tagline, a.description, a.greeting, a.systemPrompt,
      J(a.starters), J(a.skills), J(a.kbScope), a.hue, a.icon, 0, a.sort],
  );
}
log(`已写入 ${agents.length} 个智能体`);

/* ============================ 知识库 ============================ */
console.log('[5/8] 写入知识库与常见问题');
const kb = [
  {
    title: '新生入学第一周必办清单（2026 版）',
    category: '学籍教务',
    summary: '报到、档案、户口、校园卡、校园网、体检、军训，七件事一次说清。',
    tags: ['新生', '清单'],
    views: 3421, helpful: 268,
    content: `# 新生入学第一周必办清单

## 一、报到与注册（第 1 天）
- 持录取通知书、身份证到信息工程学院迎新点报到；
- 领取宿舍钥匙、校园卡、军训服装；
- 未按时报到需提前向辅导员说明，逾期两周未报到按放弃入学处理。

## 二、档案与组织关系（第 1-3 天）
- 纸质档案可自带或由原学校邮寄至学生处；
- 团组织关系通过"智慧团建"线上转接，接收单位为"共青团郑州升达经贸管理学院委员会"；
- 党员关系需持介绍信到校党委组织部办理。

## 三、校园卡与校园网（第 2-3 天）
- 校园卡初始密码为身份证后 6 位，首次使用请修改；
- 校园网在"校脉"提交开通申请，30 分钟内生效，每账号最多 2 台设备。

## 四、体检与军训（第 3-7 天）
- 体检在校医院进行，需空腹，携带一寸照片；
- 军训期间请假需辅导员与教官双方确认。

## 五、容易漏掉的三件事
1. 图书馆借阅权限需在总服务台激活；
2. 校园邮箱（含 1TB OneDrive）需主动申请；
3. 家庭经济困难学生请在 9 月底前完成困难认定，否则影响后续资助申报。`,
  },
  {
    title: '成绩单、在校证明、学籍证明有什么区别？',
    category: '学籍教务',
    summary: '三种证明适用场景不同，开错了要重跑一趟。',
    tags: ['证明', '高频'],
    views: 2187, helpful: 195,
    content: `# 三种证明的区别

| 材料 | 内容 | 典型用途 | 出具部门 | 时效 |
| --- | --- | --- | --- | --- |
| 成绩单 | 全部课程、学分、绩点 | 考研复试、出国申请、入职背调 | 学生处学籍科 | 2 个工作日 |
| 在校证明 | 姓名、学号、专业、在读状态 | 实习、考证报名、签证 | 学生处学籍科 | 电子版即时 |
| 学籍证明 | 学籍状态、入学与预计毕业时间 | 助学贷款、入伍、户籍办理 | 学生处学籍科 | 1 个工作日 |

## 常见误区
- **实习单位要"在读证明"，不是成绩单**：多数企业只核验在读身份，在校证明即可，电子版带电子签章可直接使用。
- **出国申请通常要中英文对照版**：英文版课程名按学校统一译名表输出，GPA 同时提供 4.0 制与 5.0 制。
- **毕业两年内仍可开具**：需提供毕业证编号，校友可通过邮件申请。

## 办理入口
校脉 → 办事大厅 → 学籍教务 → 学生证补办 / 在校证明。`,
  },
  {
    title: '奖学金、助学金、助学贷款：一张图看懂资助体系',
    category: '奖助学金',
    summary: '国家奖学金、励志奖学金、国家助学金、校内奖学金的区别与时间线。',
    tags: ['资助', '奖学金'],
    views: 4102, helpful: 376,
    content: `# 资助体系全览

## 一、奖（优）
| 项目 | 金额 | 名额 | 核心条件 | 申报时间 |
| --- | --- | --- | --- | --- |
| 国家奖学金 | 8000 元/年 | 极少 | 专业前 10%，无违纪 | 9 月 |
| 国家励志奖学金 | 5000 元/年 | 约 3% | 困难认定 + 专业前 30% | 9-10 月 |
| 校内一等奖学金 | 2000 元/年 | 5% | 综合测评前 5% | 10 月 |

## 二、助（困）
- **国家助学金**：2000-4500 元/年，分档发放，需完成家庭经济困难认定；
- **勤工助学**：校内岗位约 200 个，时薪 15-20 元，月上限 40 小时；
- **临时困难补助**：突发变故可随时申请，最高 5000 元。

## 三、贷（学）
- **生源地信用助学贷款**：最高 16000 元/年，入学前在户籍地办理；
- 办理后须将回执校验码提交学校确认，否则银行不放款。

## 四、关键时间线
\`\`\`
9 月上旬   家庭经济困难认定（一切资助的前提）
9 月中旬   国家奖学金、励志奖学金申报
9 月下旬   国家助学金申报
10 月上旬  校内奖学金评定
全年       临时困难补助、勤工助学
\`\`\`

> 提醒：困难认定是"总开关"，没有认定结果，励志奖学金与国家助学金都无法申报。`,
  },
  {
    title: '宿舍报修全流程与催单技巧',
    category: '后勤生活',
    summary: '报修后多久上门？一直没人来怎么办？',
    tags: ['报修', '后勤'],
    views: 1893, helpful: 141,
    content: `# 宿舍报修指南

## 时效承诺
- **紧急类**（漏水、断电、门锁损坏、玻璃破裂）：2 小时内响应；
- **普通类**（家具、卫浴、空调、网络端口）：48 小时内上门。

## 正确报修方式
1. 校脉 → 办事大厅 → 后勤生活 → 宿舍报修；
2. 填写寝室号、故障类型、方便上门时段；
3. **建议上传故障照片**，师傅可提前备件，平均缩短 1 天；
4. 提交后生成工单号，可实时查看"已派单 / 已接单 / 维修中 / 已完成"。

## 一直没人来怎么办
- 超过承诺时效，在工单详情点击"催办"，系统会推送给公寓管理科负责人；
- 紧急情况直接拨打公寓值班电话 0371-6243 6755，同时线上报修留痕；
- 连续两次超时，可拨打后勤服务监督电话投诉。

## 费用说明
自然损耗免费；人为损坏（如打孔、私拉电线导致）按材料成本价收取。`,
  },
  {
    title: '校园网认证失败排查手册',
    category: '网络信息',
    summary: '连不上、认证失败、频繁掉线的 8 种原因与对应解法。',
    tags: ['校园网', '技术'],
    views: 2765, helpful: 231,
    content: `# 校园网排查手册

## 一、无法连接 Wi-Fi
1. 确认 SSID 为 \`SD-College\`（宿舍）或 \`SD-Campus\`（教学区）；
2. 忘记网络后重连，关闭"随机 MAC"（iOS：设置 → 无线局域网 → 关闭"私有无线局域网地址"）；
3. 电脑请使用有线，宿舍端口在书桌下方。

## 二、认证页面打不开
- 手动访问 \`http://10.10.10.10\`；
- 关闭代理/VPN；
- 确认浏览器未拦截 http 跳转。

## 三、认证失败常见错误码
| 错误 | 原因 | 解法 |
| --- | --- | --- |
| E2531 | 密码错误 | 在自助页面重置，初始为身份证后 6 位 |
| E2553 | 账号已被绑定 2 台设备 | 自助页面解绑不用的设备 |
| E2620 | 欠费 | 一卡通充值后在自助页面缴费 |
| E2901 | 端口未开通 | 提交"新开通"工单 |

## 四、频繁掉线
- 21:00-23:00 为用网高峰，优先有线连接；
- 路由器私接会被检测并限速，宿舍禁止私接路由器。

## 五、还是不行
提交"校园网故障报修"工单，附上错误码截图，运维 1 个工作日内处理；紧急可拨 0371-6243 6780。`,
  },
  {
    title: '一卡通常见问题：充值不到账、消磁、挂失',
    category: '后勤生活',
    summary: '校园卡 90% 的问题都能用这三步解决。',
    tags: ['一卡通', '高频'],
    views: 3312, helpful: 287,
    content: `# 一卡通常见问题

## 充值后余额没变
1. 在线充值属于"空中圈存"，需在任意刷卡机**贴卡 3 秒**同步；
2. 同步后仍无余额，查看支付是否成功（微信/支付宝账单）；
3. 支付成功但卡片无记录，携校园卡到一食堂二层卡务窗口处理。

## 卡片消磁 / 无法刷卡
- 避免与手机、磁扣长期贴放；
- 消磁后卡务中心可免费重写（不换卡）；
- 芯片损坏需补卡，工本费 15 元。

## 挂失与补卡
1. 校脉或卡务窗口立即挂失，余额冻结；
2. 补卡后原卡余额 24 小时内转入新卡；
3. 找到原卡可解挂，但补卡后原卡作废。

## 消费异常
如发现非本人消费，立即挂失并到卡务中心调取消费流水，必要时由保卫处介入。`,
  },
  {
    title: '生源地助学贷款回执确认：晚一天可能影响放款',
    category: '奖助学金',
    summary: '回执码怎么找、交给谁、多久放款。',
    tags: ['助学贷款', '资助'],
    views: 1544, helpful: 118,
    content: `# 生源地助学贷款回执确认

## 为什么重要
银行只有在收到学校确认的回执后才会放款。每年 9 月是集中办理期，逾期可能延后到 11 月才到账。

## 三步完成
1. **找到回执校验码**：登录生源地助学贷款学生在线系统，或查看办理时打印的《受理证明》，为 6 位数字；
2. **提交学校**：校脉 → 办事大厅 → 奖助学金 → 生源地助学贷款回执确认；
3. **等待确认**：资助中心通常在 2 个工作日内完成系统确认。

## 放款时间
学校确认后，银行一般 5-10 个工作日内将学费部分直接划至学校账户，生活费部分打入学生本人账户。

## 常见问题
- **回执码丢了**：在线系统可重新查询，或联系当地县级资助中心；
- **贷款金额不够学费**：差额需自行缴纳，可在财务处办理分期；
- **已办理但系统显示未确认**：先确认是否提交到学校，再联系资助中心 0371-6243 6720。`,
  },
  {
    title: '校园电信诈骗高发类型与识别口诀',
    category: '安全治理',
    summary: '刷单、冒充公检法、注销校园贷、虚假购物：四类占九成案件。',
    tags: ['反诈', '安全'],
    views: 5231, helpful: 492,
    content: `# 校园反诈指南

## 四类高发骗局

### 1. 刷单返利
话术："动动手指日入 300""先垫付后返现"。
**识别**：所有要求先垫付的兼职都是诈骗。第一单小额返现是诱饵。

### 2. 冒充公检法
话术："你涉嫌洗钱，需要配合资金清查""不许挂电话"。
**识别**：公安机关不会通过电话办案，更不会要求转账到"安全账户"。

### 3. 注销校园贷
话术："你名下有校园贷记录，不注销影响征信"。
**识别**：征信不会因"未注销"受影响，任何要求转账"清空额度"的都是诈骗。

### 4. 虚假购物 / 游戏交易
话术："低价出 iPhone""账号代练先付定金"。
**识别**：脱离平台交易无保障，一律走官方渠道。

## 记住三句话
1. **不轻信**：陌生来电谈钱，先挂断；
2. **不转账**：任何"安全账户"都是骗局；
3. **不透露**：验证码、银行卡号、身份证号一律不给。

## 已经转账怎么办（黄金 30 分钟）
1. 立即拨打 **110** 报警，同时拨 **6110** 联系校保卫处；
2. 保留聊天记录、转账凭证、对方账号；
3. 拨打银行客服申请紧急止付；
4. 在国家反诈中心 APP 提交线索。

> 校脉 → 办事大厅 → 安全保卫 → 电信诈骗线索上报，可一键联动保卫处。`,
  },
  {
    title: '个人信息保护：校园 APP 收集这些信息是违规的',
    category: '安全治理',
    summary: '对照《个人信息保护法》，看懂哪些授权该拒绝。',
    tags: ['隐私', '合规'],
    views: 1876, helpful: 156,
    content: `# 个人信息保护自查

## 三个基本原则
1. **最小必要**：与功能无关的信息不得收集。查课表不需要通讯录，借教室不需要位置权限。
2. **告知同意**：收集前须明示目的、方式、范围，不得默认勾选。
3. **目的限定**：为 A 目的收集的信息，不能用于 B 目的。

## 常见违规情形
- 手电筒 APP 要通讯录权限；
- 强制人脸识别作为唯一验证方式（应提供替代方案）；
- 在未告知情况下将学号姓名用于商业推广；
- 过度索取身份证照片并长期留存。

## 你应该怎么做
- 安装时逐项检查权限，非必要一律拒绝；
- 不随意在非官方渠道填写身份证号与银行卡；
- 发现违规收集，可向学校信息处或网信部门举报；
- 涉及校园应用的合规问题，可在校脉提交反馈。

## 学生开发者的合规提醒
课程项目若收集真实用户数据：
1. 必须有隐私政策与告知同意页；
2. 密码必须加盐哈希存储，不得明文；
3. 演示数据应脱敏，禁止使用真实学号姓名。`,
  },
  {
    title: '实习与校招避坑：培训贷、押金、虚假高薪',
    category: '就业创业',
    summary: '签三方前必看的 7 个信号。',
    tags: ['就业', '避坑'],
    views: 2643, helpful: 219,
    content: `# 求职避坑指南

## 七个危险信号
1. **入职先交钱**：押金、服装费、培训费、体检费（指定机构高价）；
2. **培训贷**：以"岗前培训"名义让你贷款，承诺上岗后还款；
3. **薪资结构模糊**：只谈"综合薪资"，不谈底薪与绩效比例；
4. **不签劳动合同**：只签"实习协议"却按全职使用；
5. **扣押证件**：要求上交身份证、毕业证原件；
6. **岗位与实际不符**：面试开发，入职做销售；
7. **办公地点临时**：无固定地址，只在酒店或民房面试。

## 签三方前的核对清单
- [ ] 企业营业执照与经营范围可查
- [ ] 三方协议违约金条款明确（一般不超过 5000 元）
- [ ] 试用期时长符合法律（3 年以上合同试用期不超过 6 个月）
- [ ] 社保公积金缴纳基数与时间写明
- [ ] offer 中的薪资与合同一致

## 遇到问题找谁
- 就业指导中心 0371-6243 6790，可协助核实企业资质；
- 涉及培训贷、诈骗，立即联系保卫处 6110；
- 劳动纠纷可向郑州市劳动监察部门投诉。

## 简历避坑
不要写"精通"除非能答出原理；不要虚构项目；技术栈按"熟练 / 了解"如实标注。`,
  },
  {
    title: '计算机专业四年学习路线（信息工程学院版）',
    category: '学业辅导',
    summary: '每学期该学什么、做什么项目、考什么证。',
    tags: ['学习路线', '规划'],
    views: 4876, helpful: 421,
    content: `# 四年学习路线

## 大一：打基础
- 课程：C 语言、高等数学、离散数学、计算机导论；
- 目标：能独立写出 300 行以上的 C 程序；
- 建议：参加 ACM 集训队选拔、加入一个技术社团；
- 证书：计算机二级（可选）。

## 大二：进专业
- 课程：数据结构、面向对象（Java）、数据库原理、计算机组成；
- 项目：做一个带增删改查的管理系统（不要用模板）；
- 建议：开始用 Git，养成写 README 的习惯；
- 竞赛：蓝桥杯、大学生计算机设计大赛。

## 大三：定方向
- 课程：操作系统、计算机网络、软件工程、分布式；
- 三个方向：
  - **后端**：Java/Spring Boot + MySQL + Redis，做秒杀或订单系统；
  - **前端**：Vue/React + TypeScript，做组件库或可视化大屏；
  - **算法/AI**：Python + PyTorch，复现一篇论文或做数据集项目；
- 必做：一段真实实习（暑期）。

## 大四：出成果
- 秋招（9-11 月）是主战场，8 月前完成简历与项目打磨；
- 毕设选题尽量与实习方向一致，可复用；
- 补短板：算法题（LeetCode 200 题）、八股（操作系统/网络/数据库）。

## 每学期固定动作
1. 至少完成 1 个可展示的项目（GitHub 有 star 更好）；
2. 读 1 本专业书（不是教材）；
3. 写 1 篇技术总结；
4. 参加 1 次比赛或开源贡献。`,
  },
  {
    title: '实验室与设备使用规范（含 GPU 集群）',
    category: '技术实践',
    summary: '门禁、预约、GPU 使用、违规处理一次讲清。',
    tags: ['实验室', 'GPU'],
    views: 1204, helpful: 87,
    content: `# 实验室使用规范

## 门禁与预约
- 门禁权限需通过"教务/实验系统权限申请"工单开通，需指导教师确认；
- 实验楼 A 座开放时间 8:00-22:30，超时需登记；
- GPU 集群通过 SSH 使用，需先阅读《集群使用规范》。

## GPU 集群使用
1. 提交作业使用 \`sbatch\`，禁止前台长时间占用；
2. 单任务最长 24 小时，超时自动终止；
3. 显存不得超过申请额度，禁止多进程抢占；
4. **严禁挖矿**，违者永久取消权限并通报学院。

## 安全要求
- 离开实验室关闭电源、锁好门窗；
- 危化品（电池、清洗剂）按指定位置存放；
- 发现隐患通过校脉"实验室安全隐患上报"提交。

## 违规处理
- 首次违规：警告并暂停权限 7 天；
- 二次违规：暂停一学期；
- 造成设备损坏：按价赔偿并追究责任。`,
  },
  {
    title: '智慧校园能耗监测：宿舍用电异常怎么判断',
    category: '智慧校园',
    summary: '用电突增的四个常见原因与处置建议。',
    tags: ['能耗', '物联网'],
    views: 986, helpful: 74,
    content: `# 宿舍用电异常判断

## 数据口径
- 采集频率：每 15 分钟一次，来自各楼栋智能电表；
- 基准值：同楼栋同户型近 30 天日均值；
- 异常阈值：连续 3 个采集点超过基准 150%。

## 四个常见原因
1. **大功率电器**：热得快、电磁炉、电暖器，功率通常 >1000W，会触发阈值告警；
2. **设备待机累积**：多台电脑、显示器、路由器 24 小时待机；
3. **线路老化漏电**：表现为夜间基础负荷持续偏高，需电工排查；
4. **电表故障**：数据跳变无规律，需校验。

## 处置建议
- 立即处理：触发大功率告警 → 公寓管理员上门核查；
- 计划处理：待机负荷偏高 → 推送节能提醒；
- 观察：单次轻微超阈值 → 记录不处置。

## 节能小贴士
- 空调设置 26℃，每降低 1℃ 耗电增加约 7%；
- 电脑关机而非睡眠，年均省电约 30 度；
- 使用带开关插排，关闭待机功耗。`,
  },
  {
    title: '校脉平台使用指南与数据说明',
    category: '智慧校园',
    summary: '平台能做什么、数据从哪来、隐私如何保护。',
    tags: ['平台', '说明'],
    views: 745, helpful: 63,
    content: `# 校脉平台说明

## 平台定位
校脉是信息工程学院与中国电信郑州分公司共建的"校园服务中枢"，把分散在各部门的办事流程整合为统一入口，并用智能体降低办事门槛。

## 五大模块
1. **工作台**：待办工单、公告、快捷入口、服务推荐；
2. **办事大厅**：6 大类 21 项服务，材料清单与表单结构化；
3. **智能问答**：6 个赛道的智能体，基于知识库检索作答并给出引用；
4. **知识库**：办事攻略、反诈、学业与就业指南；
5. **管理后台**：工单流转、服务维护、数据看板、审计日志。

## 数据来源
- 服务目录与材料清单：各承办部门提供并定期校准；
- 知识库文章：学生处、保卫处、就业中心、信息处联合编写；
- 统计数据：平台自身工单与访问日志，不含个人敏感信息。

## 隐私与安全
- 口令使用 scrypt 加盐哈希存储，不可逆；
- 会话使用签名令牌，7 天过期；
- 所有管理操作写入审计日志；
- 演示数据均为虚构，不包含真实师生信息。`,
  },
];

for (const a of kb) {
  await conn.query(
    `INSERT INTO kb_articles (title,category,summary,content,tags,author,views,helpful)
     VALUES (?,?,?,?,?,?,?,?)`,
    [a.title, a.category, a.summary, a.content, J(a.tags), '校脉编辑部', a.views, a.helpful],
  );
}

const faqs = [
  ['补办学生证要多久？', '提交申请并上传白底一寸电子照后，3 个工作日后到行政楼 A208 领取。需本人携身份证，工本费 15 元。', '学籍教务', 210],
  ['成绩单可以让人代取吗？', '可以，代取人需携带本人身份证与申请人的校园卡照片，并在领取登记表签字。', '学籍教务', 132],
  ['请假超过 7 天怎么办？', '需辅导员、学院两级审批，并报教务处备案；7 天以上还需家长电话确认，可在申请中填写家长联系方式。', '学籍教务', 176],
  ['助学贷款什么时候到账？', '学校确认回执后，银行一般 5-10 个工作日内放款，学费部分直接划至学校，生活费打入本人账户。', '奖助学金', 204],
  ['困难认定没通过还能申请助学金吗？', '不能。困难认定是国家助学金与励志奖学金的前置条件，建议先补充材料重新认定。', '奖助学金', 158],
  ['勤工助学一个月能挣多少？', '时薪 15-20 元，每月不超过 40 小时，月收入约 600-800 元。', '奖助学金', 241],
  ['宿舍报修多久能上门？', '紧急类（漏水、断电、门锁）2 小时内响应，普通类 48 小时内上门。建议上传故障照片以缩短等待。', '后勤生活', 318],
  ['宿舍可以装路由器吗？', '不可以。私接路由器会被检测并限速，请使用校园网直接连接或交换机扩展。', '后勤生活', 287],
  ['校园卡充了钱没到账？', '线上充值为空中圈存，需在任意刷卡机贴卡 3 秒同步。若仍无余额，请到一食堂二层卡务窗口处理。', '后勤生活', 295],
  ['图书馆座位能约几天后的？', '每日 7:00 开放当日与次日预约，单次最长 4 小时。连续 3 次爽约暂停预约权限 7 天。', '后勤生活', 233],
  ['校园网为什么总掉线？', '21:00-23:00 为用网高峰，建议优先有线连接；若频繁掉线请提交报修并附错误码截图。', '网络信息', 341],
  ['校园邮箱怎么申请？', '校脉 → 办事大厅 → 网络信息 → 校园邮箱与软件正版授权，1 个工作日内开通，含 1TB OneDrive。', '网络信息', 189],
  ['毕业了校园邮箱还能用吗？', '毕业后保留 6 个月，之后转为校友邮箱，容量降为 5GB。', '网络信息', 96],
  ['简历门诊怎么预约？', '每周二、周四下午各 4 个名额，在校脉办事大厅预约并提前 1 天上传 PDF 简历。', '就业创业', 167],
  ['大二能找实习吗？', '可以。日常实习对年级无硬性要求，暑期实习建议大三起投；可通过"实习岗位推荐"按技能匹配。', '就业创业', 214],
  ['三方协议违约金一般多少？', '一般不超过 5000 元，签约前务必确认条款；过高可向就业指导中心咨询。', '就业创业', 145],
  ['遇到刷单兼职怎么办？', '立即停止并保存证据，拨打 110 与校保卫处 6110；已转账的越早报警止付成功率越高。', '安全治理', 402],
  ['校园 APP 要通讯录权限合理吗？', '与核心功能无关的权限属于过度收集，可拒绝授权；强制索取可向信息处举报。', '安全治理', 176],
  ['实验室 GPU 能跑多久？', '单任务最长 24 小时，超时自动终止；禁止挖矿，违者永久取消权限。', '技术实践', 88],
  ['怎么加入创新创业孵化基地？', '提交 10 页以内 BP，经初审与路演评审后签约入驻，提供免费工位与导师辅导。', '就业创业', 74],
];
for (const [qs, ans, cat, hot] of faqs) {
  await conn.query('INSERT INTO faqs (question,answer,category,hot) VALUES (?,?,?,?)', [qs, ans, cat, hot]);
}
log(`已写入 ${kb.length} 篇知识库文章 / ${faqs.length} 条常见问题`);

/* ============================ 公告 ============================ */
console.log('[6/8] 写入公告');
const anns = [
  ['关于举办"电信杯·TeleAgent 星辰超级智能体大赛"的通知', '信息工程学院联合中国电信郑州分公司举办智能体应用大赛，设六大赛道，一等奖 3000 元奖品。',
    `信息工程学院全体学生：

为深入贯彻国家关于加快发展数字经济、推进人工智能与实体经济深度融合的战略部署，落实中国电信"以 AI+ 赋能千行百业"的发展理念，信息工程学院与中国电信股份有限公司郑州分公司决定联合举办"电信杯·TeleAgent 星辰超级智能体大赛"。

**一、大赛主题**
用超级智能体点亮校园新生活

**二、赛道设置**
1. 学业星——专业课智能助教
2. 码力星——软件实训智能体
3. 安全星——网络与数据安全智能体
4. 职途星——AI 求职就业助手
5. 场景星——智慧校园 AI+ 场景应用（电信重点孵化）
6. 校园星——校园事务办事助手

**三、赛程**
- 宣传报名：2026 年 11 月 26 日 - 30 日
- 赛前培训：2026 年 12 月 3 日
- 作品创作：2026 年 12 月 5 日 - 16 日
- 初赛评审：2026 年 12 月 17 日（评选 20 支队伍晋级）
- 现场决赛：2026 年 12 月 24 日

**四、奖项**
一等奖 1 名（3000 元奖品）、二等奖 3 名（1500 元）、三等奖 6 名（1000 元）、优秀奖 10 名，另设优秀指导老师奖 10 名。

**五、报名**
报名链接：https://f.wps.cn/g/C4TJ7XEw/
咨询：李虎 17335773066；刘老师 17398983233

主办单位对本活动保留最终解释权。`, '通知', '信息工程学院', 1, 3821],
  ['校脉平台正式上线：21 项校园服务一个入口办完', '覆盖学籍、奖助、后勤、网络、就业、安全六大类，支持智能问答与一键建单。',
    `经过三个月建设，校脉校园服务中枢今日正式上线。

**能办什么**
- 学籍教务：成绩单、请假、改选课、学生证补办
- 奖助学金：励志奖学金、助学贷款回执、勤工助学
- 后勤生活：宿舍报修、调换寝室、一卡通、图书馆座位、快递
- 网络信息：校园网、校园邮箱、系统权限
- 就业创业：简历门诊、实习推荐、创业入孵
- 安全保卫：反诈上报、实验室隐患、失物招领

**有什么不一样**
每项服务都提供结构化材料清单、办理流程、表单字段与时效承诺；提交后可实时追踪工单状态，超时自动提醒。

**智能问答**
6 个校园智能体基于知识库检索作答，答案带引用来源，可直接一键建单。`, '公告', '校脉运营组', 0, 2210],
  ['2026-2027 学年第一学期期末考试安排', '考试周为 1 月 5 日 - 1 月 16 日，12 月 20 日起可查询个人考场。',
    `各位同学：

本学期期末考试定于 2027 年 1 月 5 日至 1 月 16 日进行。

1. 12 月 20 日起，可在教务系统查询个人考试时间与考场；
2. 考生须携带校园卡与身份证，缺一不得入场；
3. 缓考需在考试前 3 个工作日提交申请，附证明材料；
4. 考试期间图书馆延长开放至 23:00。

请合理安排复习，诚信应考。`, '教务', '教务处', 1, 1893],
  ['关于开展冬季宿舍安全大检查的通知', '12 月 15 日 - 20 日检查违规电器、私拉电线、消防通道，发现即整改。',
    `为保障冬季宿舍安全，后勤服务中心联合保卫处于 12 月 15 日至 20 日开展安全大检查。

**检查重点**
1. 大功率电器（热得快、电磁炉、电暖器）
2. 私拉电线、插座串联
3. 消防通道堆放杂物
4. 电动车电池入楼充电

**处理方式**
首次发现违规电器予以暂扣并登记，学期末领回；再次发现按学生手册处理。

请同学们提前自查。`, '后勤', '后勤服务中心', 0, 1420],
  ['就业指导中心：寒假实习双选会报名开启', '1 月 8 日举办，62 家企业参会，含中国电信、华为生态企业。',
    `寒假实习双选会将于 1 月 8 日在大学生活动中心举行。

**参会企业**：中国电信河南分公司、华为生态伙伴、郑州本地软件企业等 62 家。
**岗位方向**：Java 后端、前端、测试、运维、数据分析、产品。
**报名**：校脉办事大厅 → 就业创业 → 实习岗位推荐，选择"双选会"标签。
**准备**：请携带 5 份纸质简历，着正装。

就业指导中心
2026 年 12 月`, '就业', '就业指导中心', 0, 967],
  ['校园反诈预警：近期"注销校园贷"骗局高发', '已有多名学生接到冒充客服电话，请勿透露验证码。',
    `近期我校接到多起学生反映，称接到自称"某金融平台客服"的电话，称其名下有校园贷记录，不注销将影响征信。

**诈骗特征**
1. 能准确报出学生姓名、身份证号（信息已泄露）；
2. 要求下载屏幕共享软件"核查资金"；
3. 引导在多个平台借款后转入"安全账户"。

**请记住**
- 征信不会因"未注销校园贷"受影响；
- 任何要求转账的都是诈骗；
- 已转账立即拨打 110 与保卫处 6110。

保卫处
2026 年 12 月`, '安全', '保卫处', 1, 2634],
];
for (const [title, summary, content, cat, source, pinned, views] of anns) {
  await conn.query(
    'INSERT INTO announcements (title,summary,content,category,source,pinned,views,published_at) VALUES (?,?,?,?,?,?,?,DATE_SUB(NOW(), INTERVAL ? HOUR))',
    [title, summary, content, cat, source, pinned, views, Math.floor(Math.random() * 200) + 1],
  );
}
log(`已写入 ${anns.length} 条公告`);

/* ============================ 大赛队伍 ============================ */
console.log('[7/8] 写入大赛队伍与评分');
const teams = [
  ['XM-T001', '星火小队', 'scene', '场景星', '周慕白', '2022010218', ['沈星野', '顾清和'], '张瑞', '宿舍能耗异常诊断智能体', '基于智能电表数据识别大功率违规用电，自动生成处置建议并联动公寓管理员。', 'final', 92, 90, 88, 86, 90],
  ['XM-T002', '拾光', 'campus', '校园星', '林知远', '2022010142', ['苏晚晴'], '刘敏', '新生办事引导智能体', '面向新生的"第一周清单"智能体，把七件事拆成可勾选任务并自动生成提醒。', 'final', 89, 87, 91, 88, 92],
  ['XM-T003', 'NightCode', 'code', '码力星', '温屿', '2021010117', ['陈牧野', '叶司南'], '王振海', '课程项目预审助手', '按评分点对课程项目做结构、代码规范、安全性三维预审，输出整改清单。', 'final', 87, 93, 85, 82, 84],
  ['XM-T004', '回声', 'study', '学业星', '陈牧野', '2023010211', ['何予安'], '赵晗', '数据结构错题教练', '按错题类型聚类，生成针对性练习与知识点回链，支持难度自适应。', 'final', 85, 88, 86, 84, 88],
  ['XM-T005', '破晓', 'career', '职途星', '苏晚晴', '2022010143', ['林知远', '何予安'], '赵晗', '技术简历 ATS 诊断器', '模拟企业 ATS 解析简历，给出关键词覆盖度与量化表达改造建议。', 'final', 84, 82, 88, 86, 85],
  ['XM-T006', '沉默的羔羊', 'safe', '安全星', '沈星野', '2022010219', ['周慕白'], '刘敏', '反诈情景演练智能体', '用角色扮演还原四类高发骗局，训练学生识别话术，输出个人薄弱点。', 'final', 90, 85, 87, 89, 93],
  ['XM-T007', '杏仁糖', 'campus', '校园星', '何予安', '2023010212', ['叶司南'], '刘敏', '奖助政策问答助手', '把资助体系拆成决策树，按学生情况给出可申报项目与截止时间提醒。', 'prelim', null, null, null, null, null],
  ['XM-T008', '向量空间', 'code', '码力星', '顾清和', '2023010223', ['陈牧野'], '王振海', 'SQL 注入审计插件', '对学生实训代码做静态扫描，标注注入风险点并给出参数化改写示范。', 'prelim', null, null, null, null, null],
  ['XM-T009', '萤火', 'scene', '场景星', '叶司南', '2023010231', ['何予安'], '张瑞', '教室空调能耗调优', '结合课表与环境温度，给出分时空调策略，测算节电比例。', 'prelim', null, null, null, null, null],
  ['XM-T010', '渡口', 'study', '学业星', '林知远', '2022010142', ['温屿'], '赵晗', '操作系统概念图解器', '用可视化时序图解释进程调度与死锁，配套自测题。', 'prelim', null, null, null, null, null],
  ['XM-T011', '北纬 34 度', 'career', '职途星', '沈星野', '2022010219', [], '赵晗', '校招信息聚合助手', '聚合宣讲会与岗位信息，按技能与地点过滤并生成投递日历。', 'signup', null, null, null, null, null],
  ['XM-T012', '子午线', 'safe', '安全星', '温屿', '2021010117', ['顾清和'], '王振海', '隐私政策可读性改造', '把冗长的隐私政策改写为分级摘要，标注过度收集条款。', 'signup', null, null, null, null, null],
];
const W = [0.25, 0.30, 0.20, 0.15, 0.10];
for (const [no, name, tc, track, leader, leaderNo, members, advisor, project, intro, stage, ...scores] of teams) {
  let total = null;
  if (scores[0] !== null) {
    total = scores.reduce((acc, v, i) => acc + v * W[i], 0);
    total = Math.round(total * 100) / 100;
  }
  await conn.query(
    `INSERT INTO contest_teams (team_no,name,track_code,track,leader,leader_no,members,advisor,project,intro,stage,
      score_idea,score_tech,score_complete,score_speech,score_safety,score_total)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [no, name, tc, track, leader, leaderNo, J(members), advisor, project, intro, stage,
      scores[0], scores[1], scores[2], scores[3], scores[4], total],
  );
}
// 排名
await conn.query(`UPDATE contest_teams t JOIN (
    SELECT id, ROW_NUMBER() OVER (ORDER BY score_total DESC) AS rn FROM contest_teams WHERE score_total IS NOT NULL
  ) x ON x.id = t.id SET t.rank_no = x.rn`);
log(`已写入 ${teams.length} 支参赛队伍（含 6 支决赛队伍评分与排名）`);

/* ============================ 工单 ============================ */
console.log('[8/8] 写入示例工单与流转轨迹');
const [stuRows] = await conn.query("SELECT id, account, name FROM users WHERE role='student' ORDER BY id");
const [staffRows] = await conn.query("SELECT id, account, name, department FROM users WHERE role='staff' ORDER BY id");
const stu = Object.fromEntries(stuRows.map((r) => [r.account, r]));
const staff = staffRows;
const [svcRows] = await conn.query('SELECT id, code, name FROM services');
const svc = Object.fromEntries(svcRows.map((r) => [r.code, r]));

let seq = 0;
const today = (() => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
})();
const nextNo = () => {
  seq += 1;
  return `XM${today}${String(seq).padStart(3, '0')}`;
};

const ticketSeeds = [
  {
    user: '2022010142', code: 'dorm-repair', title: '12 号楼 305 卫生间水管渗水',
    content: '卫生间洗手台下方的水管接口持续渗水，地面有积水，晚上声音比较明显。已用毛巾临时垫住。',
    form: { dorm: '12 号楼 305', type: '水管漏水', detail: '洗手台下水管接口渗水', time: '下午 14:00-18:00' },
    priority: 'high', status: 'processing', assignee: 1, hoursAgo: 26,
    events: [
      ['create', null, 'submitted', '提交报修申请'],
      ['accept', 'staff', 'accepted', '已接单，安排维修师傅张师傅上门'],
      ['process', 'staff', 'processing', '已联系学生，约定今日 15:00 上门更换接口垫圈'],
    ],
    rating: null,
  },
  {
    user: '2022010143', code: 'grade-report', title: '申请中英文成绩单 5 份（考研复试）',
    content: '考研复试需要中英文对照成绩单 5 份，希望本周五前拿到，选择自取。',
    form: { copies: 5, lang: '中英文对照', purpose: '考研复试', delivery: '行政楼 A208 自取' },
    priority: 'normal', status: 'done', assignee: 0, hoursAgo: 96,
    events: [
      ['create', null, 'submitted', '提交申请'],
      ['accept', 'staff', 'accepted', '学籍科已受理'],
      ['process', 'staff', 'processing', '核对学籍状态正常，正在打印盖章'],
      ['finish', 'staff', 'done', '已打印 5 份并加盖公章，可到 A208 领取'],
    ],
    rating: 5, ratingText: '第二天就拿到了，老师很耐心。',
  },
  {
    user: '2023010211', code: 'campus-net', title: '宿舍校园网频繁掉线（错误码 E2553）',
    content: '每天晚上 21 点后频繁掉线，重新认证提示 E2553，怀疑设备被绑定满了。',
    form: { type: '频繁掉线', dorm: '9 号楼 412', detail: '晚间掉线，认证报 E2553' },
    priority: 'normal', status: 'accepted', assignee: 2, hoursAgo: 8,
    events: [
      ['create', null, 'submitted', '提交报修'],
      ['accept', 'staff', 'accepted', '已接单，先远程核查账号绑定情况'],
    ],
  },
  {
    user: '2022010218', code: 'scholarship-apply', title: '国家励志奖学金申请（计科 2022 级）',
    content: '已通过困难认定，上一学年绩点 3.82，专业排名 5/126，无违纪记录，申请国家励志奖学金。',
    form: { gpa: 3.82, rank: '5/126', story: '连续两学年专业前 5%，参与学科竞赛获省级二等奖，担任班级学习委员。' },
    priority: 'normal', status: 'need_info', assignee: 0, hoursAgo: 48,
    events: [
      ['create', null, 'submitted', '提交申请'],
      ['accept', 'staff', 'accepted', '资助中心已受理'],
      ['need_info', 'staff', 'need_info', '请补充省级竞赛获奖证书扫描件，用于佐证材料'],
    ],
  },
  {
    user: '2023010212', code: 'loan-confirm', title: '生源地助学贷款回执确认',
    content: '在国家开发银行办理了 12000 元助学贷款，回执校验码 483921，请协助确认。',
    form: { code: '483921', amount: 12000, bank: '国家开发银行' },
    priority: 'high', status: 'submitted', assignee: null, hoursAgo: 3,
    events: [['create', null, 'submitted', '提交回执确认申请']],
  },
  {
    user: '2022010219', code: 'anti-fraud', title: '疑似"注销校园贷"诈骗电话',
    content: '接到自称某平台客服电话，称我名下有校园贷记录需注销，已加我微信要求屏幕共享，我没有转账。',
    form: { type: '注销校园贷', amount: 0, detail: '对方能报出我的姓名和身份证号，要求下载屏幕共享软件', urgent: '未转账' },
    priority: 'urgent', status: 'processing', assignee: 3, hoursAgo: 2,
    events: [
      ['create', null, 'submitted', '一键上报涉诈线索'],
      ['accept', 'staff', 'accepted', '保卫处已接单，正在联系学生核实'],
      ['process', 'staff', 'processing', '已指导拉黑并安装国家反诈中心 APP，同步推送预警'],
    ],
  },
  {
    user: '2023010223', code: 'system-access', title: '申请 GPU 集群账号（毕业设计）',
    content: '毕业设计做图像分类，需 GPU 集群账号训练模型，指导教师王振海。',
    form: { target: 'GPU 服务器集群', advisor: 'T2018003', plan: '每周约 20 小时，使用 PyTorch 训练 ResNet，预计 3 个月。' },
    priority: 'normal', status: 'done', assignee: 2, hoursAgo: 120,
    events: [
      ['create', null, 'submitted', '提交权限申请'],
      ['accept', 'staff', 'accepted', '信息处已受理，等待导师确认'],
      ['process', 'staff', 'processing', '导师已确认，正在开通账号'],
      ['finish', 'staff', 'done', '账号已开通，初始口令已发至校园邮箱'],
    ],
    rating: 4, ratingText: '流程很快，规范文档建议置顶。',
  },
  {
    user: '2021010117', code: 'resume-clinic', title: '简历门诊预约（Java 后端方向）',
    content: '准备秋招 Java 后端，简历投了 20 家只有 2 个面试，想请老师看看问题。',
    form: { target: 'Java 后端开发工程师', slot: '周二 14:00', resumeText: '熟悉 SpringBoot、MySQL；做过课程项目管理系统' },
    priority: 'normal', status: 'closed', assignee: 3, hoursAgo: 200,
    events: [
      ['create', null, 'submitted', '预约简历门诊'],
      ['accept', 'staff', 'accepted', '已确认周二 14:00 线下面谈'],
      ['finish', 'staff', 'done', '已完成诊断，输出修改建议单'],
      ['close', 'student', 'closed', '已按建议修改简历'],
    ],
    rating: 5, ratingText: '老师指出项目描述缺少量化指标，改完后一周内收到 3 个面试。',
  },
  {
    user: '2023010231', code: 'library-seat', title: '四层研讨间预约（小组作业）',
    content: '四人小组做课程设计，想约周四下午研讨间。',
    form: { area: '四层研讨间', date: '2026-12-17', slot: '14:00-18:00' },
    priority: 'low', status: 'done', assignee: null, hoursAgo: 72,
    events: [
      ['create', null, 'submitted', '提交预约'],
      ['finish', 'system', 'done', '预约成功，研讨间 B-407，请扫码签到'],
    ],
    rating: 5, ratingText: '很方便',
  },
  {
    user: '2022010143', code: 'card-recharge', title: '校园卡充值 200 元未到账',
    content: '微信充值 200 元，支付成功但刷卡机显示余额没变。',
    form: { amount: 200, cardNo: '2022010143' },
    priority: 'high', status: 'done', assignee: 1, hoursAgo: 30,
    events: [
      ['create', null, 'submitted', '提交充值异常反馈'],
      ['accept', 'staff', 'accepted', '卡务中心已接单'],
      ['finish', 'staff', 'done', '确认为未贴卡同步，已指导在食堂刷卡机同步，余额已到账'],
    ],
    rating: 5, ratingText: '原来要贴卡同步，学到了。',
  },
  {
    user: '2023010211', code: 'leave-apply', title: '病假 2 天（附校医院证明）',
    content: '发烧 38.5℃，校医院建议休息两天，附诊断证明。',
    form: { startAt: '2026-12-15', endAt: '2026-12-16', type: '病假', reason: '上呼吸道感染，校医院建议休息', parentPhone: '13800001111' },
    priority: 'normal', status: 'accepted', assignee: 0, hoursAgo: 6,
    events: [
      ['create', null, 'submitted', '提交请假申请'],
      ['accept', 'staff', 'accepted', '辅导员已收到，正在审核'],
    ],
  },
  {
    user: '2022010218', code: 'lab-safety', title: '实验楼 A305 插排串联存在隐患',
    content: '实验室 A305 靠窗位置三个插排串联，接了 6 台设备，电线发热。',
    form: { room: '实验楼 A305', hazard: '用电安全', detail: '三个插排串联，负载较高，电线发热' },
    priority: 'high', status: 'done', assignee: 3, hoursAgo: 60,
    events: [
      ['create', null, 'submitted', '上报安全隐患'],
      ['accept', 'staff', 'accepted', '安全技术科已接单'],
      ['process', 'staff', 'processing', '已现场核查，要求立即拆除串联插排'],
      ['finish', 'staff', 'done', '已整改，增配 2 个固定插座，复查通过'],
    ],
    rating: 5, ratingText: '处理很及时。',
  },
  {
    user: '2023010223', code: 'email-account', title: '申请校园邮箱与 JetBrains 教育授权',
    content: '需要校园邮箱注册开发工具，同时申请 JetBrains 教育授权。',
    form: { resource: '全部', reason: '课程项目开发与毕业设计' },
    priority: 'low', status: 'submitted', assignee: null, hoursAgo: 1,
    events: [['create', null, 'submitted', '提交资源申请']],
  },
  {
    user: '2022010142', code: 'intern-recommend', title: '求 Java 后端实习内推（郑州）',
    content: '大三，掌握 Java/SpringBoot/MySQL/Redis，想在郑州找后端实习，可 1 月到岗。',
    form: { skills: 'Java, SpringBoot, MySQL, Redis, Vue', city: '郑州', startAt: '2027-01-10' },
    priority: 'normal', status: 'processing', assignee: 3, hoursAgo: 20,
    events: [
      ['create', null, 'submitted', '提交实习推荐申请'],
      ['accept', 'staff', 'accepted', '就业中心已受理'],
      ['process', 'staff', 'processing', '已匹配 6 个岗位，其中 2 个可内推，正在对接'],
    ],
  },
];

for (const t of ticketSeeds) {
  const u = stu[t.user];
  const s = svc[t.code];
  const assignee = t.assignee === null ? null : staff[t.assignee]?.id ?? null;
  const created = new Date(Date.now() - t.hoursAgo * 3600 * 1000);
  const finishedAt = ['done', 'closed'].includes(t.status)
    ? new Date(created.getTime() + 6 * 3600 * 1000) : null;
  const [res] = await conn.query(
    `INSERT INTO tickets (ticket_no,user_id,service_id,title,content,form_data,priority,status,assignee_id,contact,source,rating,rating_text,created_at,updated_at,finished_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [nextNo(), u.id, s.id, t.title, t.content, J(t.form), t.priority, t.status, assignee, u.account,
      Math.random() > 0.7 ? 'agent' : 'web', t.rating ?? null, t.ratingText ?? null,
      created, created, finishedAt],
  );
  const tid = res.insertId;
  let offset = 0;
  for (const [action, rawWho, toStatus, note] of t.events) {
    const who = rawWho ?? 'student';
    const actorId = who === 'student' ? u.id : who === 'staff' ? assignee : null;
    const actorName = who === 'student' ? u.name : who === 'staff' ? (staff[t.assignee]?.name ?? '承办人') : '系统';
    await conn.query(
      `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,to_status,note,created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
      [tid, actorId, actorName, who === 'system' ? 'system' : who, action, toStatus, note,
        new Date(created.getTime() + (offset += 45) * 60 * 1000)],
    );
  }
}
log(`已写入 ${ticketSeeds.length} 条工单及流转轨迹`);

// 让工单号计数器与已写入的工单对齐，后续新建工单不会撞号
await conn.query(
  `INSERT INTO ticket_seq (day, n) VALUES (?, ?)
   ON DUPLICATE KEY UPDATE n = GREATEST(n, VALUES(n))`,
  [today, seq],
);
log(`工单号计数器已对齐（${today} → ${seq}）`);

// 反馈
const fbs = [
  [1, 'idea', '希望智能问答能直接帮我建单，现在要跳转两步。', '138****2142', 1],
  [2, 'content', '反诈那篇文章写得很实用，建议做成新生必修。', null, 1],
  [3, 'bug', '图书馆预约选日期时，选到下个月会报错。', '138****2111', 0],
  [4, 'idea', '建议加上"办事进度"消息推送，微信通知更好。', null, 0],
];
for (const [uid, type, content, contact, handled] of fbs) {
  await conn.query('INSERT INTO feedbacks (user_id,type,content,contact,handled) VALUES (?,?,?,?,?)',
    [uid, type, content, contact, handled]);
}

// 审计日志样例
const audits = [
  [staff[0].id, staff[0].name, 'ticket.accept', 'ticket', '1', '接单：12 号楼 305 卫生间水管渗水'],
  [staff[2].id, staff[2].name, 'service.update', 'service', '14', '更新校园网故障排查手册'],
  [1, '系统管理员', 'agent.publish', 'agent', 'campus-star', '发布校园星 v1.2'],
  [staff[1].id, staff[1].name, 'ticket.finish', 'ticket', '12', '完成：实验室 A305 插排整改'],
];
for (const [uid, actor, action, tt, ti, detail] of audits) {
  await conn.query('INSERT INTO audit_logs (user_id,actor,action,target_type,target_id,detail) VALUES (?,?,?,?,?,?)',
    [uid, actor, action, tt, ti, detail]);
}

// 智能体调用量
const [agRows] = await conn.query('SELECT id FROM agents ORDER BY id');
const calls = [4821, 3102, 2288, 2467, 1934, 1620];
for (let i = 0; i < agRows.length; i += 1) {
  await conn.query('UPDATE agents SET calls=? WHERE id=?', [calls[i] ?? 500, agRows[i].id]);
}

const counts = await Promise.all([
  conn.query('SELECT COUNT(*) c FROM users'), conn.query('SELECT COUNT(*) c FROM services'),
  conn.query('SELECT COUNT(*) c FROM tickets'), conn.query('SELECT COUNT(*) c FROM kb_articles'),
  conn.query('SELECT COUNT(*) c FROM agents'), conn.query('SELECT COUNT(*) c FROM contest_teams'),
]);
console.log('\n完成。数据统计：');
console.log(`  用户 ${counts[0][0][0].c} · 服务 ${counts[1][0][0].c} · 工单 ${counts[2][0][0].c} · 知识库 ${counts[3][0][0].c} · 智能体 ${counts[4][0][0].c} · 队伍 ${counts[5][0][0].c}`);
console.log('\n演示账号：');
console.log('  学生   2022010142 / 123456  （林知远）');
console.log('  教职工 T2019007   / 123456  （刘敏 · 学生处）');
console.log('  管理员 admin      / admin123\n');

await conn.end();

