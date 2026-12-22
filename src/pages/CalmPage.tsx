/**
 * التهدئة: أدوات قصيرة مبنية على أبحاث + محادثة بوضع التهدئة.
 *  - حساب واقعي من أرقامك (طمأنة صادقة)
 *  - تنفس زفير طويل (Balban 2023)
 *  - «احجي كلشي» كتابة القلق (Ramirez & Beilock 2011)
 *  - مكتبة الهدوء، والأشخاص
 *  - سامح نفسك على التأجيل (Wohl 2010)
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookHeart, Ear, ExternalLink, Eye, Hand, HeartHandshake, MessageCircle, Play, RefreshCw, Sparkles, Wind, X } from 'lucide-react';
import { CalmJournal, FeelingPicker } from '@/components/CalmJournal';
import { CalmLibrary } from '@/components/CalmLibrary';
import { CalmPeople } from '@/components/CalmPeople';
import { ChatPanel } from '@/components/ChatPanel';
import { statusText, timeLeft, useDeadline } from '@/components/Deadline';
import { Card, PageHeader, Pills } from '@/components/ui';
import { useForecast } from '@/hooks/useForecast';
import { duration, k, nSessions, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useCalmStore } from '@/store/useCalmStore';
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

interface Phase {
  label: string;
  sec: number;
  scale: number;
}
const PATTERNS: Array<{ id: string; label: string; hint: string; phases: Phase[] }> = [
  { id: 'sigh', label: k('الزفير الطويل'), hint: k('شهيقان من الأنف ثم زفير طويل من الفم. يهدّئ الجسم بسرعة.'), phases: [{ label: k('شهيق'), sec: 2, scale: 0.8 }, { label: k('شهيق صغير ثانٍ'), sec: 1, scale: 1 }, { label: k('زفير طويل وبطيء'), sec: 6, scale: 0.45 }] },
  { id: 'box', label: k('المربّع 4×4'), hint: k('أربع ثوانٍ لكل خطوة. مناسب قبل امتحان أو اجتماع.'), phases: [{ label: k('شهيق'), sec: 4, scale: 1 }, { label: k('توقّف'), sec: 4, scale: 1 }, { label: k('زفير'), sec: 4, scale: 0.45 }, { label: k('توقّف'), sec: 4, scale: 0.45 }] },
  { id: 'even', label: k('هادئ 5-5'), hint: k('شهيق وزفير متساويان، نحو ستة أنفاس في الدقيقة.'), phases: [{ label: k('شهيق'), sec: 5, scale: 1 }, { label: k('زفير'), sec: 5, scale: 0.45 }] },
];

/** تنفس بملء الصفحة: دائرة تكبر وتصغر مع النفس، ولا شيء آخر على الشاشة */
function BreathingScreen({ phases, minutes, onClose }: { phases: Phase[]; minutes: number; onClose(): void }) {
  const [step, setStep] = useState(-1);
  const [now, setNow] = useState(Date.now());
  const endsAt = useRef(Date.now() + minutes * 60_000).current;
  const done = now >= endsAt;
  useEffect(() => {
    // أول إطار بالحجم الصغير حتى تبدأ الدائرة بالكبر بنعومة
    const t = setTimeout(() => setStep((s) => (s + 1) % phases.length), step < 0 ? 60 : phases[step].sec * 1000);
    return () => clearTimeout(t);
  }, [step, phases]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => (clearInterval(id), window.removeEventListener('keydown', onKey));
  }, [onClose]);
  const p = phases[Math.max(0, step)];
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return (
    <div className="ft-breath" role="dialog" aria-label={tr('التنفس')}>
      <button type="button" className="absolute end-5 top-5 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={tr('إغلاق')} onClick={onClose}>
        <X size={18} />
      </button>
      {done ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="text-[26px] font-semibold">{tr('أحسنت. كيف تشعر الآن؟')}</span>
          <button type="button" className="ft-btn ft-btn-primary" onClick={onClose}>{tr('تم')}</button>
        </div>
      ) : (
        <>
          <div className="relative grid h-[min(56vh,440px)] w-[min(56vh,440px)] place-items-center">
            {[1, 0.78, 0.56].map((r, i) => (
              <span key={r} className="ft-breath-ring" style={{ inset: `${(1 - r) * 50}%`, transform: `scale(${step < 0 ? 0.45 : p.scale})`, transitionDuration: `${step < 0 ? 0 : p.sec}s`, transitionDelay: `${i * 90}ms` }} />
            ))}
            <span key={step} className="ft-pop relative text-center text-[24px] font-semibold" aria-live="polite">{tr(p.label)}</span>
          </div>
          <span className="ft-mono text-[15px] opacity-80" dir="ltr">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
        </>
      )}
    </div>
  );
}

function Breathing({ started, onStart, onStop }: { started: boolean; onStart(): void; onStop(): void }) {
  const [minutes, setMinutes] = useState<'1' | '3' | '5'>('1');
  const [id, setId] = useState('sigh');
  const p = PATTERNS.find((x) => x.id === id)!;
  return (
    <Card>
      <div className="flex items-center gap-2">
        <Wind size={15} className="text-accent" />
        <span className="ft-section-title flex-1">{tr('التنفس')}</span>
        <Pills<'1' | '3' | '5'> label={tr('المدة')} value={minutes} onChange={setMinutes} options={[{ id: '1', label: tr('دقيقة') }, { id: '3', label: '3' }, { id: '5', label: '5' }]} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PATTERNS.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === id} className={`ft-chip ${x.id === id ? 'border-accent! text-fg' : ''}`} onClick={() => setId(x.id)}>{tr(x.label)}</button>
        ))}
        <button type="button" className="ft-btn ft-btn-primary ms-auto" onClick={onStart}>
          <Play size={14} />
          {tr('ابدأ')}
        </button>
      </div>
      <p className="text-muted text-[13px] leading-relaxed">{tr(p.hint)}</p>
      {started && <BreathingScreen phases={p.phases} minutes={Number(minutes)} onClose={onStop} />}
    </Card>
  );
}

/** 5-4-3-2-1: يرجع الانتباه من الأفكار إلى المكان الذي أنت فيه */
const SENSES = [
  { n: 5, label: k('أشياء تراها حولك'), Icon: Eye },
  { n: 4, label: k('أشياء تلمسها: الكرسي، الطاولة، ثوبك'), Icon: Hand },
  { n: 3, label: k('أصوات تسمعها'), Icon: Ear },
  { n: 2, label: k('روائح تشمّها'), Icon: Wind },
  { n: 1, label: k('طعم واحد في فمك'), Icon: Sparkles },
];
function Grounding() {
  const [at, setAt] = useState(0);
  const [count, setCount] = useState(0);
  const s = SENSES[at];
  return (
    <Card>
      <span className="ft-section-title">{tr('ارجع إلى اللحظة: 5-4-3-2-1')}</span>
      {s ? (
        <div key={at} className="ft-pop flex items-center gap-4">
          <span className="bg-accent-soft text-accent grid h-14 w-14 shrink-0 place-items-center rounded-2xl"><s.Icon size={26} strokeWidth={1.7} /></span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="text-[14.5px]"><b>{s.n}</b> {tr(s.label)}</span>
            <span className="flex gap-1.5">
              {Array.from({ length: s.n }, (_, i) => (
                <button key={i} type="button" aria-label={String(i + 1)} aria-pressed={i < count} className={`h-7 w-7 rounded-full border transition ${i < count ? 'bg-accent border-accent' : 'border-line-strong hover:border-accent'}`} onClick={() => (count + 1 >= s.n ? (setAt(at + 1), setCount(0)) : setCount(count + 1))} />
              ))}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <p className="flex-1 text-[14px] leading-relaxed">{tr('أنت هنا الآن، وهذه اللحظة آمنة. خذ وقتك.')}</p>
          <button type="button" className="ft-btn" onClick={() => setAt(0)}><RefreshCw size={14} />{tr('مرة أخرى')}</button>
        </div>
      )}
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
  const [mood, setMood] = useState<number | undefined>();
  const [breathing, setBreathing] = useState(false);
  const closeBreath = useCallback(() => setBreathing(false), []);
  const notify = useAppStore((s) => s.notify);
  const keep = () => {
    useCalmStore.getState().addEntry('', mood);
    notify(tr('حُفظ مزاجك على حاسبتك فقط'), 'ok');
    setMood(undefined);
  };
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
          <Card>
            <span className="text-[16px] font-semibold">{tr('كيف تشعر الآن؟')}</span>
            <FeelingPicker value={mood} onChange={setMood} />
            {mood && (
              <div key={mood} className="ft-pop flex flex-col gap-3">
                <p className="text-[14px] leading-relaxed">{tr(mood <= 2 ? k('شكراً لصدقك. لا يلزمك حل كل شيء الآن، اختر شيئاً واحداً يخفف عنك:') : mood === 3 ? k('يوم عادي جيد أيضاً. إن أردت دقيقة هدوء فهي هنا:') : k('جميل. احفظ هذه اللحظة لترجع إليها في يوم أصعب:'))}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="ft-btn ft-btn-primary" onClick={() => setBreathing(true)}><Wind size={15} />{tr('تنفّس دقيقة')}</button>
                  <button type="button" className="ft-btn" onClick={() => setTab('journal')}><BookHeart size={15} />{tr('اكتب ما في بالك')}</button>
                  <button type="button" className="ft-btn" onClick={() => setTab('library')}><Sparkles size={15} />{tr('دعاء أو طريقة')}</button>
                  <button type="button" className="ft-btn" onClick={() => setTab('people')}><MessageCircle size={15} />{tr('كلّم شخصاً تثق به')}</button>
                  <button type="button" className="ft-btn ft-btn-ghost" onClick={keep}>{tr('احفظ مزاجي فقط')}</button>
                </div>
                {mood === 1 && <p className="text-muted text-[12.5px] leading-relaxed">{tr('إذا كنت تفكر في إيذاء نفسك، فلا تبقَ وحدك: كلّم الآن شخصاً تثق به أو رقم الطوارئ في بلدك.')}</p>}
              </div>
            )}
          </Card>
          <Breathing started={breathing} onStart={() => setBreathing(true)} onStop={closeBreath} />
          <Grounding />
          <KindWords />
          <RealityCheck />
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
