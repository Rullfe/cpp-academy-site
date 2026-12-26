/**
 * Cloudflare Pages Advanced Mode Worker
 * ─────────────────────────────────────────────────────────────
 * /api/health            边缘状态
 * /api/course|chapters|chapter/:id|search   课程数据
 * /api/auth/register     注册（生成 TOTP 密钥，返回 otpauth）
 * /api/auth/bind         用 6 位动态码完成 2FA 绑定并登录
 * /api/auth/login        密码校验 → 返回 2FA challenge
 * /api/auth/resume       未绑定完成的账号：校验密码后重新取回密钥，继续绑定
 * /api/auth/2fa          动态码校验 → 下发会话 Cookie
 * /api/auth/me|logout    当前用户 / 退出
 * /api/progress          学习进度读写（需登录）
 *
 * 存储：KV（绑定名 USERS）
 *   u:<username>   用户记录（密码 PBKDF2 加盐哈希、TOTP 密钥）
 *   s:<token>      会话（TTL 7 天）
 *   c:<id>         2FA 挑战（TTL 5 分钟）
 *   p:<username>   学习进度
 *   rl:<username>  登录失败计数器（TTL 5 分钟）
 *   sys:secret     服务端随机密钥（首次写入）
 * 本文件不包含任何密钥；全部随机值运行时生成。
 */

const enc = new TextEncoder();
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'geolocation=(), camera=(), microphone=()'
};
const SESSION_TTL = 60 * 60 * 24 * 7;     // 7 天
const CHALLENGE_TTL = 300;                // 5 分钟
const MAX_FAILS = 8;
const COOKIE = 'acad_session';

const json = (data, { status = 200, cache = 'no-store', headers = {} } = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, ...SECURITY, ...headers }
  });
const fail = (error, message, status = 400) => json({ ok: false, error, message }, { status });

/* ---------------- 编码工具 ---------------- */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const randomHex = (bytes = 24) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buf) {
  const bytes = new Uint8Array(buf);
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/* ---------------- TOTP ---------------- */
async function totpAt(secretB32, step) {
  const key = await crypto.subtle.importKey('raw', base32Decode(secretB32), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const counter = new Uint8Array(8);
  let n = Math.floor(step);
  for (let i = 7; i >= 0; i--) { counter[i] = n & 255; n = Math.floor(n / 256); }
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
  const off = sig[sig.length - 1] & 0x0f;
  const bin = ((sig[off] & 0x7f) << 24) | (sig[off + 1] << 16) | (sig[off + 2] << 8) | sig[off + 3];
  return String(bin % 1000000).padStart(6, '0');
}
async function verifyTotp(secretB32, code) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 6) return false;
  const step = Math.floor(Date.now() / 30000);
  for (const d of [-1, 0, 1]) {
    if ((await totpAt(secretB32, step + d)) === c) return true;
  }
  return false;
}

/* ---------------- 密码 ---------------- */
const ITER = 20000;   // 免费版 Worker 的 CPU 预算较紧；付费版可在 env 里调高
async function pbkdf2(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return b64(bits);
}
function timingSafeEqual(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/* ---------------- 会话 ---------------- */
const userKey = (u) => 'u:' + String(u).toLowerCase();
const progKey = (u) => 'p:' + String(u).toLowerCase();

async function createSession(env, username) {
  const token = randomHex(32);
  await env.USERS.put('s:' + token, JSON.stringify({ u: String(username).toLowerCase(), exp: Date.now() + SESSION_TTL * 1000 }), { expirationTtl: SESSION_TTL });
  return token;
}
function cookieHeader(token, maxAge = SESSION_TTL) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function readCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
async function currentUser(request, env) {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const raw = await env.USERS.get('s:' + token);
  if (!raw) return null;
  let sess;
  try { sess = JSON.parse(raw); } catch { return null; }
  if (!sess || sess.exp < Date.now()) return null;
  const uraw = await env.USERS.get(userKey(sess.u));
  if (!uraw) return null;
  let u;
  try { u = JSON.parse(uraw); } catch { return null; }
  return {
    username: u.u,
    createdAt: u.createdAt,
    bound: !!u.bound,
    sessionExpiresIn: Math.max(0, Math.floor((sess.exp - Date.now()) / 1000)),
    _token: token
  };
}
const publicUser = (u) => ({ username: u.username, createdAt: u.createdAt, bound: u.bound, sessionExpiresIn: u.sessionExpiresIn });

/* ---------------- 课程数据 ---------------- */
async function loadCourse(env, origin) {
  const res = await env.ASSETS.fetch(new Request(new URL('/content/course.json', origin), { cf: { cacheEverything: true } }));
  if (!res.ok) throw new Error('course.json unavailable: ' + res.status);
  return res.json();
}

/* ---------------- 业务 ---------------- */
async function handleAuth(request, env, path, url) {
  const body = async () => {
    try { return await request.json(); } catch { return {}; }
  };

  if (path === '/api/auth/register' && request.method === 'POST') {
    const { username, password } = await body();
    const name = String(username || '').trim();
    if (!/^[A-Za-z0-9_]{3,24}$/.test(name)) return fail('invalid_username', '用户名需为 3–24 位字母、数字或下划线');
    if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return fail('weak_password', '密码至少 8 位，且需要同时包含字母和数字');
    }
    if (await env.USERS.get(userKey(name))) return fail('user_exists', '该用户名已被注册', 409);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await pbkdf2(password, salt, ITER);
    const secret = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
    const course = url.searchParams.get('issuer') || 'Academy Learn';
    const record = {
      u: name,
      salt: b64(salt),
      hash,
      iter: ITER,
      secret,
      bound: false,
      createdAt: new Date().toISOString()
    };
    await env.USERS.put(userKey(name), JSON.stringify(record));
    const issuer = encodeURIComponent(course);
    const otpauth = `otpauth://totp/${issuer}:${encodeURIComponent(name)}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    return json({ ok: true, username: name, secret, otpauth, next: 'bind' });
  }

  if (path === '/api/auth/bind' && request.method === 'POST') {
    const { username, code } = await body();
    const name = String(username || '').trim();
    const raw = await env.USERS.get(userKey(name));
    if (!raw) return fail('not_found', '账号不存在，请重新注册', 404);
    const rec = JSON.parse(raw);
    if (rec.bound) return fail('already_bound', '该账号已绑定两步验证');
    const fails = Number(await env.USERS.get('rl:' + name.toLowerCase()) || 0);
    if (fails >= MAX_FAILS) return fail('rate_limited', '尝试次数过多，请 5 分钟后再试', 429);
    if (!(await verifyTotp(rec.secret, code))) {
      await env.USERS.put('rl:' + name.toLowerCase(), String(fails + 1), { expirationTtl: CHALLENGE_TTL });
      return fail('bad_code', '验证码不正确，请核对验证器上的最新 6 位数字');
    }
    rec.bound = true;
    rec.boundAt = new Date().toISOString();
    await env.USERS.put(userKey(name), JSON.stringify(rec));
    await env.USERS.delete('rl:' + name.toLowerCase());
    const token = await createSession(env, name);
    const user = { username: rec.u, createdAt: rec.createdAt, bound: true, sessionExpiresIn: SESSION_TTL };
    return json({ ok: true, user }, { headers: { 'set-cookie': cookieHeader(token) } });
  }

  if (path === '/api/auth/login' && request.method === 'POST') {
    const { username, password } = await body();
    const name = String(username || '').trim();
    const raw = await env.USERS.get(userKey(name));
    const fails = Number(await env.USERS.get('rl:' + name.toLowerCase()) || 0);
    if (fails >= MAX_FAILS) return fail('rate_limited', '尝试次数过多，请 5 分钟后再试', 429);
    if (!raw) return fail('invalid_credentials', '用户名或密码不正确', 401);
    const rec = JSON.parse(raw);
    const hash = await pbkdf2(String(password || ''), unb64(rec.salt), rec.iter || ITER);
    if (!timingSafeEqual(hash, rec.hash)) {
      await env.USERS.put('rl:' + name.toLowerCase(), String(fails + 1), { expirationTtl: CHALLENGE_TTL });
      return fail('invalid_credentials', '用户名或密码不正确', 401);
    }
    if (!rec.bound) return fail('not_bound', '这个账号还没完成两步验证绑定', 403);
    await env.USERS.delete('rl:' + name.toLowerCase());
    const challenge = randomHex(18);
    await env.USERS.put('c:' + challenge, JSON.stringify({ u: rec.u, exp: Date.now() + CHALLENGE_TTL * 1000 }), { expirationTtl: CHALLENGE_TTL });
    return json({ ok: true, need2fa: true, challenge, username: rec.u });
  }

  if (path === '/api/auth/resume' && request.method === 'POST') {
    const { username, password } = await body();
    const name = String(username || '').trim();
    const fails = Number(await env.USERS.get('rl:' + name.toLowerCase()) || 0);
    if (fails >= MAX_FAILS) return fail('rate_limited', '尝试次数过多，请 5 分钟后再试', 429);
    const raw = await env.USERS.get(userKey(name));
    if (!raw) return fail('invalid_credentials', '用户名或密码不正确', 401);
    const rec = JSON.parse(raw);
    const hash = await pbkdf2(String(password || ''), unb64(rec.salt), rec.iter || ITER);
    if (!timingSafeEqual(hash, rec.hash)) {
      await env.USERS.put('rl:' + name.toLowerCase(), String(fails + 1), { expirationTtl: CHALLENGE_TTL });
      return fail('invalid_credentials', '用户名或密码不正确', 401);
    }
    if (rec.bound) return fail('already_bound', '该账号已完成绑定，请直接输入动态码登录');
    const issuer = encodeURIComponent(url.searchParams.get('issuer') || 'Academy Learn');
    const otpauth = `otpauth://totp/${issuer}:${encodeURIComponent(rec.u)}?secret=${rec.secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    return json({ ok: true, username: rec.u, secret: rec.secret, otpauth, next: 'bind' });
  }

  if (path === '/api/auth/2fa' && request.method === 'POST') {
    const { challenge, code } = await body();
    const rawC = await env.USERS.get('c:' + String(challenge || ''));
    if (!rawC) return fail('expired', '登录会话已过期，请重新输入密码', 400);
    let chal;
    try { chal = JSON.parse(rawC); } catch { return fail('expired', '登录会话已过期'); }
    if (chal.exp < Date.now()) return fail('expired', '登录会话已过期，请重新输入密码');
    const name = chal.u;
    const fails = Number(await env.USERS.get('rl:' + name) || 0);
    if (fails >= MAX_FAILS) return fail('rate_limited', '尝试次数过多，请 5 分钟后再试', 429);
    const uraw = await env.USERS.get(userKey(name));
    if (!uraw) return fail('not_found', '账号不存在', 404);
    const rec = JSON.parse(uraw);
    if (!(await verifyTotp(rec.secret, code))) {
      await env.USERS.put('rl:' + name, String(fails + 1), { expirationTtl: CHALLENGE_TTL });
      return fail('bad_code', '动态验证码不正确或已过期');
    }
    await env.USERS.delete('c:' + challenge);
    await env.USERS.delete('rl:' + name);
    const token = await createSession(env, rec.u);
    const user = { username: rec.u, createdAt: rec.createdAt, bound: true, sessionExpiresIn: SESSION_TTL };
    return json({ ok: true, user }, { headers: { 'set-cookie': cookieHeader(token) } });
  }

  if (path === '/api/auth/me') {
    const u = await currentUser(request, env);
    if (!u) return json({ ok: false, error: 'unauthenticated' }, { status: 401 });
    return json({ ok: true, user: publicUser(u) });
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const token = readCookie(request, COOKIE);
    if (token) await env.USERS.delete('s:' + token);
    return json({ ok: true }, { headers: { 'set-cookie': cookieHeader('', 0) } });
  }

  return fail('not_found', '接口不存在', 404);
}

async function handleProgress(request, env, path) {
  const u = await currentUser(request, env);
  if (!u) return fail('unauthenticated', '请先登录', 401);
  if (path !== '/api/progress') return fail('not_found', '接口不存在', 404);

  if (request.method === 'GET') {
    const raw = await env.USERS.get(progKey(u.username));
    let progress = { done: {}, quiz: {}, sub: {}, wrong: {} };
    if (raw) { try { progress = JSON.parse(raw); } catch {} }
    return json({ ok: true, progress });
  }
  if (request.method === 'PUT') {
    let body;
    try { body = await request.json(); } catch { return fail('bad_request', '请求体不是合法 JSON'); }
    const p = body && body.progress;
    if (!p || typeof p !== 'object') return fail('bad_request', '缺少 progress 字段');
    const done = {};
    for (const k of Object.keys(p.done || {}).slice(0, 200)) {
      if (typeof k === 'string' && k.length < 64 && p.done[k]) done[k] = true;
    }
    const quiz = {};
    for (const k of Object.keys(p.quiz || {}).slice(0, 200)) {
      const arr = p.quiz[k];
      if (!Array.isArray(arr) || arr.length > 20) continue;
      quiz[k] = arr.map((v) => (Number.isInteger(v) && v >= 0 && v < 10 ? v : null));
    }
    // 每题是否已提交（提交后锁定，不可改答）
    const sub = {};
    for (const k of Object.keys(p.sub || {}).slice(0, 200)) {
      const arr = p.sub[k];
      if (!Array.isArray(arr) || arr.length > 20) continue;
      sub[k] = arr.map((v) => v === true);
    }
    // 错题本：cid#qi -> { p: 所选, a: 正确答案, at }
    const wrong = {};
    for (const k of Object.keys(p.wrong || {}).slice(0, 400)) {
      if (!/^[A-Za-z0-9_-]{1,48}#\d{1,2}$/.test(k)) continue;
      const v = p.wrong[k] || {};
      if (!Number.isInteger(v.p) || !Number.isInteger(v.a)) continue;
      if (v.p < 0 || v.p > 9 || v.a < 0 || v.a > 9) continue;
      wrong[k] = { p: v.p, a: v.a, at: typeof v.at === 'string' ? v.at.slice(0, 32) : '' };
    }
    const payload = JSON.stringify({ done, quiz, sub, wrong });
    if (payload.length > 64 * 1024) return fail('too_large', '进度数据过大', 413);
    await env.USERS.put(progKey(u.username), payload);
    return json({ ok: true, savedAt: new Date().toISOString() });
  }
  return fail('method_not_allowed', '不支持的请求方法', 405);
}

async function api(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/api';

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { allow: 'GET,POST,PUT,OPTIONS', ...SECURITY } });
  }
  try {
    if (path.startsWith('/api/auth/')) return await handleAuth(request, env, path, url);
    if (path.startsWith('/api/progress')) return await handleProgress(request, env, path);

    if (path === '/api/health') {
      const cf = request.cf || {};
      return json({
        ok: true,
        service: 'academy-api',
        colo: cf.colo || 'UNKNOWN',
        country: cf.country || '',
        region: cf.region || '',
        now: new Date().toISOString()
      });
    }

    if (path === '/api/course') {
      const course = await loadCourse(env, url.origin);
      return json({ ok: true, course }, { cache: 'public, max-age=300' });
    }

    if (path === '/api/chapters') {
      const course = await loadCourse(env, url.origin);
      return json({
        ok: true,
        total: course.chapters.length,
        chapters: course.chapters.map((c, i) => ({ index: i + 1, id: c.id, title: c.title, part: c.part, minutes: c.minutes }))
      }, { cache: 'public, max-age=300' });
    }

    if (path.startsWith('/api/chapter/')) {
      const id = decodeURIComponent(path.slice('/api/chapter/'.length));
      const course = await loadCourse(env, url.origin);
      const idx = course.chapters.findIndex((c) => c.id === id);
      if (idx < 0) return fail('chapter_not_found', '章节不存在', 404);
      return json({ ok: true, chapter: course.chapters[idx], prev: course.chapters[idx - 1]?.id || null, next: course.chapters[idx + 1]?.id || null }, { cache: 'public, max-age=300' });
    }

    if (path === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      if (!q) return json({ ok: true, q, hits: [] });
      const course = await loadCourse(env, url.origin);
      const hits = [];
      for (const c of course.chapters) {
        const chunks = [c.title, c.summary, c.goal];
        (c.blocks || []).forEach((b) => {
          if (b.text) chunks.push(b.text);
          if (b.code) chunks.push(b.code);
          if (Array.isArray(b.items)) chunks.push(b.items.join(' '));
          if (Array.isArray(b.questions)) b.questions.forEach((x) => chunks.push(x.q));
        });
        const text = chunks.filter(Boolean).join(' ').toLowerCase();
        const pos = text.indexOf(q);
        if (pos >= 0) hits.push({ id: c.id, title: c.title, url: '/ch/' + c.id, snippet: text.slice(Math.max(0, pos - 20), pos + 60).replace(/\s+/g, ' ') });
      }
      return json({ ok: true, q, count: hits.length, hits: hits.slice(0, 20) });
    }

    return fail('not_found', '接口不存在', 404);
  } catch (err) {
    return json({ ok: false, error: 'server_error', message: String((err && err.message) || err) }, { status: 500 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, env);

    let res = await env.ASSETS.fetch(request);
    const accept = request.headers.get('accept') || '';
    const isAsset = /\.[a-z0-9]{2,5}$/i.test(url.pathname);
    if (res.status === 404 && !isAsset && accept.includes('text/html') && request.method === 'GET') {
      const fb = await env.ASSETS.fetch(new Request(new URL('/index.html', url.origin), request));
      if (fb.ok) res = fb;
    }

    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(SECURITY)) headers.set(k, v);
    if (url.pathname === '/' || url.pathname.endsWith('.html')) headers.set('cache-control', 'public, max-age=60, stale-while-revalidate=300');
    else if (isAsset) headers.set('cache-control', 'public, max-age=86400');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }
};
