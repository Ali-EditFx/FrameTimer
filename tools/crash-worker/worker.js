/**
 * يستقبل بلاغات الأعطال من البرنامج ويفتحها issue بـ GitHub (label: crash).
 * نفس العطل ما يتكرر: يزيد عداد بالـ issue الموجود بدل واحد جديد.
 * الأسرار: GITHUB_TOKEN (fine-grained، Issues: read/write على المستودع بس)، REPO = owner/name
 */
const MAX_BODY = 8 * 1024;
const FIELDS = ['app', 'version', 'system', 'where', 'message', 'stack'];

async function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${env.REPO}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'frametimer-crash-worker', ...(init.headers || {}) },
  });
}

async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    if (req.method !== 'POST') return new Response('FrameTimer crash reports', { status: 200 });
    const raw = await req.text();
    if (raw.length > MAX_BODY) return new Response('too large', { status: 413 });
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response('bad json', { status: 400 });
    }
    if (body.app !== 'FrameTimer') return new Response('bad app', { status: 400 });
    // نحتفظ بالحقول المعروفة بس: ماكو مجال يوصل شي ثاني
    const r = Object.fromEntries(FIELDS.map((k) => [k, String(body[k] ?? '').slice(0, k === 'stack' ? 3000 : 300)]));
    const id = await hash(r.message + r.stack.split('\n').slice(0, 3).join('\n'));
    const tag = `crash-id:${id}`;

    const found = await gh(env, `/issues?labels=crash&state=all&per_page=100`).then((x) => (x.ok ? x.json() : []));
    const same = found.find((i) => i.body && i.body.includes(tag));
    if (same) {
      await gh(env, `/issues/${same.number}/comments`, { method: 'POST', body: JSON.stringify({ body: `again · v${r.version} · ${r.system}` }) });
      if (same.state === 'closed') await gh(env, `/issues/${same.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'open' }) });
      return new Response('ok');
    }
    const text = [`**${r.where}** · v${r.version} · ${r.system}`, '', '```', r.message, r.stack, '```', '', `<!-- ${tag} -->`].join('\n');
    await gh(env, '/issues', { method: 'POST', body: JSON.stringify({ title: `[crash] ${r.message.slice(0, 90)}`, body: text, labels: ['crash'] }) });
    return new Response('ok');
  },
};
