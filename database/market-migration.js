/**
 * 校脉 Xiaomai · 旧物交易功能模块 数据库迁移
 * ------------------------------------------------------------------
 * 新建：market_items(商品) / market_chats(买卖会话) / market_messages(聊天消息)
 * 幂等：可重复运行；CREATE TABLE IF NOT EXISTS 不会破坏已有数据。
 * 运行：node database/market-migration.js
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
CREATE TABLE IF NOT EXISTS \`market_items\` (
  \`id\`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`seller_id\`   INT UNSIGNED NOT NULL,
  \`seller_name\` VARCHAR(40)  NOT NULL,
  \`title\`       VARCHAR(80)  NOT NULL,
  \`description\` TEXT,
  \`price\`       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  \`category\`    VARCHAR(24)  NOT NULL DEFAULT '其他',
  \`condition\`   VARCHAR(16)  NOT NULL DEFAULT '九成新',
  \`images\`      JSON DEFAULT NULL COMMENT '图片相对路径数组 ["/uploads/xxx.jpg"]',
  \`location\`    VARCHAR(80)  DEFAULT NULL COMMENT '交易地点',
  \`status\`      TINYINT      NOT NULL DEFAULT 1 COMMENT '1在售 0已下架/售出',
  \`views\`       INT          NOT NULL DEFAULT 0,
  \`created_at\`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_market_status\` (\`status\`, \`created_at\`),
  KEY \`idx_market_seller\` (\`seller_id\`),
  KEY \`idx_market_cat\` (\`category\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='旧物交易-商品';

CREATE TABLE IF NOT EXISTS \`market_chats\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`item_id\`    INT UNSIGNED NOT NULL,
  \`buyer_id\`   INT UNSIGNED NOT NULL,
  \`seller_id\`  INT UNSIGNED NOT NULL,
  \`last_at\`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`created_at\` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_chat_pair\` (\`item_id\`,\`buyer_id\`,\`seller_id\`),
  KEY \`idx_chat_buyer\` (\`buyer_id\`,\`last_at\`),
  KEY \`idx_chat_seller\` (\`seller_id\`,\`last_at\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='旧物交易-买卖会话';

CREATE TABLE IF NOT EXISTS \`market_messages\` (
  \`id\`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`chat_id\`    INT UNSIGNED NOT NULL,
  \`sender_id\`  INT UNSIGNED NOT NULL,
  \`content\`    VARCHAR(1000) NOT NULL,
  \`is_read\`    TINYINT      NOT NULL DEFAULT 0 COMMENT '0接收方未读 1已读',
  \`created_at\` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_msg_chat\` (\`chat_id\`,\`id\`),
  KEY \`idx_msg_unread\` (\`chat_id\`,\`is_read\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='旧物交易-聊天消息';
`;

// 针对已存在的 market_messages 表幂等补齐 is_read 列（旧库升级）
const UPGRADE_SQL = `
SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'market_messages' AND COLUMN_NAME = 'is_read'
);
SET @ddl := IF(@col = 0,
  'ALTER TABLE \`market_messages\` ADD COLUMN \`is_read\` TINYINT NOT NULL DEFAULT 0 COMMENT ''0接收方未读 1已读'' AFTER \`content\`',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'market_messages' AND INDEX_NAME = 'idx_msg_unread'
);
SET @ddl2 := IF(@idx = 0,
  'CREATE INDEX \`idx_msg_unread\` ON \`market_messages\` (\`chat_id\`,\`is_read\`)',
  'SELECT 1');
PREPARE stmt2 FROM @ddl2; EXECUTE stmt2; DEALLOCATE PREPARE stmt2;
`;

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    const [v] = await conn.query('SELECT VERSION() AS v');
    console.log('\n校脉 · 旧物交易模块数据库迁移');
    console.log('------------------------------------');
    console.log(`已连接 MySQL ${v[0].v}\n`);
    await conn.query(SQL);
    await conn.query(UPGRADE_SQL);
    console.log('✓ market_items    商品表就绪');
    console.log('✓ market_chats    会话表就绪');
    console.log('✓ market_messages 消息表就绪（含 is_read 未读标记）');
    const [tables] = await conn.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_NAME LIKE 'market_%' ORDER BY TABLE_NAME`,
      [process.env.DB_NAME || 'xiaomai']);
    console.log(`\n完成。market_* 表共 ${tables.length} 张：${tables.map(t => t.TABLE_NAME).join(', ')}\n`);
  } catch (e) {
    console.error('✗ 失败：', e.message);
    process.exitCode = 1;
  } finally {
    if (conn) await conn.end();
  }
}

main();
