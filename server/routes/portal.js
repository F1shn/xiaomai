import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { recommendQuestions } from '../agent-engine.js';
import { requireAuth } from '../auth.js';

const router = Router();

/* --------------------------- 工作台聚合 --------------------------- */
router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const uid = req.user.id;
    const isStudent = req.user.role === 'student';

    const [myTickets, todoCounts, announcements, hotServices, agents, recommend] = await Promise.all([
      q(
        `SELECT t.id, t.ticket_no, t.title, t.status, t.priority, t.created_at, t.updated_at,
                s.name AS service_name, s.department
         FROM tickets t LEFT JOIN services s ON s.id = t.service_id
         WHERE t.user_id = ? ORDER BY t.created_at DESC LIMIT 5`, [uid],
      ),
      q(
        `SELECT status, COUNT(*) AS c FROM tickets ${isStudent ? 'WHERE user_id = ' + Number(uid) : ''} GROUP BY status`,
      ),
      q(`SELECT id, title, summary, category, source, pinned, published_at FROM announcements ORDER BY pinned DESC, published_at DESC LIMIT 4`),
      q(
        `SELECT s.code, s.name, s.summary, s.duration, s.hot, c.name AS category_name, c.icon AS category_icon, c.hue AS category_hue
         FROM services s JOIN service_categories c ON c.id = s.category_id
         WHERE s.status = 1 ORDER BY s.hot DESC LIMIT 6`,
      ),
      q('SELECT code, name, tagline, hue, icon, calls FROM agents ORDER BY sort ASC LIMIT 6'),
      recommendQuestions(),
    ]);

    const counts = Object.fromEntries(todoCounts.map((c) => [c.status, Number(c.c)]));
    const pending = (counts.submitted || 0) + (counts.accepted || 0) + (counts.processing || 0) + (counts.need_info || 0);

    // 平台级统计（用于首页数字带）
    const platform = await one(
      `SELECT
         (SELECT COUNT(*) FROM services WHERE status = 1) AS services,
         (SELECT COUNT(*) FROM tickets) AS tickets,
         (SELECT COUNT(*) FROM kb_articles WHERE status = 1) AS articles,
         (SELECT COUNT(*) FROM agents) AS agents,
         (SELECT COUNT(*) FROM tickets WHERE status IN ('done','closed')) AS finished,
         (SELECT ROUND(AVG(rating),2) FROM tickets WHERE rating IS NOT NULL) AS avg_rating,
         (SELECT COUNT(*) FROM tickets WHERE DATE(created_at) = CURDATE()) AS today`,
    );

    res.json({
      myTickets: myTickets.map((t) => ({ ...t, status_label: STATUS_LABEL[t.status] || t.status })),
      pending,
      counts,
      announcements,
      hotServices,
      agents,
      recommend,
      platform,
    });
  } catch (e) { next(e); }
});

const STATUS_LABEL = {
  submitted: '待受理', accepted: '已受理', processing: '办理中',
  need_info: '待补充', done: '已办结', closed: '已关闭', canceled: '已取消',
};

/* --------------------------- 公告 --------------------------- */
router.get('/announcements', async (req, res, next) => {
  try {
    const { category, page = 1, size = 8 } = req.query;
    const where = [];
    const vals = [];
    if (category) { where.push('category = ?'); vals.push(category); }
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(50, Number(size));
    const offset = (Math.max(1, Number(page)) - 1) * limit;
    const rows = await q(
      `SELECT id, title, summary, category, source, pinned, views, published_at
       FROM announcements ${cond} ORDER BY pinned DESC, published_at DESC LIMIT ${limit} OFFSET ${offset}`, vals,
    );
    const total = await one(`SELECT COUNT(*) AS c FROM announcements ${cond}`, vals);
    res.json({ announcements: rows, total: Number(total.c) });
  } catch (e) { next(e); }
});

router.get('/announcements/:id', async (req, res, next) => {
  try {
    const a = await one('SELECT * FROM announcements WHERE id = ?', [Number(req.params.id)]);
    if (!a) return res.status(404).json({ error: '公告不存在' });
    await q('UPDATE announcements SET views = views + 1 WHERE id = ?', [a.id]);
    res.json({ announcement: { ...a, views: a.views + 1 } });
  } catch (e) { next(e); }
});

/* --------------------------- 大赛专区 --------------------------- */
router.get('/contest', async (_req, res, next) => {
  try {
    const teams = await q(
      `SELECT id, team_no, name, track_code, track, leader, members, advisor, college, project, intro,
              stage, score_idea, score_tech, score_complete, score_speech, score_safety, score_total, rank_no
       FROM contest_teams ORDER BY (score_total IS NULL), score_total DESC, id ASC`,
    );
    const tracks = await q(
      `SELECT track_code, track, COUNT(*) AS teams FROM contest_teams GROUP BY track_code, track ORDER BY teams DESC`,
    );
    res.json({
      teams: teams.map((t) => ({ ...t, members: parseJSON(t.members, []) })),
      tracks,
    });
  } catch (e) { next(e); }
});

/* --------------------------- 反馈提交（公开） --------------------------- */
router.post('/feedback', async (req, res, next) => {
  try {
    const { type = 'idea', content, contact } = req.body || {};
    if (!content || String(content).trim().length < 4) return res.status(400).json({ error: '请填写反馈内容' });
    await q('INSERT INTO feedbacks (user_id,type,content,contact) VALUES (?,?,?,?)',
      [req.userId || null, type, String(content).slice(0, 600), contact || null]);
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
