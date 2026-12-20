/** تنظيف بلاغ العطل: رقم الإصدار والنظام ومكان الخطأ بالكود بس. بدون مسارات ولا أسماء ولا نصوص المستخدم. */
export interface CrashBody {
  app: 'FrameTimer';
  version: string;
  system: string;
  where: string;
  message: string;
  stack: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function cleanCrash(where: string, error: unknown, env: { version: string; system: string; home: string; user: string }): CrashBody {
  const e = error instanceof Error ? error : new Error(String(error));
  const scrub = (s: string) => {
    let t = s
      // مسار كامل ← اسم ملف الكود بس (index.js:12:3)، وأي ملف ثاني ينحذف اسمه
      .replace(/(?:file:\/\/\/)?[A-Za-z]:[\\/][^\n"'<>|()]*?([\w.-]+\.(?:js|mjs|cjs|ts|tsx))(?=[:)\s]|$)/g, '$1')
      .replace(/(?:file:\/\/\/)?[A-Za-z]:[\\/][^\n"'<>|()]*/g, '<path>')
      .replace(/\\\\[^\s"']+/g, '<path>')
      .replace(/https?:\/\/[^\s"')]+/g, '<url>')
      // أي نص بين علامات اقتباس ممكن يكون كلام المستخدم
      .replace(/"[^"\n]*"|'[^'\n]*'|«[^»\n]*»|`[^`\n]*`/g, '"…"')
      .replace(/[\u0600-\u06FF][\u0600-\u06FF\s،.؟!]*/g, '<text>')
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>');
    if (env.user.length > 2) t = t.replace(new RegExp(escape(env.user), 'gi'), '<user>');
    return t;
  };
  const frames = (e.stack ?? '').split('\n').filter((l) => /^\s*at /.test(l));
  return { app: 'FrameTimer', version: env.version, system: env.system, where, message: scrub(`${e.name}: ${e.message.split('\n')[0]}`).slice(0, 300), stack: scrub(frames.slice(0, 15).join('\n')).slice(0, 3000) };
}

export function isNewer(remote: string, local: string): boolean {
  if (!/^\d+(\.\d+)*$/.test(remote)) return false;
  const a = remote.split('.').map(Number);
  const b = local.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return false;
}
