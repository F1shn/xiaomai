import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';

const router = Router();

const shape = (s) => ({
  ...s,
  materials: parseJSON(s.materials, []),
  steps: parseJSON(s.steps, []),
  form_schema: parseJSON(s.form_schema, []),
  faq: parseJSON(s.faq, []),
  tags: parseJSON(s.tags, []),
});

router.get('/categories', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT c.id, c.code, c.name, c.icon, c.hue, c.sort,
              COUNT(s.id) AS service_count
       FROM service_categories c LEFT JOIN services s ON s.category_id = c.id AND s.status = 1
       GROUP BY c.id ORDER BY c.sort`,
    );
    res.json({ categories: rows });
  } catch (e) { next(e); }
});

router.get('/', async (req, res, next) => {
  try {
    const { category, keyword, online, sort } = req.query;
    const where = ['s.status = 1'];
    const vals = [];
    if (category) { where.push('c.code = ?'); vals.push(category); }
    if (online === '1') where.push('s.online = 1');
    if (keyword) {
      where.push('(s.name LIKE ? OR s.summary LIKE ? OR s.department LIKE ?)');
      const k = `%${keyword}%`;
      vals.push(k, k, k);
    }
    const order = sort === 'hot' ? 's.hot DESC' : (sort === 'new' ? 's.created_at DESC' : 's.hot DESC, s.id ASC');
    const rows = await q(
      `SELECT s.*, c.name AS category_name, c.code AS category_code, c.icon AS category_icon, c.hue AS category_hue
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE ${where.join(' AND ')} ORDER BY ${order}`,
      vals,
    );
    res.json({ services: rows.map(shape) });
  } catch (e) { next(e); }
});

router.get('/hot', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT s.id, s.code, s.name, s.summary, s.hot, s.duration, c.name AS category_name, c.icon AS category_icon, c.hue AS category_hue
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE s.status = 1 ORDER BY s.hot DESC LIMIT 8`,
    );
    res.json({ services: rows });
  } catch (e) { next(e); }
});

router.get('/:code', async (req, res, next) => {
  try {
    const row = await one(
      `SELECT s.*, c.name AS category_name, c.code AS category_code, c.icon AS category_icon, c.hue AS category_hue
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE s.code = ? AND s.status = 1`, [req.params.code],
    );
    if (!row) return res.status(404).json({ error: '服务不存在' });
    const related = await q(
      `SELECT code, name, summary, hot FROM services WHERE category_id = ? AND code <> ? AND status = 1
       ORDER BY hot DESC LIMIT 4`, [row.category_id, row.code],
    );
    res.json({ service: shape(row), related });
  } catch (e) { next(e); }
});

export default router;
