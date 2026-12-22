/** أسئلة البداية: شاشات قصيرة، كلها تنتخطى وتتغير بعدين من «أنت» والإعدادات. */
import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { AppLogo } from '@/components/brand/AppLogo';
import { Switch } from '@/components/FocusLockMenu';
import { Pills } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { k, lang, tr, type Lang } from '@/lib/i18n';
import { switchLang } from '@/lib/switchLang';
import { CitySearch } from '@/components/CitySearch';
import { ProfileForm } from '@/pages/MePage';
import { RolePicker } from '@/components/Spaces';
import { openSpace } from '@/lib/spaces';
import { useSpaceStore } from '@/store/useSpaceStore';
import { useFaithStore } from '@/store/useFaithStore';
import { HABIT_IDEAS, newLifeId, useLifeStore, type ReminderId } from '@/store/useLifeStore';
import { createReward, newRewardId, useRewardStore } from '@/store/useRewardStore';
import { useSystemStore } from '@/store/useSystemStore';
import { useAppStore } from '@/store/useAppStore';
import { useFocusLockStore } from '@/store/useFocusLockStore';
import type { OpenApp } from '@/types/app';

const REMINDERS: Array<{ id: ReminderId; label: string; hint: string }> = [
  { id: 'water', label: k('الماء'), hint: k('إذا تأخرت عن هدفك اليومي') },
  { id: 'move', label: k('الحركة'), hint: k('بعد ساعة ونصف من العمل المتواصل') },
  { id: 'eyes', label: k('العين'), hint: k('كل 20 دقيقة تركيز، بلا صوت') },
  { id: 'food', label: k('الطعام'), hint: k('إذا لم تسجّل شيئاً حتى الظهر') },
  { id: 'sleep', label: k('النوم'), hint: k('قبل موعد نومك بقليل') },
];

/** برامج العمل: تُضاف لقائمة «مسموح دائماً» في القفل الصارم */
const WORK_APPS: Array<{ label: string; exe: string[] }> = [
  { label: 'Premiere Pro', exe: ['Adobe Premiere Pro.exe'] },
  { label: 'After Effects', exe: ['AfterFX.exe'] },
  { label: 'DaVinci Resolve', exe: ['Resolve.exe'] },
  { label: 'CapCut', exe: ['CapCut.exe'] },
  { label: 'Photoshop', exe: ['Photoshop.exe'] },
  { label: 'Blender', exe: ['blender.exe'] },
  { label: 'Vegas Pro', exe: ['vegas220.exe', 'vegas210.exe'] },
  { label: k('موقع على الإنترنت (Canva، CapCut Web…)'), exe: ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe'] },
];

function WorkAppsStep() {
  const allowed = useFocusLockStore((s) => s.allowedApps);
  const [open, setOpen] = useState<OpenApp[] | null>(null);
  const has = (exe: string) => allowed.some((a) => a.toLowerCase() === exe.toLowerCase());
  const toggle = (exes: string[]) => {
    const st = useFocusLockStore.getState();
    if (exes.every(has)) st.allowedApps.filter((a) => exes.some((e) => e.toLowerCase() === a.toLowerCase())).forEach((a) => st.removeFromList('allowedApps', a));
    else exes.forEach((e) => !has(e) && st.addToList('allowedApps', e));
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted text-[15px] leading-relaxed">{tr('القفل الصارم يغلق كل ما يشتّتك أثناء التركيز، ويترك برامج عملك مفتوحة. اختر ما تستخدمه (أكثر من واحد مسموح).')}</p>
      <div className="flex flex-wrap gap-2">
        {WORK_APPS.map((a) => {
          const on = a.exe.every(has);
          return (
            <button key={a.label} type="button" aria-pressed={on} className={`ft-btn ${on ? 'border-accent! bg-accent-soft!' : ''}`} onClick={() => toggle(a.exe)}>
              {on && <Check size={14} className="text-accent" />}
              {tr(a.label)}
            </button>
          );
        })}
      </div>
      {ft && (
        <Line title={tr('برنامج آخر؟')} hint={tr('افتحه الآن، ثم اختره من البرامج المفتوحة')}>
          <button type="button" className="ft-btn" onClick={async () => setOpen(open ? null : ((await ft?.focusGuard.listApps()) ?? []))}>
            {open ? tr('إخفاء') : tr('اختر من البرامج المفتوحة')}
          </button>
        </Line>
      )}
      {open && (
        <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
          {open.filter((a) => !has(a.exe)).map((a) => (
            <button key={a.exe} type="button" className="ft-btn" onClick={() => toggle([a.exe])} dir="ltr">
              {a.exe}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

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
  const spaces = useSpaceStore((s) => s.spaces);
  const faith = useFaithStore();
  const crash = useSystemStore((s) => s.crashReports);
  const setSystem = useSystemStore((s) => s.set);
  const [step, setStep] = useState(0);
  const [games, setGames] = useState<'idle' | 'busy' | number>('idle');

  const finish = () => {
    // دور واحد ⇒ يفتح عليه مباشرة، وأكثر ⇒ «الكل»
    openSpace(spaces.length === 1 ? spaces[0].id : 'all');
    life.finishOnboarding();
    useAppStore.getState().notify(tr('كل شيء جاهز. يمكنك تغيير أي شيء لاحقاً من الإعدادات.'), 'ok');
  };
  const scan = async (from: 'steam' | 'folder') => {
    setGames('busy');
    const res = from === 'steam' ? await ft?.games.scanSteam() : await ft?.games.scanFolder();
    if (res === null) return setGames('idle');
    setGames(res?.data ? useRewardStore.getState().addGames(res.data) : 0);
  };

  const steps: Array<{ title: string; body: ReactNode }> = [
    {
      title: tr('أهلاً بك في فريم تايمر'),
      body: (
        <>
          <p className="text-muted text-[14.5px] leading-relaxed">{tr('بضعة أسئلة ليصبح البرنامج على مقاسك. كل شيء اختياري، ويبقى على جهازك فقط.')}</p>
          <Pills<Lang> label={tr('اللغة')} value={lang} onChange={(v) => void switchLang(v)} options={[{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'English' }]} />
        </>
      ),
    },
    {
      title: tr('من أنت؟'),
      body: (
        <>
          <p className="text-muted text-[14.5px] leading-relaxed">{tr('اختر كل ما ينطبق عليك. لكل دور مساحة بمهامه وصفحاته، وتنتقل بينها بضغطة أو تجمعها في «الكل».')}</p>
          <RolePicker />
        </>
      ),
    },
    { title: tr('عرّفنا بنفسك'), body: <ProfileForm /> },
    ...(spaces.some((s) => ['editor', 'designer', 'freelance', 'dev', 'engineer', 'custom'].includes(s.role)) ? [{ title: tr('بأي برنامج تعمل؟'), body: <WorkAppsStep /> }] : []),
    {
      title: tr('القسم الديني (للمسلمين)'),
      body: (
        <div>
          <Line title={tr('أنا مسلم وأريد القسم الديني')} hint={tr('هذا القسم خاص بالمسلمين: مواقيت الصلاة والقرآن والأذكار والتسبيح. إن لم تفعّله فلن يظهر لك شيء منه.')}>
            <Switch checked={faith.enabled} onChange={(enabled) => faith.set({ enabled })} label={tr('أنا مسلم وأريد القسم الديني')} />
          </Line>
          {faith.enabled && (
            <>
              <Line title={tr('مواقيت الصلاة والأذان')}>
                <Switch checked={faith.prayersOn} onChange={(prayersOn) => faith.set({ prayersOn })} label={tr('مواقيت الصلاة والأذان')} />
              </Line>
              {faith.prayersOn && (
                <div className="border-line flex flex-col gap-2 border-b py-3">
                  <span className="text-[14.5px]">{tr('مدينتك')}</span>
                  <CitySearch value={faith.place} onPick={(place) => faith.set({ place })} />
                </div>
              )}
              <Line title={tr('تذكير أذكار الصباح والمساء')} hint={tr('مرة واحدة صباحاً ومرة واحدة مساءً فقط')}>
                <Switch checked={faith.remindAdhkar} onChange={(remindAdhkar) => faith.set({ remindAdhkar })} label={tr('تذكير أذكار الصباح والمساء')} />
              </Line>
            </>
          )}
        </div>
      ),
    },
    {
      title: tr('بماذا نذكّرك؟'),
      body: (
        <div>
          <p className="text-muted pb-2 text-[13.5px]">{tr('لن نُلحّ عليك: تذكير واحد كل 20 دقيقة على الأكثر، ولا شيء يقاطع جلسة التركيز إلا ما تختاره. يمكنك إيقاف أي تذكير لاحقاً بضغطة من صفحة «أنت».')}</p>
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
          <p className="text-muted text-[15px] leading-relaxed">{tr('اختر عادات يومية تريد الالتزام بها. كل عادة تنجزها تمنحك نقاطاً، والنقاط تفتح لك الجوائز. يمكنك تعديلها أو إضافة عاداتك الخاصة لاحقاً من صفحة «أنت».')}</p>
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
          <Line title={tr('ألعابك كجوائز')} hint={tr('هل تلعب من Steam؟ نبحث في كل أقراصك. ألعابك خارج Steam؟ اختر المجلد الذي فيه ألعابك ونقرأ ما بداخله.')}>
            <span className="flex flex-wrap gap-2">
              <button type="button" className="ft-btn" disabled={!ft || games === 'busy'} onClick={() => void scan('steam')}>
                {tr('من Steam')}
              </button>
              <button type="button" className="ft-btn" disabled={!ft || games === 'busy'} onClick={() => void scan('folder')}>
                {tr('من مجلد ألعابي')}
              </button>
            </span>
          </Line>
          {games !== 'idle' && <p className="text-muted -mt-2 text-[13px]">{games === 'busy' ? tr('جارٍ البحث…') : games === 0 ? tr('لم نجد ألعاباً جديدة') : tr('أُضيفت {0} لعبة', games)}</p>}
          <Line title={tr('جوائز بدون ألعاب')} hint={tr('نضيف لك ثلاث جوائز جاهزة: فيلم، نزهة، وجبة تحبها')}>
            <button
              type="button"
              className="ft-btn"
              onClick={() => {
                const { rewards, saveReward } = useRewardStore.getState();
                const list = [
                  { title: k('فيلم'), kind: 'watch' as const, minutes: 120, count: 6 },
                  { title: k('أكلة تحبها'), kind: 'food' as const, minutes: 60, count: 5 },
                  { title: k('نزهة'), kind: 'outing' as const, minutes: 120, count: 8 },
                ].filter((x) => !rewards.some((r) => r.title === x.title));
                list.forEach((x) => saveReward(createReward({ id: newRewardId(), title: x.title, kind: x.kind, minutes: x.minutes, goal: { type: 'sessions', count: x.count } })));
                useAppStore.getState().notify(list.length ? tr('أُضيفت {0} جوائز', list.length) : tr('هذه الجوائز موجودة مسبقاً'), 'ok');
              }}
            >
              {tr('أضفها')}
            </button>
          </Line>
        </div>
      ),
    },
    {
      title: tr('خصوصيتك'),
      body: (
        <div>
          <p className="text-muted pb-2 text-[14px] leading-relaxed">{tr('لا حسابات ولا تتبّع ولا إعلانات. بياناتك ملف واحد على جهازك، والمساعد يعمل دون إنترنت.')}</p>
          <Line title={tr('إرسال أعطال البرنامج')} hint={tr('نوع العطل ومكانه في الكود ورقم الإصدار فقط، دون أسماء أو ملفات أو أي شيء تكتبه.')}>
            <Switch checked={crash} onChange={(crashReports) => setSystem({ crashReports })} label={tr('إرسال أعطال البرنامج')} />
          </Line>
          <Line title={tr('لوحة المتصدرين')} hint={tr('اختيارية تماماً. إن انضممت لا نأخذ منك إلا اسمك ودولتك ونقاطك، وصورتك إن أردت (يمكنك إخفاؤها). تنضم أو تخرج متى شئت من صفحة «المتصدرون».')}>
            <span className="text-faint text-[12.5px]">{tr('لاحقاً')}</span>
          </Line>
        </div>
      ),
    },
  ];
  const cur = steps[step];
  const lastStep = step === steps.length - 1;

  return (
    <div className="bg-app fixed inset-0 z-[60] grid place-items-center overflow-y-auto p-6" style={{ top: 'var(--ft-titlebar-h)' }} role="dialog" aria-modal="true" aria-label={tr('البداية')}>
      <div className="flex w-full max-w-3xl flex-col gap-8" key={step} style={{ zoom: 1.18 }}>
        <div className="ft-page flex flex-col gap-5">
          {step === 0 && <AppLogo size={56} />}
          <h1 className="text-[32px] leading-tight font-semibold">{cur.title}</h1>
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
            {lastStep ? tr('لنبدأ') : tr('التالي')}
          </button>
        </div>
      </div>
    </div>
  );
}
