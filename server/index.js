import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config, ping } from './db.js';
import { sessionMiddleware } from './auth.js';
import authRoutes, { loadUser } from './routes/auth.js';
import serviceRoutes from './routes/services.js';
import ticketRoutes from './routes/tickets.js';
import agentRoutes from './routes/agents.js';
import kbRoutes from './routes/kb.js';
import portalRoutes from './routes/portal.js';
import adminRoutes from './routes/admin.js';
import campusRoutes from './routes/campus.js';
import chatRoutes from './routes/chat.js';
import marketRoutes from './routes/market.js';
import forumRoutes from './routes/forum.js';
import { llmReady, llmPing, LLM } from './llm.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(sessionMiddleware);
app.use(loadUser);

// 轻量访问日志
app.use((req, _res, next) => {
  if (!req.path.startsWith('/assets/')) {
    const stamp = new Date().toISOString().slice(11, 19);
    console.log(`${stamp} ${req.method} ${req.originalUrl}`);
  }
  next();
});

app.get('/api/health', async (_req, res) => {
  try {
    const row = await ping();
    const llm = llmReady() ? await llmPing() : { ok: false, reason: 'no-key' };
    res.json({ ok: true, db: row.v, llm, time: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ ok: false, error: e.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/kb', kbRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/campus', campusRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/forum', forumRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在' }));

app.use(express.static(join(__dirname, '..', 'public'), {
  extensions: ['html'],
  maxAge: 0,
  etag: true,
}));

// SPA 兜底：非 /api 路径一律返回首页
app.get('*', (_req, res) => {
  res.sendFile(join(__dirname, '..', 'public', 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  const status = err.status || 500;
  res.status(status).json({ error: err.expose ? err.message : '服务器内部错误', detail: process.env.NODE_ENV === 'production' ? undefined : err.message });
});

const server = app.listen(config.port_http, '127.0.0.1', async () => {
  let dbInfo = '未连接';
  try {
    const row = await ping();
    dbInfo = `MySQL ${row.v}`;
  } catch (e) {
    dbInfo = `连接失败：${e.message}`;
  }
  let llmInfo = '未配置（回退本地检索）';
  if (llmReady()) {
    const p = await llmPing();
    llmInfo = p.ok ? `已连接 ${LLM.model}（${p.latency}ms）` : `异常：${p.reason}`;
  }
  console.log('');
  console.log('  校脉 Xiaomai · 校园服务中枢');
  console.log('  ----------------------------------------');
  console.log(`  本地地址   http://127.0.0.1:${config.port_http}`);
  console.log(`  数据库     ${config.host}:${config.port}/${config.database}`);
  console.log(`  连接状态   ${dbInfo}`);
  console.log(`  AI 引擎    ${llmInfo}`);
  console.log('');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`\n收到 ${sig}，正在关闭…`);
    server.close(() => process.exit(0));
  });
}
