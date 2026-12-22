/**
 * RewardsShopModal — متجر المكافآت.
 * تبويبات: السكينات | اللوغوات | المؤقت | الأصوات | سجل النقاط.
 *  - معاينة: السكين يُطبَّق مؤقتاً على الواجهة كلها عند المرور على «معاينة»، النغمات تُسمع،
 *    الأصوات المحيطية تُشغَّل 6 ثوانٍ، واللوغو ونمط المؤقت مرسومان على البطاقة.
 *  - الشراء يخصم ويفعّل فوراً؛ إشعارات الكسب/الخصم تأتي من useGamificationStore (Toast).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Coins,
  DoorOpen,
  Eye,
  Flame,
  Lock,
  Play,
  ShieldCheck,
  ShoppingBag,
  Timer,
  Volume2,
  X, Undo2 } from 'lucide-react';
import type { AlarmToneId, AmbientSoundId, LogoId, PointReason, ShopCategory, ShopItem, TimerStyleId } from '@/types/app';
import { EQUIP_SLOT, itemsOf } from '@/data/shopItems';
import { Avatar, TitleTag } from '@/components/PlayerBadge';
import { LogoMark } from '@/components/brand/LogoMarks';
import { previewAlarm, stopAlarm } from '@/audio/alarmEngine';
import { isChannelPlaying, setChannelPlaying } from '@/audio/noiseEngine';
import { formatRelative, pointsText } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import {
  FOCUS_BLOCK_MINUTES,
  LOCK_CLEAN_BONUS,
  POINTS_PER_FOCUS_BLOCK,
  TASK_DONE_POINTS,
  activeStreak,
  streakMultiplier,
  useGamificationStore,
} from '@/store/useGamificationStore';
import { EMERGENCY_EXIT_PENALTY_POINTS, VIOLATION_PENALTY_POINTS } from '@/data/focusDefaults';
import { tr } from '@/lib/i18n';

type ShopTab = 'skin' | 'title' | 'frame' | 'logo' | 'timer_style' | 'sounds' | 'log';

const TABS: Array<{ id: ShopTab; label: string }> = [
  { id: 'skin', label: tr('السكينات') },
  { id: 'title', label: tr('الألقاب') },
  { id: 'frame', label: tr('الإطارات') },
  { id: 'logo', label: tr('اللوغوات') },
  { id: 'timer_style', label: tr('المؤقت') },
  { id: 'sounds', label: tr('الأصوات') },
  { id: 'log', label: tr('سجل النقاط') },
];

const AMBIENT_PREVIEW_MS = 6000;

/* ============================================================
 * المعاينات
 * ============================================================ */

function SkinPreview({ item }: { item: ShopItem }) {
  const [bg, panel, accent] = item.swatch ?? ['#1d1d1f', '#2a2a2d', '#2d8ceb'];
  return (
    <div className="relative h-24 w-full overflow-hidden rounded-md border border-white/10" style={{ background: bg }} aria-hidden>
      <div className="flex h-4 items-center gap-1 px-2" style={{ background: panel }}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
        <span className="h-1 w-10 rounded-full bg-white/20" />
      </div>
      <div className="flex gap-1.5 p-2">
        <div className="flex flex-1 flex-col gap-1 rounded p-1.5" style={{ background: panel }}>
          <span className="h-1 w-3/4 rounded-full bg-white/25" />
          <span className="h-1 w-1/2 rounded-full bg-white/15" />
          <span className="h-1 w-2/3 rounded-full bg-white/15" />
        </div>
        <div className="grid w-14 place-items-center rounded" style={{ background: panel }}>
          <span className="grid h-10 w-10 place-items-center rounded-full border-2" style={{ borderColor: accent }}>
            <span className="h-1 w-5 rounded-full bg-white/50" />
          </span>
        </div>
      </div>
      <span className="absolute bottom-2 left-2 h-3 w-10 rounded" style={{ background: accent }} />
    </div>
  );
}

function TimerStylePreview({ value }: { value: TimerStyleId }) {
  if (value === 'digits') {
    return (
      <div className="ft-inset grid h-24 place-items-center" aria-hidden>
        <span className="ft-mono text-accent text-[40px] leading-none font-semibold">45:00</span>
      </div>
    );
  }
  if (value === 'film') {
    return (
      <div className="ft-inset flex h-24 items-center gap-1 px-3" dir="ltr" aria-hidden>
        {[0, 0, 20, 85, 85, 85, 85].map((v, i) => (
          <span key={i} className="h-12 flex-1 rounded-[3px] border border-line" style={{ background: `color-mix(in srgb, var(--ft-accent) ${v}%, transparent)` }} />
        ))}
      </div>
    );
  }
  if (value === 'smpte') {
    return (
      <div className="ft-inset grid h-24 place-items-center" aria-hidden>
        <span className="ft-mono text-[20px] tracking-wide" dir="ltr">
          00:44:59<span className="text-accent">:12</span>
        </span>
      </div>
    );
  }
  if (value === 'playhead') {
    return (
      <div className="ft-inset relative h-24 overflow-hidden px-3 py-3" aria-hidden>
        <div className="flex h-full flex-col justify-center gap-1.5">
          <span className="h-2.5 w-3/4 rounded-sm bg-[color-mix(in_srgb,var(--ft-accent)_45%,transparent)]" />
          <span className="ms-6 h-2.5 w-1/2 rounded-sm bg-white/15" />
          <span className="h-2.5 w-2/3 rounded-sm bg-white/10" />
        </div>
        <span className="bg-accent absolute top-2 bottom-2 left-[38%] w-0.5" />
        <span className="bg-accent absolute top-1 left-[38%] h-2 w-2 -translate-x-[3px] rotate-45" />
      </div>
    );
  }
  return (
    <div className="ft-inset grid h-24 place-items-center" aria-hidden>
      <div className="relative grid h-[72px] w-[72px] place-items-center">
        <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90">
          <circle cx="36" cy="36" r="31" fill="none" stroke="var(--ft-border)" strokeWidth="4" />
          <circle cx="36" cy="36" r="31" fill="none" stroke="var(--ft-accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray="194.8" strokeDashoffset="58" />
        </svg>
        <span className="ft-mono text-[15px]">45:00</span>
      </div>
    </div>
  );
}

function SoundPreview({ item, owned }: { item: ShopItem; owned: boolean }) {
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const play = () => {
    if (item.category === 'alarm') {
      previewAlarm(item.value as AlarmToneId);
      return;
    }
    const id = item.value as AmbientSoundId;
    if (isChannelPlaying(id)) return;
    setChannelPlaying(id, true);
    setPlaying(true);
    timer.current = setTimeout(() => {
      // الصوت غير المملوك لا يبقى يعمل بعد المعاينة
      if (!owned) setChannelPlaying(id, false);
      setPlaying(false);
    }, AMBIENT_PREVIEW_MS);
  };

  return (
    <div className="ft-inset flex h-24 flex-col items-center justify-center gap-2" aria-hidden={false}>
      <Volume2 size={22} strokeWidth={1.5} className={playing ? 'text-accent' : 'text-muted'} />
      <button type="button" className="ft-btn h-7! text-[12px]!" onClick={play} disabled={playing}>
        <Play size={12} strokeWidth={1.8} />
        {playing ? tr('يُعزف…') : tr('استمع')}
      </button>
    </div>
  );
}

/* ============================================================
 * بطاقة عنصر
 * ============================================================ */

function ItemCard({ item, onPreviewSkin }: { item: ShopItem; onPreviewSkin(id: string | null): void }) {
  const points = useGamificationStore((s) => s.points);
  const owned = useGamificationStore((s) => item.price === 0 || s.unlockedItemIds.includes(item.id));
  const equipped = useGamificationStore((s) => {
    const slot = EQUIP_SLOT[item.category];
    return !!slot && s.equipped[slot] === item.value;
  });
  const buy = useGamificationStore((s) => s.buy);
  const equip = useGamificationStore((s) => s.equip);
  const notify = useAppStore((s) => s.notify);
  const missing = Math.max(0, item.price - points);

  let preview: ReactNode;
  if (item.category === 'skin') preview = <SkinPreview item={item} />;
  else if (item.category === 'logo')
    preview = (
      <div className="ft-inset grid h-24 place-items-center" aria-hidden>
        <LogoMark id={item.value as LogoId} size={56} />
      </div>
    );
  else if (item.category === 'timer_style') preview = <TimerStylePreview value={item.value as TimerStyleId} />;
  else if (item.category === 'title')
    preview = (
      <div className="ft-inset grid h-24 place-items-center px-2 text-center" aria-hidden>
        <TitleTag value={item.value} />
      </div>
    );
  else if (item.category === 'frame')
    preview = (
      <div className="ft-inset grid h-24 place-items-center" aria-hidden>
        <Avatar src={null} size={56} frame={item.value} />
      </div>
    );
  else preview = <SoundPreview item={item} owned={owned} />;

  const onBuy = () => {
    const res = buy(item.id);
    if (!res.ok) notify(res.error, 'warn');
  };

  return (
    <article className={`ft-inset flex flex-col gap-2.5 p-2.5 ${equipped ? 'border-accent!' : ''}`} aria-label={item.name}>
      {preview}
      <div className="flex min-h-[54px] flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <h3 className="flex-1 truncate text-[13.5px] font-semibold">{item.name}</h3>
          {item.price === 0 ? (
            <span className="text-ok text-[11.5px]">{tr('مجاني')}</span>
          ) : owned ? (
            <span className="text-muted text-[11.5px]">{tr('مملوك')}</span>
          ) : (
            <span className="text-warn flex items-center gap-1 text-[12px]">
              <Coins size={12} strokeWidth={1.7} />
              <span className="ft-mono">{item.price}</span>
            </span>
          )}
        </div>
        <p className="text-faint line-clamp-2 text-[11.5px] leading-relaxed">{item.description}</p>
      </div>

      <div className="flex gap-1.5">
        {item.category === 'skin' && !equipped && (
          <button
            type="button"
            className="ft-btn ft-icon-btn h-8! shrink-0"
            title={tr('معاينة مباشرة (مرّر أو اضغط مطوّلاً)')}
            aria-label={tr('معاينة {0}', item.name)}
            onMouseEnter={() => onPreviewSkin(item.value)}
            onMouseLeave={() => onPreviewSkin(null)}
            onFocus={() => onPreviewSkin(item.value)}
            onBlur={() => onPreviewSkin(null)}
          >
            <Eye size={14} strokeWidth={1.6} />
          </button>
        )}
        {equipped ? (
          <button type="button" className="ft-btn h-8! flex-1 text-[12.5px]!" disabled>
            <Check size={14} strokeWidth={1.8} className="text-ok" />
            {tr('مفعّل')}
          </button>
        ) : owned ? (
          item.category === 'ambient' ? (
            <span className="text-muted grid h-8 flex-1 place-items-center text-[12px]">{tr('متاح في الأصوات المحيطية')}</span>
          ) : (
            <button type="button" className="ft-btn h-8! flex-1 text-[12.5px]!" onClick={() => equip(item.id)}>
              {tr('تفعيل')}
            </button>
          )
        ) : (
          <button
            type="button"
            className="ft-btn ft-btn-primary h-8! flex-1 text-[12.5px]!"
            onClick={onBuy}
            disabled={missing > 0}
            title={missing > 0 ? tr('تحتاج {0} إضافية', pointsText(missing)) : undefined}
          >
            {missing > 0 ? (
              <>
                <Lock size={13} strokeWidth={1.7} />
                {tr('تحتاج')} {pointsText(missing)}
              </>
            ) : (
              <>
                <ShoppingBag size={13} strokeWidth={1.7} />
                {tr('شراء وتفعيل')}
              </>
            )}
          </button>
        )}
      </div>
    </article>
  );
}

/* ============================================================
 * سجل النقاط
 * ============================================================ */

const REASON_ICON: Record<PointReason, typeof Coins> = {
  focus_block: Timer,
  lock_clean_bonus: ShieldCheck,
  task_done: CheckSquare,
  streak_bonus: Flame,
  violation: AlertTriangle,
  emergency_exit: DoorOpen,
  task_reopened: Undo2,
  purchase: ShoppingBag,
  refund: Undo2,
  habit: CheckSquare,
  manual: Coins,
};

function PointsLog() {
  const transactions = useGamificationStore((s) => s.transactions);
  const totalEarned = useGamificationStore((s) => s.totalEarned);
  const carry = useGamificationStore((s) => s.focusCarryMinutes);
  const streak = useGamificationStore((s) => activeStreak(s));
  const mult = streakMultiplier(streak);
  const now = Date.now();
  const { canUndo, undoTransaction } = useGamificationStore.getState();

  const rules: Array<[string, string]> = [
    [`+${POINTS_PER_FOCUS_BLOCK}`, tr('لكل {0} دقيقة تركيز (الباقي يُرحَّل للجلسة التالية)', FOCUS_BLOCK_MINUTES)],
    [`+${LOCK_CLEAN_BONUS}`, tr('جلسة بالقفل الصارم بدون أي مخالفة')],
    [`+${TASK_DONE_POINTS}`, tr('لكل مهمة منجزة')],
    ['×1.2 / ×1.5', tr('مضاعف السلسلة: 3 أيام / 7 أيام متتالية')],
    [`−${VIOLATION_PENALTY_POINTS}`, tr('تجاهل درع التركيز بعد 5 ثوانٍ')],
    [`−${EMERGENCY_EXIT_PENALTY_POINTS}`, tr('مخرج الطوارئ (ويكسر السلسلة)')],
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_240px] gap-4">
      <section className="flex min-w-0 flex-col gap-2" aria-label={tr('آخر المعاملات')}>
        <div className="ft-section-title">{tr('آخر المعاملات')}</div>
        {transactions.length === 0 ? (
          <p className="text-faint ft-inset p-4 text-center text-[13px]">{tr('لا معاملات بعد — أكمل أول جلسة تركيز لتكسب نقاطك الأولى')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {transactions.map((t) => {
              const Icon = REASON_ICON[t.reason] ?? Coins;
              const positive = t.amount > 0;
              return (
                <li key={t.id} className="ft-inset flex items-center gap-2.5 px-2.5 py-2">
                  <Icon size={15} strokeWidth={1.6} className={positive ? 'text-ok' : t.amount < 0 ? 'text-danger' : 'text-muted'} />
                  <span className={`min-w-0 flex-1 truncate text-[12.5px] ${t.undone ? 'text-faint line-through' : ''}`} title={t.label}>
                    {t.label}
                  </span>
                  {canUndo(t) && (
                    <button type="button" className="ft-btn h-7! gap-1! px-2! text-[11.5px]!" onClick={() => undoTransaction(t.id)}>
                      <Undo2 size={12} />
                      {tr('رجّعها')}
                    </button>
                  )}
                  <span className="text-faint shrink-0 text-[11px]">{formatRelative(t.createdAt, now)}</span>
                  <span className={`ft-mono w-12 shrink-0 text-end text-[13px] ${positive ? 'text-ok' : t.amount < 0 ? 'text-danger' : 'text-muted'}`} dir="ltr">
                    {positive ? `+${t.amount}` : t.amount}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className="flex flex-col gap-3">
        <div className="ft-inset grid grid-cols-2 gap-2 p-3 text-center">
          <div>
            <div className="ft-mono text-[18px]">{totalEarned}</div>
            <div className="text-faint text-[11px]">{tr('مجموع المكتسب')}</div>
          </div>
          <div>
            <div className="ft-mono flex items-center justify-center gap-1 text-[18px]">
              <Flame size={15} strokeWidth={1.7} className={streak ? 'text-warn' : 'text-faint'} />
              {streak}
            </div>
            <div className="text-faint text-[11px]">{mult > 1 ? tr('سلسلة · ×{0}', mult) : tr('أيام السلسلة')}</div>
          </div>
          <div className="col-span-2 text-faint text-[11px]">
            {tr('رصيد التركيز المرحَّل:')} <span className="ft-mono text-muted">{Math.round(carry)}</span>/{FOCUS_BLOCK_MINUTES} {tr('د')}
          </div>
        </div>
        <div className="ft-inset flex flex-col gap-1.5 p-3">
          <div className="ft-section-title">{tr('كيف تكسب النقاط')}</div>
          {rules.map(([pts, text]) => (
            <div key={text} className="flex items-start gap-2 text-[11.5px]">
              <span className={`ft-mono w-16 shrink-0 ${pts.startsWith('−') ? 'text-danger' : 'text-ok'}`} dir="ltr">
                {pts}
              </span>
              <span className="text-muted">{text}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

/* ============================================================
 * النافذة
 * ============================================================ */

export function RewardsShopModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const [tab, setTab] = useState<ShopTab>('skin');
  const points = useGamificationStore((s) => s.points);
  const skin = useAppStore((s) => s.skin);

  // معاينة السكين: تطبيق مؤقت على <html> ثم الرجوع للمفعّل
  const previewSkin = (value: string | null) => {
    document.documentElement.dataset.skin = value ?? skin;
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.dataset.skin = useAppStore.getState().skin;
      stopAlarm();
    };
  }, [open, onClose]);

  if (!open) return null;

  const categories: ShopCategory[] = tab === 'sounds' ? ['alarm', 'ambient'] : tab === 'log' ? [] : [tab];

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-6"
      style={{ top: 'var(--ft-titlebar-h)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('متجر المكافآت')}
        className="ft-glass flex h-full max-h-[720px] w-full max-w-[860px] flex-col overflow-hidden"
        style={{ background: 'var(--ft-bg-elevated)' }}
      >
        <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
          <ShoppingBag size={18} strokeWidth={1.6} className="text-accent" />
          <h2 className="text-[16px] font-semibold">{tr('متجر المكافآت')}</h2>
          <span className="ft-chip h-7! gap-1.5! ms-2" aria-label={tr('رصيدك {0}', pointsText(points))}>
            <Coins size={14} strokeWidth={1.6} className="text-warn" />
            <span className="ft-mono text-fg text-[13px]">{points}</span>
            {tr('نقطة')}
          </span>
          <div className="flex-1" />
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={onClose}>
            <X size={16} strokeWidth={1.6} />
          </button>
        </header>

        <div className="border-b border-line px-5 py-2.5">
          <div className="ft-segmented" role="tablist" aria-label={tr('أقسام المتجر')}>
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-active={tab === t.id} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5" role="tabpanel">
          {tab === 'log' ? (
            <PointsLog />
          ) : (
            <div className="flex flex-col gap-5">
              {categories.map((cat) => (
                <section key={cat} className="flex flex-col gap-2.5">
                  {tab === 'sounds' && (
                    <div className="ft-section-title flex items-center gap-1.5">
                      {cat === 'alarm' ? <Timer size={12} /> : <Volume2 size={12} />}
                      {cat === 'alarm' ? tr('نغمات المنبه') : tr('أصوات محيطية حصرية')}
                    </div>
                  )}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                    {itemsOf(cat).map((item) => (
                      <ItemCard key={item.id} item={item} onPreviewSkin={previewSkin} />
                    ))}
                  </div>
                </section>
              ))}
              {tab === 'sounds' && (
                <p className="text-faint text-[11.5px]">{tr('النغمات الأساسية الثلاث مجانية دائماً — غيّرها من الإعدادات أو من لوحة الأصوات.')}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
