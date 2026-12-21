/**
 * فريم تايمر: لوحة المتصدرين + عدّاد استخدام مجهول + لوحة تحكم للمطوّر.
 * Cloudflare Worker + D1 (الخطة المجانية تكفي لآلاف المستخدمين يومياً).
 *
 * POST /ping            {id, version}                         ← عدّاد مجهول (مرة باليوم)
 * POST /player          {id, token, name, country, avatar, score} ← انضمام/تحديث
 * POST /player/delete   {id, token}                           ← الخروج من اللوحة
 * GET  /top?country=IQ  ← أعلى 100
 * GET  /rank?id=…       ← ترتيبك
 * GET  /admin           ← صفحة لوحة التحكم (تطلب ADMIN_KEY)
 * GET  /admin/stats     ← Authorization: Bearer ADMIN_KEY
 * POST /admin/remove    {id} + Authorization ← حذف اسم مسيء
 */

const DAY = 86_400_000;
// shortcut: النقاط تنحسب على جهاز المستخدم، فنحدّ القفزات فقط. منع الغش الكامل يحتاج حساب النقاط بالسيرفر.
const MAX_GAIN_PER_DAY = 2000;
const MAX_FIRST_SCORE = 50_000;
const MAX_AVATAR = 60_000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors } });
const bad = (error, status = 400) => json({ ok: false, error }, status);

const isId = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(v);
const cleanName = (v) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
// ZZ = بلد مخفي
const isCountry = (v) => typeof v === 'string' && /^[A-Z]{2}$/.test(v);

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isAdmin(req, env) {
  const key = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  return !!env.ADMIN_KEY && key.length > 0 && key === env.ADMIN_KEY;
}

async function ping(body, env) {
  if (!isId(body.id)) return bad('bad_id');
  const version = String(body.version ?? '').slice(0, 20);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO installs (id, version, first, last) VALUES (?1, ?2, ?3, ?3) ON CONFLICT(id) DO UPDATE SET version = ?2, last = ?3').bind(body.id, version, now).run();
  return json({ ok: true });
}

async function upsertPlayer(body, env) {
  if (!isId(body.id) || typeof body.token !== 'string' || body.token.length < 16) return bad('bad_id');
  const name = cleanName(body.name);
  if (!name) return bad('bad_name');
  if (!isCountry(body.country)) return bad('bad_country');
  const avatar = typeof body.avatar === 'string' && body.avatar.startsWith('data:image/') && body.avatar.length <= MAX_AVATAR ? body.avatar : null;
  const score = Math.floor(Number(body.score));
  if (!Number.isFinite(score) || score < 0) return bad('bad_score');

  const now = Date.now();
  const hash = await sha256(body.token);
  const old = await env.DB.prepare('SELECT token_hash, score, updated FROM players WHERE id = ?1').bind(body.id).first();
  if (old) {
    if (old.token_hash !== hash) return bad('forbidden', 403);
    const days = Math.max(1, Math.ceil((now - old.updated) / DAY));
    // النقاط ممكن تنزل (خصم)، بس ما تقفز أكثر من الحد
    const next = Math.min(score, old.score + MAX_GAIN_PER_DAY * days);
    await env.DB.prepare('UPDATE players SET name = ?2, country = ?3, avatar = ?4, score = ?5, updated = ?6 WHERE id = ?1').bind(body.id, name, body.country, avatar, next, now).run();
  } else {
    await env.DB.prepare('INSERT INTO players (id, token_hash, name, country, avatar, score, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)').bind(body.id, hash, name, body.country, avatar, Math.min(score, MAX_FIRST_SCORE), now).run();
  }
  return rank(body.id, env);
}

async function rank(id, env) {
  const me = await env.DB.prepare('SELECT score, country FROM players WHERE id = ?1').bind(id).first();
  if (!me) return json({ ok: true, rank: null });
  const all = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE score > ?1').bind(me.score).first();
  const local = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE score > ?1 AND country = ?2').bind(me.score, me.country).first();
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM players').first();
  return json({ ok: true, rank: all.n + 1, countryRank: local.n + 1, score: me.score, total: total.n });
}

async function top(url, env) {
  const country = url.searchParams.get('country');
  const q = isCountry(country)
    ? env.DB.prepare('SELECT id, name, country, avatar, score FROM players WHERE country = ?1 ORDER BY score DESC, updated ASC LIMIT 100').bind(country)
    : env.DB.prepare('SELECT id, name, country, avatar, score FROM players ORDER BY score DESC, updated ASC LIMIT 100');
  const { results } = await q.all();
  // المعرّف يُختصر: يكفي لتمييز «أنت» بالواجهة ولا يكشف المفتاح
  return json({ ok: true, players: results.map((p, i) => ({ rank: i + 1, key: p.id.slice(0, 8), name: p.name, country: p.country, avatar: p.avatar, score: p.score })) });
}

async function stats(env) {
  const now = Date.now();
  const count = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).first()).n;
  const { results: versions } = await env.DB.prepare('SELECT version, COUNT(*) AS n FROM installs WHERE last > ?1 GROUP BY version ORDER BY n DESC').bind(now - 30 * DAY).all();
  const { results: countries } = await env.DB.prepare('SELECT country, COUNT(*) AS n FROM players GROUP BY country ORDER BY n DESC LIMIT 20').all();
  return json({
    ok: true,
    installs: await count('SELECT COUNT(*) AS n FROM installs'),
    active1: await count('SELECT COUNT(*) AS n FROM installs WHERE last > ?1', now - DAY),
    active7: await count('SELECT COUNT(*) AS n FROM installs WHERE last > ?1', now - 7 * DAY),
    active30: await count('SELECT COUNT(*) AS n FROM installs WHERE last > ?1', now - 30 * DAY),
    newWeek: await count('SELECT COUNT(*) AS n FROM installs WHERE first > ?1', now - 7 * DAY),
    players: await count('SELECT COUNT(*) AS n FROM players'),
    versions,
    countries,
  });
}

const ADMIN_PAGE = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>لوحة تحكم فريم تايمر</title>
<style>body{font-family:system-ui,sans-serif;background:#1a1311;color:#f3e9e4;max-width:860px;margin:40px auto;padding:0 16px}h1{font-size:24px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.c{background:#2a201c;border-radius:12px;padding:16px}.n{font-size:30px;font-weight:700;color:#f0683f}input,button{font:inherit;padding:8px 12px;border-radius:8px;border:1px solid #4a3a33;background:#2a201c;color:inherit}button{background:#f0683f;border:0;color:#fff;cursor:pointer}table{width:100%;border-collapse:collapse}td{padding:6px;border-bottom:1px solid #3a2d28}</style>
<h1>لوحة تحكم فريم تايمر</h1><form id=f><input id=k type=password placeholder="مفتاح المدير" size=30> <button>عرض</button></form><div id=o></div>
<script>
const o=document.getElementById('o');const k=document.getElementById('k');k.value=localStorage.k||'';
document.getElementById('f').onsubmit=async e=>{e.preventDefault();localStorage.k=k.value;const r=await fetch('/admin/stats',{headers:{Authorization:'Bearer '+k.value}});if(!r.ok){o.textContent='المفتاح غير صحيح';return}const s=await r.json();
const card=(t,n)=>'<div class=c><div>'+t+'</div><div class=n>'+n+'</div></div>';
const rows=(l,a)=>'<table>'+l.map(x=>'<tr><td>'+(x[a]||'—')+'</td><td>'+x.n+'</td></tr>').join('')+'</table>';
o.innerHTML='<div class=g>'+card('كل التثبيتات',s.installs)+card('نشط اليوم',s.active1)+card('نشط هذا الأسبوع',s.active7)+card('نشط هذا الشهر',s.active30)+card('جدد هذا الأسبوع',s.newWeek)+card('في لوحة المتصدرين',s.players)+'</div><h2>الإصدارات (آخر 30 يوم)</h2>'+rows(s.versions,'version')+'<h2>الدول</h2>'+rows(s.countries,'country')};
if(k.value)document.getElementById('f').requestSubmit();
</script></html>`;

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/top') return top(url, env);
      if (req.method === 'GET' && url.pathname === '/rank') return isId(url.searchParams.get('id')) ? rank(url.searchParams.get('id'), env) : bad('bad_id');
      if (req.method === 'GET' && url.pathname === '/admin') return new Response(ADMIN_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      if (req.method === 'GET' && url.pathname === '/admin/stats') return isAdmin(req, env) ? stats(env) : bad('forbidden', 403);
      if (req.method !== 'POST') return bad('not_found', 404);
      if (Number(req.headers.get('Content-Length') ?? 0) > 100_000) return bad('too_big', 413);
      const body = await req.json();
      if (url.pathname === '/ping') return ping(body, env);
      if (url.pathname === '/player') return upsertPlayer(body, env);
      if (url.pathname === '/player/delete') {
        if (!isId(body.id)) return bad('bad_id');
        const old = await env.DB.prepare('SELECT token_hash FROM players WHERE id = ?1').bind(body.id).first();
        if (old && old.token_hash !== (await sha256(String(body.token ?? '')))) return bad('forbidden', 403);
        await env.DB.prepare('DELETE FROM players WHERE id = ?1').bind(body.id).run();
        return json({ ok: true });
      }
      if (url.pathname === '/admin/remove') {
        if (!isAdmin(req, env)) return bad('forbidden', 403);
        // مفتاح فاضي أو قصير كان راح يمسح الكل
        if (!/^[a-zA-Z0-9_-]{8}$/.test(String(body.key ?? ''))) return bad('bad_key');
        await env.DB.prepare('DELETE FROM players WHERE id LIKE ?1').bind(`${String(body.key ?? '').replace(/[^a-zA-Z0-9_-]/g, '')}%`).run();
        return json({ ok: true });
      }
      return bad('not_found', 404);
    } catch (e) {
      return bad('server_error', 500);
    }
  },
};
