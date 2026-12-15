import { Router } from 'express';
import { q } from '../db.js';
import { findRoute, walkMinutes, bearingOf } from '../pathfinder.js';
import { JUNCTIONS, ROADS, BUILDINGS, campusGraph, WATERS, CATEGORY_META } from '../../database/campus-data.js';

const router = Router();

/** 图数据常驻内存：校园布局是静态数据 */
const GRAPH = { junctions: JUNCTIONS, roads: ROADS, buildings: BUILDINGS };
const NODE = new Map(BUILDINGS.map((b) => [b.code, b]));
const WATER = new Map(WATERS.map((w) => [w.code, w]));

router.get('/meta', (_req, res) => {
  res.json({ categories: CATEGORY_META });
});

/** 地图渲染所需的全部静态数据 */
router.get('/graph', (_req, res) => res.json(campusGraph));

router.get('/nodes', (req, res) => {
  const { category, q: kw } = req.query;
  let list = BUILDINGS;
  if (category) list = list.filter((b) => b.category === category);
  if (kw) {
    const k = String(kw).toLowerCase();
    list = list.filter((b) => b.name.toLowerCase().includes(k)
      || (b.alias || '').toLowerCase().includes(k)
      || (b.keywords || '').toLowerCase().includes(k));
  }
  res.json({ nodes: list.map((b) => ({ code: b.code, name: b.name, category: b.category, note: b.note, open: b.open })) });
});

/** 规划路径 */
router.post('/route', async (req, res, next) => {
  try {
    const { from, to, strategy = 'fast' } = req.body || {};
    if (!from || !to) return res.status(400).json({ error: '请选择起点与终点' });
    if (WATER.has(from) || WATER.has(to)) return res.status(400).json({ error: '水域不可作为起点或终点' });
    if (!NODE.has(from) || !NODE.has(to)) return res.status(400).json({ error: '起点或终点不存在' });
    if (!['fast', 'acc', 'scenic'].includes(strategy)) return res.status(400).json({ error: '不支持的通行策略' });

    const r = findRoute({ ...GRAPH, from, to, strategy });
    if (!r.found) return res.json({ found: false, message: '两点之间暂无可通行路线' });

    const minutes = walkMinutes(r.distance);

    // 逐段导航：沿路网走，按「上一处建筑 → 下一处建筑」合并为一段
    const narrations = [];
    let prevCode = from;
    let accLeg = 0;
    for (let i = 1; i < r.steps.length; i += 1) {
      const s = r.steps[i];
      accLeg += s.leg;
      if (s.kind !== 'building') continue;

      const n = NODE.get(s.code);
      const prev = NODE.get(prevCode);
      const bearing = bearingOf(prev, n);
      const isEnd = s.code === to;
      const leg = Math.round(accLeg);

      narrations.push({
        code: s.code,
        from: prev.name,
        to: s.name,
        bearing,
        leg,
        arrive: s.arrive,
        category: s.category,
        open: n?.open || null,
        landmark: n?.landmark === 1,
        text: isEnd
          ? `向${bearing}步行约 ${leg} 米，抵达「${s.name}」。`
          : `向${bearing}步行约 ${leg} 米，经过「${s.name}」。`,
      });
      prevCode = s.code;
      accLeg = 0;
    }

    // 沿途经过的路名（按顺序去重）
    const roadNames = [];
    for (const s of r.steps) {
      if (s.road && !roadNames.includes(s.road)) roadNames.push(s.road);
    }

    try {
      await q('INSERT INTO campus_routes (user_id,from_code,to_code,distance,walk_min,path) VALUES (?,?,?,?,?,?)',
        [req.userId || null, from, to, r.distance, minutes, JSON.stringify(r.path)]);
    } catch { /* 记录失败不影响主流程 */ }

    const via = narrations.filter((n) => n.code !== to).map((n) => n.to);
    res.json({
      found: true,
      from: NODE.get(from).name,
      to: NODE.get(to).name,
      strategy,
      distance: r.distance,
      minutes,
      path: r.path,
      steps: r.steps,
      narrations,
      roads: roadNames,
      summary: `从「${NODE.get(from).name}」到「${NODE.get(to).name}」全程约 ${r.distance} 米，`
        + `步行约 ${minutes} 分钟${via.length ? `，途经${via.join('、')}` : ''}。`,
    });
  } catch (e) { next(e); }
});

/** 热门目的地 */
router.get('/hot-destinations', async (_req, res, next) => {
  try {
    const rows = await q(
      `SELECT to_code AS code, COUNT(*) AS c FROM campus_routes
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
       GROUP BY to_code ORDER BY c DESC LIMIT 6`,
    );
    const valid = rows.filter((r) => NODE.has(r.code));
    if (!valid.length) {
      return res.json({
        destinations: BUILDINGS.filter((b) => b.landmark).slice(0, 6).map((b) => ({ code: b.code, name: b.name, c: 0 })),
        fallback: true,
      });
    }
    res.json({
      destinations: valid.map((r) => ({ code: r.code, name: NODE.get(r.code).name, c: Number(r.c) })),
      fallback: false,
    });
  } catch (e) { next(e); }
});

/** 场所详情 + 附近 */
router.get('/nearby/:code', (req, res, next) => {
  try {
    const n = NODE.get(req.params.code);
    if (!n) return res.status(404).json({ error: '场所不存在' });

    const near = [];
    for (const m of BUILDINGS) {
      if (m.code === n.code) continue;
      const d = Math.hypot(m.x - n.x, m.y - n.y) * 5.2;
      if (d < 320) near.push({ code: m.code, name: m.name, category: m.category, distance: Math.round(d) });
    }
    near.sort((a, b) => a.distance - b.distance);

    res.json({
      node: {
        code: n.code, name: n.name, category: n.category, note: n.note,
        open: n.open, floors: n.floors, landmark: n.landmark === 1,
      },
      serviceCode: n.service_code || null,
      nearby: near.slice(0, 6),
    });
  } catch (e) { next(e); }
});

/** 搜索：名称 / 别名 / 关键词 / 关联服务事项 */
router.get('/search', async (req, res, next) => {
  try {
    const kw = String(req.query.q || '').trim().toLowerCase();
    if (!kw) return res.json({ results: [] });

    const svcRows = await q('SELECT code, name FROM services WHERE status = 1');
    const svcNameByCode = new Map(svcRows.map((s) => [s.code, s.name]));

    const results = [];
    for (const b of BUILDINGS) {
      let score = 0;
      if (b.name.toLowerCase().includes(kw)) score += 10;
      if ((b.alias || '').toLowerCase().includes(kw)) score += 8;
      if ((b.keywords || '').toLowerCase().includes(kw)) score += 5;
      const svc = b.service_code ? svcNameByCode.get(b.service_code) : null;
      if (svc && svc.toLowerCase().includes(kw)) score += 6;
      if (score > 0) {
        results.push({ code: b.code, name: b.name, category: b.category, alias: b.alias, note: b.note, score });
      }
    }
    results.sort((a, b) => b.score - a.score);
    res.json({ results: results.slice(0, 8) });
  } catch (e) { next(e); }
});

export default router;
