/**
 * التهدئة: أدوات قصيرة مبنية على أبحاث + محادثة بوضع التهدئة.
 *  - حساب واقعي من أرقامك (طمأنة صادقة)
 *  - تنفس زفير طويل (Balban 2023)
 *  - «احجي كلشي» كتابة القلق (Ramirez & Beilock 2011)
 *  - مكتبة الهدوء، والأشخاص
 *  - سامح نفسك على التأجيل (Wohl 2010)
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { ExternalLink, HeartHandshake, Play, RefreshCw, Wind } from 'lucide-react';
import { CalmJournal } from '@/components/CalmJournal';
import { CalmLibrary } from '@/components/CalmLibrary';
import { CalmPeople } from '@/components/CalmPeople';
import { ChatPanel } from '@/components/ChatPanel';
import { statusText, timeLeft, useDeadline } from '@/components/Deadline';
import { Card, PageHeader, Pills } from '@/components/ui';
import { useForecast } from '@/hooks/useForecast';
import { duration, k, nSessions, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useTimerStore } from '@/store/useTimerStore';

/** أخضر هادي لهالصفحة بس */
const CALM_STYLE = { '--ft-accent': '#6fae8f', '--ft-accent-soft': 'color-mix(in srgb, #6fae8f 16%, transparent)', '--ft-accent-fg': '#0f1a14' } as CSSProperties;

const KIND_WORDS = [
  k('التأجيل صار، وهذا ما يعني إنك فاشل. يعني بس كان صعب عليك تبدأ.'),
  k('سامح نفسك على أمس. اللي يسامح نفسه على التأجيل يأجل أقل بالمرة الجاية.'),
  k('ما مطلوب تخلص كلشي هسه. مطلوب خطوة وحدة صغيرة.'),
  k('الديدلاين مهم، بس إنت أهم منه. شغل هادي أحسن من شغل خايف.'),
  k('حتى المحترفين يضوجون قبل التسليم. الضيق علامة إنك مهتم.'),
  k('مو لازم يكون مثالي. لازم يكون مخلص.'),
];

function RealityCheck() {
  const f = useForecast();
  const d = useDeadline();
  const needed = f.open.length ? f.workMs / 60_000 : 0;
  return (
    <Card>
      <span className="ft-section-title">{tr('خلي نشوف الأرقام بهدوء')}</span>
      {f.open.length ? (
        <p className="text-[14px] leading-relaxed">
          {tr('باقي عليك {0} — تقريباً {1} شغل مع الراحات.', nSessions(f.sessions), duration(needed))}{' '}
          {d ? (
            <>
              {tr('والديدلاين بعد {0}.', timeLeft(d.hoursLeft))} <span className="text-muted">{statusText(d)}</span>
            </>
          ) : (
            <span className="text-muted">{tr('ماكو ديدلاين محدد، فخذ راحتك.')}</span>
          )}
        </p>
      ) : (
        <p className="text-[14px]">{tr('ماكو مهام مفتوحة بالمشروع الحالي. ماكو شي يلاحقك هسه.')}</p>
      )}
    </Card>
  );
}

const PHASES = [
  { label: k('شهيق'), sec: 2, scale: 0.8 },
  { label: k('شهيق صغير ثاني'), sec: 1, scale: 1 },
  { label: k('زفير طويل وبطيء'), sec: 6, scale: 0.45 },
];

function Breathing() {
  const [minutes, setMinutes] = useState<'1' | '3' | '5'>('3');
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!endsAt) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % PHASES.length), PHASES[step].sec * 1000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => (clearTimeout(t), clearInterval(tick));
  }, [endsAt, step]);

  useEffect(() => {
    if (endsAt && now >= endsAt) setEndsAt(null);
  }, [now, endsAt]);

  const p = PHASES[step];
  const left = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Wind size={15} className="text-accent" />
        <span className="ft-section-title flex-1">{tr('تنفس الزفير الطويل')}</span>
        {!endsAt && <Pills<'1' | '3' | '5'> label={tr('المدة')} value={minutes} onChange={setMinutes} options={[{ id: '1', label: tr('دقيقة') }, { id: '3', label: '3' }, { id: '5', label: '5' }]} />}
      </div>
      <div className="flex items-center gap-5">
        <div className="grid h-28 w-28 shrink-0 place-items-center">
          <div
            className="bg-accent-soft border-accent grid h-28 w-28 place-items-center rounded-full border-2"
            style={{ transform: `scale(${endsAt ? p.scale : 0.6})`, transition: `transform ${endsAt ? p.sec : 0.4}s ease-in-out` }}
          />
        </div>
        <div className="flex flex-col gap-2">
          {endsAt ? (
            <>
              <span className="text-[18px] font-semibold">{tr(p.label)}</span>
              <span className="text-muted ft-mono text-[13px]" dir="ltr">
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              </span>
              <button type="button" className="ft-btn self-start" onClick={() => setEndsAt(null)}>
                {tr('بس')}
              </button>
            </>
          ) : (
            <>
              <p className="text-muted text-[13px] leading-relaxed">{tr('شهيقين من الأنف، الثاني صغير، وبعدين زفير طويل من الفم. الزفير الطويل يهدّي الجسم.')}</p>
              <button
                type="button"
                className="ft-btn ft-btn-primary self-start"
                onClick={() => {
                  setStep(0);
                  setNow(Date.now());
                  setEndsAt(Date.now() + Number(minutes) * 60_000);
                }}
              >
                <Play size={14} />
                {tr('ابدأ')}
              </button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

function KindWords() {
  const [i, setI] = useState(() => Math.floor(Math.random() * KIND_WORDS.length));
  return (
    <Card>
      <div className="flex items-start gap-3">
        <HeartHandshake size={18} className="text-accent mt-0.5 shrink-0" />
        <p className="flex-1 text-[15px] leading-relaxed">{tr(KIND_WORDS[i])}</p>
        <button type="button" className="text-muted hover:text-fg" aria-label={tr('وحدة ثانية')} onClick={() => setI((v) => (v + 1) % KIND_WORDS.length)}>
          <RefreshCw size={14} />
        </button>
      </div>
    </Card>
  );
}

const SOURCES = [
  { label: tr('الكتابة عن القلق قبل الامتحان (2011)'), url: 'https://pubmed.ncbi.nlm.nih.gov/21233387/' },
  { label: tr('تنفس الزفير الطويل يحسّن المزاج (2023)'), url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9873947' },
  { label: tr('مسامحة النفس تقلل التأجيل (2010)'), url: 'https://bps.org.uk/research-digest/cure-procrastination-forgive-yourself' },
];

type Tab = 'now' | 'library' | 'journal' | 'people';

export function CalmPage() {
  const go = useAppStore((s) => s.go);
  const [tab, setTab] = useState<Tab>('now');
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4" style={CALM_STYLE}>
      <PageHeader title={tr('الهدوء')} subtitle={tr('خذ نفس. نشوف الأمور سوا، بهدوء وبصدق.')}>
        <Pills<Tab>
          label={tr('الهدوء')}
          value={tab}
          onChange={setTab}
          options={[
            { id: 'now', label: tr('هسه') },
            { id: 'library', label: tr('أدعية وطرق') },
            { id: 'journal', label: tr('احجي كلشي') },
            { id: 'people', label: tr('الأشخاص') },
          ]}
        />
        <button
          type="button"
          className="ft-btn ft-btn-primary"
          onClick={() => {
            if (useTimerStore.getState().status === 'idle') useTimerStore.getState().startFiveMinutes();
            go('timer');
          }}
        >
          <Play size={15} />
          {tr('ابدأ 5 دقائق بس')}
        </button>
      </PageHeader>
      {tab === 'library' && <CalmLibrary />}
      {tab === 'journal' && <CalmJournal />}
      {tab === 'people' && <CalmPeople />}
      <div className={`min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 ${tab === 'now' ? 'grid' : 'hidden'}`}>
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <KindWords />
          <RealityCheck />
          <Breathing />
          <ul className="flex flex-col gap-1 px-1 text-[11.5px]">
            {SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer" className="text-faint hover:text-accent inline-flex items-center gap-1">
                  <ExternalLink size={11} />
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <section className="ft-glass flex min-h-0 flex-col p-4" aria-label={tr('احجي وياه')}>
          <ChatPanel
            thread="calm"
            placeholder={tr('شنو مضوجك هسه؟')}
            empty={<p className="text-muted m-auto max-w-xs text-center text-[13.5px]">{tr('احجيلي شنو مضوجك — الديدلاين، الشغل، أي شي. أجاوبك بهدوء وبصدق، وبالأرقام الحقيقية من مهامك.')}</p>}
          />
        </section>
      </div>
    </div>
  );
}
