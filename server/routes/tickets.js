import { Router } from 'express';
import { q, one, tx, parseJSON } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

const STATUS_META = {
  submitted: { label: '待受理', tone: 'warn', order: 1 },
  accepted: { label: '已受理', tone: 'info', order: 2 },
  processing: { label: '办理中', tone: 'info', order: 3 },
  need_info: { label: '待补充材料', tone: 'warn', order: 3 },
  done: { label: '已办结', tone: 'success', order: 4 },
  closed: { label: '已关闭', tone: 'neutral', order: 5 },
  canceled: { label: '已取消', tone: 'neutral', order: 5 },
};

const PRIORITY_META = {
  low: { label: '低', tone: 'neutral' },
  normal: { label: '普通', tone: 'neutral' },
  high: { label: '高', tone: 'warn' },
  urgent: { label: '紧急', tone: 'danger' },
};

function shapeTicket(t) {
  if (!t) return null;
  return {
    ...t,
    form_data: parseJSON(t.form_data, {}),
    attachments: parseJSON(t.attachments, []),
    status_label: STATUS_META[t.status]?.label ?? t.status,
    status_tone: STATUS_META[t.status]?.tone ?? 'neutral',
    priority_label: PRIORITY_META[t.priority]?.label ?? t.priority,
    priority_tone: PRIORITY_META[t.priority]?.tone ?? 'neutral',
  };
}

/**
 * 生成工单号：XM + 8 位日期 + 3 位序号
 * 用 ticket_seq 表做原子自增，避免并发与进程缓存失效导致的编号重复。
 * 必须在事务的连接上调用（conn），以保证与工单插入同生共死。
 */
async function nextTicketNo(conn) {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  await conn.query(
    `INSERT INTO ticket_seq (day, n) VALUES (?, 1)
     ON DUPLICATE KEY UPDATE n = n + 1`,
    [ymd],
  );
  const [[row]] = await conn.query('SELECT n FROM ticket_seq WHERE day = ?', [ymd]);
  return `XM${ymd}${String(row.n).padStart(3, '0')}`;
}

/* ------------------------------ 创建工单 ------------------------------ */
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { serviceCode, title, content, formData, priority, contact, expectAt, source } = req.body || {};
    if (!title || String(title).trim().length < 4) return res.status(400).json({ error: '请填写工单标题（至少 4 个字）' });
    if (!content || String(content).trim().length < 6) return res.status(400).json({ error: '请补充问题描述' });

    let serviceId = null;
    let svc = null;
    if (serviceCode) {
      svc = await one('SELECT * FROM services WHERE code = ?', [serviceCode]);
      if (!svc) return res.status(400).json({ error: '服务事项不存在' });
      serviceId = svc.id;
    }

    const out = await tx(async (conn) => {
      const no = await nextTicketNo(conn);
      const [r] = await conn.query(
        `INSERT INTO tickets (ticket_no,user_id,service_id,title,content,form_data,priority,status,contact,expect_at,source)
         VALUES (?,?,?,?,?,?,?,'submitted',?,?,?)`,
        [no, req.user.id, serviceId, String(title).trim(), String(content).trim(),
          JSON.stringify(formData || {}), priority || 'normal', contact || req.user.account,
          expectAt || null, source === 'agent' ? 'agent' : 'web'],
      );
      const id = r.insertId;
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,to_status,note)
         VALUES (?,?,?,'student','create','submitted',?)`,
        [id, req.user.id, req.user.name, svc ? `通过「${svc.name}」提交` : '提交工单'],
      );
      // 自动派单提示
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_name,actor_role,action,to_status,note)
         VALUES (?,?,'system','dispatch',NULL,?)`,
        [id, '系统', svc ? `已推送至承办部门：${svc.department}，承诺 ${svc.duration} 内响应` : '已进入公共待办池，由值班人员分派'],
      );
      return id;
    });

    await q('UPDATE users SET points = points + 2 WHERE id = ?', [req.user.id]);
    const row = await one(
      `SELECT t.*, s.name AS service_name, s.code AS service_code, s.department AS service_department
       FROM tickets t LEFT JOIN services s ON s.id = t.service_id WHERE t.id = ?`, [out],
    );
    res.status(201).json({ ticket: shapeTicket(row) });
  } catch (e) { next(e); }
});

/* ------------------------------ 列表 ------------------------------ */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const { scope = 'mine', status, keyword, page = 1, size = 20 } = req.query;
    const where = [];
    const vals = [];
    const isStaff = req.user.role !== 'student';

    if (scope === 'mine' || !isStaff) {
      where.push('t.user_id = ?'); vals.push(req.user.id);
    } else if (scope === 'todo') {
      where.push("t.status IN ('submitted','accepted','processing','need_info')");
      if (req.user.role === 'staff') where.push('(t.assignee_id = ? OR t.assignee_id IS NULL)'), vals.push(req.user.id);
    } else if (scope === 'all') {
      // 管理员可见全部
    } else if (scope === 'assigned') {
      where.push('t.assignee_id = ?'); vals.push(req.user.id);
    }

    if (status) { where.push('t.status = ?'); vals.push(status); }
    if (keyword) {
      where.push('(t.title LIKE ? OR t.ticket_no LIKE ? OR t.content LIKE ?)');
      const k = `%${keyword}%`; vals.push(k, k, k);
    }

    const limit = Math.min(100, Math.max(1, Number(size)));
    const offset = (Math.max(1, Number(page)) - 1) * limit;
    const sqlWhere = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await q(
      `SELECT t.*, s.name AS service_name, s.code AS service_code, s.department AS service_department,
              u.name AS requester_name, u.college AS requester_college, a.name AS assignee_name
       FROM tickets t
       LEFT JOIN services s ON s.id = t.service_id
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assignee_id
       ${sqlWhere}
       ORDER BY FIELD(t.priority,'urgent','high','normal','low'), t.created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      vals,
    );
    const total = await one(`SELECT COUNT(*) AS c FROM tickets t ${sqlWhere}`, vals);

    const counts = await q(
      `SELECT status, COUNT(*) AS c FROM tickets ${isStaff && scope !== 'mine' ? '' : 'WHERE user_id = ' + Number(req.user.id)} GROUP BY status`,
    );

    res.json({
      tickets: rows.map(shapeTicket),
      total: Number(total?.c || 0),
      page: Number(page),
      size: limit,
      counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.c)])),
    });
  } catch (e) { next(e); }
});

/* ------------------------------ 详情 ------------------------------ */
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const row = await one(
      `SELECT t.*, s.name AS service_name, s.code AS service_code, s.department AS service_department,
              s.duration AS service_duration, s.phone AS service_phone, s.location AS service_location,
              u.name AS requester_name, u.account AS requester_account, u.college AS requester_college, u.phone AS requester_phone,
              a.name AS assignee_name, a.department AS assignee_dept
       FROM tickets t
       LEFT JOIN services s ON s.id = t.service_id
       LEFT JOIN users u ON u.id = t.user_id
       LEFT JOIN users a ON a.id = t.assignee_id
       WHERE t.id = ?`, [id],
    );
    if (!row) return res.status(404).json({ error: '工单不存在' });
    const isOwner = row.user_id === req.user.id;
    if (!isOwner && req.user.role === 'student') return res.status(403).json({ error: '无权查看该工单' });

    const events = await q(
      `SELECT * FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC, id ASC`, [id],
    );
    const assignees = req.user.role === 'student' ? [] : await q(
      `SELECT id, name, department FROM users WHERE role IN ('staff','admin') ORDER BY id`,
    );

    res.json({
      ticket: shapeTicket(row),
      events,
      assignees,
      can: {
        reply: isOwner || req.user.role !== 'student',
        dispatch: req.user.role !== 'student',
        finish: req.user.role !== 'student' && !['done', 'closed', 'canceled'].includes(row.status),
        rate: isOwner && ['done'].includes(row.status) && !row.rating,
        cancel: isOwner && ['submitted', 'accepted'].includes(row.status),
      },
    });
  } catch (e) { next(e); }
});

/* ------------------------------ 流转 ------------------------------ */
const TRANSITIONS = {
  accept: { from: ['submitted'], to: 'accepted', label: '受理' },
  process: { from: ['accepted', 'need_info'], to: 'processing', label: '开始办理' },
  need_info: { from: ['accepted', 'processing'], to: 'need_info', label: '要求补充材料' },
  finish: { from: ['accepted', 'processing', 'need_info'], to: 'done', label: '办结' },
  close: { from: ['done'], to: 'closed', label: '关闭' },
  cancel: { from: ['submitted', 'accepted'], to: 'canceled', label: '取消' },
};

router.post('/:id/action', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { action, note, assigneeId, priority } = req.body || {};
    const t = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    if (!t) return res.status(404).json({ error: '工单不存在' });

    const isOwner = t.user_id === req.user.id;
    const isStaff = req.user.role !== 'student';

    if (action === 'cancel') {
      if (!isOwner) return res.status(403).json({ error: '只有提交人可以取消' });
    } else if (!isStaff) {
      return res.status(403).json({ error: '只有承办人员可以执行该操作' });
    }

    const rule = TRANSITIONS[action];
    if (!rule) return res.status(400).json({ error: '未知操作' });
    if (!rule.from.includes(t.status)) {
      return res.status(400).json({ error: `当前状态（${STATUS_META[t.status]?.label}）不支持「${rule.label}」` });
    }

    const patch = [];
    const vals = [];
    patch.push('status = ?'); vals.push(rule.to);
    if (assigneeId) { patch.push('assignee_id = ?'); vals.push(Number(assigneeId)); }
    else if (isStaff && !t.assignee_id) { patch.push('assignee_id = ?'); vals.push(req.user.id); }
    if (priority) { patch.push('priority = ?'); vals.push(priority); }
    if (rule.to === 'done') { patch.push('finished_at = NOW()'); }
    vals.push(id);

    const out = await tx(async (conn) => {
      await conn.query(`UPDATE tickets SET ${patch.join(', ')} WHERE id = ?`, vals);
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,from_status,to_status,note)
         VALUES (?,?,?,?,?,?,?,?)`,
        [id, req.user.id, req.user.name, req.user.role, action, t.status, rule.to, note || rule.label],
      );
      return rule.to;
    });

    if (out === 'done') {
      await q('UPDATE users SET points = points + 5 WHERE id = ?', [t.user_id]);
    }

    const row = await one(
      `SELECT t.*, s.name AS service_name, u.name AS requester_name, a.name AS assignee_name
       FROM tickets t LEFT JOIN services s ON s.id = t.service_id
       LEFT JOIN users u ON u.id = t.user_id LEFT JOIN users a ON a.id = t.assignee_id
       WHERE t.id = ?`, [id],
    );
    const events = await q('SELECT * FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC, id ASC', [id]);
    res.json({ ticket: shapeTicket(row), events });
  } catch (e) { next(e); }
});

/* ------------------------------ 追加沟通 ------------------------------ */
router.post('/:id/comment', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { note } = req.body || {};
    if (!note || String(note).trim().length < 2) return res.status(400).json({ error: '请输入内容' });
    const t = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    if (!t) return res.status(404).json({ error: '工单不存在' });
    if (t.user_id !== req.user.id && req.user.role === 'student') return res.status(403).json({ error: '无权操作' });

    await tx(async (conn) => {
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,note)
         VALUES (?,?,?,?,'reply',?)`,
        [id, req.user.id, req.user.name, req.user.role, String(note).trim()],
      );
      // 学生补充材料后自动回到办理中
      if (t.user_id === req.user.id && t.status === 'need_info') {
        await conn.query(`UPDATE tickets SET status = 'processing' WHERE id = ?`, [id]);
        await conn.query(
          `INSERT INTO ticket_events (ticket_id,actor_name,actor_role,action,from_status,to_status,note)
           VALUES (?,?,'system','auto_resume','need_info','processing','材料已补充，工单自动恢复办理')`, [id, '系统'],
        );
      }
      await conn.query('UPDATE tickets SET updated_at = NOW() WHERE id = ?', [id]);
    });

    const events = await q('SELECT * FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC, id ASC', [id]);
    const row = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    res.json({ ticket: shapeTicket(row), events });
  } catch (e) { next(e); }
});

/* ------------------------------ 催办 ------------------------------ */
router.post('/:id/urge', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const t = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    if (!t) return res.status(404).json({ error: '工单不存在' });
    if (t.user_id !== req.user.id) return res.status(403).json({ error: '只有提交人可以催办' });
    if (['done', 'closed', 'canceled'].includes(t.status)) return res.status(400).json({ error: '工单已结束，无需催办' });
    await tx(async (conn) => {
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,note)
         VALUES (?,?,?,'student','urge','学生发起催办，已推送至部门负责人')`,
        [id, req.user.id, req.user.name],
      );
      await conn.query(`UPDATE tickets SET priority = CASE WHEN priority IN ('low','normal') THEN 'high' ELSE priority END WHERE id = ?`, [id]);
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ------------------------------ 评价 ------------------------------ */
router.post('/:id/rate', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { rating, text } = req.body || {};
    const score = Number(rating);
    if (!(score >= 1 && score <= 5)) return res.status(400).json({ error: '评分需为 1-5 星' });
    const t = await one('SELECT * FROM tickets WHERE id = ?', [id]);
    if (!t) return res.status(404).json({ error: '工单不存在' });
    if (t.user_id !== req.user.id) return res.status(403).json({ error: '只有提交人可以评价' });
    if (t.status !== 'done') return res.status(400).json({ error: '工单办结后才能评价' });
    if (t.rating) return res.status(400).json({ error: '该工单已评价，不能重复提交' });

    await tx(async (conn) => {
      await conn.query('UPDATE tickets SET rating = ?, rating_text = ? WHERE id = ?', [score, text || null, id]);
      await conn.query(
        `INSERT INTO ticket_events (ticket_id,actor_id,actor_name,actor_role,action,note)
         VALUES (?,?,?,'student','rate',?)`,
        [id, req.user.id, req.user.name, `服务评价 ${score} 星${text ? `：${text}` : ''}`],
      );
      await conn.query('UPDATE users SET points = points + 3 WHERE id = ?', [t.user_id]);
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
