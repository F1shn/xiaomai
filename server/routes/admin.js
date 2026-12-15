import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

/* --------------------------- 总览 --------------------------- */
router.get('/overview', async (_req, res, next) => {
  try {
    const cards = await one(
      `SELECT
        (SELECT COUNT(*) FROM tickets) AS tickets_total,
        (SELECT COUNT(*) FROM tickets WHERE status IN ('submitted','accepted','processing','need_info')) AS tickets_open,
        (SELECT COUNT(*) FROM tickets WHERE status IN ('done','closed')) AS tickets_done,
        (SELECT ROUND(AVG(TIMESTAMPDIFF(MINUTE, created_at, finished_at)) / 60, 1) FROM tickets WHERE finished_at IS NOT NULL) AS avg_hours,
        (SELECT ROUND(AVG(rating), 2) FROM tickets WHERE rating IS NOT NULL) AS avg_rating,
        (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
        (SELECT COUNT(*) FROM kb_articles) AS articles,
        (SELECT COUNT(*) FROM agent_sessions) AS sessions,
        (SELECT COUNT(*) FROM agent_messages WHERE role = 'user') AS questions,
        (SELECT COUNT(*) FROM contest_teams) AS teams`,
    );

    const byStatus = await q('SELECT status, COUNT(*) AS c FROM tickets GROUP BY status');
    const byCategory = await q(
      `SELECT c.name, c.hue, COUNT(t.id) AS cnt
       FROM service_categories c
       LEFT JOIN services s ON s.category_id = c.id
       LEFT JOIN tickets t ON t.service_id = s.id
       GROUP BY c.id ORDER BY cnt DESC`,
    );
    const trend = await q(
      `SELECT DATE_FORMAT(created_at, '%m-%d') AS day, COUNT(*) AS c
       FROM tickets WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY day ORDER BY day ASC`,
    );
    const byService = await q(
      `SELECT s.name, COUNT(t.id) AS cnt FROM services s
       LEFT JOIN tickets t ON t.service_id = s.id
       GROUP BY s.id HAVING cnt > 0 ORDER BY cnt DESC LIMIT 8`,
    );
    const agentUsage = await q(
      `SELECT name, code, calls, hue FROM agents ORDER BY calls DESC`,
    );
    const workload = await q(
      `SELECT u.name, u.department,
              SUM(t.status IN ('submitted','accepted','processing','need_info')) AS open,
              SUM(t.status IN ('done','closed')) AS done
       FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id
       WHERE u.role IN ('staff','admin') GROUP BY u.id ORDER BY open DESC`,
    );
    res.json({ cards, byStatus, byCategory, trend, byService, agentUsage, workload });
  } catch (e) { next(e); }
});

/* --------------------------- 工单管理 --------------------------- */
router.get('/tickets', async (req, res, next) => {
  try {
    const { status, keyword, category, page = 1, size = 20 } = req.query;
    const where = [];
    const vals = [];
    if (status) { where.push('t.status = ?'); vals.push(status); }
    if (category) { where.push('c.code = ?'); vals.push(category); }
    if (keyword) {
      where.push('(t.title LIKE ? OR t.ticket_no LIKE ? OR u.name LIKE ?)');
      const k = `%${keyword}%`; vals.push(k, k, k);
    }
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(100, Number(size));
    const offset = (Math.max(1, Number(page)) - 1) * limit;
    const rows = await q(
      `SELECT t.id, t.ticket_no, t.title, t.status, t.priority, t.created_at, t.finished_at,
              t.rating, s.name AS service_name, c.name AS category_name,
              u.name AS requester_name, u.account AS requester_account, a.name AS assignee_name
       FROM tickets t
       LEFT JOIN services s ON s.id = t.service_id
       LEFT JOIN service_categories c ON c.id = s.category_id
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assignee_id
       ${cond} ORDER BY FIELD(t.priority,'urgent','high','normal','low'), t.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`, vals,
    );
    const total = await one(
      `SELECT COUNT(*) AS c FROM tickets t
       LEFT JOIN services s ON s.id = t.service_id
       LEFT JOIN service_categories c ON c.id = s.category_id
       LEFT JOIN users u ON u.id = t.user_id ${cond}`, vals,
    );
    res.json({ tickets: rows, total: Number(total.c), page: Number(page), size: limit });
  } catch (e) { next(e); }
});

router.post('/tickets/:id/assign', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { assigneeId } = req.body || {};
    const t = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    if (!t) return res.status(404).json({ error: '工单不存在' });
    const staff = await one('SELECT id, name FROM users WHERE id = ? AND role IN (\'staff\',\'admin\')', [Number(assigneeId)]);
    if (!staff) return res.status(400).json({ error: '指派对象不存在' });
    await q(`UPDATE tickets SET assignee_id = ?, status = CASE WHEN status = 'submitted' THEN 'accepted' ELSE status END WHERE id = ?`, [staff.id, id]);
    await q(
      `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,from_status,to_status,note)
       VALUES (?,?,?,'admin','assign',?,?,?)`,
      [id, req.user.id, req.user.name, t.status, t.status === 'submitted' ? 'accepted' : t.status, `管理员指派给 ${staff.name}`],
    );
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* --------------------------- 服务维护 --------------------------- */
router.get('/services', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT s.id, s.code, s.name, s.summary, s.department, s.duration, s.online, s.status, s.hot,
              c.name AS category_name
       FROM services s JOIN service_categories c ON c.id = s.category_id ORDER BY c.sort, s.id`,
    );
    res.json({ services: rows });
  } catch (e) { next(e); }
});

router.patch('/services/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const allow = ['name', 'summary', 'department', 'location', 'phone', 'duration', 'fee', 'audience', 'online', 'status', 'hot'];
    const sets = [];
    const vals = [];
    for (const k of allow) {
      if (req.body[k] !== undefined) { sets.push(`\`${k}\` = ?`); vals.push(req.body[k]); }
    }
    if (!sets.length) return res.status(400).json({ error: '没有可更新字段' });
    vals.push(id);
    await q(`UPDATE services SET ${sets.join(', ')} WHERE id = ?`, vals);
    await q(`INSERT INTO audit_logs (user_id,actor,action,target_type,target_id,detail) VALUES (?,?,'service.update','service',?,?)`,
      [req.user.id, req.user.name, String(id), JSON.stringify(req.body).slice(0, 300)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* --------------------------- 用户 --------------------------- */
router.get('/users', async (req, res, next) => {
  try {
    const { role, keyword } = req.query;
    const where = [];
    const vals = [];
    if (role) { where.push('role = ?'); vals.push(role); }
    if (keyword) { where.push('(name LIKE ? OR account LIKE ?)'); const k = `%${keyword}%`; vals.push(k, k); }
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await q(
      `SELECT id, account, name, role, college, major, grade, class_name, department, points, status, last_login_at, created_at
       FROM users ${cond} ORDER BY role, id`, vals,
    );
    res.json({ users: rows });
  } catch (e) { next(e); }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { status, role, points } = req.body || {};
    const sets = [];
    const vals = [];
    if (status !== undefined) { sets.push('status = ?'); vals.push(status ? 1 : 0); }
    if (role) { sets.push('role = ?'); vals.push(role); }
    if (points !== undefined) { sets.push('points = ?'); vals.push(Number(points)); }
    if (!sets.length) return res.status(400).json({ error: '没有可更新字段' });
    vals.push(id);
    await q(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, vals);
    await q(`INSERT INTO audit_logs (user_id,actor,action,target_type,target_id,detail) VALUES (?,?,'user.update','user',?,?)`,
      [req.user.id, req.user.name, String(id), JSON.stringify(req.body).slice(0, 300)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* --------------------------- 知识库维护 --------------------------- */
router.get('/kb', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT id, title, category, summary, author, views, helpful, status, updated_at FROM kb_articles ORDER BY updated_at DESC`,
    );
    res.json({ articles: rows });
  } catch (e) { next(e); }
});

router.post('/kb', async (req, res, next) => {
  try {
    const { title, category, summary, content, tags } = req.body || {};
    if (!title || !category || !content) return res.status(400).json({ error: '标题、分类、正文为必填' });
    const r = await q(
      `INSERT INTO kb_articles (title,category,summary,content,tags,author) VALUES (?,?,?,?,?,?)`,
      [title, category, summary || content.slice(0, 80), content, JSON.stringify(tags || []), req.user.name],
    );
    res.status(201).json({ id: r.insertId });
  } catch (e) { next(e); }
});

router.delete('/kb/:id', async (req, res, next) => {
  try {
    await q('UPDATE kb_articles SET status = 0 WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* --------------------------- 反馈与审计 --------------------------- */
router.get('/feedbacks', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT f.*, u.name AS user_name FROM feedbacks f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC`,
    );
    res.json({ feedbacks: rows });
  } catch (e) { next(e); }
});

router.patch('/feedbacks/:id', async (req, res, next) => {
  try {
    await q('UPDATE feedbacks SET handled = ? WHERE id = ?', [req.body?.handled ? 1 : 0, Number(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get('/audit', async (req, res, next) => {
  try {
    const limit = Math.min(200, Number(req.query.size || 50));
    const rows = await q(
      `SELECT a.*, u.name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT ${limit}`,
    );
    res.json({ logs: rows });
  } catch (e) { next(e); }
});

/* --------------------------- 大赛评审 --------------------------- */
router.get('/contest', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT id, team_no, name, track, leader, advisor, project, stage,
              score_idea, score_tech, score_complete, score_speech, score_safety, score_total, rank_no
       FROM contest_teams ORDER BY (score_total IS NULL), score_total DESC`,
    );
    res.json({ teams: rows });
  } catch (e) { next(e); }
});

router.patch('/contest/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const keys = ['score_idea', 'score_tech', 'score_complete', 'score_speech', 'score_safety'];
    const patch = [];
    const vals = [];
    for (const k of keys) {
      if (req.body[k] !== undefined && req.body[k] !== null && req.body[k] !== '') {
        const v = Math.max(0, Math.min(100, Number(req.body[k])));
        patch.push(`\`${k}\` = ?`); vals.push(v);
      }
    }
    if (req.body.stage) { patch.push('stage = ?'); vals.push(req.body.stage); }
    if (!patch.length) return res.status(400).json({ error: '没有可更新字段' });
    vals.push(id);
    await q(`UPDATE contest_teams SET ${patch.join(', ')} WHERE id = ?`, vals);
    // 重算总分与排名
    await q(`UPDATE contest_teams SET score_total = ROUND(score_idea*0.25 + score_tech*0.30 + score_complete*0.20 + score_speech*0.15 + score_safety*0.10, 2)
             WHERE id = ? AND score_idea IS NOT NULL AND score_tech IS NOT NULL AND score_complete IS NOT NULL AND score_speech IS NOT NULL AND score_safety IS NOT NULL`, [id]);
    await q(`UPDATE contest_teams t JOIN (
        SELECT id, ROW_NUMBER() OVER (ORDER BY score_total DESC) AS rn FROM contest_teams WHERE score_total IS NOT NULL
      ) x ON x.id = t.id SET t.rank_no = x.rn`);
    const row = await one('SELECT * FROM contest_teams WHERE id = ?', [id]);
    res.json({ team: row });
  } catch (e) { next(e); }
});

export default router;
