/**
 * 校脉 Xiaomai · 校园论坛（朋友圈式动态）数据库迁移
 * ------------------------------------------------------------------
 * 新建：forum_posts(动态) / forum_comments(评论) / forum_likes(点赞)
 * 幂等：CREATE TABLE IF NOT EXISTS，可重复运行，不破坏已有数据。
 * 运行：node database/forum-migration.js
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
  multipleStatements: true,
};

const SQL = `
CREATE TABLE IF NOT EXISTS \`forum_posts\` (
  \`id\`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`author_id\`     INT UNSIGNED NOT NULL,
  \`author_name\`   VARCHAR(40)  NOT NULL,
  \`author_avatar\` VARCHAR(200) DEFAULT NULL,
  \`content\`       VARCHAR(2000) NOT NULL,
  \`images\`        JSON DEFAULT NULL COMMENT '图片相对路径数组',
  \`topic\`         VARCHAR(24)  NOT NULL DEFAULT '校园日常',
  \`likes_count\`   INT NOT NULL DEFAULT 0,
  \`comments_count\` INT NOT NULL DEFAULT 0,
  \`status\`        TINYINT NOT NULL DEFAULT 1 COMMENT '1正常 0已删除',
  \`created_at\`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_forum_time\` (\`status\`,\`created_at\`),
  KEY \`idx_forum_author\` (\`author_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='校园论坛-动态';

CREATE TABLE IF NOT EXISTS \`forum_comments\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`post_id\`    INT UNSIGNED NOT NULL,
  \`user_id\`    INT UNSIGNED NOT NULL,
  \`user_name\`  VARCHAR(40)  NOT NULL,
  \`content\`    VARCHAR(500) NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_comment_post\` (\`post_id\`,\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='校园论坛-评论';

CREATE TABLE IF NOT EXISTS \`forum_likes\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`post_id\`    INT UNSIGNED NOT NULL,
  \`user_id\`    INT UNSIGNED NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_like\` (\`post_id\`,\`user_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='校园论坛-点赞';
`;

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    const [v] = await conn.query('SELECT VERSION() AS v');
    console.log('\n校脉 · 校园论坛数据库迁移');
    console.log('------------------------------------');
    console.log(`已连接 MySQL ${v[0].v}\n`);
    await conn.query(SQL);
    console.log('✓ forum_posts    动态表就绪');
    console.log('✓ forum_comments 评论表就绪');
    console.log('✓ forum_likes    点赞表就绪');
    const [tables] = await conn.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME LIKE 'forum_%' ORDER BY TABLE_NAME`,
      [process.env.DB_NAME || 'xiaomai']);
    console.log(`\n完成。forum_* 表共 ${tables.length} 张：${tables.map(t => t.TABLE_NAME).join(', ')}\n`);
  } catch (e) {
    console.error('✗ 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
}

main();
