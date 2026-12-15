/**
 * 校脉 Xiaomai · 旧物交易（校园闲鱼）接口
 * ------------------------------------------------------------------
 * 商品：列表 / 详情 / 发布 / 下架 / 图片上传
 * 聊天：会话（按商品+买卖双方唯一）/ 消息列表 / 发送消息
 * 图片以 base64 上传，后端落地到 public/uploads，返回可访问 URL。
 */
import { Router } from 'express';
import { q, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { writeFile, mkdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = join(__dirname, '..', '..', 'public', 'uploads');

const router = Router();

const parseArr = (v) => {
  if (Array.isArray(v)) return v;
  if (v == null) return [];
  try { return JSON.parse(v); } catch { return []; }
};
const shapeItem = (r) => ({
  ...r,
  price: Number(r.price),
  images: parseArr(r.images),
});

/* ---------------- 图片上传（base64） ---------------- */
router.post('/upload', requireAuth, async (req, res, next) => {
  try {
    const { dataUrl } = req.body || {};
    const m = /^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i.exec(String(dataUrl || ''));
    if (!m) return res.status(400).json({ error: '图片格式不正确（仅支持 JPG/PNG/WebP/GIF）' });
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length) return res.status(400).json({ error: '图片内容为空' });
    if (buf.length > 6 * 1024 * 1024) return res.status(413).json({ error: '图片过大，请压缩后重试' });
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${Date.now()}_${randomBytes(6).toString('hex')}.${ext}`;
    await writeFile(join(UPLOAD_DIR, name), buf);
    res.json({ url: `/uploads/${name}` });
  } catch (e) { next(e); }
});

/* ---------------- 商品列表 ---------------- */
router.get('/items', async (req, res, next) => {
  try {
    const { category, keyword, sort, mine } = req.query;
    const where = ['i.status = 1'];
    const vals = [];
    if (category && category !== '全部') { where.push('i.category = ?'); vals.push(category); }
    if (keyword) {
      where.push('(i.title LIKE ? OR i.description LIKE ? OR i.category LIKE ? OR i.location LIKE ?)');
      const k = `%${keyword}%`;
      vals.push(k, k, k, k);
    }
    if (mine && req.userId) { where.push('i.seller_id = ?'); vals.push(req.userId); }
    const order = sort === 'price_asc' ? 'i.price ASC'
      : sort === 'price_desc' ? 'i.price DESC'
      : 'i.created_at DESC';
    const rows = await q(
      `SELECT i.* FROM market_items i WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 200`, vals);
    res.json({ items: rows.map(shapeItem) });
  } catch (e) { next(e); }
});

/* ---------------- 商品详情 ---------------- */
router.get('/items/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await one('SELECT * FROM market_items WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: '商品不存在或已下架' });
    await q('UPDATE market_items SET views = views + 1 WHERE id = ?', [id]);
    const item = shapeItem(row);
    item.views = (Number(row.views) || 0) + 1;
    // 当前用户与该商品的会话（用于"继续沟通"）
    let chat = null;
    if (req.userId && Number(row.seller_id) !== Number(req.userId)) {
      chat = await one(
        'SELECT id FROM market_chats WHERE item_id=? AND buyer_id=? AND seller_id=?',
        [id, req.userId, row.seller_id]);
    }
    res.json({ item, chatId: chat?.id || null, isOwner: Number(row.seller_id) === Number(req.userId) });
  } catch (e) { next(e); }
});

/* ---------------- 发布商品 ---------------- */
router.post('/items', requireAuth, async (req, res, next) => {
  try {
    const { title, description, price, category, condition, images, location } = req.body || {};
    const t = String(title || '').trim();
    if (!t) return res.status(400).json({ error: '请填写商品标题' });
    if (t.length > 80) return res.status(400).json({ error: '标题不超过 80 字' });
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) return res.status(400).json({ error: '价格填写不正确' });
    const imgs = Array.isArray(images) ? images.filter(Boolean).slice(0, 9) : [];
    const r = await q(
      `INSERT INTO market_items
        (seller_id, seller_name, title, description, price, category, \`condition\`, images, location, status)
       VALUES (?,?,?,?,?,?,?,?,?,1)`,
      [req.userId, req.user?.name || '同学', t, String(description || '').trim().slice(0, 1000),
        p.toFixed(2), String(category || '其他').slice(0, 24), String(condition || '九成新').slice(0, 16),
        JSON.stringify(imgs), String(location || '').slice(0, 80) || null]);
    const item = await one('SELECT * FROM market_items WHERE id = ?', [r.insertId]);
    res.status(201).json({ item: shapeItem(item) });
  } catch (e) { next(e); }
});

/* ---------------- 下架商品（仅卖家） ---------------- */
router.patch('/items/:id/status', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await one('SELECT seller_id FROM market_items WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ error: '商品不存在' });
    if (Number(row.seller_id) !== Number(req.userId)) return res.status(403).json({ error: '只能操作自己的商品' });
    await q('UPDATE market_items SET status = 0 WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------------- 我的在售 ---------------- */
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const rows = await q('SELECT * FROM market_items WHERE seller_id=? ORDER BY created_at DESC LIMIT 200', [req.userId]);
    res.json({ items: rows.map(shapeItem) });
  } catch (e) { next(e); }
});

/* ---------------- 会话：进入/创建 ---------------- */
router.post('/chats', requireAuth, async (req, res, next) => {
  try {
    const itemId = Number(req.body?.itemId);
    const item = await one('SELECT id, seller_id, title, status FROM market_items WHERE id = ?', [itemId]);
    if (!item) return res.status(404).json({ error: '商品不存在' });
    const sellerId = Number(item.seller_id);
    if (sellerId === Number(req.userId)) return res.status(400).json({ error: '不能和自己沟通' });
    let chat = await one(
      'SELECT * FROM market_chats WHERE item_id=? AND buyer_id=? AND seller_id=?',
      [itemId, req.userId, sellerId]);
    if (!chat) {
      const r = await q(
        'INSERT INTO market_chats (item_id,buyer_id,seller_id) VALUES (?,?,?)',
        [itemId, req.userId, sellerId]);
      chat = await one('SELECT * FROM market_chats WHERE id = ?', [r.insertId]);
    }
    res.json({ chatId: chat.id, item: { id: item.id, title: item.title } });
  } catch (e) { next(e); }
});

/* ---------------- 我的会话列表 ---------------- */
router.get('/chats', requireAuth, async (req, res, next) => {
  try {
    const uid = req.userId;
    const rows = await q(
      `SELECT c.id AS chat_id, c.item_id, c.buyer_id, c.seller_id, c.last_at,
              i.title AS item_title, i.images AS item_images, i.price, i.status AS item_status,
              (SELECT COUNT(*) FROM market_messages m
                 WHERE m.chat_id = c.id AND m.is_read = 0 AND m.sender_id != ?) AS unread,
              (SELECT m.content FROM market_messages m WHERE m.chat_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_content
       FROM market_chats c JOIN market_items i ON i.id = c.item_id
       WHERE c.buyer_id = ? OR c.seller_id = ?
       ORDER BY c.last_at DESC LIMIT 100`,
      [uid, uid, uid]);
    const chats = rows.map((r) => {
      const images = parseArr(r.item_images);
      return { ...r, price: Number(r.price), item_images: images, unread: Number(r.unread) || 0,
        partnerView: Number(r.buyer_id) === Number(uid) ? '卖家' : '买家' };
    });
    res.json({ chats, unreadTotal: chats.reduce((s, c) => s + c.unread, 0) });
  } catch (e) { next(e); }
});

/* ---------------- 通知聚合：所有交易会话的最新消息 + 未读 ---------------- */
router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const uid = req.userId;
    const rows = await q(
      `SELECT c.id AS chat_id, c.item_id, c.buyer_id, c.seller_id, c.last_at,
              i.title AS item_title, i.images AS item_images, i.price,
              CASE WHEN c.buyer_id = ? THEN su.name ELSE bu.name END AS partner_name,
              CASE WHEN c.buyer_id = ? THEN '卖家' ELSE '买家' END AS partner_view,
              (SELECT COUNT(*) FROM market_messages m
                 WHERE m.chat_id = c.id AND m.is_read = 0 AND m.sender_id != ?) AS unread,
              (SELECT m.content FROM market_messages m WHERE m.chat_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_content,
              (SELECT m.sender_id FROM market_messages m WHERE m.chat_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_sender
       FROM market_chats c
       JOIN market_items i ON i.id = c.item_id
       JOIN users bu ON bu.id = c.buyer_id
       JOIN users su ON su.id = c.seller_id
       WHERE c.buyer_id = ? OR c.seller_id = ?
       ORDER BY c.last_at DESC LIMIT 50`,
      [uid, uid, uid, uid, uid]);
    const notices = rows.map((r) => ({
      chat_id: r.chat_id, item_id: r.item_id, item_title: r.item_title,
      item_image: parseArr(r.item_images)[0] || '/assets/studio/tickets.svg',
      price: Number(r.price), partner_name: r.partner_name, partner_view: r.partner_view,
      last_at: r.last_at, last_content: r.last_content || '',
      mineLast: Number(r.last_sender) === Number(uid),
      unread: Number(r.unread) || 0,
    }));
    res.json({ notices, unreadTotal: notices.reduce((s, n) => s + n.unread, 0) });
  } catch (e) { next(e); }
});

/* ---------------- 聊天消息 ---------------- */
router.get('/chats/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const chat = await one('SELECT * FROM market_chats WHERE id = ?', [id]);
    if (!chat) return res.status(404).json({ error: '会话不存在' });
    if (Number(chat.buyer_id) !== Number(req.userId) && Number(chat.seller_id) !== Number(req.userId)) {
      return res.status(403).json({ error: '无权查看该会话' });
    }
    // 打开会话即把对方发来的消息标记为已读
    await q('UPDATE market_messages SET is_read = 1 WHERE chat_id = ? AND sender_id != ? AND is_read = 0',
      [id, req.userId]);
    const rows = await q(
      `SELECT m.id, m.sender_id, m.content, m.is_read, m.created_at, u.name AS sender_name
       FROM market_messages m JOIN users u ON u.id = m.sender_id
       WHERE m.chat_id = ? ORDER BY m.id ASC LIMIT 500`, [id]);
    const item = await one('SELECT id,title,price,images,status,seller_id FROM market_items WHERE id = ?', [chat.item_id]);
    res.json({ messages: rows, item: item ? { ...item, price: Number(item.price) } : null,
      otherPartyId: Number(chat.buyer_id) === Number(req.userId) ? chat.seller_id : chat.buyer_id });
  } catch (e) { next(e); }
});

router.post('/chats/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: '消息不能为空' });
    if (content.length > 1000) return res.status(400).json({ error: '消息不超过 1000 字' });
    const chat = await one('SELECT * FROM market_chats WHERE id = ?', [id]);
    if (!chat) return res.status(404).json({ error: '会话不存在' });
    if (Number(chat.buyer_id) !== Number(req.userId) && Number(chat.seller_id) !== Number(req.userId)) {
      return res.status(403).json({ error: '无权参与该会话' });
    }
    await q('INSERT INTO market_messages (chat_id,sender_id,content) VALUES (?,?,?)', [id, req.userId, content]);
    await q('UPDATE market_chats SET last_at = NOW() WHERE id = ?', [id]);
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
