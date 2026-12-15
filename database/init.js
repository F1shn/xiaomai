/**
 * 一键初始化数据库
 * 1) 读取 .env 配置
 * 2) 用 mysql2 直连（不指定库）执行 schema.sql
 * 3) 执行 seed.js 灌入演示数据
 *
 * 运行：node database/init.js
 */
import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';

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
  multipleStatements: true,
  charset: 'utf8mb4',
};
const DB_NAME = process.env.DB_NAME || 'xiaomai';

async function main() {
  console.log('\n校脉 · 数据库初始化');
  console.log('------------------------------------');
  console.log(`目标：${cfg.host}:${cfg.port}　库名：${DB_NAME}\n`);

  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    const [rows] = await conn.query('SELECT VERSION() AS v');
    console.log(`✓ 已连接 MySQL ${rows[0].v}`);
  } catch (e) {
    console.error(`✗ 无法连接 MySQL：${e.message}`);
    console.error('  请检查 .env 中的 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD，以及 MySQL 服务是否启动。');
    process.exit(1);
  }

  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  console.log('→ 执行 schema.sql …');
  try {
    await conn.query(sql);
    console.log('✓ 建库建表完成（14 张表）');
  } catch (e) {
    console.error(`✗ 建表失败：${e.message}`);
    await conn.end();
    process.exit(1);
  }
  await conn.end();

  console.log('→ 写入演示数据 …\n');
  const child = spawn(process.execPath, [join(__dirname, 'seed.js')], {
    stdio: 'inherit', cwd: join(__dirname, '..'),
  });
  child.on('exit', (code) => {
    if (code !== 0) {
      console.error('\n✗ 种子数据写入失败。');
      process.exit(code ?? 1);
    }
    console.log('\n→ 写入校园 GIS 数据 …');
    const campus = spawn(process.execPath, [join(__dirname, 'campus-seed.js')], {
      stdio: 'inherit', cwd: join(__dirname, '..'),
    });
    campus.on('exit', (c2) => {
      if (c2 === 0) {
        console.log('\n✓ 初始化完成，运行 npm start 启动服务。');
        console.log(`  地址：http://127.0.0.1:${process.env.PORT || 5188}\n`);
      } else {
        console.error('\n✗ 校园 GIS 数据写入失败。');
      }
      process.exit(c2 ?? 1);
    });
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
