/**
 * لوحة المتصدرين: مستواك وتحديات أسبوعك على جهازك، والمشاركة مع المستخدمين اختيارية (الاسم والدولة والصورة والنقاط فقط).
 */
import { useEffect, useMemo, useState } from 'react';
import { Bot, Check, Crown, Gift, ImagePlus, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { Avatar, TitleTag } from '@/components/PlayerBadge';
import { Card, PageHeader, Pills } from '@/components/ui';
import { LEADERBOARD_URL } from '@/data/project';
import { RIVALS } from '@/data/rivals';
import { lang, tr } from '@/lib/i18n';
import { levelOf, weeklyChallenges } from '@/lib/weekly';
import { toJpeg } from '@/lib/toJpeg';
import { useAppStore } from '@/store/useAppStore';
import { leaderboardScore, useGamificationStore } from '@/store/useGamificationStore';
import { useLifeStore } from '@/store/useLifeStore';
import { fetchTop, useLeaderboardStore, type Player } from '@/store/useLeaderboardStore';
import { useSessionLogStore } from '@/store/useSessionLogStore';
import { useTaskStore } from '@/store/useTaskStore';
import { useUiStore } from '@/store/useUiStore';

// shortcut: قائمة دول ثابتة (ISO 3166)، الأسماء من المتصفح بلغة الواجهة
const CODES =
  'AE AF AL AM AO AR AT AU AZ BA BD BE BF BG BH BJ BN BO BR BY CA CD CF CG CH CI CL CM CN CO CR CU CY CZ DE DJ DK DO DZ EC EE EG ER ES ET FI FR GA GB GE GH GM GN GR GT HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KR KW KZ LA LB LK LR LT LU LV LY MA MD ME MG MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM PA PE PH PK PL PS PT PY QA RO RS RU RW SA SD SE SG SI SK SL SN SO SS SV SY TD TG TH TJ TM TN TR TW TZ UA UG US UY UZ VE VN YE ZA ZM ZW'.split(' ');
const names = new Intl.DisplayNames([lang], { type: 'region' });
export const countryName = (c: string) => (c === 'ZZ' ? tr('بلد مخفي') : c ? (names.of(c) ?? c) : '');

function JoinCard() {
  const lb = useLeaderboardStore();
  const profileName = useLifeStore((s) => s.profile.name);
  const [busy, setBusy] = useState(false);
  const countries = useMemo(() => CODES.map((c) => ({ c, n: countryName(c) })).sort((a, b) => a.n.localeCompare(b.n, lang)), []);
  useEffect(() => {
    if (!lb.name && profileName) lb.set({ name: profileName.slice(0, 24) });
  }, [lb, profileName]);

  const pickAvatar = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      try {
        lb.set({ avatar: (await toJpeg(url, 128, 0.8)).url });
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    input.click();
  };

  return (
    <Card>
      <span className="ft-section-title">{lb.joined ? tr('ملفك في اللوحة') : tr('انضم إلى لوحة المتصدرين')}</span>
      <ul className="text-muted flex list-disc flex-col gap-1 ps-5 text-[13px] leading-relaxed">
        <li>{tr('الانضمام اختياري. لا يظهر للآخرين إلا اسمك ودولتك ومجموع نقاطك، وصورتك إن أردت.')}</li>
        <li>{tr('مهامك ومشاريعك وأوقاتك ودفترك لا تُرسل أبداً ولا يراها أحد.')}</li>
        <li>{tr('النقاط = كل ما كسبته ناقص خصومات كسر القفل. صرفها على الجوائز لا يُنقص ترتيبك.')}</li>
        <li>{tr('لا تريد أن تظهر صورتك؟ فعّل «أخفِ صورتي».')}</li>
      </ul>
      <label className="flex items-center gap-2 text-[13.5px]">
        <input type="checkbox" checked={lb.hidden} onChange={(e) => lb.set({ hidden: e.target.checked })} />
        {tr('أخفِ صورتي')}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="ft-btn h-auto! p-1!" onClick={pickAvatar} aria-label={tr('صورتك')}>
          {lb.avatar ? <Avatar src={lb.avatar} size={52} /> : <span className="grid h-[52px] w-[52px] place-items-center"><ImagePlus size={20} /></span>}
        </button>
        <input className="ft-input w-52!" dir="auto" maxLength={24} value={lb.name} placeholder={tr('اسمك في اللوحة')} aria-label={tr('اسمك في اللوحة')} onChange={(e) => lb.set({ name: e.target.value })} />
        <select className="ft-input w-52!" value={lb.country} aria-label={tr('دولتك')} onChange={(e) => lb.set({ country: e.target.value })}>
          <option value="">{tr('دولتك')}</option>
          {countries.map(({ c, n }) => (
            <option key={c} value={c}>
              {n}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="ft-btn ft-btn-primary"
          disabled={busy || !lb.name.trim() || !lb.country}
          onClick={async () => {
            setBusy(true);
            const err = await (lb.joined ? lb.sync(true).then(() => null) : lb.join());
            setBusy(false);
            useAppStore.getState().notify(err ? tr('تعذّر الاتصال بلوحة المتصدرين. حاول لاحقاً.') : tr('تم الحفظ في لوحة المتصدرين'), err ? 'warn' : 'ok');
          }}
        >
          {busy && <Loader2 size={15} className="animate-spin" />}
          {lb.joined ? tr('حفظ') : tr('انضم')}
        </button>
        {lb.joined && (
          <button type="button" className="ft-btn ft-btn-ghost" onClick={() => void lb.leave()}>
            <LogOut size={15} />
            {tr('اخرج من اللوحة')}
          </button>
        )}
      </div>
    </Card>
  );
}

const Bar = ({ ratio }: { ratio: number }) => (
  <span className="bg-hover block h-2 overflow-hidden rounded-full">
    <span className="bg-accent block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(1, ratio) * 100}%` }} />
  </span>
);

function LevelCard({ score }: { score: number }) {
  const lb = useLeaderboardStore();
  const { title, frame } = useGamificationStore((s) => s.equipped);
  const openModal = useAppStore((s) => s.openModal);
  const { level, from, to } = levelOf(score);
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Avatar src={lb.avatar || null} size={60} frame={frame} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[18px] font-semibold">{tr('المستوى {0}', level)}</span>
            <TitleTag value={title} />
          </div>
          <Bar ratio={(score - from) / (to - from)} />
          <span className="text-muted text-[12.5px]">{tr('بقي {0} نقطة للمستوى {1}', to - score, level + 1)}</span>
        </div>
        <button type="button" className="ft-btn" onClick={() => openModal('shop')}>
          <Gift size={15} className="text-accent" />
          {tr('الألقاب والإطارات')}
        </button>
      </div>
    </Card>
  );
}

function WeekCard() {
  const entries = useSessionLogStore((s) => s.entries);
  const tasks = useTaskStore((s) => s.tasks);
  const grants = useGamificationStore((s) => s.grants);
  const list = weeklyChallenges(entries, tasks);
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <span className="ft-section-title">{tr('تحديات الأسبوع')}</span>
        <span className="text-faint text-[12px]">{tr('تتجدد كل يوم سبت')}</span>
      </div>
      <ul className="flex flex-col gap-3">
        {list.map((c) => (
          <li key={c.key} className="flex items-center gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex justify-between gap-2 text-[13.5px]">
                <span>{tr(c.label)}</span>
                <span className="text-muted ft-mono text-[12.5px]" dir="ltr">
                  {c.have} / {c.need}
                </span>
              </div>
              <Bar ratio={c.have / c.need} />
            </div>
            {c.key in grants ? (
              <span className="text-ok flex w-28 items-center justify-center gap-1.5 text-[13px]">
                <Check size={15} />
                {tr('استلمتها')}
              </span>
            ) : (
              <button
                type="button"
                className={`ft-btn w-28 ${c.have >= c.need ? 'ft-btn-primary' : ''}`}
                disabled={c.have < c.need}
                onClick={() => {
                  useGamificationStore.getState().grant(c.key, c.points, tr('تحدي الأسبوع: {0}', tr(c.label)));
                  useAppStore.getState().notify(tr('أحسنت! كسبت {0} نقطة', c.points), 'ok');
                }}
              >
                {tr('+{0} نقطة', c.points)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

interface Row {
  key: string;
  name: string;
  score: number;
  /** ترتيب الخادم الحقيقي؛ فارغ للافتراضيين ولمن لم ينضم */
  rank?: number;
  sub: string;
  avatar: string | null;
  kind: 'me' | 'real' | 'virtual';
}

export function LeaderboardPage() {
  const lb = useLeaderboardStore();
  const score = useGamificationStore((s) => leaderboardScore(s));
  const equipped = useGamificationStore((s) => s.equipped);
  const hideRivals = useUiStore((s) => s.hideRivals);
  const profileName = useLifeStore((s) => s.profile.name);
  const [scope, setScope] = useState<'world' | 'country'>('world');
  const [list, setList] = useState<Player[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    setList(null);
    await lb.sync(true);
    try {
      setList(await fetchTop(scope === 'country' && lb.country ? lb.country : undefined));
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    if (LEADERBOARD_URL) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const myKey = lb.id.slice(0, 8);
  const rows: Row[] = (list ?? []).map((p) => ({
    key: p.key + p.rank,
    name: p.name === 'Anonymous' && p.country === 'ZZ' ? tr('لاعب مجهول') : p.name,
    score: p.score,
    rank: p.rank,
    sub: countryName(p.country),
    avatar: p.avatar,
    kind: lb.joined && p.key === myKey ? 'me' : 'real',
  }));
  if (!rows.some((r) => r.kind === 'me')) rows.push({ key: 'me', name: lb.name || profileName || tr('أنت'), score, rank: lb.joined ? (lb.me?.rank ?? undefined) : undefined, sub: lb.joined ? countryName(lb.country) : tr('أنت، على جهازك فقط'), avatar: lb.avatar || null, kind: 'me' });
  const rivals = !hideRivals && scope === 'world';
  if (rivals) rows.push(...RIVALS.map(([name, s]): Row => ({ key: name, name: tr(name), score: s, sub: tr('منافس افتراضي، ليس شخصاً حقيقياً'), avatar: null, kind: 'virtual' })));
  rows.sort((a, b) => b.score - a.score || (a.rank ?? 1e9) - (b.rank ?? 1e9));
  const next = rows[rows.findIndex((r) => r.kind === 'me') - 1];

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('لوحة المتصدرين')} subtitle={tr('نقاطك الآن: {0}', score)}>
        {LEADERBOARD_URL && (
          <>
            <Pills<'world' | 'country'> label={tr('النطاق')} value={scope} onChange={setScope} options={[{ id: 'world', label: tr('العالم') }, { id: 'country', label: lb.country ? countryName(lb.country) : tr('دولتي'), disabled: !lb.country }]} />
            <button type="button" className="ft-btn" onClick={() => void load()} aria-label={tr('تحديث')}>
              <RefreshCw size={15} />
            </button>
          </>
        )}
      </PageHeader>
      <div className="grid shrink-0 grid-cols-2 items-start gap-4 max-[1000px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-4">
          <LevelCard score={score} />
          <WeekCard />
          {lb.joined && lb.me?.rank && (
            <Card className="flex-row! items-center gap-4">
              <Crown size={22} className="text-accent" />
              <span className="text-[16px] font-semibold">{tr('ترتيبك: #{0} من {1}', lb.me.rank, lb.me.total ?? 0)}</span>
              {lb.me.countryRank && <span className="text-muted">{tr('في {0}: #{1}', countryName(lb.country), lb.me.countryRank)}</span>}
            </Card>
          )}
          {LEADERBOARD_URL && <JoinCard />}
        </div>
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ft-section-title">{tr('السباق')}</span>
            <label className="text-muted flex items-center gap-2 text-[12.5px]">
              <input type="checkbox" checked={!hideRivals} onChange={(e) => useUiStore.getState().set({ hideRivals: !e.target.checked })} />
              {tr('أظهر المنافسين الافتراضيين')}
            </label>
          </div>
          {next && <p className="text-muted text-[13px]">{tr('بقي لك {0} نقطة لتتجاوز «{1}»', next.score - score + 1, next.name)}</p>}
          {failed && <p className="text-muted text-[13px]">{tr('تعذّر الاتصال بلوحة المتصدرين. حاول لاحقاً.')}</p>}
          {LEADERBOARD_URL && !list && !failed && <Loader2 className="text-muted mx-auto animate-spin" />}
          <ol className="flex flex-col">
            {rows.map((p) => (
              <li key={p.key} className={`border-line flex items-center gap-3 border-b py-2.5 last:border-b-0 ${p.kind === 'me' ? 'bg-accent-soft rounded-lg px-2' : ''}`}>
                <span className={`ft-mono grid w-8 place-items-center text-[15px] ${p.rank && p.rank <= 3 ? 'text-accent font-bold' : 'text-muted'}`}>{p.rank ?? '–'}</span>
                {p.kind === 'virtual' ? (
                  <span className="bg-hover text-faint grid h-9 w-9 shrink-0 place-items-center rounded-full">
                    <Bot size={18} />
                  </span>
                ) : (
                  <Avatar src={p.avatar} frame={p.kind === 'me' ? equipped.frame : undefined} />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[14.5px]" dir="auto">{p.name}</span>
                    {p.kind === 'me' && <TitleTag value={equipped.title} />}
                  </span>
                  <span className="text-faint text-[12px]">{p.sub}</span>
                </span>
                <span className="ft-mono text-[15px] font-semibold">{p.score}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
