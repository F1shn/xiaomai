import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { requireAuth } from '../auth.js';
import { generateReply } from '../agent-engine.js';

const router = Router();

const shapeAgent = (a) => ({
  ...a,
  starters: parseJSON(a.starters, []),
  skills: parseJSON(a.skills, []),
  kb_scope: parseJSON(a.kb_scope, {}),
});

router.get('/', async (_req, res, next) => {
  try {
    const rows = await q('SELECT * FROM agents ORDER BY sort ASC');
    res.json({ agents: rows.map(shapeAgent) });
  } catch (e) { next(e); }
});

router.get('/:code', async (req, res, next) => {
  try {
    const a = await one('SELECT * FROM agents WHERE code = ?', [req.params.code]);
    if (!a) return res.status(404).json({ error: '智能体不存在' });
    res.json({ agent: shapeAgent(a) });
  } catch (e) { next(e); }
});

/* --------------------------- 会话 --------------------------- */
router.get('/:code/sessions', requireAuth, async (req, res, next) => {
  try {
    const a = await one('SELECT id FROM agents WHERE code = ?', [req.params.code]);
    if (!a) return res.status(404).json({ error: '智能体不存在' });
    const rows = await q(
      `SELECT s.id, s.title, s.created_at, s.updated_at,
              (SELECT COUNT(*) FROM agent_messages m WHERE m.session_id = s.id) AS msg_count
       FROM agent_sessions s WHERE s.user_id = ? AND s.agent_id = ?
       ORDER BY s.updated_at DESC LIMIT 30`, [req.user.id, a.id],
    );
    res.json({ sessions: rows });
  } catch (e) { next(e); }
});

router.post('/:code/sessions', requireAuth, async (req, res, next) => {
  try {
    const a = await one('SELECT * FROM agents WHERE code = ?', [req.params.code]);
    if (!a) return res.status(404).json({ error: '智能体不存在' });
    const title = (req.body?.title || '新的对话').slice(0, 60);
    const r = await q('INSERT INTO agent_sessions (user_id,agent_id,title) VALUES (?,?,?)', [req.user.id, a.id, title]);
    await q(
      `INSERT INTO agent_messages (session_id,role,content) VALUES (?, 'assistant', ?)`,
      [r.insertId, parseJSON(a.greeting, '') || a.greeting || ''],
    );
    const messages = await q('SELECT * FROM agent_messages WHERE session_id = ? ORDER BY id ASC', [r.insertId]);
    res.status(201).json({ session: { id: r.insertId, title }, messages: messages.map((m) => ({ ...m, citations: parseJSON(m.citations, []), actions: parseJSON(m.actions, []) })) });
  } catch (e) { next(e); }
});

router.get('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const s = await one(
      `SELECT s.*, a.code AS agent_code, a.name AS agent_name, a.hue, a.icon, a.starters
       FROM agent_sessions s JOIN agents a ON a.id = s.agent_id
       WHERE s.id = ? AND s.user_id = ?`, [Number(req.params.id), req.user.id],
    );
    if (!s) return res.status(404).json({ error: '会话不存在' });
    const messages = await q('SELECT * FROM agent_messages WHERE session_id = ? ORDER BY id ASC', [s.id]);
    res.json({
      session: { ...s, starters: parseJSON(s.starters, []) },
      messages: messages.map((m) => ({ ...m, citations: parseJSON(m.citations, []), actions: parseJSON(m.actions, []) })),
    });
  } catch (e) { next(e); }
});

router.delete('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const s = await one('SELECT id FROM agent_sessions WHERE id = ? AND user_id = ?', [Number(req.params.id), req.user.id]);
    if (!s) return res.status(404).json({ error: '会话不存在' });
    await q('DELETE FROM agent_sessions WHERE id = ?', [s.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* --------------------------- 对话 --------------------------- */
router.post('/sessions/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const sid = Number(req.params.id);
    const text = String(req.body?.content || '').trim();
    if (!text) return res.status(400).json({ error: '请输入内容' });
    if (text.length > 2000) return res.status(400).json({ error: '单次提问不超过 2000 字' });

    const s = await one(
      `SELECT s.*, a.* FROM agent_sessions s JOIN agents a ON a.id = s.agent_id
       WHERE s.id = ? AND s.user_id = ?`, [sid, req.user.id],
    );
    if (!s) return res.status(404).json({ error: '会话不存在' });

    const started = Date.now();
    await q('INSERT INTO agent_messages (session_id,role,content) VALUES (?, "user", ?)', [sid, text]);
    // 取本会话中此前最近的用户提问，用于多轮指代
    const history = (await q(
      `SELECT content FROM agent_messages WHERE session_id = ? AND role = 'user' ORDER BY id DESC LIMIT 4`,
      [sid],
    )).map((r) => r.content).filter((c) => c && c !== text);
    const reply = await generateReply(s, text, history);
    const latency = Date.now() - started;

    const r = await q(
      `INSERT INTO agent_messages (session_id,role,content,citations,actions,latency_ms)
       VALUES (?,'assistant',?,?,?,?)`,
      [sid, reply.content, JSON.stringify(reply.citations), JSON.stringify(reply.actions), latency],
    );
    // 首条提问作为会话标题
    const cnt = await one('SELECT COUNT(*) AS c FROM agent_messages WHERE session_id = ?', [sid]);
    if (Number(cnt.c) <= 3) {
      await q('UPDATE agent_sessions SET title = ? WHERE id = ?', [text.slice(0, 28), sid]);
    } else {
      await q('UPDATE agent_sessions SET updated_at = NOW() WHERE id = ?', [sid]);
    }
    await q('UPDATE agents SET calls = calls + 1 WHERE id = ?', [s.agent_id]);

    res.json({
      message: {
        id: r.insertId, role: 'assistant', content: reply.content,
        citations: reply.citations, actions: reply.actions, latency_ms: latency,
      },
      suggestions: reply.suggestions,
    });
  } catch (e) { next(e); }
});

export default router;
