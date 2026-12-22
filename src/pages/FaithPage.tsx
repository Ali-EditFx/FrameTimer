/** الدين: الصلاة، القرآن، الأذكار، التسبيح، والإحصائيات. النصوص من المصدر كما هي، لا تتعدل باليد. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookOpen, Check, ChevronLeft, ChevronRight, Download, Loader2, MapPin, Minus, Pause, Play, Plus, Repeat, RotateCcw, Search, Settings2, Square, Trash2, Undo2, Volume2 } from 'lucide-react';
import { Ico } from '@/components/Icons';
import { DHIKR_GROUPS, type AyahRange, type DhikrGroup } from '@/data/duas';
import { CitySearch } from '@/components/CitySearch';
import { CountUp } from '@/components/CountUp';
import { BackButton, Card, Empty, Modal, PageHeader, Pills } from '@/components/ui';
import { Switch } from '@/components/FocusLockMenu';
import adhkarData from '@/data/adhkar.json';
import hisnData from '@/data/hisn.json';
import { JUZ_START, PAGE_START, RECITERS, SHEETS, sheetOf, SURAH_START, TOTAL_AYAT } from '@/data/quranMeta';
import { ft } from '@/lib/bridge';
import { transit } from '@/lib/transition';
import { clockTime, duration, k, lang, tr } from '@/lib/i18n';
import { METHODS, nextPrayer, PRAYER_LABEL, prayerTimes } from '@/lib/prayer';
import { BUILTIN_ADHAN, playAdhan, stopAdhan, useAdhan } from '@/hooks/useLifeBridge';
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

/* ---------------------------------------------------------------- الصلاة */

function PlacePicker({ onClose }: { onClose(): void }) {
  const f = useFaithStore();
  const [lat, setLat] = useState(String(f.place?.lat ?? ''));
  const [lng, setLng] = useState(String(f.place?.lng ?? ''));
  const [q, setQ] = useState('');
  const valid = lat !== '' && lng !== '' && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180;
  return (
    <Modal label={tr('وين أنت؟')} onClose={onClose}>
      <CitySearch value={f.place} onPick={(place) => (f.set({ place }), onClose())} />
      <p className="text-muted text-[12.5px]">{tr('لم تجد مدينتك؟ اكتب إحداثياتها (تظهر في خرائط Google بالزر الأيمن).')}</p>
      <div className="flex gap-2">
        <input className="ft-input" dir="auto" value={q} placeholder={tr('اسم المكان')} aria-label={tr('اسم المكان')} onChange={(e) => setQ(e.target.value)} />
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
  const trying = useAdhan((s) => s.playing);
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
        </Card>
        <Card>
          <span className="ft-section-title">{tr('وقت الأذان')}</span>
          <Pills<AdhanMode> label={tr('وقت الأذان')} value={f.adhan} onChange={(adhan) => f.set({ adhan })} options={[{ id: 'sound', label: tr('أذان') }, { id: 'tone', label: tr('نغمة هادئة') }, { id: 'notify', label: tr('إشعار بس') }, { id: 'off', label: tr('بدون') }]} />
          {f.adhan === 'sound' && (
            <div className="flex flex-wrap items-center gap-2">
              <select className="ft-input w-56!" aria-label={tr('صوت الأذان')} value={BUILTIN_ADHAN.some((b) => b.id === f.adhanFile) || !f.adhanFile ? f.adhanFile || BUILTIN_ADHAN[0].id : 'own'} onChange={async (e) => { if (e.target.value !== 'own') return f.set({ adhanFile: e.target.value }); const p = await ft?.extras.pickSound(); if (p) f.set({ adhanFile: p }); }}>
                {BUILTIN_ADHAN.map((b) => <option key={b.id} value={b.id}>{tr(b.label)}</option>)}
                <option value="own">{tr('ملف من جهازي…')}</option>
              </select>
              <span className="text-faint text-[12px]">{tr('كل التسجيلات بترخيص حر من Wikimedia Commons وFreesound. ولأي مؤذن آخر اختر ملفاً من جهازك.')}</span>
            </div>
          )}
          {(f.adhan === 'sound' || f.adhan === 'tone') && (
            <div className="flex items-center gap-2">
              <button type="button" className={`ft-btn h-8! ${trying ? 'ft-btn-primary' : ''}`} onClick={() => (trying ? stopAdhan() : playAdhan())}>
                {trying ? <Square size={12} /> : <Play size={13} />}
                {trying ? tr('أوقف الأذان') : tr('استمع')}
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

/** تفسير آية (التفسير الميسر، مجمع الملك فهد) عبر api.alquran.cloud، يُحفظ بالذاكرة */
const tafsirCache = new Map<string, string>();
async function fetchTafsir(surah: number, ayah: number): Promise<string> {
  const key = `${surah}:${ayah}`;
  if (tafsirCache.has(key)) return tafsirCache.get(key)!;
  const res = await fetch(`https://api.alquran.cloud/v1/ayah/${key}/ar.muyassar`, { signal: AbortSignal.timeout(10_000) });
  const text = ((await res.json()) as { data?: { text?: string } }).data?.text ?? '';
  if (text) tafsirCache.set(key, text);
  return text;
}

function AyahMenu({ surah, ayah, abs, onClose }: { surah: number; ayah: number; abs: number; onClose(): void }) {
  const f = useFaithStore();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const marked = f.bookmarks.includes(abs);
  useEffect(() => {
    void fetchTafsir(surah, ayah).then(setText).catch(() => setFailed(true));
  }, [surah, ayah]);
  return (
    <Modal label={tr('الآية {0}', ayah)} onClose={onClose}>
      <span className="ft-section-title">{tr('التفسير الميسر')}</span>
      {failed ? (
        <p className="text-muted text-[13.5px]">{tr('التفسير يحتاج اتصالاً بالإنترنت. حاول لاحقاً.')}</p>
      ) : text === null ? (
        <Loader2 className="text-muted animate-spin" />
      ) : (
        <p className="ft-scripture text-[17px]! leading-loose select-text" dir="rtl" lang="ar">{text}</p>
      )}
      <p className="text-faint text-[11.5px]">{tr('المصدر: التفسير الميسر، مجمع الملك فهد لطباعة المصحف الشريف، عبر واجهة alquran.cloud المفتوحة.')}</p>
      <button type="button" className={`ft-btn self-start ${marked ? 'text-accent!' : ''}`} onClick={() => f.toggleBookmark(abs)}>
        <Bookmark size={15} />
        {marked ? tr('أزل العلامة') : tr('ضع علامة على هذه الآية')}
      </button>
    </Modal>
  );
}

/** دقيقة القراءة الأدنى لكل صفحة حتى تنحسب «مقروءة» (يمنع تقليب المصحف كله بثواني) */
const MIN_PAGE_SECONDS = 20;
/** حجم خط الورقة بالبكسل: أكبر حجم تظهر به كاملة بلا تمرير */
const FONT = { min: 9, max: 38 };

/** ورقة واحدة (ترقيم مصحف المدينة 604 صفحات) بإطار المصحف الورقي، لسورة واحدة، وتظهر كاملة دائماً */
function MushafPage({ q, sheet, side, onAyah, reciting }: { q: Surah[]; sheet: number; side: 'right' | 'left'; onAyah(s: number, a: number, abs: number): void; reciting: number | null }) {
  const f = useFaithStore();
  const { page, start, end } = SHEETS[sheet];
  const { surah: s, ayah: from } = ayahRef(start);
  const juz = JUZ_START.filter((j) => j <= start).length;
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current;
      const el = text.current;
      if (!b || !el || !b.clientHeight) return;
      const css = getComputedStyle(b);
      const room = b.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
      let lo = FONT.min;
      let hi = FONT.max;
      while (hi - lo > 0.25) {
        const mid = (lo + hi) / 2;
        el.style.fontSize = `${mid}px`;
        if (el.offsetHeight <= room) lo = mid;
        else hi = mid;
      }
      el.style.fontSize = `${lo}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [sheet]);
  const num = (n: number) => n.toLocaleString('ar-EG', { useGrouping: false });
  return (
    <div className="ft-leaf flex min-h-0 min-w-0 flex-1 flex-col rounded-md p-1.5 shadow-[0_6px_24px_rgba(0,0,0,.35)]" data-side={side} style={{ background: 'linear-gradient(135deg,#1f6b4a,#c9a44c 50%,#1f6b4a)' }}>
      <div className="flex min-h-0 flex-1 flex-col rounded-[3px] border-[3px] border-double border-[#b8933a] bg-[#fbf6e6] text-[#1f1a12]">
        <div className="flex items-center justify-between px-4 pt-2 text-[13px] text-[#6b5326]" dir="rtl" lang="ar">
          <span>{tr('الجزء {0}', num(juz))}</span>
          <span>{q[s].name}</span>
        </div>
        <div ref={box} className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-6 py-2" dir="rtl" lang="ar">
          <div ref={text} className="flow-root">
              {from === 0 && (
                <div className="mb-[0.4em] flex flex-col items-center gap-[0.2em]">
                  <span className="ft-scripture rounded-md border-2 border-[#1f6b4a] bg-[#e7f1e2] px-10 text-[1em]! leading-[1.7]! text-[#1f4f37]">{q[s].name}</span>
                  {/* البسملة آية بالفاتحة، وما تنكتب بأول التوبة */}
                  {s !== 0 && s !== 8 && <span className="ft-scripture text-[1em]!">{q[0].v[0]}</span>}
                </div>
              )}
              <p className="ft-scripture text-justify text-[1em]! leading-[2.05]! text-[#1f1a12]! select-text">
                {q[s].v.slice(from, from + end - start).map((t, i) => {
                  const abs = start + i;
                  const marked = f.bookmarks.includes(abs);
                  const now = abs === reciting;
                  return (
                    <span
                      key={abs}
                      data-now={now || undefined}
                      className={`ft-ayah ${now ? 'bg-[#cdeed6]' : marked ? 'bg-[#f7e6b0]' : ''}`}
                    >
                      {t}{' '}
                      <button type="button" className="mx-0.5 text-[0.8em] text-[#1f6b4a] hover:text-[#b8933a]" title={tr('التفسير والعلامة')} aria-label={tr('تفسير الآية {0}', from + i + 1)} onClick={() => onAyah(s + 1, from + i + 1, abs)}>
                        ﴿{num(from + i + 1)}﴾
                      </button>{' '}
                    </span>
                  );
                })}
              </p>
          </div>
        </div>
        <div className="pb-1.5 text-center text-[13px] text-[#6b5326]">{num(page + 1)}</div>
      </div>
    </div>
  );
}

/** يفتح الورقة التي فيها الآية، ويقلب إليها بالحركة إن لم تكن ظاهرة */
function openAyah(ayah: number) {
  const st = useFaithStore.getState();
  const from = sheetOf(st.quranAt) >> 1;
  const to = sheetOf(ayah) >> 1;
  if (from === to) return st.set({ quranAt: ayah });
  transit(to > from ? 'leaf-next' : 'leaf-prev', () => st.set({ quranAt: ayah }));
}

/** المصحف ككتاب مفتوح: ورقتان، وتقليب من الأطراف */
function Reader({ q }: { q: Surah[] }) {
  const f = useFaithStore();
  const last = SHEETS.length - 1;
  const at = sheetOf(f.quranAt);
  const right = at - (at % 2);
  const left = Math.min(last, right + 1);
  const page = SHEETS[at].page;
  /** الصفحات التي تكتمل قراءتها هنا (صفحة فيها أكثر من سورة تُحسب عند ورقتها الأخيرة) */
  const ends = [...new Set([right, left])].filter((i) => SHEETS[i].page !== SHEETS[i + 1]?.page).map((i) => SHEETS[i].page);
  const [seconds, setSeconds] = useState(0);
  const [ayah, setAyah] = useState<{ s: number; a: number; abs: number } | null>(null);
  const lastActive = useRef(Date.now());
  // متابعة التلاوة: تظليل الآية التي يقرؤها الشيخ وقلب الصفحة معه
  const follow = f.follow;
  const playSurah = useQuranPlayer((s) => s.surah);
  const playAyah = useQuranPlayer((s) => s.ayah);
  const reciting = follow && playSurah && playAyah ? SURAH_START[playSurah - 1] + playAyah - 1 : null;
  // تشغيل سورة ينقلك إلى أولها فوراً، ثم يقلب مع كل آية جديدة، فلا يمنعك من تصفح ورقة أخرى بيدك
  const target = reciting ?? (follow && playSurah ? SURAH_START[playSurah - 1] : null);
  useEffect(() => {
    if (target != null) openAyah(target);
  }, [target]);
  const turn = (i: number) => {
    if (i >= 0 && i <= last) openAyah(SHEETS[i].start);
  };
  const goPage = (p: number) => {
    if (p >= 0 && p < PAGE_START.length) openAyah(PAGE_START[p]);
  };

  // مؤقت القراءة: يعدّ بس والنافذة ظاهرة ومستخدمة (حركة خلال آخر 3 دقائق)
  useEffect(() => {
    setSeconds(0);
    const bump = () => (lastActive.current = Date.now());
    window.addEventListener('pointermove', bump);
    window.addEventListener('keydown', bump);
    window.addEventListener('wheel', bump);
    let pending = 0;
    const surahs = [...new Set([right, left].map((i) => ayahRef(SHEETS[i].start).surah))];
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible' || !document.hasFocus() || Date.now() - lastActive.current > 180_000) return;
      setSeconds((s) => s + 1);
      if (++pending >= 15) (useFaithStore.getState().addReading(pending, surahs), (pending = 0));
    }, 1000);
    return () => {
      clearInterval(id);
      if (pending) useFaithStore.getState().addReading(pending, surahs);
      window.removeEventListener('pointermove', bump);
      window.removeEventListener('keydown', bump);
      window.removeEventListener('wheel', bump);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [right]);

  const done = f.pages[todayKey()] ?? [];
  const need = MIN_PAGE_SECONDS * ends.filter((p) => !done.includes(p)).length;
  const wait = Math.max(0, need - seconds);
  const markBoth = () => {
    for (const p of ends) if (!(useFaithStore.getState().pages[todayKey()] ?? []).includes(p)) f.togglePage(p);
    turn(right + 2);
  };
  const Edge = ({ side }: { side: 'next' | 'prev' }) => {
    const disabled = side === 'next' ? left >= last : right === 0;
    // كتاب عربي: التالي على اليسار
    const onLeft = side === 'next';
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={side === 'next' ? tr('الصفحتان التاليتان') : tr('الصفحتان السابقتان')}
        className={`absolute inset-y-3 z-10 grid w-12 place-items-center rounded-md opacity-0 transition-opacity hover:bg-black/25 hover:opacity-100 focus-visible:opacity-100 disabled:hidden ${onLeft ? 'left-0' : 'right-0'}`}
        onClick={() => turn(side === 'next' ? right + 2 : right - 2)}
      >
        {onLeft ? <ChevronLeft size={30} className="text-white drop-shadow" /> : <ChevronRight size={30} className="text-white drop-shadow" />}
      </button>
    );
  };

  return (
    <section className="ft-glass flex min-h-0 flex-col" aria-label={tr('المصحف')}>
      <div className="border-line flex items-center gap-2 border-b p-3 text-[13px]">
        <span className="text-muted">{tr('وقت القراءة هنا: {0}', duration(seconds / 60))}</span>
        <span className="flex-1" />
        <label className="text-muted flex items-center gap-1.5" title={tr('يفتح السورة التي تشغّلها، ويظلّل الآية التي يتلوها القارئ، ويقلب الصفحة معه')}>
          <input type="checkbox" checked={follow} onChange={(e) => f.set({ follow: e.target.checked })} />
          {tr('تابع التلاوة')}
        </label>
        <label className="text-muted flex items-center gap-1.5">
          {tr('صفحة')}
          <input className="ft-input h-8! w-16! text-center" type="number" min={1} max={604} key={page} defaultValue={page + 1} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={(e) => +e.target.value !== page + 1 && goPage(Math.round(+e.target.value) - 1)} />
        </label>
      </div>
      <div className="relative flex min-h-0 flex-1 gap-1 p-3" dir="rtl">
        <Edge side="prev" />
        <MushafPage key={right} side="right" q={q} sheet={right} reciting={reciting} onAyah={(s, a, abs) => setAyah({ s, a, abs })} />
        {left !== right && <MushafPage key={left} side="left" q={q} sheet={left} reciting={reciting} onAyah={(s, a, abs) => setAyah({ s, a, abs })} />}
        <Edge side="next" />
      </div>
      <div className="border-line flex items-center gap-2 border-t p-3">
        <button type="button" className="ft-btn" disabled={right === 0} onClick={() => turn(right - 2)}>
          <ChevronRight size={16} className="ltr:rotate-180" />
          {tr('السابقتان')}
        </button>
        <span className="text-faint flex-1 text-center text-[12px]">
          {need === 0 && ends.length ? tr('قرأت هاتين الصفحتين اليوم') : wait > 0 ? tr('تُحسب الصفحتان مقروءتين بعد {0} ثانية من القراءة', wait) : tr('جاهزتان للتسجيل')}
        </span>
        <button type="button" className="ft-btn ft-btn-primary" disabled={left >= last && need === 0 ? true : wait > 0} onClick={markBoth}>
          {tr('أنهيتهما، التاليتان')}
          <ChevronLeft size={16} className="ltr:rotate-180" />
        </button>
      </div>
      {ayah && <AyahMenu surah={ayah.s} ayah={ayah.a} abs={ayah.abs} onClose={() => setAyah(null)} />}
    </section>
  );
}

/** المصحف بملء النافذة، والخروج بزر الرجوع أو Esc */
export function QuranPage() {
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

  // بالنافذة الصغيرة يبدأ الفهرس مطوياً حتى يكبر خط المصحف
  const [index, setIndex] = useState(() => window.innerWidth >= 1300);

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
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-line bg-panel flex items-center gap-2 border-b px-3 py-2">
        <BackButton />
        <h1 className="text-[18px] font-semibold">{tr('القرآن الكريم')}</h1>
        <span className="text-muted text-[14px]">{surahName(q, at)}</span>
        <span className="flex-1" />
        <button type="button" className="ft-btn" aria-pressed={index} onClick={() => setIndex(!index)}>
          <BookOpen size={15} />
          {index ? tr('أخفِ الفهرس') : tr('الفهرس والقرّاء')}
        </button>
      </header>
      <div className={`grid min-h-0 flex-1 gap-3 p-3 ${index ? 'grid-cols-[280px_minmax(0,1fr)]' : 'grid-cols-1'}`}>
      {index && <aside className="ft-glass flex min-h-0 flex-col gap-2.5 p-3">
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
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-start" onClick={() => openAyah(SURAH_START[s.n - 1])}>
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
                <button type="button" className={`hover:bg-hover flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-[14px] ${f.quranAt >= a && f.quranAt < (JUZ_START[i + 1] ?? TOTAL_AYAT) ? 'bg-accent-soft' : ''}`} onClick={() => openAyah(a)}>
                  <span className="flex-1">{tr('الجزء {0}', i + 1)}</span>
                  <span className="text-faint text-[12px]">{surahName(q, ayahRef(a).surah + 1)} {ayahRef(a).ayah + 1}</span>
                </button>
              </li>
            ))}
          {list === 'marks' &&
            (f.bookmarks.length ? (
              f.bookmarks.map((a) => (
                <li key={a} className="hover:bg-hover flex items-center rounded-lg">
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-start text-[14px]" onClick={() => openAyah(a)}>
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
      </aside>}
      <Reader q={q} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- الأذكار */

interface Dhikr {
  text: string;
  count: number;
  /** من أين: باب من حصن المسلم، أو سورة وآية */
  src: string;
  ayah?: boolean;
}
const ayahSrc = (q: Surah[], [s, from, to]: AyahRange) => `${tr('سورة {0}', surahName(q, s))} · ${to ? `${from}-${to}` : from}`;

/** أذكار الباب بترتيب ثابت: القائمة الأصلية أولاً حتى لا تختلط العدّادات المحفوظة */
function dhikrOf(g: DhikrGroup, q: Surah[] | null): Dhikr[] {
  return [
    ...(g.base ? adhkarData[g.base].map((x) => ({ ...x, src: tr('حصن المسلم') })) : []),
    ...(g.chapters ?? []).flatMap((id) => {
      const c = hisnData.find((x) => x.id === id);
      return (c?.items ?? []).map((x) => ({ ...x, src: `${tr('حصن المسلم')} · ${c!.title}` }));
    }),
    ...(q ? (g.ayat ?? []).map((r) => ({ text: q[r[0] - 1].v.slice(r[1] - 1, r[2] ?? r[1]).join(' ۝ '), count: 1, src: ayahSrc(q, r), ayah: true })) : []),
  ];
}
const bare = (t: string) => t.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function AdhkarTab() {
  const f = useFaithStore();
  const q = useQuran();
  const [id, setId] = useState(new Date().getHours() < 14 ? 'morning' : 'evening');
  const [find, setFind] = useState('');
  const [size, setSize] = useState(24);
  const all = useMemo(() => [...DHIKR_GROUPS, ...hisnData.map((c): DhikrGroup => ({ id: `hisn-${c.id}`, label: c.title, icon: 'book', chapters: [c.id] }))], []);
  const group = all.find((g) => g.id === id) ?? all[0];
  // الصباح والمساء من نفس المصدر (صيغة المساء بين قوسين بالنص) ⇒ عدّاد منفصل لكل واحد،
  // ونخفي ما يخص الوقت الآخر فقط. الفهرس الأصلي يبقى حتى لا تختلط العدّادات.
  const evening = id === 'evening';
  const key = id === 'morning' ? 'morning-am' : evening ? 'morning-pm' : id;
  const source = useMemo(() => dhikrOf(group, q), [group, q]);
  const only = (t: string, word: string) => t.replace(/[\u064B-\u0652\u0670]/g, '').includes(`إذا ${word})`);
  const items = source.map((x, i) => ({ ...x, i })).filter((x) => (id === 'morning' ? !only(x.text, 'أمسى') : evening ? !only(x.text, 'أصبح') : true));
  const counts = f.adhkar[adhkarKey(key)] ?? [];
  const doneCount = items.filter((x) => (counts[x.i] ?? 0) >= x.count).length;
  const [cur, setCur] = useState(0);
  // يبدأ من أول ذكر ما خلص
  useEffect(() => setCur(Math.max(0, items.findIndex((x) => (counts[x.i] ?? 0) < x.count))), [id, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const complete = items.length > 0 && doneCount === items.length;
  useEffect(() => {
    // الأبواب الكثيرة بدون نقاط حتى لا تصير مزرعة نقاط
    if (complete && group.base) useGamificationStore.getState().grant(`adhkar:${adhkarKey(key)}`, ADHKAR_POINTS, tr('أذكار كاملة'));
  }, [complete, key, group]);
  const word = bare(find.trim());
  const found = word.length > 1 ? all.filter((g) => bare(tr(g.label)).includes(word) || (g.id.startsWith('hisn-') && dhikrOf(g, null).some((x) => bare(x.text).includes(word)))).slice(0, 40) : null;
  const at = Math.min(cur, items.length - 1);
  const x = items[at];
  const n = x ? (counts[x.i] ?? 0) : 0;
  const done = !!x && n >= x.count;
  const tap = () => {
    if (!x || done) return;
    f.tapDhikr(key, x.i, x.count, source.length);
    // آخر عدّة ⇒ ينتقل وحده للذكر اللي بعده
    if (n + 1 >= x.count && at < items.length - 1) setTimeout(() => setCur(at + 1), 350);
  };
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[230px_minmax(0,1fr)] gap-4">
      <aside className="ft-glass flex min-h-0 flex-col gap-2 p-3" aria-label={tr('أبواب الأذكار')}>
        <label className="ft-input flex items-center gap-2">
          <Search size={14} className="text-faint shrink-0" />
          <input className="min-w-0 flex-1 bg-transparent outline-none" dir="auto" value={find} placeholder={tr('ابحث في حصن المسلم')} aria-label={tr('ابحث في حصن المسلم')} onChange={(e) => setFind(e.target.value)} />
        </label>
        <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {(found ?? DHIKR_GROUPS).map((g) => (
            <li key={g.id}>
              <button type="button" aria-current={g.id === id} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-[13.5px] ${g.id === id ? 'bg-accent-soft text-accent font-medium' : 'hover:bg-hover'}`} onClick={() => setId(g.id)}>
                <Ico name={g.icon} size={16} />
                <span className="min-w-0 flex-1 truncate">{tr(g.label)}</span>
              </button>
            </li>
          ))}
          {found && !found.length && <li className="text-faint px-2 py-6 text-center text-[13px]">{tr('لا نتيجة لهذه الكلمة.')}</li>}
        </ul>
      </aside>
      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="min-w-0 truncate text-[16px] font-semibold">{tr(group.label)}</span>
          <span className="text-muted shrink-0 text-[13px]">{tr('{0} من {1} أنهيت', doneCount, items.length)}</span>
          <span className="ms-auto flex shrink-0 items-center gap-1">
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('تصغير الخط')} title={tr('تصغير الخط')} disabled={size <= 18} onClick={() => setSize(size - 2)}><Minus size={14} /></button>
            <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('تكبير الخط')} title={tr('تكبير الخط')} disabled={size >= 40} onClick={() => setSize(size + 2)}><Plus size={14} /></button>
            <button type="button" className="ft-btn ft-btn-ghost" disabled={!counts.length} onClick={() => f.resetAdhkar(key)}>
              <RotateCcw size={14} />
              {tr('من جديد')}
            </button>
          </span>
        </div>
        <div className="bg-hover h-1.5 shrink-0 overflow-hidden rounded-full">
          <span className="bg-accent block h-full rounded-full transition-[width] duration-500" style={{ width: `${items.length ? (doneCount / items.length) * 100 : 0}%` }} />
        </div>
        {/* ذكر واحد بالشاشة: أريح للعين، والتنقل بالأسهم أو بالنقاط */}
        {x ? (
          <>
            <div key={`${id}-${at}`} className="ft-glass ft-dhikr flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto px-10 py-7">
              <span className="text-muted text-[13px]">{tr('{0} من {1}', at + 1, items.length)}</span>
              <p className={`ft-scripture my-auto max-w-3xl text-center leading-[2.1]! select-text ${done ? 'opacity-60' : ''}`} style={{ fontSize: size }} dir="rtl" lang="ar">
                {x.ayah ? `﴿${x.text}﴾` : x.text}
              </p>
              <span className="text-faint text-[12.5px]" dir="auto">{x.src}</span>
              <button type="button" className="ft-tap relative grid h-24 w-24 shrink-0 place-items-center rounded-full" aria-label={tr('عدّ')} disabled={done} onClick={tap}>
                <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx="50" cy="50" r="45" fill={done ? 'var(--ft-accent)' : 'var(--ft-accent-soft)'} stroke="var(--ft-border)" strokeWidth="5" />
                  <circle cx="50" cy="50" r="45" fill="none" stroke="var(--ft-accent)" strokeWidth="5" strokeLinecap="round" strokeDasharray={283} strokeDashoffset={283 * (1 - n / x.count)} style={{ transition: 'stroke-dashoffset 250ms var(--ft-ease)' }} />
                </svg>
                {done ? <Check size={30} className="text-accent-fg relative" /> : <span className="ft-mono relative text-[19px] font-semibold" dir="ltr">{n}/{x.count}</span>}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="ft-btn" disabled={at === 0} onClick={() => setCur(at - 1)}>
                <ChevronRight size={16} className="ltr:rotate-180" />
                {tr('السابق')}
              </button>
              <div className="flex flex-1 flex-wrap justify-center gap-1.5">
                {items.map((y, j) => (
                  <button key={y.i} type="button" aria-label={tr('الذكر {0}', j + 1)} className={`h-2.5 w-2.5 rounded-full ${j === at ? 'bg-accent' : (counts[y.i] ?? 0) >= y.count ? 'bg-ok' : 'bg-line-strong'}`} onClick={() => setCur(j)} />
                ))}
              </div>
              <button type="button" className="ft-btn" disabled={at === items.length - 1} onClick={() => setCur(at + 1)}>
                {tr('التالي')}
                <ChevronLeft size={16} className="ltr:rotate-180" />
              </button>
            </div>
          </>
        ) : (
          <Loader2 className="text-muted m-auto animate-spin" />
        )}
        <p className="text-faint text-[12px]">{evening ? tr('النصوص من حصن المسلم. في المساء اقرأ الصيغة المكتوبة بين القوسين «وإذا أمسى قال».') : tr('الأحاديث من كتاب حصن المسلم للشيخ سعيد القحطاني (hisnmuslim.com)، والآيات من المصحف مع رقم السورة والآية.')}</p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- التسبيح */

const PHRASES = ['سُبْحَانَ اللَّهِ', 'الْحَمْدُ لِلَّهِ', 'اللَّهُ أَكْبَرُ', 'لَا إِلَهَ إِلَّا اللَّهُ', 'أَسْتَغْفِرُ اللَّهَ', 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'سُبْحَانَ اللَّهِ الْعَظِيمِ', 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ'];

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
      { id: 'listen', label: tr('دقائق استماع'), get: (d: string) => Math.round((f.listened[d] ?? 0) / 60) },
      { id: 'read', label: tr('دقائق قراءة'), get: (d: string) => Math.round((f.readSeconds?.[d] ?? 0) / 60) },
    ],
    [f.pages, f.prayed, f.tasbih, f.listened, f.readSeconds],
  );
  const khatma = new Set(Object.values(f.pages).flat()).size;
  const q = useQuran();
  const topSurah = Object.entries(f.surahSeconds ?? {}).sort((a, b) => b[1] - a[1])[0];
  const topReciter = Object.entries(f.listenedBy ?? {}).sort((a, b) => b[1] - a[1])[0];
  const totalRead = Object.values(f.readSeconds ?? {}).reduce((a, v) => a + v, 0);
  return (
    <div className="flex flex-col gap-4">
      <Pills<'7' | '30'> label={tr('المدة')} value={span} onChange={setSpan} options={[{ id: '7', label: tr('أسبوع') }, { id: '30', label: tr('شهر') }]} />
      <div className="grid grid-cols-3 gap-4 max-[1150px]:grid-cols-1">
        <Card>
          <span className="text-muted text-[13px]">{tr('مجموع وقت القراءة')}</span>
          <span className="text-[20px] font-semibold">{duration(totalRead / 60)}</span>
        </Card>
        <Card>
          <span className="text-muted text-[13px]">{tr('أكثر سورة قضيت معها وقتاً')}</span>
          <span className="text-[20px] font-semibold">{topSurah ? `${surahName(q, +topSurah[0] + 1)} · ${duration(topSurah[1] / 60)}` : '—'}</span>
        </Card>
        <Card>
          <span className="text-muted text-[13px]">{tr('أكثر قارئ استمعت له')}</span>
          <span className="text-[20px] font-semibold">{topReciter ? `${tr(RECITERS.find((r) => r.id === topReciter[0])?.name ?? topReciter[0])} · ${duration(topReciter[1] / 60)}` : '—'}</span>
        </Card>
      </div>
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
  const active = !prayersOn && tab === 'prayer' ? 'adhkar' : tab;
  const go = useAppStore((s) => s.go);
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
        <Pills<Tab> label={tr('القسم')} value={active} onChange={(t) => (t === 'quran' ? go('quran') : setTab(t))} options={tabs.filter((t) => prayersOn || t.id !== 'prayer')} />
      </PageHeader>
      {active === 'prayer' && <PrayerTab />}
      {active === 'adhkar' && <AdhkarTab />}
      {active === 'tasbih' && <TasbihTab />}
      {active === 'stats' && <StatsTab />}
    </div>
  );
}
