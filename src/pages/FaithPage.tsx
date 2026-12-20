/** الدين: الصلاة، القرآن، الأذكار، التسبيح، والإحصائيات. النصوص من المصدر كما هي، لا تتعدل باليد. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookOpen, Check, ChevronLeft, ChevronRight, Compass, Download, Loader2, MapPin, Pause, Play, Repeat, RotateCcw, Search, Settings2, Square, Trash2, Undo2, Volume2 } from 'lucide-react';
import { CountUp } from '@/components/CountUp';
import { Card, Empty, Modal, PageHeader, Pills } from '@/components/ui';
import { Switch } from '@/components/FocusLockMenu';
import adhkarData from '@/data/adhkar.json';
import { JUZ_START, PAGE_START, RECITERS, SURAH_START, TOTAL_AYAT } from '@/data/quranMeta';
import { ft } from '@/lib/bridge';
import { clockTime, duration, k, lang, tr } from '@/lib/i18n';
import { METHODS, nextPrayer, PLACES, PRAYER_LABEL, prayerTimes, qiblaOf } from '@/lib/prayer';
import { playAdhan, stopAdhan } from '@/hooks/useLifeBridge';
import { useQuranPlayer } from '@/audio/quranPlayer';
import { lastDays } from '@/pages/MePage';
import { useAppStore } from '@/store/useAppStore';
import { useGamificationStore } from '@/store/useGamificationStore';
import { todayKey } from '@/store/storage';
import { ADHKAR_POINTS, adhkarKey, ayahRef, PRAYERS, useFaithStore, type AdhanMode } from '@/store/useFaithStore';
import type { QuranDownload } from '@/types/app';

interface Surah {
  n: number;
  name: string;
  en: string;
  type: string;
  v: string[];
}
type Tab = 'prayer' | 'quran' | 'adhkar' | 'tasbih' | 'stats';

let quranCache: Surah[] | null = null;
function useQuran(): Surah[] | null {
  const [q, setQ] = useState(quranCache);
  useEffect(() => {
    if (!quranCache) void import('@/data/quran.json').then((m) => setQ((quranCache = m.default as Surah[])));
  }, []);
  return q;
}
const surahName = (q: Surah[] | null, n: number) => (q ? (lang === 'ar' ? q[n - 1].name : q[n - 1].en) : String(n));
/** رقم الصفحة 0..603 اللي بيها الآية */
const pageOf = (ayah: number) => {
  let p = PAGE_START.length - 1;
  while (PAGE_START[p] > ayah) p--;
  return p;
};

/* ---------------------------------------------------------------- الصلاة */

function PlacePicker({ onClose }: { onClose(): void }) {
  const f = useFaithStore();
  const [lat, setLat] = useState(String(f.place?.lat ?? ''));
  const [lng, setLng] = useState(String(f.place?.lng ?? ''));
  const [q, setQ] = useState('');
  const valid = lat !== '' && lng !== '' && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180;
  return (
    <Modal label={tr('وين أنت؟')} onClose={onClose}>
      <input className="ft-input" dir="auto" value={q} placeholder={tr('ابحث عن مدينتك')} aria-label={tr('ابحث عن مدينتك')} onChange={(e) => setQ(e.target.value)} />
      <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
        {PLACES.filter((p) => tr(p.name).toLowerCase().includes(q.trim().toLowerCase())).map((p) => (
          <button key={p.name} type="button" className={`ft-btn ${f.place?.name === p.name ? 'border-accent! bg-accent-soft!' : ''}`} onClick={() => (f.set({ place: p }), onClose())}>
            {tr(p.name)}
          </button>
        ))}
      </div>
      <p className="text-muted text-[12.5px]">{tr('مدينتك مو موجودة؟ اكتب إحداثياتها (تطلع بخرائط كوكل بالزر الأيمن). ما نستخدم موقعك ولا نرسله.')}</p>
      <div className="flex gap-2">
        <input className="ft-input" dir="ltr" type="number" step="any" value={lat} placeholder={tr('خط العرض')} aria-label={tr('خط العرض')} onChange={(e) => setLat(e.target.value)} />
        <input className="ft-input" dir="ltr" type="number" step="any" value={lng} placeholder={tr('خط الطول')} aria-label={tr('خط الطول')} onChange={(e) => setLng(e.target.value)} />
        <button type="button" className="ft-btn" disabled={!valid} onClick={() => (f.set({ place: { name: q.trim() || k('مكاني'), lat: +lat, lng: +lng } }), onClose())}>
          {tr('حفظ')}
        </button>
      </div>
    </Modal>
  );
}

function PrayerTab() {
  const f = useFaithStore();
  const [now, setNow] = useState(Date.now());
  const [pick, setPick] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const times = prayerTimes(f, new Date(now));
  const next = nextPrayer(f, new Date(now));
  const done = f.prayed[todayKey()] ?? [];
  if (!times || !next || !f.place)
    return (
      <>
        <Empty icon={<MapPin size={28} />} title={tr('اختار مدينتك')} text={tr('المواقيت تنحسب على حاسبتك بدون إنترنت.')}>
          <button type="button" className="ft-btn ft-btn-primary" onClick={() => setPick(true)}>
            {tr('اختار مدينتك')}
          </button>
        </Empty>
        {pick && <PlacePicker onClose={() => setPick(false)} />}
      </>
    );
  const left = Math.max(0, next.at.getTime() - now);
  const hms = [left / 3_600_000, (left / 60_000) % 60, (left / 1000) % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-4 max-[1150px]:grid-cols-1">
      <Card>
        <div className="flex flex-col items-center gap-1 py-5 text-center">
          <span className="text-muted text-[13.5px]">{tr('الصلاة الجاية: {0}', tr(PRAYER_LABEL[next.id]))}</span>
          <span className="ft-mono text-accent text-[46px] leading-tight font-semibold" dir="ltr">
            {hms}
          </span>
          <span className="text-muted text-[13.5px]">{clockTime(next.at.getTime(), now)}</span>
        </div>
        <ul className="ft-stagger flex flex-col gap-2">
          {PRAYERS.map((p) => {
            const passed = times[p].getTime() <= now;
            const ok = done.includes(p);
            return (
              <li key={p} className={`ft-inset flex items-center gap-3 px-3 py-2.5 ${next.id === p && !passed ? 'border-accent!' : ''}`}>
                <button type="button" role="checkbox" aria-checked={ok} disabled={!passed} aria-label={tr('صليت {0}', tr(PRAYER_LABEL[p]))} onClick={() => f.togglePrayed(p)} className={`ft-check grid h-7 w-7 place-items-center rounded-full border disabled:opacity-35 ${ok ? 'bg-accent border-accent text-accent-fg' : 'border-line-strong hover:border-accent'}`}>
                  {ok && <Check size={15} strokeWidth={2.6} />}
                </button>
                <span className="flex-1 text-[15px]">{tr(PRAYER_LABEL[p])}</span>
                <span className="ft-mono text-[14.5px]">{clockTime(times[p].getTime(), times[p].getTime())}</span>
              </li>
            );
          })}
        </ul>
        <p className="text-faint text-[12px]">{tr('الشروق {0}. الحساب فلكي وممكن يفرق دقايق عن مسجدك، عدّله من الإعدادات يمينك.', clockTime(times.sunrise.getTime(), times.sunrise.getTime()))}</p>
      </Card>
      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex items-center gap-2 text-[14px]">
            <MapPin size={16} className="text-accent" />
            <span className="flex-1">{tr(f.place.name)}</span>
            <button type="button" className="ft-btn h-8!" onClick={() => setPick(true)}>
              {tr('تغيير')}
            </button>
          </div>
          <div className="flex items-center gap-2 text-[13.5px]">
            <Compass size={16} className="text-accent" />
            <span className="flex-1">{tr('القبلة: {0}° من الشمال الحقيقي ويا عقرب الساعة', qiblaOf(f.place))}</span>
            <span className="border-line-strong relative h-9 w-9 rounded-full border" aria-hidden>
              <span className="bg-accent absolute start-1/2 bottom-1/2 h-4 w-0.5 origin-bottom rounded" style={{ transform: `translateX(${lang === 'ar' ? '50%' : '-50%'}) rotate(${qiblaOf(f.place)}deg)` }} />
            </span>
          </div>
        </Card>
        <Card>
          <span className="ft-section-title">{tr('وقت الأذان')}</span>
          <Pills<AdhanMode> label={tr('وقت الأذان')} value={f.adhan} onChange={(adhan) => f.set({ adhan })} options={[{ id: 'sound', label: tr('أذان') }, { id: 'tone', label: tr('نغمة هادئة') }, { id: 'notify', label: tr('إشعار بس') }, { id: 'off', label: tr('بدون') }]} />
          {f.adhan === 'sound' && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="ft-btn" onClick={async () => { const p = await ft?.extras.pickSound(); if (p) f.set({ adhanFile: p }); }}>
                {f.adhanFile ? tr('غيّر ملف الأذان') : tr('اختار ملف أذان من حاسبتك')}
              </button>
              {!f.adhanFile && <span className="text-faint text-[12px]">{tr('لين تختار ملف، تشتغل النغمة الهادئة.')}</span>}
            </div>
          )}
          {(f.adhan === 'sound' || f.adhan === 'tone') && (
            <div className="flex items-center gap-2">
              <button type="button" className="ft-btn h-8!" onClick={() => playAdhan()}>
                <Play size={13} />
                {tr('جرّب')}
              </button>
              <button type="button" className="ft-btn ft-btn-ghost h-8!" onClick={stopAdhan}>
                {tr('وقّف')}
              </button>
              <Volume2 size={15} className="text-muted" />
              <input type="range" className="ft-range flex-1" min={0} max={100} value={Math.round(f.adhanVolume * 100)} style={{ '--fill': `${f.adhanVolume * 100}%` } as React.CSSProperties} aria-label={tr('مستوى الصوت')} onChange={(e) => f.set({ adhanVolume: +e.target.value / 100 })} />
            </div>
          )}
          <label className="flex items-center gap-2 text-[13.5px]">
            <span className="flex-1">{tr('ذكّرني قبل الأذان')}</span>
            <select className="ft-input w-32!" value={f.beforeMin} onChange={(e) => f.set({ beforeMin: +e.target.value })}>
              <option value={0}>{tr('لا')}</option>
              {[5, 10, 15, 30].map((m) => (
                <option key={m} value={m}>
                  {duration(m)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="text-accent flex items-center gap-1.5 self-start text-[13px] hover:underline" aria-expanded={more} onClick={() => setMore(!more)}>
            <Settings2 size={14} />
            {tr('طريقة الحساب والتصحيح')}
          </button>
          {more && (
            <div className="flex flex-col gap-2.5">
              <select className="ft-input" value={f.method} aria-label={tr('طريقة الحساب')} onChange={(e) => f.set({ method: e.target.value })}>
                {METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {tr(m.label)}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-[13px]">
                <span className="flex-1">{tr('العصر على المذهب الحنفي')}</span>
                <Switch checked={f.hanafi} onChange={(hanafi) => f.set({ hanafi })} label={tr('العصر على المذهب الحنفي')} />
              </label>
              <div className="grid grid-cols-5 gap-2">
                {PRAYERS.map((p) => (
                  <label key={p} className="flex flex-col gap-1 text-center text-[12px]">
                    {tr(PRAYER_LABEL[p])}
                    <input className="ft-input px-1! text-center" type="number" min={-60} max={60} value={f.offsets[p]} onChange={(e) => f.set({ offsets: { ...f.offsets, [p]: Math.max(-60, Math.min(60, Math.round(+e.target.value) || 0)) } })} />
                  </label>
                ))}
              </div>
              <span className="text-faint text-[12px]">{tr('دقايق تنضاف أو تنقص لكل صلاة.')}</span>
            </div>
          )}
        </Card>
      </div>
      {pick && <PlacePicker onClose={() => setPick(false)} />}
    </div>
  );
}

/* ---------------------------------------------------------------- القرآن */

export function QuranBar() {
  const p = useQuranPlayer();
  const q = useQuran();
  if (!p.surah) return null;
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <div className="ft-glass ft-pop flex items-center gap-3 px-4 py-2" role="region" aria-label={tr('مشغل التلاوة')} style={{ background: 'var(--ft-bg-elevated)' }}>
      <button type="button" className="ft-btn ft-btn-primary ft-icon-btn rounded-full!" aria-label={p.playing ? tr('وقّف') : tr('شغّل')} onClick={p.toggle}>
        {p.loading ? <Loader2 size={16} className="animate-spin" /> : p.playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <span className="w-28 truncate text-[14px] font-medium">{surahName(q, p.surah)}</span>
      <span className="ft-mono text-muted text-[12px]" dir="ltr">{mm(p.time)}</span>
      <input type="range" className="ft-range flex-1" min={0} max={Math.max(1, p.duration)} value={p.time} style={{ '--fill': `${p.duration ? (p.time / p.duration) * 100 : 0}%` } as React.CSSProperties} aria-label={tr('مكان التلاوة')} onChange={(e) => p.seek(+e.target.value)} />
      <span className="ft-mono text-muted text-[12px]" dir="ltr">{mm(p.duration)}</span>
      <select className="ft-input h-8! w-20!" value={p.rate} aria-label={tr('السرعة')} onChange={(e) => p.setRate(+e.target.value)}>
        {[0.75, 1, 1.25, 1.5].map((r) => (
          <option key={r} value={r}>
            ×{r}
          </option>
        ))}
      </select>
      <button type="button" className={`ft-btn ft-btn-ghost ft-icon-btn ${p.repeat ? 'text-accent!' : ''}`} aria-pressed={p.repeat} aria-label={tr('كرر السورة')} title={tr('كرر السورة')} onClick={() => p.setRepeat(!p.repeat)}>
        <Repeat size={15} />
      </button>
      <Volume2 size={15} className="text-muted" />
      <input type="range" className="ft-range w-20!" min={0} max={100} value={p.volume * 100} style={{ '--fill': `${p.volume * 100}%` } as React.CSSProperties} aria-label={tr('مستوى الصوت')} onChange={(e) => p.setVolume(+e.target.value / 100)} />
      <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('إغلاق')} onClick={p.stop}>
        <Square size={14} />
      </button>
    </div>
  );
}

function Reader({ q }: { q: Surah[] }) {
  const f = useFaithStore();
  const page = pageOf(f.quranAt);
  const start = PAGE_START[page];
  const end = PAGE_START[page + 1] ?? TOTAL_AYAT;
  const boxRef = useRef<HTMLDivElement>(null);
  const read = (f.pages[todayKey()] ?? []).includes(page);
  const turn = (p: number) => {
    if (p < 0 || p >= PAGE_START.length) return;
    f.set({ quranAt: PAGE_START[p] });
    boxRef.current?.scrollTo({ top: 0 });
  };
  const juz = JUZ_START.filter((j) => j < end).length;
  const groups: Array<{ s: number; from: number; to: number }> = [];
  for (let a = start; a < end; a++) {
    const { surah, ayah } = ayahRef(a);
    const g = groups.at(-1);
    if (g?.s === surah) g.to = ayah;
    else groups.push({ s: surah, from: ayah, to: ayah });
  }
  return (
    <section className="ft-glass flex min-h-0 flex-col" aria-label={tr('المصحف')}>
      <div className="border-line flex items-center gap-2 border-b p-3 text-[13px]">
        <span className="text-muted">{tr('الجزء {0}', juz)}</span>
        <span className="flex-1 text-center font-medium">{groups.map((g) => surahName(q, g.s + 1)).join(' · ')}</span>
        <label className="text-muted flex items-center gap-1.5">
          {tr('صفحة')}
          <input className="ft-input h-8! w-16! text-center" type="number" min={1} max={604} key={page} defaultValue={page + 1} onKeyDown={(e) => e.key === 'Enter' && turn(Math.round(+e.currentTarget.value) - 1)} onBlur={(e) => +e.target.value !== page + 1 && turn(Math.round(+e.target.value) - 1)} />
        </label>
      </div>
      <div ref={boxRef} className="min-h-0 flex-1 overflow-y-auto px-8 py-5" dir="rtl" lang="ar" key={page}>
        {groups.map((g) => (
          <div key={g.s} className="ft-page">
            {g.from === 0 && (
              <div className="my-3 flex flex-col items-center gap-2">
                <span className="border-accent/40 bg-accent-soft ft-scripture rounded-full border px-8 py-0.5">{q[g.s].name}</span>
                {/* البسملة آية بالفاتحة، وما تنكتب بأول التوبة */}
                {g.s !== 0 && g.s !== 8 && <span className="ft-scripture">{q[0].v[0]}</span>}
              </div>
            )}
            <p className="ft-scripture text-justify leading-[2.3]! select-text">
              {q[g.s].v.slice(g.from, g.to + 1).map((t, i) => {
                const abs = SURAH_START[g.s] + g.from + i;
                const marked = f.bookmarks.includes(abs);
                return (
                  <span key={abs} className={marked ? 'bg-accent-soft rounded' : ''}>
                    {t}{' '}
                    <button type="button" className={`mx-0.5 text-[18px] ${marked ? 'text-accent' : 'text-muted hover:text-accent'}`} title={tr('علّم هالآية')} aria-label={tr('علامة على الآية {0}', g.from + i + 1)} aria-pressed={marked} onClick={() => f.toggleBookmark(abs)}>
                      ﴿{(g.from + i + 1).toLocaleString('ar-EG', { useGrouping: false })}﴾
                    </button>{' '}
                  </span>
                );
              })}
            </p>
          </div>
        ))}
      </div>
      <div className="border-line flex items-center gap-2 border-t p-3">
        <button type="button" className="ft-btn" disabled={page === 0} onClick={() => turn(page - 1)}>
          <ChevronRight size={16} className="ltr:rotate-180" />
          {tr('السابقة')}
        </button>
        <span className="flex-1" />
        <button type="button" className={`ft-btn ${read ? 'text-ok!' : ''}`} aria-pressed={read} onClick={() => f.togglePage(page)}>
          <Check size={15} />
          {read ? tr('قريتها') : tr('خلصت الصفحة')}
        </button>
        <button type="button" className="ft-btn ft-btn-primary" disabled={page === 603} onClick={() => (read || f.togglePage(page), turn(page + 1))}>
          {tr('خلصتها، التالية')}
          <ChevronLeft size={16} className="ltr:rotate-180" />
        </button>
      </div>
    </section>
  );
}

function QuranTab() {
  const q = useQuran();
  const f = useFaithStore();
  const player = useQuranPlayer();
  const [search, setSearch] = useState('');
  const [list, setList] = useState<'surah' | 'juz' | 'marks'>('surah');
  const [local, setLocal] = useState<{ surahs: number[]; jobs: QuranDownload[] }>({ surahs: [], jobs: [] });
  const notify = useAppStore((s) => s.notify);
  const refresh = () => void ft?.quran.status(f.reciter).then(setLocal);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [f.reciter]);
  const all = useRef(false);

  if (!q) return <div className="text-muted grid flex-1 place-items-center"><Loader2 className="animate-spin" /></div>;
  const at = ayahRef(f.quranAt).surah + 1;
  const plain = (s: string) => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').toLowerCase();
  const shown = q.filter((s) => plain(`${s.name} ${s.en} ${s.n}`).includes(plain(search.trim())));
  const get = async (n: number) => {
    const p = ft?.quran.download(f.reciter, n);
    refresh();
    const res = await p;
    refresh();
    if (res && !res.ok) notify(res.error ?? tr('ما نزلت السورة'), 'warn');
    return !!res?.ok;
  };
  const getAll = async () => {
    all.current = !all.current;
    for (let n = 1; n <= 114 && all.current; n++) if (!local.surahs.includes(n) && !(await get(n))) break;
    all.current = false;
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)] gap-4">
      <aside className="ft-glass flex min-h-0 flex-col gap-2.5 p-3">
        <Pills<'surah' | 'juz' | 'marks'> label={tr('الفهرس')} value={list} onChange={setList} options={[{ id: 'surah', label: tr('السور') }, { id: 'juz', label: tr('الأجزاء') }, { id: 'marks', label: tr('علاماتي') }]} />
        {list === 'surah' && (
          <label className="relative">
            <Search size={14} className="text-faint absolute start-3 top-1/2 -translate-y-1/2" />
            <input className="ft-input ps-9!" dir="auto" value={search} placeholder={tr('ابحث عن سورة')} aria-label={tr('ابحث عن سورة')} onChange={(e) => setSearch(e.target.value)} />
          </label>
        )}
        <select className="ft-input" value={f.reciter} aria-label={tr('القارئ')} onChange={(e) => f.set({ reciter: e.target.value })}>
          {RECITERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {list === 'surah' &&
            shown.map((s) => {
              const job = local.jobs.find((j) => j.surah === s.n);
              const have = local.surahs.includes(s.n);
              return (
                <li key={s.n} className={`group flex items-center gap-1 rounded-lg ps-2 ${at === s.n ? 'bg-accent-soft' : 'hover:bg-hover'}`}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-start" onClick={() => f.set({ quranAt: SURAH_START[s.n - 1] })}>
                    <span className="ft-mono text-faint w-7 text-[12px]">{s.n}</span>
                    <span className="truncate text-[14px]">{surahName(q, s.n)}</span>
                    <span className="text-faint ms-auto text-[11px]">{s.v.length}</span>
                  </button>
                  <button type="button" className="text-muted hover:text-accent grid h-8 w-7 place-items-center" aria-label={tr('اسمع {0}', surahName(q, s.n))} onClick={() => (player.surah === s.n ? player.toggle() : void player.play(s.n))}>
                    {player.surah === s.n && player.playing ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  {job ? (
                    <button type="button" className="text-accent ft-mono w-8 text-[10.5px]" title={tr('وقّف')} onClick={() => void ft?.quran.cancel(f.reciter, s.n)}>
                      {job.total ? Math.round((job.done / job.total) * 100) : 0}%
                    </button>
                  ) : have ? (
                    <button type="button" className="text-ok hover:text-danger grid h-8 w-8 place-items-center" title={tr('منزّلة — اضغط حتى تحذفها')} aria-label={tr('احذف تلاوة {0}', surahName(q, s.n))} onClick={async () => (await ft?.quran.remove(f.reciter, s.n), refresh())}>
                      <Check size={14} />
                    </button>
                  ) : (
                    <button type="button" className="text-faint hover:text-accent grid h-8 w-8 place-items-center" aria-label={tr('نزّل {0}', surahName(q, s.n))} disabled={!ft} onClick={() => void get(s.n)}>
                      <Download size={13} />
                    </button>
                  )}
                </li>
              );
            })}
          {list === 'juz' &&
            JUZ_START.map((a, i) => (
              <li key={a}>
                <button type="button" className={`hover:bg-hover flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[14px] ${f.quranAt >= a && f.quranAt < (JUZ_START[i + 1] ?? TOTAL_AYAT) ? 'bg-accent-soft' : ''}`} onClick={() => f.set({ quranAt: a })}>
                  <span className="flex-1">{tr('الجزء {0}', i + 1)}</span>
                  <span className="text-faint text-[12px]">{surahName(q, ayahRef(a).surah + 1)} {ayahRef(a).ayah + 1}</span>
                </button>
              </li>
            ))}
          {list === 'marks' &&
            (f.bookmarks.length ? (
              f.bookmarks.map((a) => (
                <li key={a} className="hover:bg-hover flex items-center rounded-lg">
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-start text-[14px]" onClick={() => f.set({ quranAt: a })}>
                    <Bookmark size={14} className="text-accent" />
                    {surahName(q, ayahRef(a).surah + 1)} {ayahRef(a).ayah + 1}
                  </button>
                  <button type="button" className="text-faint hover:text-danger px-2" aria-label={tr('حذف')} onClick={() => f.toggleBookmark(a)}>
                    <Trash2 size={13} />
                  </button>
                </li>
              ))
            ) : (
              <li className="text-faint px-2 py-6 text-center text-[13px]">{tr('اضغط رقم أي آية حتى تعلّمها.')}</li>
            ))}
        </ul>
        {list === 'surah' && (
          <button type="button" className="ft-btn" disabled={!ft || local.surahs.length >= 114} onClick={() => void getAll()}>
            <Download size={14} />
            {all.current ? tr('وقّف ({0} من 114)', local.surahs.length) : tr('نزّل المصحف كله ({0} من 114)', local.surahs.length)}
          </button>
        )}
      </aside>
      <Reader q={q} />
    </div>
  );
}

/* ---------------------------------------------------------------- الأذكار */

const GROUPS: Array<{ id: keyof typeof adhkarData; label: string }> = [
  { id: 'morning', label: k('الصباح والمساء') },
  { id: 'after', label: k('بعد الصلاة') },
  { id: 'istighfar', label: k('الاستغفار') },
  { id: 'tasbih', label: k('التسبيح') },
  { id: 'sleep', label: k('النوم') },
  { id: 'wake', label: k('الاستيقاظ') },
];

function AdhkarTab() {
  const f = useFaithStore();
  const [group, setGroup] = useState<keyof typeof adhkarData>('morning');
  // الصباح والمساء نفس الأذكار بوقتين ⇒ عدّاد لكل وقت
  const half = new Date().getHours() < 14 ? 'am' : 'pm';
  const key = group === 'morning' ? `morning-${half}` : group;
  const items = adhkarData[group];
  const counts = f.adhkar[adhkarKey(key)] ?? [];
  const doneCount = items.filter((x, i) => (counts[i] ?? 0) >= x.count).length;
  const complete = doneCount === items.length;
  useEffect(() => {
    if (complete) useGamificationStore.getState().grant(`adhkar:${adhkarKey(key)}`, ADHKAR_POINTS, tr('أذكار كاملة'));
  }, [complete, key]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Pills<keyof typeof adhkarData> label={tr('الأذكار')} value={group} onChange={setGroup} options={GROUPS.map((g) => ({ id: g.id, label: tr(g.label) }))} />
        {group === 'morning' && <span className="ft-chip">{half === 'am' ? tr('الصباح') : tr('المساء')}</span>}
        <span className="text-muted text-[13px]">{tr('{0} من {1} خلصت', doneCount, items.length)}</span>
        <button type="button" className="ft-btn ft-btn-ghost ms-auto" disabled={!counts.length} onClick={() => f.resetAdhkar(key)}>
          <RotateCcw size={14} />
          {tr('من جديد')}
        </button>
      </div>
      <div className="bg-hover h-1.5 overflow-hidden rounded-full">
        <span className="bg-accent block h-full rounded-full transition-[width] duration-500" style={{ width: `${(doneCount / items.length) * 100}%` }} />
      </div>
      <ul className="ft-stagger grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto max-[1150px]:grid-cols-1" key={group}>
        {items.map((x, i) => {
          const n = counts[i] ?? 0;
          const done = n >= x.count;
          return (
            <li key={i} className={`ft-glass flex flex-col gap-3 p-4 ${done ? 'opacity-55' : ''}`}>
              <p className="ft-scripture select-text" dir="rtl" lang="ar">{x.text}</p>
              <button type="button" className={`ft-btn mt-auto h-10! ${done ? '' : 'ft-btn-primary'}`} disabled={done} onClick={() => f.tapDhikr(key, i, x.count, items.length)}>
                {done ? <Check size={16} /> : null}
                <span className="ft-mono" dir="ltr">{n} / {x.count}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-faint text-[12px]">{tr('النصوص من حصن المسلم.')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- التسبيح */

const PHRASES = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'لَا إِلَهَ إِلَّا اللَّهُ', 'أَسْتَغْفِرُ اللَّهَ', 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ'];

function TasbihTab() {
  const f = useFaithStore();
  const { tapTasbih, undoTasbih } = f;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || /INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName ?? '')) return;
      e.preventDefault();
      tapTasbih();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tapTasbih]);
  const inRound = f.tasbihTarget ? f.tasbihCount % f.tasbihTarget : 0;
  const ratio = f.tasbihTarget ? (inRound === 0 && f.tasbihCount > 0 ? 1 : inRound / f.tasbihTarget) : 0;
  return (
    <div className="flex flex-1 flex-col items-center justify-center-safe gap-6 py-4">
      <div className="flex max-w-3xl flex-wrap justify-center gap-2">
        {PHRASES.map((p) => (
          <button key={p} type="button" className={`ft-btn h-10! text-[16px]! ${f.tasbihText === p ? 'border-accent! bg-accent-soft!' : ''}`} onClick={() => f.set({ tasbihText: p, tasbihCount: 0 })}>
            {p}
          </button>
        ))}
      </div>
      <button type="button" className="ft-tap relative grid h-64 w-64 place-items-center rounded-full" aria-label={tr('سبّح')} onClick={tapTasbih}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="var(--ft-bg-panel)" stroke="var(--ft-border)" strokeWidth="3" />
          <circle cx="50" cy="50" r="46" fill="none" stroke="var(--ft-accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={289} strokeDashoffset={289 * (1 - ratio)} style={{ transition: 'stroke-dashoffset 250ms var(--ft-ease)' }} />
        </svg>
        <span className="relative flex flex-col items-center gap-2">
          <span className="ft-scripture text-[26px]! leading-tight!">{f.tasbihText}</span>
          <span key={f.tasbihCount} className="ft-mono ft-pop text-[54px] leading-none font-semibold">{f.tasbihCount}</span>
        </span>
      </button>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Pills label={tr('الهدف')} value={String(f.tasbihTarget)} onChange={(v) => f.set({ tasbihTarget: +v })} options={['33', '100', '1000', '0'].map((v) => ({ id: v, label: v === '0' ? tr('مفتوح') : v }))} />
        <button type="button" className="ft-btn" disabled={!f.tasbihCount} onClick={undoTasbih}>
          <Undo2 size={15} />
          {tr('رجّع واحدة')}
        </button>
        <button type="button" className="ft-btn" disabled={!f.tasbihCount} onClick={() => f.set({ tasbihCount: 0 })}>
          <RotateCcw size={15} />
          {tr('صفّر العدّاد')}
        </button>
      </div>
      <p className="text-faint text-[12.5px]">{tr('اضغط الدائرة أو زر المسافة. مجموع اليوم {0}، ويبقى محفوظ حتى لو صفّرت.', f.tasbih[todayKey()] ?? 0)}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- الإحصائيات */

function StatsTab() {
  const f = useFaithStore();
  const [span, setSpan] = useState<'7' | '30'>('7');
  const days = lastDays(+span);
  const rows = useMemo(
    () => [
      { id: 'pages', label: tr('صفحات قرآن'), get: (d: string) => f.pages[d]?.length ?? 0 },
      { id: 'prayed', label: tr('صلوات'), get: (d: string) => f.prayed[d]?.length ?? 0 },
      { id: 'tasbih', label: tr('تسبيح'), get: (d: string) => f.tasbih[d] ?? 0 },
      { id: 'listen', label: tr('دقايق استماع'), get: (d: string) => Math.round((f.listened[d] ?? 0) / 60) },
    ],
    [f.pages, f.prayed, f.tasbih, f.listened],
  );
  const khatma = new Set(Object.values(f.pages).flat()).size;
  return (
    <div className="flex flex-col gap-4">
      <Pills<'7' | '30'> label={tr('المدة')} value={span} onChange={setSpan} options={[{ id: '7', label: tr('أسبوع') }, { id: '30', label: tr('شهر') }]} />
      <div className="grid grid-cols-2 gap-4 max-[1150px]:grid-cols-1">
        {rows.map((r) => {
          const values = days.map(r.get);
          const max = Math.max(1, ...values);
          return (
            <Card key={r.id}>
              <div className="flex items-baseline gap-2">
                <span className="ft-mono text-[28px] font-semibold"><CountUp value={values.reduce((a, v) => a + v, 0)} /></span>
                <span className="text-muted text-[13.5px]">{r.label}</span>
              </div>
              <div className="flex h-24 items-end gap-1" role="img" aria-label={`${r.label}: ${values.join(', ')}`} key={span}>
                {values.map((v, i) => (
                  <span key={days[i]} className="ft-grow bg-accent flex-1 rounded-t-[3px]" title={`${days[i]}: ${v}`} style={{ height: `${Math.max(3, (v / max) * 100)}%`, opacity: v ? 1 : 0.2, animationDelay: `${i * 18}ms` }} />
                ))}
              </div>
            </Card>
          );
        })}
      </div>
      <Card>
        <div className="flex items-center gap-3 text-[14px]">
          <BookOpen size={17} className="text-accent" />
          <span className="flex-1">{tr('قريت {0} صفحة مختلفة من 604', khatma)}</span>
          <span className="ft-mono">{Math.round((khatma / 604) * 100)}%</span>
        </div>
        <div className="bg-hover h-2 overflow-hidden rounded-full">
          <span className="bg-accent block h-full rounded-full" style={{ width: `${(khatma / 604) * 100}%` }} />
        </div>
      </Card>
    </div>
  );
}

export function FaithPage() {
  const [tab, setTab] = useState<Tab>('prayer');
  const prayersOn = useFaithStore((s) => s.prayersOn);
  const active = !prayersOn && tab === 'prayer' ? 'quran' : tab;
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'prayer', label: tr('الصلاة') },
    { id: 'quran', label: tr('القرآن') },
    { id: 'adhkar', label: tr('الأذكار') },
    { id: 'tasbih', label: tr('التسبيح') },
    { id: 'stats', label: tr('إحصائياتي') },
  ];
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('ديني')}>
        <Pills<Tab> label={tr('القسم')} value={active} onChange={setTab} options={tabs.filter((t) => prayersOn || t.id !== 'prayer')} />
      </PageHeader>
      {active === 'prayer' && <PrayerTab />}
      {active === 'quran' && <QuranTab />}
      {active === 'adhkar' && <AdhkarTab />}
      {active === 'tasbih' && <TasbihTab />}
      {active === 'stats' && <StatsTab />}
    </div>
  );
}
