/**
 * 校脉 Xiaomai · 校园论坛演示动态种子
 * 幂等：先清空 forum_* 三张表再插入，可重复运行。
 * 运行：node database/forum-seed.js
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
  } catch { /* optional */ }
}
loadEnv();
const cfg = {
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'xiaomai', charset: 'utf8mb4', multipleStatements: true,
};

// 用户：1林知远 2苏晚晴 3陈牧野 4何予安 5周慕白 6沈星野 7顾清和 8温屿
const POSTS = [
  { a: 1, n: '林知远', t: '校园日常', c: '期末周的三楼自习室，从早上八点坐到晚上十点。窗边那排位置真的绝，安静、有阳光、插座还多。有一起冲刺高数的同学吗，互相抽查知识点那种 🙌', imgs: [], likes: 12, cmts: [['苏晚晴','同款位置！明天约起来'],['陈牧野','带我一个，我线性代数还没看完']] },
  { a: 2, n: '苏晚晴', t: '求助问答', c: '想问一下，图书馆的考研专用座位怎么预约呀？看到公告说要提前在系统里抢，但找不到入口，有没有学长学姐指点一下～', imgs: [], likes: 5, cmts: [['何予安','公众号「校脉」里办事大厅搜「座位预约」就行']] },
  { a: 3, n: '陈牧野', t: '社团活动', c: '羽毛球社团这周六下午在体育馆约局！场地已经订好，新手也欢迎，我们有人带。想来的在评论区扣个1，我好统计人数安排场地 🏸', imgs: ['/assets/studio/awards.svg'], likes: 23, cmts: [['周慕白','1！带拍子小白求带'],['林知远','算我一个'],['顾清和','1']] },
  { a: 4, n: '何予安', t: '美食探店', c: '生活馆二楼新开的那家麻辣烫，汤底居然可以自己选，番茄锅底意外好吃。人均十五，量还挺大，打工人食堂又多了一个选择 😋', imgs: [], likes: 9, cmts: [['温屿','明天就去试试']] },
  { a: 5, n: '周慕白', t: '课程学习', c: '整理了《数据结构》期末复习提纲，把常考的几种排序算法和复杂度都归到一起了，需要的同学评论区说一声，我发群里共享。大家一起过！', imgs: ['/assets/studio/grade-report.svg'], likes: 31, cmts: [['沈星野','太需要了，跪求'],['苏晚晴','已收藏，感谢分享！']] },
  { a: 7, n: '顾清和', t: '运动健康', c: '连续晨跑打卡第 30 天！从一开始跑八百米就喘，到现在轻松五公里。操场六点的风真的很舒服，推荐给想开始运动又犹豫的同学，迈出第一步就赢了 💪', imgs: [], likes: 18, cmts: [['陈牧野','厉害了，向你学习']] },
  { a: 8, n: '温屿', t: '二手闲置', c: '出一台九成新的护眼台灯，LED 三档调光，毕业带回不去便宜转给学弟学妹。图书馆门口自提，三十块拿走～ 详情在旧物交易也能看到。', imgs: ['/assets/studio/desk.svg'], likes: 4, cmts: [] },
  { a: 6, n: '沈星野', t: '校园日常', c: '今天路过中心湖，发现有同学在写生，画里的湖光和晚霞比照片还好看。突然觉得在这个学校读书也挺幸福的，分享给忙到没空抬头看风景的大家 🌅', imgs: [], likes: 27, cmts: [['林知远','确实，忙久了忘了抬头']] },
];

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    console.log('\n校脉 · 校园论坛演示动态种子');
    console.log('------------------------------------\n');
    await conn.query('DELETE FROM forum_likes');
    await conn.query('DELETE FROM forum_comments');
    await conn.query('DELETE FROM forum_posts');
    for (const p of POSTS) {
      const [r] = await conn.query(
        `INSERT INTO forum_posts (author_id,author_name,content,images,topic,likes_count,comments_count,created_at)
         VALUES (?,?,?,?,?,?,?, DATE_SUB(NOW(), INTERVAL ? HOUR))`,
        [p.a, p.n, p.c, JSON.stringify(p.imgs), p.t, p.likes, p.cmts.length, Math.floor(Math.random()*48)+1]);
      const pid = r.insertId;
      // 点赞：随机挑几个用户（不含作者）
      const others = [1,2,3,4,5,6,7,8].filter((id) => id !== p.a);
      const likers = others.slice(0, Math.min(p.likes, others.length));
      for (const uid of likers) {
        await conn.query('INSERT IGNORE INTO forum_likes (post_id,user_id) VALUES (?,?)', [pid, uid]);
      }
      // 评论
      for (const [who, text] of p.cmts) {
        const cid = (await conn.query('SELECT id FROM users WHERE name=?', [who]))[0][0]?.id || 1;
        await conn.query(
          'INSERT INTO forum_comments (post_id,user_id,user_name,content) VALUES (?,?,?,?)',
          [pid, cid, who, text]);
      }
    }
    const [cnt] = await conn.query('SELECT COUNT(*) AS n FROM forum_posts');
    console.log(`✓ 已灌入 ${cnt[0].n} 条动态（含点赞与评论）\n`);
  } catch (e) {
    console.error('✗ 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
}
main();
