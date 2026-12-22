/** الإنجازات في صفحتها: مستوى ونقاط، ثم كل المجموعات. */
import { Flame, Gift, Sparkles } from 'lucide-react';
import { Achievements } from '@/components/Achievements';
import { CountUp } from '@/components/CountUp';
import { PageHeader } from '@/components/ui';
import { nDays, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { activeStreak, useGamificationStore } from '@/store/useGamificationStore';

export function AchievementsPage() {
  const go = useAppStore((s) => s.go);
  const total = useGamificationStore((s) => s.totalEarned);
  const got = useGamificationStore((s) => s.claimedAchievements.length);
  const streak = useGamificationStore((s) => activeStreak(s));
  const facts = [
    { Icon: Sparkles, label: tr('كل نقاطك'), value: <CountUp value={total} /> },
    { Icon: Flame, label: tr('أيام متتالية'), value: nDays(streak) },
    { Icon: Gift, label: tr('إنجازات أخذتها'), value: <CountUp value={got} /> },
  ];
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 *:shrink-0">
      <PageHeader title={tr('الإنجازات')} subtitle={tr('كل ما أنجزته منذ البداية، وأقرب ما ينتظرك')}>
        <button type="button" className="ft-btn" onClick={() => go('rewards')}><Gift size={15} className="text-accent" />{tr('الجوائز')}</button>
      </PageHeader>
      <div className="grid grid-cols-3 gap-3">
        {facts.map((f) => (
          <div key={f.label} className="ft-glass ft-lift flex items-center gap-3.5 p-4">
            <span className="bg-accent-soft text-accent grid h-11 w-11 place-items-center rounded-xl"><f.Icon size={21} /></span>
            <span className="flex flex-col"><span className="text-[22px] leading-tight font-semibold">{f.value}</span><span className="text-muted text-[12.5px]">{f.label}</span></span>
          </div>
        ))}
      </div>
      <Achievements />
    </div>
  );
}
