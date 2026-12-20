/**
 * MiniOverlay — النافذة العائمة المصغرة (250×88) فوق برامج المونتاج.
 * لا تملك منطق مؤقت خاص بها: تستقبل لقطة من الرئيسية عند التغيّر، وتحسب الوقت محلياً من endTimestamp.
 * الأوامر (تشغيل/إيقاف، +5) تُرسل للرئيسية لتبقى مصدر الحقيقة الوحيد.
 */
import { useEffect, useState } from 'react';
import { Clapperboard, Lock, Maximize2, Pause, Play, Plus, Save, X } from 'lucide-react';
import type { TimerSnapshot } from '@/types/app';
import { ft } from '@/lib/bridge';
import { formatClock } from '@/lib/timeFormat';
import { tr } from '@/lib/i18n';

export function useOverlaySnapshot(): TimerSnapshot | null {
  const [snap, setSnap] = useState<TimerSnapshot | null>(null);

  useEffect(() => {
    if (!ft) return;
    const off = ft.overlay.onTimerState(setSnap);
    // آخر لقطة محفوظة في main (قد تكون وصلت قبل تسجيل المستمع)
    void ft.overlay.getTimerState().then((s) => s && setSnap((cur) => cur ?? s));
    return off;
  }, []);

  return snap;
}

/** الوقت المتبقي محلياً — 4 تحديثات بالثانية فقط أثناء التشغيل */
export function useLiveRemaining(snap: TimerSnapshot | null): number {
  const running = snap?.status === 'running' && snap.endTimestamp !== null;
  const end = snap?.endTimestamp ?? null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running, end]);

  if (!snap) return 0;
  return running && end !== null ? Math.max(0, end - now) : snap.remainingMs;
}

/** تذكير Ctrl+S الصامت: يظهر 4 ثوانٍ فوق برنامج المونتاج ثم يختفي */
const SAVE_REMINDER_MS = 4000;

function useSaveReminder(at: number | null | undefined): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!at) return setVisible(false);
    const left = SAVE_REMINDER_MS - (Date.now() - at);
    if (left <= 0) return setVisible(false);
    setVisible(true);
    const t = setTimeout(() => setVisible(false), left);
    return () => clearTimeout(t);
  }, [at]);
  return visible;
}

export function MiniOverlay() {
  const snap = useOverlaySnapshot();
  const remaining = useLiveRemaining(snap);
  const showSaveReminder = useSaveReminder(snap?.saveReminderAt);

  // مطابقة سكين النافذة الرئيسية
  useEffect(() => {
    if (snap?.skin) document.documentElement.dataset.skin = snap.skin;
  }, [snap?.skin]);

  const running = snap?.status === 'running';
  const isBreak = snap?.mode === 'break';
  const accent = isBreak ? 'var(--ft-success)' : 'var(--ft-accent)';
  const progress = snap && snap.totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining / snap.totalMs)) : 0;
  const subtitle = snap?.taskTitle || snap?.presetLabel || tr('فريم تايمر');

  const send = (cmd: 'toggle_timer' | 'extend_5' | 'open_main') => ft?.overlay.sendCommand(cmd);

  return (
    <div className="ft-drag fixed inset-0 p-[3px]">
      <div
        className="relative flex h-full flex-col justify-between overflow-hidden rounded-[10px] border px-3 pt-2 pb-2.5"
        style={{
          background: 'color-mix(in srgb, var(--ft-bg-elevated) 92%, transparent)',
          borderColor: 'var(--ft-border-strong)',
          boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
        }}
      >
        {/* السطر الأول: المهمة + المؤشرات + أزرار النافذة */}
        <div className="flex items-center gap-1.5 text-[11.5px]">
          {showSaveReminder ? (
            <span className="text-warn flex min-w-0 flex-1 items-center gap-1 truncate" role="status">
              <Save size={11} strokeWidth={1.8} className="shrink-0" />
              {tr('تذكير:')} <span className="ft-mono" dir="ltr">Ctrl+S</span> {tr('لحفظ مشروعك')}
            </span>
          ) : (
            <>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: running ? accent : 'var(--ft-text-faint)' }} />
              <span className="text-muted min-w-0 flex-1 truncate" title={subtitle}>
                {isBreak ? tr('راحة · {0}', subtitle) : subtitle}
              </span>
            </>
          )}
          {snap?.isLocked && <Lock size={11} strokeWidth={1.8} className="text-warn shrink-0" aria-label={tr('القفل الصارم')} />}
          {snap?.isRenderMode && (
            <Clapperboard size={11} strokeWidth={1.8} className="text-ok shrink-0" aria-label={tr('وضع الرندر')} />
          )}
          <button
            type="button"
            className="ft-no-drag text-faint hover:text-fg grid h-5 w-5 place-items-center rounded"
            title={tr('العودة للنافذة الكاملة')}
            aria-label={tr('العودة للنافذة الكاملة')}
            onClick={() => send('open_main')}
          >
            <Maximize2 size={11} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="ft-no-drag text-faint hover:text-fg grid h-5 w-5 place-items-center rounded"
            title={tr('إخفاء')}
            aria-label={tr('إخفاء النافذة المصغرة')}
            onClick={() => void ft?.overlay.hide()}
          >
            <X size={12} strokeWidth={1.8} />
          </button>
        </div>

        {/* السطر الثاني: الوقت + التحكم */}
        <div className="flex items-center justify-between">
          <span className="ft-mono text-[30px] leading-none font-medium" dir="ltr">
            {snap ? formatClock(remaining) : '--:--'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="ft-no-drag ft-btn h-7! gap-0.5! px-2! text-[12px]!"
              title={tr('تمديد 5 دقائق')}
              onClick={() => send('extend_5')}
              disabled={!snap}
            >
              <Plus size={12} strokeWidth={1.8} />
              <span className="ft-mono">5</span>
            </button>
            <button
              type="button"
              className="ft-no-drag ft-btn ft-btn-primary h-7! w-9! px-0!"
              title={running ? tr('إيقاف مؤقت') : tr('تشغيل')}
              aria-label={running ? tr('إيقاف مؤقت') : tr('تشغيل')}
              onClick={() => send('toggle_timer')}
              disabled={!snap}
            >
              {running ? <Pause size={14} strokeWidth={2} /> : <Play size={14} strokeWidth={2} />}
            </button>
          </div>
        </div>

        {/* شريط تقدم رفيع أسفل البطاقة */}
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-hover" dir="ltr">
          <div className="h-full" style={{ width: `${progress * 100}%`, background: accent, opacity: 0.8 }} />
        </div>
      </div>
    </div>
  );
}
