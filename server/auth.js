import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SECRET = process.env.SESSION_SECRET || 'xiaomai-campus-dev-secret-2026';
const COOKIE = 'xm_session';
const TTL_MS = 1000 * 60 * 60 * 24 * 7;

/* ---------------- 口令散列（scrypt，无外部依赖） ---------------- */
export function hashPassword(plain) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(String(plain), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(plain, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = scryptSync(String(plain), salt, 32);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

/* ---------------- 无状态会话令牌 ---------------- */
const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function signToken(payload) {
  const body = { ...payload, exp: Date.now() + TTL_MS };
  const data = b64u(JSON.stringify(body));
  const sig = createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function readToken(token) {
  if (!token || typeof token !== 'string') return null;
  const idx = token.lastIndexOf('.');
  if (idx < 0) return null;
  const data = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expect = createHmac('sha256', SECRET).update(data).digest('base64url');
  if (sig.length !== expect.length) return null;
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!body.exp || body.exp < Date.now()) return null;
    return body;
  } catch {
    return null;
  }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionCookie(token) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(TTL_MS / 1000)}`;
}

export function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/* ---------------- Express 中间件 ---------------- */
export function sessionMiddleware(req, _res, next) {
  const cookies = parseCookies(req.headers.cookie || '');
  const payload = readToken(cookies[COOKIE]);
  req.userId = payload?.uid ?? null;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.userId) return res.status(401).json({ error: '请先登录', code: 'UNAUTHENTICATED' });
  next();
}

/** 角色校验：允许 student/staff/admin 的任意子集 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: '请先登录', code: 'UNAUTHENTICATED' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: '没有该操作权限', code: 'FORBIDDEN' });
    }
    next();
  };
}
