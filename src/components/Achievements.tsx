import { useMemo, useState } from 'react';
import { Award, Check } from 'lucide-react';
import { Pills } from '@/components/ui';
import { ACHIEVEMENTS, GROUP_LABEL, METRIC_LABEL, metricsOf, moreMetrics, type Group } from '@/data/achievements';
import { celebrate } from '@/lib/celebrate';
import { tr } from '@/lib/i18n';
import { useAlbumStore } from '@/store/useAlbumStore';
import { useDailyStore, type DayType } from '@/store/useDailyStore';
import { useFaithStore } from '@/store/useFaithStore';
import { activeStreak, useGamificationStore } from '@/store/useGamificationStore';
import { useLifeStore } from '@/store/useLifeStore';
import { useProjectStore } from '@/store/useProjectStore';
import { useRewardStore } from '@/store/useRewardStore';
import { useTaskStore } from '@/store/useTaskStore';
import { useWellbeingStore } from '@/store/useWellbeingStore';
import { useFocusStatsStore } from '@/store/storage';

/** نوع يومك يحدد أي إنجازات تطلع أول */
const DAY_GROUP: Record<DayType, Group> = { work: 'edit', busy: 'edit', freelance: 'freelance', study: 'study', rest: 'life', sleep: 'health', custom: 'life' };
const FOLD = 24;
const GROUP_COLOR: Record<string, string> = { edit: '#ff7a45', freelance: '#f2b33d', study: '#6f7dff', life: '#5fb98a', health: '#2bb3a3', faith: '#c9a44c' };

export function Achievements() {
  const daily = useFocusStatsStore((s) => s.daily);
  const streak = useGamificationStore((s) => activeStreak(s));
  const rewarded = useGamificationStore((s) => s.rewardedTaskIds.length);
  const claimed = useGamificationStore((s) => s.claimedAchievements);
  const grants = useGamificationStore((s) => s.grants);
  const totalEarned = useGamificationStore((s) => s.totalEarned);
  const claim = useGamificationStore((s) => s.claimAchievement);
  const projects = useProjectStore((s) => s.projects);
  const tasks = useTaskStore((s) => s.tasks);
  const shots = useAlbumStore((s) => s.shots.length);
  const claimedRewards = useRewardStore((s) => s.claimedCount);
  const life = useLifeStore();
  const sleep = useWellbeingStore((s) => s.sleepLog);
  const faith = useFaithStore();
  const day = useDailyStore((s) => s.type);
  const [group, setGroup] = useState<Group | 'all'>(day ? DAY_GROUP[day] : 'all');
  const [open, setOpen] = useState(false);

  const m = useMemo(
    () => ({ ...metricsOf(daily, streak, rewarded), ...moreMetrics({ projects, tasks, shots, totalEarned, claimedRewards, life, sleep, faith, grants }) }),
    [daily, streak, rewarded, projects, tasks, shots, totalEarned, claimedRewards, life, sleep, faith, grants],
  );
  const mine = ACHIEVEMENTS.filter((a) => faith.enabled || a.group !== 'faith');
  const list = mine
    .filter((a) => group === 'all' || a.group === group)
    .map((a) => {
      const got = claimed.includes(a.id);
      const value = Math.min(a.target, m[a.metric]);
      return { a, got, value, ready: !got && value >= a.target, ratio: value / a.target };
    })
    .sort((x, y) => Number(y.ready) - Number(x.ready) || Number(x.got) - Number(y.got) || y.ratio - x.ratio || x.a.target - y.a.target);
  const shown = open ? list : list.slice(0, FOLD);
  const groups = (Object.keys(GROUP_LABEL) as Group[]).filter((g) => faith.enabled || g !== 'faith');

  return (
    <section aria-label={tr('الإنجازات')} className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="ft-section-title">
          {tr('الإنجازات')} · {mine.filter((a) => claimed.includes(a.id)).length} / {mine.length}
        </span>
        <Pills<Group | 'all'> label={tr('الإنجازات')} value={group} onChange={setGroup} options={[{ id: 'all', label: tr('الكل') }, ...groups.map((g) => ({ id: g, label: tr(GROUP_LABEL[g]) }))]} />
      </div>
      <ul className="ft-stagger grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2.5" key={group}>
        {shown.map(({ a, got, value, ready, ratio }) => {
          const name = a.name ? tr(a.name) : `${tr(METRIC_LABEL[a.metric])}: ${a.target}`;
          return (
            <li key={a.id} className={`ft-glass ft-tilt flex items-center gap-3 p-3 ${ready ? 'ring-accent ring-2' : ''} ${got ? 'opacity-70' : ''}`}>
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${got || ready ? 'ft-medal text-white' : 'bg-well text-faint'}`} style={{ '--c': GROUP_COLOR[a.group] ?? 'var(--ft-accent)' } as React.CSSProperties}>{got ? <Check size={18} /> : <Award size={18} />}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="line-clamp-2 text-[13.5px] leading-tight font-medium first-letter:uppercase" title={name}>{name}</span>
                <span className="text-muted text-[12px]">
                  <span className="ft-mono" dir="ltr">{got ? a.target : value} / {a.target}</span> {a.name ? tr(METRIC_LABEL[a.metric]) : ''}
                </span>
                {!got && !ready && (
                  <span className="bg-hover h-1 overflow-hidden rounded-full">
                    <span className="bg-accent block h-full rounded-full transition-[width] duration-700" style={{ width: `${ratio * 100}%` }} />
                  </span>
                )}
              </span>
              {ready ? (
                <button type="button" className="ft-btn ft-btn-primary ft-pop h-8! shrink-0 text-[12.5px]!" onClick={() => (claim(a.id, a.points, name), celebrate(name, 'star', GROUP_COLOR[a.group], a.points))}>
                  {tr('خذ +{0}', a.points)}
                </button>
              ) : (
                <span className="text-faint ft-mono shrink-0 text-[12px]" dir="ltr">+{a.points}</span>
              )}
            </li>
          );
        })}
      </ul>
      {list.length > FOLD && (
        <button type="button" className="ft-btn ft-btn-ghost self-center" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? tr('أقل') : tr('كل الإنجازات ({0})', list.length)}
        </button>
      )}
    </section>
  );
}
