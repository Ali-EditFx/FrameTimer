/**
 * CurtainView — صفحة ستارة الشاشة الثانية (#/curtain?mode=full_lock|editors_only).
 * زجاج داكن بملء الشاشة لا يعرض إلا: المؤقت، المهمة، ورسالة القفل.
 * تستقبل نفس لقطة المؤقت التي تذهب للنافذة المصغرة وتحسب الوقت محلياً (لا منطق مؤقت هنا).
 * لا أزرار: النافذة غير قابلة للتركيز، والفك يكون من النافذة الرئيسية فقط (مخرج الطوارئ).
 */
import { useEffect } from 'react';
import { Lock, MousePointerClick } from 'lucide-react';
import type { SecondScreenMode } from '@/types/app';
import { formatClock } from '@/lib/timeFormat';
import { useLiveRemaining, useOverlaySnapshot } from '@/components/MiniOverlay';
import { tr } from '@/lib/i18n';

function readMode(): SecondScreenMode {
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('mode') === 'editors_only' ? 'editors_only' : 'full_lock';
}

export function CurtainView() {
  const mode = readMode();
  const snap = useOverlaySnapshot();
  const remaining = useLiveRemaining(snap);

  useEffect(() => {
    if (snap?.skin) document.documentElement.dataset.skin = snap.skin;
  }, [snap?.skin]);

  useEffect(() => {
    document.title = tr('فريم تايمر — الشاشة الثانية مقفلة');
  }, []);

  const isBreak = snap?.mode === 'break';
  const progress = snap && snap.totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / snap.totalMs)) : 0;
  const task = snap?.taskTitle || snap?.presetLabel;

  return (
    <div
      className="fixed inset-0 grid cursor-default place-items-center overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(90% 70% at 50% 40%, color-mix(in srgb, var(--ft-accent) 9%, transparent), transparent 70%), linear-gradient(180deg, #0d0d10, #070709)',
      }}
    >
      <div
        className="ft-glass flex w-[min(560px,86vw)] flex-col items-center gap-6 px-10 py-10 text-center"
        style={{ background: 'color-mix(in srgb, var(--ft-bg-elevated) 70%, transparent)' }}
      >
        <span
          className="grid h-14 w-14 place-items-center rounded-full border"
          style={{ borderColor: 'color-mix(in srgb, var(--ft-warning) 45%, transparent)', background: 'color-mix(in srgb, var(--ft-warning) 10%, transparent)' }}
        >
          <Lock size={24} strokeWidth={1.6} className="text-warn" />
        </span>

        <h1 className="text-[22px] font-semibold">{tr('الشاشة الثانية مقفلة لحماية تركيزك')}</h1>

        <div className="flex flex-col items-center gap-2">
          <span className="ft-mono text-[88px] leading-none font-medium tracking-tight" dir="ltr">
            {snap ? formatClock(remaining) : '--:--'}
          </span>
          <div className="bg-line h-1 w-64 overflow-hidden rounded-full">
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress * 100}%`,
                marginInlineStart: 0,
                background: isBreak ? 'var(--ft-success)' : 'var(--ft-accent)',
                transition: 'width 250ms linear',
              }}
            />
          </div>
          {snap?.status === 'paused' && <span className="text-faint text-[13px]">{tr('المؤقت متوقف مؤقتاً')}</span>}
        </div>

        {task && (
          <p className="text-muted max-w-full truncate text-[15px]" title={task}>
            {isBreak ? tr('راحة') : tr('المهمة:')} <span className="text-fg">{task}</span>
          </p>
        )}
        {snap?.projectName && <p className="text-faint -mt-4 truncate text-[12.5px]">{snap.projectName}</p>}

        {mode === 'editors_only' && (
          <p className="text-faint flex items-center gap-1.5 text-[12.5px]">
            <MousePointerClick size={14} strokeWidth={1.6} />
            {tr('برامج المونتاج مسموحة هنا — فعّل نافذة البرنامج على هذه الشاشة وستختفي الستارة')}
          </p>
        )}
      </div>
    </div>
  );
}
