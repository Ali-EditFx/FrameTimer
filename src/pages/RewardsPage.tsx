/**
 * الجوائز: كل جائزة مقفولة لين توصل هدفها (عدد جلسات أو تخليص مشروع).
 * مكتبة الألعاب للأغلفة ومكان التشغيل فقط — ماكو زر لعب مباشر بالمكتبة.
 */
import { useEffect, useState } from 'react';
import { Car, Check, Clapperboard, Download, FolderOpen, Gamepad2, Gift, ImagePlus, Lock, Moon, Pencil, Play, Plus, RotateCcw, Sparkles, Square, Store, Trash2, Trophy, UtensilsCrossed, X } from 'lucide-react';
import { Achievements } from '@/components/Achievements';
import { useDailyStore, type DayType } from '@/store/useDailyStore';
import { Card, Empty, imageUrl, Modal, PageHeader, Pills, Stepper } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { duration, nSessions, tr } from '@/lib/i18n';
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
  rest: [[tr('قيلولة'), 20], [tr('تمدد بدون تلفون'), 30], [tr('حمام دافي طويل'), 40], [tr('نومة بلا منبه'), 480]],
  food: [[tr('أكلتك المفضلة'), 60], [tr('حلويات من برة'), 30], [tr('قهوة بمكان حلو'), 45], [tr('جاي وكعك'), 20]],
  watch: [[tr('حلقة مسلسل'), 50], [tr('فلم'), 120], [tr('يوتيوب بدون ذنب'), 40], [tr('مباراة'), 110]],
  outing: [[tr('طلعة ويا صديق'), 180], [tr('تمشية'), 40], [tr('فرّة بالسيارة'), 60], [tr('زيارة الأهل'), 120]],
  custom: [[tr('شي تشتريه لنفسك'), 60], [tr('رسم أو رياضة'), 60], [tr('يوم بدون شغل'), 600]],
};

/** جوائز تناسب نوع اليوم: النوع، الاسم، الدقائق، الجلسات */
const FOR_DAY: Record<DayType, Array<[RewardKind, string, number, number]>> = {
  work: [['watch', tr('حلقة مسلسل'), 50, 4], ['food', tr('قهوة بمكان حلو'), 45, 3], ['outing', tr('تمشية'), 40, 2]],
  busy: [['rest', tr('تمدد بدون تلفون'), 30, 3], ['food', tr('أكلتك المفضلة'), 60, 5], ['rest', tr('حمام دافي طويل'), 40, 4]],
  freelance: [['custom', tr('شي تشتريه لنفسك'), 60, 10], ['outing', tr('طلعة ويا صديق'), 180, 8], ['watch', tr('فلم'), 120, 6]],
  study: [['outing', tr('تمشية'), 40, 2], ['watch', tr('يوتيوب بدون ذنب'), 40, 3], ['custom', tr('رسم أو رياضة'), 60, 4]],
  rest: [['watch', tr('فلم'), 120, 1], ['outing', tr('زيارة الأهل'), 120, 1], ['food', tr('حلويات من برة'), 30, 1]],
  sleep: [['rest', tr('نومة بلا منبه'), 480, 2], ['rest', tr('حمام دافي طويل'), 40, 1], ['rest', tr('قيلولة'), 20, 1]],
  custom: [['food', tr('جاي وكعك'), 20, 1], ['outing', tr('فرّة بالسيارة'), 60, 4], ['watch', tr('مباراة'), 110, 4]],
};

function Cover({ reward, game, className = '' }: { reward: Reward; game?: Game; className?: string }) {
  const Icon = KIND_ICON[reward.kind];
  return game?.cover ? (
    <img src={imageUrl(game.cover)} alt="" className={`object-cover ${className}`} draggable={false} />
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
  const { startPlay, saveReward } = useRewardStore.getState();
  const project = useProjectStore((s) => (reward.goal.type === 'project' ? s.projects.find((p) => p.id === (reward.goal as { projectId: string }).projectId) : undefined));
  const { ratio, left } = rewardProgress(reward, tasks);
  const ready = !!reward.unlockedAt && !reward.claimedAt;
  const claimed = !!reward.claimedAt;
  const playing = play?.rewardId === reward.id;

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
        {claimed ? (
          <button type="button" className="ft-btn" onClick={renew}>
            <RotateCcw size={14} />
            {tr('جدّدها')}
          </button>
        ) : ready ? (
          <button type="button" className="ft-btn ft-btn-primary" onClick={() => void startPlay(reward.id)} disabled={!!play}>
            <Play size={15} />
            {reward.kind === 'game' ? tr('العب هسه') : tr('ابدأ')}
          </button>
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

/* ------------------------------------------------------------ مكتبة الألعاب */

function GameEditor({ initial, onClose }: { initial: Game; onClose(): void }) {
  const { saveGame, removeGame } = useRewardStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [g, setG] = useState(initial);
  const isNew = !useRewardStore.getState().games.some((x) => x.id === initial.id);

  return (
    <Modal label={isNew ? tr('لعبة جديدة') : g.name} onClose={onClose}>
      <div className="flex gap-4">
        <div className="flex w-32 shrink-0 flex-col gap-2">
          {g.cover ? <img src={imageUrl(g.cover)} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" /> : <span className="bg-well aspect-[3/4] w-full rounded-lg" />}
          <button
            type="button"
            className="ft-btn h-8! text-[12px]!"
            disabled={!ft}
            onClick={async () => {
              const p = await ft?.games.pickCover(g.id);
              if (p) setG({ ...g, cover: p });
            }}
          >
            <ImagePlus size={14} />
            {tr('غلاف')}
          </button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <input className="ft-input" value={g.name} placeholder={tr('اسم اللعبة')} onChange={(e) => setG({ ...g, name: e.target.value })} aria-label={tr('اسم اللعبة')} />
          <label className="flex flex-col gap-1.5 text-[12.5px]">
            <span className="text-muted">{tr('مكان التشغيل (ملف exe أو رابط steam://)')}</span>
            <div className="flex gap-2">
              <input className="ft-input ft-mono flex-1 text-[12px]!" dir="ltr" value={g.launch} onChange={(e) => setG({ ...g, launch: e.target.value })} aria-label={tr('مكان التشغيل')} />
              <button
                type="button"
                className="ft-btn"
                disabled={!ft}
                onClick={async () => {
                  const p = await ft?.games.pickExe();
                  if (p) setG({ ...g, launch: p, steamAppId: undefined });
                }}
              >
                {tr('اختر')}
              </button>
            </div>
          </label>
          <p className="text-faint text-[12px] leading-relaxed">{tr('اللعبة ما تشتغل من هنا. تشتغل بس من جائزة مفتوحة.')}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
        {!isNew && (
          <button
            type="button"
            className="ft-btn ft-btn-ghost hover:text-danger"
            onClick={() => {
              removeGame(initial.id);
              notify(tr('انحذفت «{0}»', initial.name), 'info', () => saveGame(initial));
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
          disabled={!g.name.trim() || !g.launch.trim()}
          onClick={() => {
            saveGame({ ...g, name: g.name.trim(), launch: g.launch.trim() });
            onClose();
          }}
        >
          <Check size={15} />
          {tr('حفظ')}
        </button>
      </div>
    </Modal>
  );
}

function SteamImport({ source, onClose }: { source: 'steam' | 'folder'; onClose(): void }) {
  const have = useRewardStore((s) => s.games);
  const addGames = useRewardStore((s) => s.addGames);
  const notify = useAppStore((s) => s.notify);
  const [found, setFound] = useState<Game[] | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!ft) return setError(tr('هذا يشتغل بس داخل البرنامج على الويندوز.'));
    const run = source === 'steam' ? ft.games.scanSteam() : ft.games.scanFolder();
    void run.then((res) => {
      if (!res) return onClose();
      if (!res.ok) return setError(res.error ?? tr('لم أجد Steam'));
      const fresh = (res.data ?? []).filter((g) => !have.some((h) => h.id === g.id));
      setFound(fresh);
      setPicked(new Set(fresh.map((g) => g.id)));
    });
  }, [have, source]);

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Modal label={source === 'steam' ? tr('ألعاب ستيم') : tr('ألعاب من مجلد')} onClose={onClose} width="max-w-3xl">
      {error ? (
        <p className="text-muted text-[13px]">{error}</p>
      ) : !found ? (
        <p className="text-muted text-[13px]">{source === 'steam' ? tr('نبحث في مكتبات Steam على كل الأقراص…') : tr('نقرأ المجلد…')}</p>
      ) : !found.length ? (
        <p className="text-muted text-[13px]">{tr('كل ألعابك مضافة.')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="grid max-h-[55vh] grid-cols-5 gap-2.5 overflow-y-auto p-0.5">
            {found.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => toggle(g.id)} aria-pressed={picked.has(g.id)} className={`relative flex w-full flex-col gap-1 rounded-lg p-1 text-start ${picked.has(g.id) ? 'ring-accent ring-2' : 'opacity-60'}`}>
                  {g.cover ? <img src={imageUrl(g.cover)} alt="" className="aspect-[3/4] w-full rounded-md object-cover" loading="lazy" /> : <span className="bg-well grid aspect-[3/4] w-full place-items-center rounded-md"><Gamepad2 size={22} className="text-faint" /></span>}
                  <span className="line-clamp-2 text-[11.5px]">{g.name}</span>
                  {picked.has(g.id) && (
                    <span className="bg-accent text-accent-fg absolute top-2 end-2 grid h-5 w-5 place-items-center rounded-full">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 border-t border-line pt-3">
            <span className="text-muted text-[12.5px]">{tr('اخترت {0} من {1}', picked.size, found.length)}</span>
            <button type="button" className="ft-btn ft-btn-ghost ms-auto" onClick={onClose}>
              {tr('إلغاء')}
            </button>
            <button
              type="button"
              className="ft-btn ft-btn-primary"
              disabled={!picked.size}
              onClick={() => {
                const n = addGames(found.filter((g) => picked.has(g.id)));
                notify(tr('انضافت {0} لعبة', n), 'ok');
                onClose();
              }}
            >
              <Download size={15} />
              {tr('أضف')}
            </button>
          </div>
        </div>
      )}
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
  const [editGame, setEditGame] = useState<Game | null>(null);
  const [steam, setSteam] = useState<'steam' | 'folder' | false>(false);

  const hero = rewards.filter((r) => !r.claimedAt).sort((a, b) => rewardProgress(b, tasks).ratio - rewardProgress(a, tasks).ratio)[0];
  const heroGame = games.find((g) => g.id === hero?.gameId);
  const heroLeft = hero ? rewardProgress(hero, tasks) : null;

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('الجوائز')} subtitle={tr('اشتغل، افتح الجائزة، والعب بدون ذنب')}>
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

      <Achievements />

      <section aria-label={tr('مكتبة الألعاب')} className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <span className="ft-section-title flex-1">{tr('مكتبة الألعاب')}</span>
          <button type="button" className="ft-btn h-8! text-[12.5px]!" onClick={() => setSteam('steam')}>
            <Download size={14} />
            {tr('من ستيم')}
          </button>
          <button type="button" className="ft-btn h-8! text-[12.5px]!" onClick={() => setSteam('folder')} title={tr('لألعاب خارج ستيم: اختر المجلد الذي فيه ألعابك')}>
            <FolderOpen size={14} />
            {tr('من مجلد')}
          </button>
          <button type="button" className="ft-btn h-8! text-[12.5px]!" onClick={() => setEditGame({ id: `game_${Date.now().toString(36)}`, name: '', launch: '' })}>
            <Plus size={14} />
            {tr('لعبة')}
          </button>
        </div>
        <Card>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5">
            {!games.length && <li className="text-muted col-span-full py-3 text-center text-[13px]">{tr('ماكو ألعاب. جيبها من ستيم أو ضيف لعبة بيدك. وإذا ما تلعب، الجوائز الثانية تكفي.')}</li>}
            {games.map((g) => (
              <li key={g.id}>
                <button type="button" className="group flex w-full flex-col gap-1 text-start" onClick={() => setEditGame(g)} title={tr('تعديل الغلاف ومكان التشغيل')}>
                  {g.cover ? (
                    <img src={imageUrl(g.cover)} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-md object-cover transition-transform group-hover:scale-[1.03]" />
                  ) : (
                    <span className="bg-well grid aspect-[3/4] w-full place-items-center rounded-md">
                      <Gamepad2 size={20} className="text-faint" />
                    </span>
                  )}
                  <span className="text-muted line-clamp-1 text-[11.5px]">{g.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {editReward && <RewardEditor initial={editReward} onClose={() => setEditReward(null)} />}
      {editGame && <GameEditor initial={editGame} onClose={() => setEditGame(null)} />}
      {steam && <SteamImport source={steam} onClose={() => setSteam(false)} />}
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
  const { dismiss, startPlay } = useRewardStore.getState();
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
                  <button type="button" className="ft-btn flex-1" onClick={dismiss}>
                    {tr('بعدين')}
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
