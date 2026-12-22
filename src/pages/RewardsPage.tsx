/**
 * الجوائز: كل جائزة مقفولة لين توصل هدفها (عدد جلسات أو تخليص مشروع).
 * مكتبة الألعاب للأغلفة ومكان التشغيل فقط — ماكو زر لعب مباشر بالمكتبة.
 */
import { useEffect, useState } from 'react';
import { Archive, Award, CalendarSync, Car, Check, Clapperboard, Gamepad2, Gift, ImagePlus, Lock, Moon, Pencil, Play, Plus, RotateCcw, Sparkles, Square, Store, Trash2, Trophy, UtensilsCrossed, X } from 'lucide-react';
import { pickImage, saveImage } from '@/lib/pickImage';
import { useDailyStore, type DayType } from '@/store/useDailyStore';
import { Empty, imageUrl, Modal, PageHeader, Pills, Stepper } from '@/components/ui';
import { duration, nDays, nSessions, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useProjectStore } from '@/store/useProjectStore';
import { createReward, newRewardId, playMinutes, rewardProgress, useRewardStore } from '@/store/useRewardStore';
import { useTaskStore } from '@/store/useTaskStore';
import { useTimerStore } from '@/store/useTimerStore';
import type { Game, Reward, RewardKind } from '@/types/app';

const KIND_ICON = { game: Gamepad2, rest: Moon, food: UtensilsCrossed, watch: Clapperboard, outing: Car, custom: Gift };
const KIND_LABEL: Record<RewardKind, string> = { game: tr('لعبة'), rest: tr('راحة'), food: tr('أكلة'), watch: tr('مشاهدة'), outing: tr('طلعة'), custom: tr('شي ثاني') };
/** أفكار جاهزة: اسم ومدة بالدقائق */
const IDEAS: Partial<Record<RewardKind, Array<[string, number]>>> = {
  rest: [[tr('قيلولة'), 20], [tr('تمدد بدون تلفون'), 30], [tr('حمام دافي طويل'), 40], [tr('نومة بلا منبه'), 480], [tr('استرخاء مع موسيقى هادئة'), 30], [tr('جلسة في الشمس'), 20], [tr('تدليك أو كمّادة دافئة'), 30], [tr('ساعة بلا شاشات'), 60], [tr('قراءة في السرير'), 45]],
  food: [[tr('أكلتك المفضلة'), 60], [tr('حلويات من برة'), 30], [tr('قهوة بمكان حلو'), 45], [tr('جاي وكعك'), 20], [tr('عشاء من مطعمك المفضل'), 90], [tr('مثلجات'), 20], [tr('عصير طازج'), 15], [tr('فطور متأخر على مهل'), 60], [tr('طبق جديد تجرّبه'), 75], [tr('شواء مع العائلة'), 180]],
  watch: [[tr('حلقة مسلسل'), 50], [tr('فلم'), 120], [tr('يوتيوب بدون ذنب'), 40], [tr('مباراة'), 110], [tr('وثائقي'), 60], [tr('سهرة أفلام'), 240], [tr('حلقتان متتاليتان'), 100], [tr('عرض كوميدي'), 60], [tr('أنمي'), 45]],
  outing: [[tr('طلعة ويا صديق'), 180], [tr('تمشية'), 40], [tr('فرّة بالسيارة'), 60], [tr('زيارة الأهل'), 120], [tr('سينما مع الأصدقاء'), 180], [tr('نزهة في حديقة'), 90], [tr('جولة تصوير'), 120], [tr('سباحة أو نادٍ رياضي'), 90], [tr('رحلة قصيرة خارج المدينة'), 480], [tr('جولة في السوق'), 90]],
  custom: [[tr('شي تشتريه لنفسك'), 60], [tr('رسم أو رياضة'), 60], [tr('يوم بدون شغل'), 600], [tr('كتاب جديد'), 60], [tr('أداة أو إضافة للمونتاج'), 60], [tr('قطعة لمكتبك'), 60], [tr('عطر أو ملابس'), 60], [tr('هواية أجّلتها'), 90], [tr('اتصال طويل بصديق'), 45], [tr('هدية لشخص تحبه'), 60], [tr('ترتيب ركنك المفضل'), 45]],
};

/** جوائز تناسب نوع اليوم: النوع، الاسم، الدقائق، الجلسات */
const FOR_DAY: Record<DayType, Array<[RewardKind, string, number, number]>> = {
  work: [['food', tr('مثلجات'), 20, 2], ['custom', tr('هواية أجّلتها'), 90, 5], ['watch', tr('حلقة مسلسل'), 50, 4], ['food', tr('قهوة بمكان حلو'), 45, 3], ['outing', tr('تمشية'), 40, 2]],
  busy: [['rest', tr('ساعة بلا شاشات'), 60, 4], ['food', tr('عصير طازج'), 15, 1], ['rest', tr('تمدد بدون تلفون'), 30, 3], ['food', tr('أكلتك المفضلة'), 60, 5], ['rest', tr('حمام دافي طويل'), 40, 4]],
  freelance: [['custom', tr('أداة أو إضافة للمونتاج'), 60, 12], ['food', tr('عشاء من مطعمك المفضل'), 90, 8], ['custom', tr('شي تشتريه لنفسك'), 60, 10], ['outing', tr('طلعة ويا صديق'), 180, 8], ['watch', tr('فلم'), 120, 6]],
  study: [['watch', tr('أنمي'), 45, 3], ['food', tr('مثلجات'), 20, 2], ['outing', tr('تمشية'), 40, 2], ['watch', tr('يوتيوب بدون ذنب'), 40, 3], ['custom', tr('رسم أو رياضة'), 60, 4]],
  rest: [['outing', tr('نزهة في حديقة'), 90, 1], ['watch', tr('فلم'), 120, 1], ['outing', tr('زيارة الأهل'), 120, 1], ['food', tr('حلويات من برة'), 30, 1]],
  sleep: [['rest', tr('نومة بلا منبه'), 480, 2], ['rest', tr('حمام دافي طويل'), 40, 1], ['rest', tr('قيلولة'), 20, 1]],
  custom: [['food', tr('جاي وكعك'), 20, 1], ['outing', tr('فرّة بالسيارة'), 60, 4], ['watch', tr('مباراة'), 110, 4]],
};

function Cover({ reward, game, className = '' }: { reward: Reward; game?: Game; className?: string }) {
  const Icon = KIND_ICON[reward.kind];
  const image = reward.image ?? game?.cover;
  return image ? (
    <img src={imageUrl(image)} alt="" className={`object-cover ${className}`} draggable={false} />
  ) : (
    <span className={`bg-accent-soft text-accent grid place-items-center ${className}`}>
      <Icon size={34} strokeWidth={1.4} />
    </span>
  );
}

/* ------------------------------------------------------------ بطاقة جائزة */

function RewardCard({ reward, onEdit }: { reward: Reward; onEdit(): void }) {
  const game = useRewardStore((s) => s.games.find((g) => g.id === reward.gameId));
  const tasks = useTaskStore((s) => s.tasks);
  const play = useRewardStore((s) => s.play);
  const { startPlay, saveReward, bank } = useRewardStore.getState();
  const project = useProjectStore((s) => (reward.goal.type === 'project' ? s.projects.find((p) => p.id === (reward.goal as { projectId: string }).projectId) : undefined));
  const { ratio, left } = rewardProgress(reward, tasks);
  const ready = !!reward.unlockedAt && !reward.claimedAt;
  const claimed = !!reward.claimedAt;
  const playing = play?.rewardId === reward.id;
  const stored = (reward.banked ?? 0) + (reward.bankedLeft ? 1 : 0);
  const backIn = reward.everyDays && reward.claimedAt ? Math.max(1, Math.ceil((reward.claimedAt + reward.everyDays * 86_400_000 - Date.now()) / 86_400_000)) : 0;

  const renew = () => saveReward({ ...reward, progress: 0, bonusMinutes: 0, unlockedAt: undefined, claimedAt: undefined, minutesLeft: undefined });

  return (
    <article className={`ft-glass group relative flex flex-col overflow-hidden ${ready ? 'ring-accent ring-2' : ''}`}>
      <div className="relative aspect-[3/4] overflow-hidden">
        <Cover reward={reward} game={game} className={`h-full w-full transition-[filter] duration-500 ${ready || playing ? '' : 'brightness-[.45] saturate-50'}`} />
        {!ready && !playing && !claimed && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <Lock size={24} />
            </span>
          </span>
        )}
        {reward.bonusMinutes > 0 && !claimed && (
          <span className="bg-accent text-accent-fg absolute top-2 start-2 rounded-full px-2 py-0.5 text-[11.5px] font-semibold">+{reward.bonusMinutes}</span>
        )}
        <button type="button" className="absolute top-2 end-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-sm group-focus-within:opacity-100 group-hover:opacity-100" aria-label={tr('تعديل')} onClick={onEdit}>
          <Pencil size={14} />
        </button>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="truncate text-[14px] font-semibold">{tr(reward.title)}</h3>
          <span className="text-muted ft-mono shrink-0 text-[12px]">{duration(playMinutes(reward))}</span>
        </div>
        {!!reward.everyDays && <span className="text-muted flex items-center gap-1.5 text-[12px]"><CalendarSync size={13} />{backIn ? tr('تعود بعد {0}', nDays(backIn)) : tr('تتجدد كل {0}', nDays(reward.everyDays))}</span>}
        {stored > 0 && (
          <button type="button" className="ft-btn" disabled={!!play} onClick={() => void startPlay(reward.id, true)}>
            <Archive size={14} className="text-accent" />
            {tr('استخدم المخزون ({0})', stored)}
          </button>
        )}
        {claimed ? (
          !reward.everyDays &&
          <button type="button" className="ft-btn" onClick={renew}>
            <RotateCcw size={14} />
            {tr('جدّدها')}
          </button>
        ) : ready ? (
          <span className="flex gap-1.5">
            <button type="button" className="ft-btn ft-btn-primary flex-1" onClick={() => void startPlay(reward.id)} disabled={!!play}>
              <Play size={15} />
              {reward.kind === 'game' ? tr('العب هسه') : tr('ابدأ')}
            </button>
            <button type="button" className="ft-btn ft-icon-btn" disabled={playing} title={tr('خزّنها لوقت لاحق، واكسبها مرة أخرى')} aria-label={tr('خزّنها لوقت لاحق، واكسبها مرة أخرى')} onClick={() => bank(reward.id)}>
              <Archive size={15} />
            </button>
          </span>
        ) : (
          <>
            <span className="bg-hover h-1.5 overflow-hidden rounded-full">
              <span className="bg-accent block h-full rounded-full transition-[width] duration-700" style={{ width: `${ratio * 100}%` }} />
            </span>
            <span className="text-muted text-[12px]">
              {reward.goal.type === 'sessions' ? tr('باقي {0}', nSessions(left)) : tr('خلّص «{0}» ({1} باقية)', project?.name ?? '؟', left)}
            </span>
          </>
        )}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------ تعديل جائزة */

function RewardEditor({ initial, onClose }: { initial: Reward; onClose(): void }) {
  const games = useRewardStore((s) => s.games);
  const projects = useProjectStore((s) => s.projects);
  const { saveReward, removeReward } = useRewardStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [r, setR] = useState<Reward>({ ...initial, title: tr(initial.title) });
  const isNew = !useRewardStore.getState().rewards.some((x) => x.id === initial.id);
  const setKind = (kind: RewardKind) => setR({ ...r, kind, gameId: kind === 'game' ? (r.gameId ?? games[0]?.id) : undefined });
  const valid = r.title.trim() && (r.goal.type === 'sessions' || r.goal.projectId);

  return (
    <Modal label={isNew ? tr('جائزة جديدة') : tr('تعديل الجائزة')} onClose={onClose}>
      <div className="flex flex-col gap-3.5">
        <Pills<RewardKind>
          label={tr('النوع')}
          value={r.kind}
          onChange={setKind}
          options={(Object.keys(KIND_LABEL) as RewardKind[]).map((id) => ({ id, label: KIND_LABEL[id] }))}
        />
        {IDEAS[r.kind] && (
          <div className="flex flex-wrap gap-1.5">
            {IDEAS[r.kind]!.map(([title, minutes]) => (
              <button key={title} type="button" className={`ft-chip ${r.title === title ? 'border-accent! text-fg' : ''}`} onClick={() => setR({ ...r, title, minutes })}>
                {title}
              </button>
            ))}
          </div>
        )}
        {r.kind === 'game' && (
          <select
            className="ft-input"
            value={r.gameId ?? ''}
            aria-label={tr('اللعبة')}
            onChange={(e) => {
              const g = games.find((x) => x.id === e.target.value);
              setR({ ...r, gameId: e.target.value, title: g?.name ?? r.title });
            }}
          >
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
        <input className="ft-input" value={r.title} placeholder={tr('اسم الجائزة (مثلاً: حلقة مسلسل)')} onChange={(e) => setR({ ...r, title: e.target.value })} aria-label={tr('اسم الجائزة')} />
        <label className="flex items-center justify-between gap-3 text-[13.5px]">
          {tr('المدة (دقائق)')}
          <Stepper value={r.minutes} min={5} max={600} onChange={(minutes) => setR({ ...r, minutes })} label={tr('المدة')} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[30, 60, 120, 180].map((m) => (
            <button key={m} type="button" className={`ft-chip ${r.minutes === m ? 'border-accent! text-fg' : ''}`} onClick={() => setR({ ...r, minutes: m })}>
              {duration(m)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className="flex-1">{tr('تتجدد وحدها')}</span>
          {[0, 1, 2, 3, 5, 7].map((d) => (
            <button key={d} type="button" className={`ft-chip ${(r.everyDays ?? 0) === d ? 'border-accent! text-fg' : ''}`} onClick={() => setR({ ...r, everyDays: d || undefined })}>
              {d === 0 ? tr('لا') : d === 1 ? tr('كل يوم') : d === 7 ? tr('كل أسبوع') : nDays(d)}
            </button>
          ))}
          <input className="ft-input h-8! w-20!" type="number" min={1} max={365} value={r.everyDays ?? ''} placeholder={tr('أيام')} aria-label={tr('تتجدد كل كم يوم؟')} onChange={(e) => setR({ ...r, everyDays: Math.min(365, Math.max(0, Math.round(+e.target.value))) || undefined })} />
        </div>
        <button type="button" className="ft-btn self-start" onClick={async () => {
          const f = await pickImage();
          const res = f && (await saveImage(f, 900));
          if (res?.path) setR({ ...r, image: res.path });
          else if (res) notify(res.error, 'warn');
        }}>
          <ImagePlus size={15} />
          {r.image ? tr('غيّر الصورة') : tr('صورة للجائزة')}
        </button>
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <span className="ft-section-title">{tr('تنفتح بعد')}</span>
          <Pills<'sessions' | 'project'>
            label={tr('الهدف')}
            value={r.goal.type}
            onChange={(t) => setR({ ...r, goal: t === 'sessions' ? { type: 'sessions', count: 4 } : { type: 'project', projectId: projects[0]?.id ?? '' } })}
            options={[
              { id: 'sessions', label: tr('عدد جلسات') },
              { id: 'project', label: tr('تخليص مشروع'), disabled: !projects.length },
            ]}
          />
          {r.goal.type === 'sessions' ? (
            <label className="flex items-center justify-between gap-3 text-[13.5px]">
              {tr('كم جلسة؟')}
              <Stepper value={r.goal.count} min={1} max={60} onChange={(count) => setR({ ...r, goal: { type: 'sessions', count } })} label={tr('عدد الجلسات')} />
            </label>
          ) : (
            <select className="ft-input" value={r.goal.projectId} aria-label={tr('المشروع')} onChange={(e) => setR({ ...r, goal: { type: 'project', projectId: e.target.value } })}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-line pt-3">
          {!isNew && (
            <button
              type="button"
              className="ft-btn ft-btn-ghost hover:text-danger"
              onClick={() => {
                removeReward(initial.id);
                notify(tr('انحذفت الجائزة'), 'info', () => saveReward(initial));
                onClose();
              }}
            >
              <Trash2 size={14} />
              {tr('حذف')}
            </button>
          )}
          <button type="button" className="ft-btn ft-btn-ghost ms-auto" onClick={onClose}>
            {tr('إلغاء')}
          </button>
          <button
            type="button"
            className="ft-btn ft-btn-primary"
            disabled={!valid}
            onClick={() => {
              saveReward({ ...r, title: r.title.trim() });
              onClose();
            }}
          >
            <Check size={15} />
            {tr('حفظ')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ الصفحة */

export function RewardsPage() {
  const rewards = useRewardStore((s) => s.rewards);
  const games = useRewardStore((s) => s.games);
  const tasks = useTaskStore((s) => s.tasks);
  const openModal = useAppStore((s) => s.openModal);
  const day = useDailyStore((s) => s.type);
  const [editReward, setEditReward] = useState<Reward | null>(null);
  const go = useAppStore((s) => s.go);

  const hero = rewards.filter((r) => !r.claimedAt).sort((a, b) => rewardProgress(b, tasks).ratio - rewardProgress(a, tasks).ratio)[0];
  const heroGame = games.find((g) => g.id === hero?.gameId);
  const heroLeft = hero ? rewardProgress(hero, tasks) : null;

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('الجوائز')} subtitle={tr('اشتغل، افتح الجائزة، والعب بدون ذنب')}>
        <button type="button" className="ft-btn" onClick={() => go('achievements')}>
          <Award size={15} className="text-accent" />
          {tr('الإنجازات')}
        </button>
        <button type="button" className="ft-btn" onClick={() => go('games')}>
          <Gamepad2 size={15} className="text-accent" />
          {tr('ألعابي')}
        </button>
        <button type="button" className="ft-btn" onClick={() => openModal('shop')}>
          <Store size={15} className="text-accent" />
          {tr('متجر النقاط')}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn-primary"
          onClick={() => setEditReward(createReward({ id: newRewardId(), kind: games.length ? 'game' : 'custom', title: games[0]?.name ?? '', gameId: games[0]?.id, minutes: 60, goal: { type: 'sessions', count: 4 } }))}
        >
          <Plus size={15} />
          {tr('جائزة جديدة')}
        </button>
      </PageHeader>

      {hero && heroLeft && (
        <section className="ft-glass relative flex min-h-48 shrink-0 items-end overflow-hidden" aria-label={tr('أقرب جائزة')}>
          {heroGame?.wide && <img src={imageUrl(heroGame.wide)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />}
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, var(--ft-bg-app) 10%, transparent 80%)' }} />
          <div className="relative flex w-full items-end gap-5 p-5">
            <Cover reward={hero} game={heroGame} className="h-40 w-30 shrink-0 rounded-xl shadow-2xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 pb-1">
              <span className="text-accent flex items-center gap-1.5 text-[12.5px] font-medium">
                <Trophy size={14} />
                {hero.unlockedAt ? tr('مفتوحة! جاهزة إلك') : tr('الجائزة الكبرى')}
              </span>
              <h2 className="truncate text-[26px] leading-tight font-semibold">{tr(hero.title)}</h2>
              <span className="text-muted text-[13px]">
                {duration(playMinutes(hero))}
                {hero.bonusMinutes > 0 && <span className="text-accent"> · {tr('منها +{0} مفاجأة', hero.bonusMinutes)}</span>}
              </span>
              {!hero.unlockedAt && (
                <>
                  <span className="bg-hover h-2 max-w-md overflow-hidden rounded-full">
                    <span className="bg-accent block h-full rounded-full" style={{ width: `${heroLeft.ratio * 100}%` }} />
                  </span>
                  <span className="text-[14px]">
                    {hero.goal.type === 'sessions' ? tr('باقيلك {0} بس', nSessions(heroLeft.left)) : tr('باقي {0} مهام', heroLeft.left)}
                    <span className="text-faint"> · {tr('وكل جلسة ممكن تجيب دقائق زيادة')}</span>
                  </span>
                </>
              )}
            </div>
            {!hero.unlockedAt && (
              <button type="button" className="ft-btn ft-btn-primary h-12! px-5!" onClick={() => (useAppStore.getState().go('timer'), useTimerStore.getState().status === 'idle' && useTimerStore.getState().start())}>
                <Play size={16} />
                {tr('ابدأ جلسة هسه')}
              </button>
            )}
          </div>
        </section>
      )}

      <section aria-label={tr('جوائزك')} className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ft-section-title me-1">{tr('جوائزك')}</span>
          <span className="text-faint text-[12px]">{tr('تناسب يومك:')}</span>
          {FOR_DAY[day ?? 'work'].filter(([, title]) => !rewards.some((r) => !r.claimedAt && tr(r.title) === title)).map(([kind, title, minutes, count]) => (
            <button key={title} type="button" className="ft-chip hover:text-fg hover:bg-hover" onClick={() => setEditReward(createReward({ id: newRewardId(), kind, title, minutes, goal: { type: 'sessions', count } }))}>
              <Plus size={12} />
              {title} · {nSessions(count)}
            </button>
          ))}
        </div>
        {rewards.length ? (
          <div className="ft-stagger grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
            {rewards.map((r) => (
              <RewardCard key={r.id} reward={r} onEdit={() => setEditReward(r)} />
            ))}
          </div>
        ) : (
          <Empty icon={<Gift size={26} />} title={tr('ماكو جوائز')} text={tr('سوّي جائزة تحبها — لعبة، نومة، أكلة.')} />
        )}
      </section>

      {editReward && <RewardEditor initial={editReward} onClose={() => setEditReward(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------ طبقات الجوائز (احتفال، وقت اللعب، انتهى) */

function PlayBar() {
  const play = useRewardStore((s) => s.play);
  const reward = useRewardStore((s) => s.rewards.find((r) => r.id === s.play?.rewardId));
  const stop = useRewardStore((s) => s.stopPlay);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!play) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [play]);
  if (!play || !reward) return null;
  const left = Math.max(0, play.endsAt - now);
  const PlayIcon = KIND_ICON[reward.kind];
  const mm = Math.floor(left / 60_000);
  const ss = Math.floor((left % 60_000) / 1000);
  return (
    <div className="ft-glass fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 px-4 py-2.5" role="status">
      <PlayIcon size={17} className="text-accent" />
      <span className="text-[13.5px]">{tr(reward.title)}</span>
      <span className="ft-mono text-[18px] font-medium" dir="ltr">
        {String(Math.floor(mm / 60)).padStart(1, '0')}:{String(mm % 60).padStart(2, '0')}:{String(ss).padStart(2, '0')}
      </span>
      <button type="button" className="ft-btn h-8!" onClick={stop} title={tr('الباقي ينحفظ')}>
        <Square size={13} />
        {tr('وقّف واحفظ الباقي')}
      </button>
    </div>
  );
}

export function RewardOverlays() {
  const celebrate = useRewardStore((s) => s.rewards.find((r) => r.id === s.celebrate));
  const over = useRewardStore((s) => s.rewards.find((r) => r.id === s.playOver));
  const games = useRewardStore((s) => s.games);
  const { dismiss, startPlay, bank } = useRewardStore.getState();
  const go = useAppStore((s) => s.go);

  const r = celebrate ?? over;
  const game = games.find((g) => g.id === r?.gameId);

  return (
    <>
      <PlayBar />
      {r && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={celebrate ? tr('فتحت جائزة') : tr('خلص وقت الجائزة')}>
          <div className="ft-glass flex w-full max-w-md flex-col items-center gap-4 p-6 text-center" style={{ background: 'var(--ft-bg-elevated)', animation: 'ft-fade-in var(--ft-dur) var(--ft-ease)' }}>
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn self-end" aria-label={tr('إغلاق')} onClick={dismiss}>
              <X size={16} />
            </button>
            <Cover reward={r} game={game} className="h-56 w-42 rounded-xl shadow-2xl" />
            {celebrate ? (
              <>
                <span className="text-accent flex items-center gap-1.5 text-[13px] font-medium">
                  <Sparkles size={15} />
                  {tr('كفو! فتحت جائزتك')}
                </span>
                <h2 className="text-[22px] font-semibold">{tr(r.title)}</h2>
                <p className="text-muted text-[13.5px]">{tr('{0} إلك، بدون ذنب. استاهلتها.', duration(playMinutes(r)))}</p>
                <div className="flex w-full gap-2">
                  <button type="button" className="ft-btn flex-1" onClick={() => (bank(r.id), dismiss())}>
                    <Archive size={15} />
                    {tr('خزّنها لوقت لاحق')}
                  </button>
                  <button type="button" className="ft-btn ft-btn-primary flex-1" onClick={() => void startPlay(r.id)}>
                    <Play size={15} />
                    {r.kind === 'game' ? tr('العب هسه') : tr('ابدأ هسه')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-[20px] font-semibold">{tr('خلص وقت «{0}»', tr(r.title))}</h2>
                <p className="text-muted text-[13.5px]">{r.kind === 'game' ? tr('سكّر اللعبة وتعال نبدأ 5 دقائق بس. الجائزة الجاية تنتظرك.') : tr('تعال نبدأ 5 دقائق بس. الجائزة الجاية تنتظرك.')}</p>
                <div className="flex w-full gap-2">
                  <button type="button" className="ft-btn flex-1" onClick={dismiss}>
                    {tr('إغلاق')}
                  </button>
                  <button
                    type="button"
                    className="ft-btn ft-btn-primary flex-1"
                    onClick={() => {
                      dismiss();
                      go('timer');
                      if (useTimerStore.getState().status === 'idle') useTimerStore.getState().startFiveMinutes();
                    }}
                  >
                    {tr('يلا 5 دقائق')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
