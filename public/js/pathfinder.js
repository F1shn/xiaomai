/**
 * 校脉 · 校园路径规划（路网 + 建筑混合图）
 * ------------------------------------------------------------------
 * 图结构：
 *   路口 ↔ 路口   由 ROADS 定义（真实路网）
 *   建筑 ↔ 路口   由 building.access 定义（接入点）
 * 水域（WATERS）不参与寻路，也不可作为起终点。
 *
 * 算法：二叉最小堆 + Dijkstra
 * 策略：fast 最短 / acc 无障碍 / scenic 风景优先
 * 距离：相对坐标 1 单位 ≈ 5.2 米
 */

const UNIT_M = 5.2;

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(node, pri) {
    const a = this.a;
    a.push({ node, pri });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].pri <= a[i].pri) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1; const r = l + 1;
        let m = i;
        if (l < a.length && a[l].pri < a[m].pri) m = l;
        if (r < a.length && a[r].pri < a[m].pri) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** 把数据源展开成图 */
export function buildGraph({ junctions, roads, buildings }) {
  const pts = new Map();
  for (const j of junctions) pts.set(j.code, { x: j.x, y: j.y, kind: 'junction', name: j.name || '' });
  for (const b of buildings) pts.set(b.code, { x: b.x, y: b.y, kind: 'building', name: b.name, category: b.category });

  const adj = new Map();
  const addEdge = (a, b, kind, name = '') => {
    const pa = pts.get(a); const pb = pts.get(b);
    if (!pa || !pb) return;
    const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y) * UNIT_M;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ to: b, dist, kind, name });
    adj.get(b).push({ to: a, dist, kind, name });
  };

  for (const [a, b, kind, name] of roads) addEdge(a, b, kind, name);
  for (const bl of buildings) for (const acc of bl.access || []) addEdge(bl.code, acc, 'access', '');

  return { pts, adj };
}

function weightOf(edge, strategy, pts) {
  let w = edge.dist;
  const target = pts.get(edge.to);
  if (strategy === 'acc') {
    // 小径可能含台阶，无障碍出行时加重其代价
    if (edge.kind === 'path') w *= 1.7;
    if (edge.kind === 'access') w *= 1.1;
  } else if (strategy === 'scenic') {
    // 风景优先：主干道人多车多，适当加权；小径与景观节点加权下调
    if (edge.kind === 'main') w *= 1.28;
    if (edge.kind === 'path') w *= 0.78;
    if (target && target.category === 'scenic') w *= 0.5;
  }
  return w;
}

/**
 * @returns {{found:boolean, distance:number, path:string[], steps:Array}}
 */
export function findRoute({ junctions, roads, buildings, from, to, strategy = 'fast' }) {
  const { pts, adj } = buildGraph({ junctions, roads, buildings });
  if (!pts.has(from) || !pts.has(to)) return { found: false, distance: 0, path: [], steps: [] };
  if (from === to) {
    const n = pts.get(from);
    return { found: true, distance: 0, path: [from], steps: [{ code: from, name: n.name, arrive: 0, leg: 0, bearing: null }] };
  }

  const dist = new Map();
  const prev = new Map();
  const done = new Set();
  const heap = new MinHeap();

  dist.set(from, 0);
  heap.push(from, 0);

  while (heap.size) {
    const { node: u } = heap.pop();
    if (done.has(u)) continue;
    done.add(u);
    if (u === to) break;
    for (const e of adj.get(u) || []) {
      if (done.has(e.to)) continue;
      // 建筑只能作为起点或终点，不能作为途经点穿行
      const target = pts.get(e.to);
      if (target && target.kind === 'building' && e.to !== to) continue;
      const nd = (dist.get(u) ?? Infinity) + weightOf(e, strategy, pts);
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, { from: u, leg: e.dist, kind: e.kind, name: e.name });
        heap.push(e.to, nd);
      }
    }
  }

  if (!dist.has(to)) return { found: false, distance: 0, path: [], steps: [] };

  const path = [];
  let cur = to;
  while (cur) {
    path.unshift(cur);
    const p = prev.get(cur);
    cur = p ? p.from : null;
  }

  const steps = [];
  let acc = 0;
  for (let i = 0; i < path.length; i += 1) {
    const code = path[i];
    const n = pts.get(code);
    let leg = 0;
    let bearing = null;
    let roadName = null;
    if (i > 0) {
      const p = prev.get(code);
      leg = p ? p.leg : 0;
      acc += leg;
      bearing = bearingOf(pts.get(path[i - 1]), n);
      roadName = p ? p.name || null : null;
    }
    steps.push({ code, name: n.name, category: n.category || null, kind: n.kind, arrive: Math.round(acc), leg: Math.round(leg), bearing, road: roadName });
  }

  return { found: true, distance: Math.round(acc), path, steps };
}

export function bearingOf(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const norm = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  const dirs = [
    [337.5, 360, '北'], [0, 22.5, '北'], [22.5, 67.5, '东北'], [67.5, 112.5, '东'],
    [112.5, 157.5, '东南'], [157.5, 202.5, '南'], [202.5, 247.5, '西南'],
    [247.5, 292.5, '西'], [292.5, 337.5, '西北'],
  ];
  for (const [lo, hi, label] of dirs) if (norm >= lo && norm < hi) return label;
  return '北';
}

/** 步行时间：1.25 m/s，含 15% 冗余 */
export function walkMinutes(meters) {
  return Math.round(((meters / 1.25) * 1.15) / 60 * 10) / 10;
}
