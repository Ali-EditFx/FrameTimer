/** لوحة المتصدرين: اختيارية. الاسم والدولة والصورة والنقاط فقط. */
import { useEffect, useMemo, useState } from 'react';
import { Crown, ImagePlus, Loader2, LogOut, RefreshCw, Trophy, UserRound } from 'lucide-react';
import { Card, Empty, PageHeader, Pills } from '@/components/ui';
import { LEADERBOARD_URL } from '@/data/project';
import { lang, tr } from '@/lib/i18n';
import { toJpeg } from '@/lib/toJpeg';
import { useAppStore } from '@/store/useAppStore';
import { leaderboardScore, useGamificationStore } from '@/store/useGamificationStore';
import { useLifeStore } from '@/store/useLifeStore';
import { fetchTop, useLeaderboardStore, type Player } from '@/store/useLeaderboardStore';

// shortcut: قائمة دول ثابتة (ISO 3166)، الأسماء من المتصفح بلغة الواجهة
const CODES =
  'AE AF AL AM AO AR AT AU AZ BA BD BE BF BG BH BJ BN BO BR BY CA CD CF CG CH CI CL CM CN CO CR CU CY CZ DE DJ DK DO DZ EC EE EG ER ES ET FI FR GA GB GE GH GM GN GR GT HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KR KW KZ LA LB LK LR LT LU LV LY MA MD ME MG MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NZ OM PA PE PH PK PL PS PT PY QA RO RS RU RW SA SD SE SG SI SK SL SN SO SS SV SY TD TG TH TJ TM TN TR TW TZ UA UG US UY UZ VE VN YE ZA ZM ZW'.split(' ');
const names = new Intl.DisplayNames([lang], { type: 'region' });
export const countryName = (c: string) => (c === 'ZZ' ? tr('بلد مخفي') : c ? (names.of(c) ?? c) : '');

const Avatar = ({ src, size = 36 }: { src: string | null; size?: number }) =>
  src ? (
    <img src={src} alt="" className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="bg-hover text-muted grid place-items-center rounded-full" style={{ width: size, height: size }}>
      <UserRound size={size * 0.5} />
    </span>
  );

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

export function LeaderboardPage() {
  const lb = useLeaderboardStore();
  const score = useGamificationStore((s) => leaderboardScore(s));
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

  if (!LEADERBOARD_URL) {
    return (
      <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <PageHeader title={tr('لوحة المتصدرين')} />
        <Empty icon={<Trophy size={28} />} title={tr('لوحة المتصدرين غير مفعّلة في هذه النسخة')} />
      </div>
    );
  }
  const myKey = lb.id.slice(0, 8);
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('لوحة المتصدرين')} subtitle={tr('نقاطك الآن: {0}', score)}>
        <Pills<'world' | 'country'> label={tr('النطاق')} value={scope} onChange={setScope} options={[{ id: 'world', label: tr('العالم') }, { id: 'country', label: lb.country ? countryName(lb.country) : tr('دولتي') }]} />
        <button type="button" className="ft-btn" onClick={() => void load()} aria-label={tr('تحديث')}>
          <RefreshCw size={15} />
        </button>
      </PageHeader>
      {lb.joined && lb.me?.rank && (
        <Card className="flex-row! items-center gap-4">
          <Crown size={22} className="text-accent" />
          <span className="text-[16px] font-semibold">{tr('ترتيبك: #{0} من {1}', lb.me.rank, lb.me.total ?? 0)}</span>
          {lb.me.countryRank && <span className="text-muted">{tr('في {0}: #{1}', countryName(lb.country), lb.me.countryRank)}</span>}
        </Card>
      )}
      <JoinCard />
      <Card>
        {failed ? (
          <p className="text-muted text-[13.5px]">{tr('تعذّر الاتصال بلوحة المتصدرين. حاول لاحقاً.')}</p>
        ) : !list ? (
          <Loader2 className="text-muted mx-auto animate-spin" />
        ) : !list.length ? (
          <p className="text-muted text-[13.5px]">{tr('لا أحد هنا بعد. كن الأول!')}</p>
        ) : (
          <ol className="flex flex-col">
            {list.map((p) => (
              <li key={p.key + p.rank} className={`border-line flex items-center gap-3 border-b py-2.5 last:border-b-0 ${p.key === myKey ? 'bg-accent-soft rounded-lg px-2' : ''}`}>
                <span className={`ft-mono w-8 text-center text-[15px] ${p.rank <= 3 ? 'text-accent font-bold' : 'text-muted'}`}>{p.rank}</span>
                <Avatar src={p.avatar} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14.5px]" dir="auto">{p.name === 'Anonymous' && p.country === 'ZZ' ? tr('لاعب مجهول') : p.name}</span>
                  <span className="text-faint text-[12px]">{countryName(p.country)}</span>
                </span>
                <span className="ft-mono text-[15px] font-semibold">{p.score}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
