import { Router } from 'express';
import { q, one, parseJSON } from '../db.js';
import { hashPassword, verifyPassword, signToken, sessionCookie, clearCookie } from '../auth.js';

const router = Router();

const PUBLIC_USER = `id, account, name, role, college, major, grade, class_name, phone, email, department, points, created_at`;

router.post('/login', async (req, res, next) => {
  try {
    const { account, password } = req.body || {};
    if (!account || !password) return res.status(400).json({ error: '请输入账号和密码' });
    const user = await one('SELECT * FROM users WHERE account = ?', [String(account).trim()]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: '账号或密码不正确' });
    }
    if (!user.status) return res.status(403).json({ error: '账号已被停用' });
    await q('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    await q(`INSERT INTO audit_logs (user_id, actor, action, target_type, target_id, detail) VALUES (?,?,?,?,?,?)`,
      [user.id, user.name, 'auth.login', 'user', String(user.id), `${user.role} 登录`]);
    const token = signToken({ uid: user.id, role: user.role });
    res.setHeader('Set-Cookie', sessionCookie(token));
    const safe = await one(`SELECT ${PUBLIC_USER} FROM users WHERE id = ?`, [user.id]);
    res.json({ user: safe });
  } catch (e) { next(e); }
});

router.post('/register', async (req, res, next) => {
  try {
    const { account, name, password, college, major, grade, className, phone } = req.body || {};
    if (!account || !name || !password) return res.status(400).json({ error: '学号、姓名、密码为必填' });
    if (String(password).length < 6) return res.status(400).json({ error: '密码至少 6 位' });
    if (!/^[0-9A-Za-z]{4,20}$/.test(String(account))) return res.status(400).json({ error: '账号格式不正确（4-20 位字母数字）' });
    const exists = await one('SELECT id FROM users WHERE account = ?', [String(account)]);
    if (exists) return res.status(409).json({ error: '该学号已注册' });
    const r = await q(
      `INSERT INTO users (account,name,password_hash,role,college,major,grade,class_name,phone,points)
       VALUES (?,?,?,'student',?,?,?,?,?,10)`,
      [account, name, hashPassword(password), college || null, major || null, grade || null, className || null, phone || null],
    );
    const safe = await one(`SELECT ${PUBLIC_USER} FROM users WHERE id = ?`, [r.insertId]);
    const token = signToken({ uid: r.insertId, role: 'student' });
    res.setHeader('Set-Cookie', sessionCookie(token));
    res.status(201).json({ user: safe });
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => {
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
});

router.get('/me', async (req, res, next) => {
  try {
    if (!req.userId) return res.json({ user: null });
    const user = await one(`SELECT ${PUBLIC_USER} FROM users WHERE id = ?`, [req.userId]);
    if (!user) return res.json({ user: null });
    const stats = await one(
      `SELECT
         SUM(status IN ('submitted','accepted','processing','need_info')) AS pending,
         SUM(status IN ('done','closed')) AS finished,
         COUNT(*) AS total
       FROM tickets WHERE user_id = ?`, [user.id],
    );
    res.json({ user, stats });
  } catch (e) { next(e); }
});

router.patch('/me', async (req, res, next) => {
  try {
    if (!req.userId) return res.status(401).json({ error: '请先登录' });
    const allow = ['name', 'college', 'major', 'grade', 'class_name', 'phone', 'email'];
    const sets = [];
    const vals = [];
    for (const k of allow) {
      if (req.body[k] !== undefined) { sets.push(`\`${k}\` = ?`); vals.push(req.body[k] || null); }
    }
    if (!sets.length) return res.status(400).json({ error: '没有可更新的字段' });
    vals.push(req.userId);
    await q(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, vals);
    const user = await one(`SELECT ${PUBLIC_USER} FROM users WHERE id = ?`, [req.userId]);
    res.json({ user });
  } catch (e) { next(e); }
});

router.post('/password', async (req, res, next) => {
  try {
    if (!req.userId) return res.status(401).json({ error: '请先登录' });
    const { oldPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) return res.status(400).json({ error: '新密码至少 6 位' });
    const user = await one('SELECT id, password_hash FROM users WHERE id = ?', [req.userId]);
    if (!user || !verifyPassword(oldPassword, user.password_hash)) {
      return res.status(400).json({ error: '原密码不正确' });
    }
    await q('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), req.userId]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/** 当前登录用户对象挂载 */
export async function loadUser(req, res, next) {
  try {
    if (req.userId) req.user = await one('SELECT * FROM users WHERE id = ?', [req.userId]);
    next();
  } catch (e) { next(e); }
}

export default router;
