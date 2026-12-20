/** أسئلة البداية: خمس شاشات قصيرة، كلها تنتخطى وتتغير بعدين من «أنت» والإعدادات. */
import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { AppLogo } from '@/components/brand/AppLogo';
import { Switch } from '@/components/FocusLockMenu';
import { Pills } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { k, lang, tr, type Lang } from '@/lib/i18n';
import { switchLang } from '@/lib/switchLang';
import { PLACES } from '@/lib/prayer';
import { ProfileForm } from '@/pages/MePage';
import { useFaithStore } from '@/store/useFaithStore';
import { HABIT_IDEAS, newLifeId, useLifeStore, type ReminderId } from '@/store/useLifeStore';
import { createReward, newRewardId, useRewardStore } from '@/store/useRewardStore';
import { useSystemStore } from '@/store/useSystemStore';
import { useAppStore } from '@/store/useAppStore';

const REMINDERS: Array<{ id: ReminderId; label: string; hint: string }> = [
  { id: 'water', label: k('المي'), hint: k('إذا تأخرت عن هدفك') },
  { id: 'move', label: k('الحركة'), hint: k('بعد ساعة ونص شغل متصل') },
  { id: 'eyes', label: k('العين'), hint: k('كل 20 دقيقة تركيز، بدون صوت') },
  { id: 'food', label: k('الأكل'), hint: k('إذا ما سجلت شي للظهر') },
  { id: 'sleep', label: k('النوم'), hint: k('قبل وقت نومك بشوية') },
];

const Line = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <div className="border-line flex items-center gap-4 border-b py-3 last:border-b-0">
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-[14.5px]">{title}</span>
      {hint && <span className="text-muted text-[12.5px]">{hint}</span>}
    </span>
    {children}
  </div>
);

export function Onboarding() {
  const life = useLifeStore();
  const faith = useFaithStore();
  const crash = useSystemStore((s) => s.crashReports);
  const setSystem = useSystemStore((s) => s.set);
  const [step, setStep] = useState(0);
  const [games, setGames] = useState<'idle' | 'busy' | number>('idle');

  const finish = () => {
    life.finishOnboarding();
    useAppStore.getState().notify(tr('كلشي جاهز. تكدر تغيّر أي شي من الإعدادات.'), 'ok');
  };
  const scan = async () => {
    setGames('busy');
    const res = await ft?.games.scanSteam();
    setGames(res?.data ? useRewardStore.getState().addGames(res.data) : 0);
  };

  const steps: Array<{ title: string; body: ReactNode }> = [
    {
      title: tr('هلا بيك بفريم تايمر'),
      body: (
        <>
          <p className="text-muted text-[14.5px] leading-relaxed">{tr('شوية أسئلة حتى يصير البرنامج على قياسك. كلشي اختياري، ويبقى على حاسبتك بس.')}</p>
          <Pills<Lang> label={tr('اللغة')} value={lang} onChange={(v) => void switchLang(v)} options={[{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'English' }]} />
        </>
      ),
    },
    { title: tr('منو أنت؟'), body: <ProfileForm /> },
    {
      title: tr('الدين'),
      body: (
        <div>
          <Line title={tr('أنا مسلم وأريد قسم الدين')} hint={tr('صلاة، قرآن، أذكار، وتسبيح. إذا لا، ما يطلعلك منه شي.')}>
            <Switch checked={faith.enabled} onChange={(enabled) => faith.set({ enabled })} label={tr('أنا مسلم وأريد قسم الدين')} />
          </Line>
          {faith.enabled && (
            <>
              <Line title={tr('مواقيت الصلاة والأذان')}>
                <Switch checked={faith.prayersOn} onChange={(prayersOn) => faith.set({ prayersOn })} label={tr('مواقيت الصلاة والأذان')} />
              </Line>
              {faith.prayersOn && (
                <Line title={tr('مدينتك')} hint={tr('تكدر تكتب إحداثيات أي مكان بعدين')}>
                  <select className="ft-input w-52!" value={faith.place?.name ?? ''} aria-label={tr('مدينتك')} onChange={(e) => faith.set({ place: PLACES.find((p) => p.name === e.target.value) ?? null })}>
                    <option value="">—</option>
                    {PLACES.map((p) => (
                      <option key={p.name} value={p.name}>
                        {tr(p.name)}
                      </option>
                    ))}
                  </select>
                </Line>
              )}
              <Line title={tr('تذكير أذكار الصباح والمساء')}>
                <Switch checked={faith.remindAdhkar} onChange={(remindAdhkar) => faith.set({ remindAdhkar })} label={tr('تذكير أذكار الصباح والمساء')} />
              </Line>
            </>
          )}
        </div>
      ),
    },
    {
      title: tr('على شنو نذكّرك؟'),
      body: (
        <div>
          <p className="text-muted pb-2 text-[13.5px]">{tr('ما نلح: تذكير واحد كل 20 دقيقة بالأكثر، وماكو شي يقاطع جلسة التركيز غير اللي تختاره.')}</p>
          {REMINDERS.map((r) => (
            <Line key={r.id} title={tr(r.label)} hint={tr(r.hint)}>
              <Switch checked={life.reminders[r.id]} onChange={(v) => life.setReminder(r.id, v)} label={tr(r.label)} />
            </Line>
          ))}
        </div>
      ),
    },
    {
      title: tr('عاداتك وجوائزك'),
      body: (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {HABIT_IDEAS.filter((i) => !i.need || (i.need === 'muslim' ? faith.enabled : life.roles.includes(i.need))).map((i) => {
              const has = life.habits.find((h) => h.title === i.title);
              return (
                <button key={i.title} type="button" aria-pressed={!!has} className={`ft-btn ${has ? 'border-accent! bg-accent-soft!' : ''}`} onClick={() => (has ? life.removeHabit(has.id) : life.saveHabit({ id: newLifeId(), title: i.title, points: i.points, days: [] }))}>
                  {has && <Check size={14} className="text-accent" />}
                  {tr(i.title)}
                </button>
              );
            })}
          </div>
          <Line title={tr('ألعاب Steam')} hint={tr('تنضاف كجوائز تلعبها بعد الشغل')}>
            <button type="button" className="ft-btn" disabled={!ft || games === 'busy'} onClick={() => void scan()}>
              {games === 'idle' ? tr('جيب ألعابي') : games === 'busy' ? tr('دا أدوّر…') : tr('انضافت {0}', games)}
            </button>
          </Line>
          <Line title={tr('ما أريد ألعاب')} hint={tr('نضيفلك جوائز ثانية: فلم، طلعة، أكلة تحبها')}>
            <button
              type="button"
              className="ft-btn"
              onClick={() => {
                const { rewards, saveReward } = useRewardStore.getState();
                const list = [
                  { title: k('فلم'), kind: 'watch' as const, minutes: 120, count: 6 },
                  { title: k('أكلة تحبها'), kind: 'food' as const, minutes: 60, count: 5 },
                  { title: k('طلعة'), kind: 'outing' as const, minutes: 120, count: 8 },
                ].filter((x) => !rewards.some((r) => r.title === x.title));
                list.forEach((x) => saveReward(createReward({ id: newRewardId(), title: x.title, kind: x.kind, minutes: x.minutes, goal: { type: 'sessions', count: x.count } })));
                useAppStore.getState().notify(tr('انضافت {0}', list.length), 'ok');
              }}
            >
              {tr('ضيفها')}
            </button>
          </Line>
        </div>
      ),
    },
    {
      title: tr('خصوصيتك'),
      body: (
        <div>
          <p className="text-muted pb-2 text-[14px] leading-relaxed">{tr('ماكو حساب ولا تتبع ولا إعلانات. بياناتك ملف واحد على حاسبتك، والمساعد يشتغل بدون إنترنت.')}</p>
          <Line title={tr('إرسال أعطال البرنامج')} hint={tr('نوع العطل ومكانه بالكود ورقم النسخة بس. بدون أسماء ولا ملفات ولا كلامك.')}>
            <Switch checked={crash} onChange={(crashReports) => setSystem({ crashReports })} label={tr('إرسال أعطال البرنامج')} />
          </Line>
        </div>
      ),
    },
  ];
  const cur = steps[step];
  const lastStep = step === steps.length - 1;

  return (
    <div className="bg-app fixed inset-0 z-[60] grid place-items-center overflow-y-auto p-6" style={{ top: 'var(--ft-titlebar-h)' }} role="dialog" aria-modal="true" aria-label={tr('البداية')}>
      <div className="flex w-full max-w-2xl flex-col gap-6" key={step}>
        <div className="ft-page flex flex-col gap-5">
          {step === 0 && <AppLogo size={56} />}
          <h1 className="text-[28px] leading-tight font-semibold">{cur.title}</h1>
          {cur.body}
        </div>
        <div className="flex items-center gap-2">
          <span className="flex flex-1 gap-1.5" role="img" aria-label={tr('خطوة {0} من {1}', step + 1, steps.length)}>
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? 'bg-accent w-7' : 'bg-line-strong w-1.5'}`} />
            ))}
          </span>
          <button type="button" className="ft-btn ft-btn-ghost" onClick={finish}>
            {tr('تخطي')}
          </button>
          {step > 0 && (
            <button type="button" className="ft-btn" onClick={() => setStep(step - 1)}>
              {tr('رجوع')}
            </button>
          )}
          <button type="button" className="ft-btn ft-btn-primary px-6!" onClick={() => (lastStep ? finish() : setStep(step + 1))}>
            {lastStep ? tr('يلا نبدي') : tr('التالي')}
          </button>
        </div>
      </div>
    </div>
  );
}
