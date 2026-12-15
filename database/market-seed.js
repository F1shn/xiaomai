/**
 * 校脉 Xiaomai · 旧物交易演示商品种子
 * 运行：node database/market-seed.js
 * 会先清空 market_* 三张表再写入演示数据（仅演示数据，不影响其他业务）。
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
  } catch { /* ignore */ }
}
loadEnv();
const cfg = {
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'xiaomai', charset: 'utf8mb4', multipleStatements: true,
};

// [账号, 标题, 描述, 价格, 分类, 成色, 图片, 地点, 几天前]
const items = [
  ['2022010142', '同济大学高等数学（上下册）', '第七版，几乎全新，无笔记无涂画。学期结束出，自提可小刀。', 28.00, '教材教辅', '九成新', ['/uploads/sample-01.jpg'], '图书馆一层大厅', 0],
  ['2022010142', '考研英语真题套装（2015-2025）', '张剑黄皮书，含解析，自己做完已整理笔记，转让给需要的学弟学妹。', 45.00, '教材教辅', '八成新', ['/uploads/sample-02.jpg'], '生活馆门口', 1],
  ['2022010142', '九成新护眼台灯（LED）', '宿舍用的护眼台灯，三档调光，因毕业出。功能完好，带原包装。', 35.00, '生活用品', '九成新', ['/uploads/sample-03.jpg'], '学生公寓二区', 2],
  ['2022010143', '捷安特山地自行车 ATX 810', '骑了两年，保养良好，刚换的新轮胎。适合通勤上课，可当面试骑。', 680.00, '自行车', '八成新', ['/uploads/sample-04.jpg'], '南门车棚', 0],
  ['2023010211', 'iPad 9 64G 银色 + 保护壳', '上网课买的，电池健康 92%，带原装充电器和保护壳，无磕碰。', 1350.00, '数码电子', '九成新', ['/uploads/sample-05.jpg'], '行政楼附近', 1],
  ['2023010211', '机械键盘（樱桃轴 87键）', '自己组的第一把机械键盘，手感很好，想换音箱所以出。含键帽。', 210.00, '数码电子', '八成新', ['/uploads/sample-06.jpg'], '实验实训中心', 3],
  ['2023010212', '尤尼克斯羽毛球拍', '买来打了几次，线全新，含球包和三个球。诚心要可议价。', 160.00, '运动户外', '九成新', ['/uploads/sample-07.jpg'], '体育馆门口', 2],
  ['2023010212', '宿舍小冰箱 50L', '迷你冰箱，制冷正常，搬家带不走，自提。', 180.00, '生活用品', '八成新', ['/uploads/sample-08.jpg'], '学生公寓四区', 4],
  ['2022010218', '线性代数辅导讲义', '李永乐讲义，配视频课笔记，考研数学可用。', 20.00, '教材教辅', '有使用痕迹', ['/uploads/sample-09.jpg'], '可校内快递', 5],
  ['2022010142', '免费赠送 绿植盆栽若干', '毕业带不走，几盆好养的绿萝和多肉，免费自取，先到先得。', 0.00, '其他', '九成新', ['/uploads/sample-10.jpg'], '艺文广场', 0],
];

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    console.log('\n校脉 · 旧物交易演示数据');
    console.log('------------------------------------');
    await conn.query('DELETE FROM market_messages; DELETE FROM market_chats; DELETE FROM market_items;');
    const [users] = await conn.query('SELECT id, account, name FROM users');
    const byAccount = {};
    users.forEach(u => { byAccount[u.account] = u; });
    for (const [account, title, desc, price, cat, cond, imgs, loc, daysAgo] of items) {
      const u = byAccount[account];
      if (!u) { console.warn(`跳过（账号不存在）：${account}`); continue; }
      await conn.query(
        `INSERT INTO market_items (seller_id,seller_name,title,description,price,category,\`condition\`,images,location,status,views,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,1,?, NOW() - INTERVAL ? DAY)`,
        [u.id, u.name, title, desc, price, cat, cond, JSON.stringify(imgs), loc, (title.length * 7) % 120, daysAgo]);
    }
    const [cnt] = await conn.query('SELECT COUNT(*) AS c FROM market_items');
    console.log(`✓ 已写入 ${cnt[0].c} 件演示商品`);
    console.log(`地址：http://127.0.0.1:${process.env.PORT || 5188}/#/market\n`);
  } catch (e) {
    console.error('✗ 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
}
main();
