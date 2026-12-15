import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { requireAuth } from '../auth.js';
import { tokenize, searchKB } from '../agent-engine.js';

const router = Router();

const shape = (a) => ({ ...a, tags: parseJSON(a.tags, []) });

router.get('/categories', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT category, COUNT(*) AS c FROM kb_articles WHERE status = 1 GROUP BY category ORDER BY c DESC`,
    );
    res.json({ categories: rows });
  } catch (e) { next(e); }
});

router.get('/', async (req, res, next) => {
  try {
    const { category, keyword, page = 1, size = 12 } = req.query;
    const where = ['status = 1'];
    const vals = [];
    if (category) { where.push('category = ?'); vals.push(category); }
    if (keyword) { where.push('(title LIKE ? OR summary LIKE ? OR content LIKE ?)'); const k = `%${keyword}%`; vals.push(k, k, k); }
    const limit = Math.min(50, Math.max(1, Number(size)));
    const offset = (Math.max(1, Number(page)) - 1) * limit;
    const rows = await q(
      `SELECT id, title, category, summary, tags, author, views, helpful, updated_at
       FROM kb_articles WHERE ${where.join(' AND ')}
       ORDER BY helpful DESC, views DESC LIMIT ${limit} OFFSET ${offset}`, vals,
    );
    const total = await one(`SELECT COUNT(*) AS c FROM kb_articles WHERE ${where.join(' AND ')}`, vals);
    const hot = await q(
      `SELECT id, title, category, views FROM kb_articles WHERE status = 1 ORDER BY views DESC LIMIT 5`,
    );
    res.json({ articles: rows.map(shape), total: Number(total.c), page: Number(page), size: limit, hot });
  } catch (e) { next(e); }
});

router.get('/hot-faqs', async (_req, res, next) => {
  try {
    const rows = await q('SELECT id, question, answer, category, hot FROM faqs ORDER BY hot DESC LIMIT 10');
    res.json({ faqs: rows });
  } catch (e) { next(e); }
});

router.get('/search', async (req, res, next) => {
  try {
    const kw = String(req.query.q || '').trim();
    if (!kw) return res.json({ results: [], query: '' });
    const tokens = tokenize(kw);
    const hits = await searchKB(tokens, null, 8);
    const svc = await q(
      `SELECT code, name, summary, department FROM services
       WHERE status = 1 AND (name LIKE ? OR summary LIKE ?) LIMIT 5`, [`%${kw}%`, `%${kw}%`],
    );
    res.json({
      query: kw,
      results: hits.map((h) => ({
        id: h.id, title: h.title, category: h.category, summary: h.summary,
        snippet: String(h.content).replace(/[#*>|`]/g, '').slice(0, 160), score: Math.round(h.score * 10) / 10,
      })),
      services: svc,
    });
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const a = await one('SELECT * FROM kb_articles WHERE id = ? AND status = 1', [id]);
    if (!a) return res.status(404).json({ error: '文章不存在' });
    await q('UPDATE kb_articles SET views = views + 1 WHERE id = ?', [id]);
    const related = await q(
      `SELECT id, title, category, summary FROM kb_articles
       WHERE category = ? AND id <> ? AND status = 1 ORDER BY helpful DESC LIMIT 3`, [a.category, id],
    );
    res.json({ article: { ...shape(a), views: a.views + 1 }, related });
  } catch (e) { next(e); }
});

router.post('/:id/helpful', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await q('UPDATE kb_articles SET helpful = helpful + 1 WHERE id = ?', [id]);
    const a = await one('SELECT helpful FROM kb_articles WHERE id = ?', [id]);
    res.json({ helpful: a?.helpful ?? 0 });
  } catch (e) { next(e); }
});

/* 反馈 */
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
