/**
 * 校脉 Xiaomai · 校园论坛（朋友圈式动态）接口
 * ------------------------------------------------------------------
 * 动态：信息流 / 发布（内容审核）/ 详情 / 删除
 * 互动：点赞·取消 / 评论列表 / 发表评论（内容审核）
 * 图片复用 /api/market/upload（返回 /uploads/xxx）。
 */
import { Router } from 'express';
import { q, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { moderate, moderateComment } from '../moderation.js';

const router = Router();

const TOPICS = ['校园日常', '课程学习', '社团活动', '二手闲置', '考研考证', '求助问答', '美食探店', '运动健康'];

const parseArr = (v) => {
  if (Array.isArray(v)) return v;
  if (v == null) return [];
  try { return JSON.parse(v); } catch { return []; }
};
const shapePost = (r, uid) => ({
  id: r.id,
  author_id: r.author_id,
  author_name: r.author_name,
  author_avatar: r.author_avatar || null,
  content: r.content,
  images: parseArr(r.images),
  topic: r.topic || '校园日常',
  likes_count: Number(r.likes_count) || 0,
  comments_count: Number(r.comments_count) || 0,
  liked: Boolean(r.liked),
  mine: Number(r.author_id) === Number(uid),
  created_at: r.created_at,
});

/* ---------------- 话题列表 ---------------- */
router.get('/topics', (req, res) => res.json({ topics: TOPICS }));

/* ---------------- 信息流 ---------------- */
router.get('/posts', async (req, res, next) => {
  try {
    const { topic, mine, author } = req.query;
    const where = ['p.status = 1'];
    const vals = [];
    if (topic && topic !== '全部') { where.push('p.topic = ?'); vals.push(topic); }
    if (mine && req.userId) { where.push('p.author_id = ?'); vals.push(req.userId); }
    if (author) { where.push('p.author_id = ?'); vals.push(Number(author)); }
    // liked 子查询：当前用户是否点赞
    const uid = req.userId || 0;
    const rows = await q(
      `SELECT p.*, EXISTS(SELECT 1 FROM forum_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
       FROM forum_posts p WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC LIMIT 100`, [uid, ...vals]);
    res.json({
      posts: rows.map((r) => shapePost(r, req.userId)),
      topics: TOPICS,
    });
  } catch (e) { next(e); }
});

/* ---------------- 动态详情（含评论） ---------------- */
router.get('/posts/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const r = await one(
      `SELECT p.*, EXISTS(SELECT 1 FROM forum_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
       FROM forum_posts p WHERE p.id=? AND p.status=1`, [req.userId || 0, id]);
    if (!r) return res.status(404).json({ error: '动态不存在' });
    const comments = await q(
      `SELECT c.id, c.post_id, c.user_id, c.user_name, c.content, c.created_at,
              u.id IS NOT NULL AND u.role IN ('staff','admin') AS is_staff
       FROM forum_comments c LEFT JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? ORDER BY c.id ASC LIMIT 300`, [id]);
    res.json({ post: shapePost(r, req.userId), comments });
  } catch (e) { next(e); }
});

/* ---------------- 发布动态（内容审核） ---------------- */
router.post('/posts', requireAuth, async (req, res, next) => {
  try {
    const { content, images, topic } = req.body || {};
    const text = String(content || '').trim();
    const audit = await moderate(text, { deep: req.body.deep === true });
    if (!audit.pass) return res.status(422).json({ error: audit.reason, audit: audit.engine });
    const imgs = Array.isArray(images) ? images.filter(Boolean).slice(0, 9) : [];
    if (!text && !imgs.length) return res.status(400).json({ error: '请填写内容或上传图片' });
    const r = await q(
      `INSERT INTO forum_posts (author_id, author_name, content, images, topic)
       VALUES (?,?,?,?,?)`,
      [req.userId, req.user?.name || '同学', text,
        JSON.stringify(imgs), String(topic || '校园日常').slice(0, 24)]);
    const row = await one('SELECT * FROM forum_posts WHERE id = ?', [r.insertId]);
    res.status(201).json({ post: shapePost(row, req.userId) });
  } catch (e) { next(e); }
});

/* ---------------- 删除动态（仅本人） ---------------- */
router.delete('/posts/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await one('SELECT author_id FROM forum_posts WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: '动态不存在' });
    if (Number(row.author_id) !== Number(req.userId)) return res.status(403).json({ error: '只能删除自己的动态' });
    await q('UPDATE forum_posts SET status = 0 WHERE id = ?', [id]);
    await q('DELETE FROM forum_likes WHERE post_id = ?', [id]);
    await q('DELETE FROM forum_comments WHERE post_id = ?', [id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------------- 点赞 / 取消 ---------------- */
router.post('/posts/:id/like', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const post = await one('SELECT id FROM forum_posts WHERE id=? AND status=1', [id]);
    if (!post) return res.status(404).json({ error: '动态不存在' });
    const exist = await one('SELECT id FROM forum_likes WHERE post_id=? AND user_id=?', [id, req.userId]);
    let liked;
    if (exist) {
      await q('DELETE FROM forum_likes WHERE id=?', [exist.id]);
      await q('UPDATE forum_posts SET likes_count = GREATEST(likes_count-1,0) WHERE id=?', [id]);
      liked = false;
    } else {
      await q('INSERT INTO forum_likes (post_id,user_id) VALUES (?,?)', [id, req.userId]);
      await q('UPDATE forum_posts SET likes_count = likes_count+1 WHERE id=?', [id]);
      liked = true;
    }
    const cnt = await one('SELECT likes_count FROM forum_posts WHERE id=?', [id]);
    res.json({ liked, likes_count: Number(cnt.likes_count) });
  } catch (e) { next(e); }
});

/* ---------------- 发表评论（内容审核） ---------------- */
router.post('/posts/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const post = await one('SELECT id FROM forum_posts WHERE id=? AND status=1', [id]);
    if (!post) return res.status(404).json({ error: '动态不存在' });
    const text = String(req.body?.content || '').trim();
    const audit = await moderateComment(text, { deep: req.body.deep === true });
    if (!audit.pass) return res.status(422).json({ error: audit.reason, audit: audit.engine });
    const r = await q(
      'INSERT INTO forum_comments (post_id,user_id,user_name,content) VALUES (?,?,?,?)',
      [id, req.userId, req.user?.name || '同学', text]);
    await q('UPDATE forum_posts SET comments_count = comments_count+1 WHERE id=?', [id]);
    const comment = await one('SELECT id,post_id,user_id,user_name,content,created_at FROM forum_comments WHERE id=?', [r.insertId]);
    res.status(201).json({ comment });
  } catch (e) { next(e); }
});

/* ---------------- 删除评论（本人或动态作者） ---------------- */
router.delete('/comments/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const c = await one('SELECT c.*, p.author_id AS post_author FROM forum_comments c JOIN forum_posts p ON p.id=c.post_id WHERE c.id=?', [id]);
    if (!c) return res.status(404).json({ error: '评论不存在' });
    if (Number(c.user_id) !== Number(req.userId) && Number(c.post_author) !== Number(req.userId)) {
      return res.status(403).json({ error: '无权删除该评论' });
    }
    await q('DELETE FROM forum_comments WHERE id=?', [id]);
    await q('UPDATE forum_posts SET comments_count = GREATEST(comments_count-1,0) WHERE id=?', [c.post_id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
