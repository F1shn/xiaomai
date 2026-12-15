/**
 * 校脉 · 导航记录表初始化
 * 节点与道路是代码内静态数据（campus-data.js），这里只建记录表并清空。
 * 运行：node database/campus-seed.js
 */
import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { JUNCTIONS, ROADS, BUILDINGS } from './campus-data.js';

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

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'xiaomai',
  charset: 'utf8mb4',
  multipleStatements: true,
});

console.log('\n校脉 · 校园 GIS 初始化');
console.log('------------------------------------');

// 清理已废弃的旧表
await conn.query('DROP TABLE IF EXISTS campus_edges');
await conn.query('DROP TABLE IF EXISTS campus_nodes');

await conn.query(readFileSync(join(__dirname, 'campus.sql'), 'utf8'));
await conn.query('TRUNCATE TABLE campus_routes');
console.log('✓ 建表 campus_routes（节点与道路为代码内静态数据）');

// 校验引用完整性
const codes = new Set(JUNCTIONS.map((j) => j.code));
const errs = [];
for (const [a, b] of ROADS) {
  if (!codes.has(a)) errs.push(`道路引用了不存在的路口 ${a}`);
  if (!codes.has(b)) errs.push(`道路引用了不存在的路口 ${b}`);
}
for (const b of BUILDINGS) {
  for (const acc of b.access || []) {
    if (!codes.has(acc)) errs.push(`${b.code} 接入不存在的路口 ${acc}`);
  }
}

console.log(`✓ 静态数据：${JUNCTIONS.length} 个路口 · ${ROADS.length} 条道路 · ${BUILDINGS.length} 个场所`);
if (errs.length) {
  console.error('\n✗ 数据引用有误：');
  errs.forEach((e) => console.error(`  - ${e}`));
  await conn.end();
  process.exit(1);
}
console.log('✓ 引用完整性校验通过\n');
await conn.end();
