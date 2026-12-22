/** ألعابك: من Steam أو من مجلد أو بيدك. اللعبة تعمل من جائزة مفتوحة فقط، ومن هنا تصنع جائزتها. */
import { useEffect, useState } from 'react';
import { Check, Download, FolderOpen, Gamepad2, Gift, ImagePlus, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react';
import { Empty, imageUrl, Modal, PageHeader } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { nSessions, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { createReward, newRewardId, rewardProgress, useRewardStore } from '@/store/useRewardStore';
import { useTaskStore } from '@/store/useTaskStore';
import type { Game } from '@/types/app';

/* ------------------------------------------------------------ مكتبة الألعاب */

function GameEditor({ initial, onClose }: { initial: Game; onClose(): void }) {
  const { saveGame, removeGame } = useRewardStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [g, setG] = useState(initial);
  const isNew = !useRewardStore.getState().games.some((x) => x.id === initial.id);

  return (
    <Modal label={isNew ? tr('لعبة جديدة') : g.name} onClose={onClose}>
      <div className="flex gap-4">
        <div className="flex w-32 shrink-0 flex-col gap-2">
          {g.cover ? <img src={imageUrl(g.cover)} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" /> : <span className="bg-well aspect-[3/4] w-full rounded-lg" />}
          <button
            type="button"
            className="ft-btn h-8! text-[12px]!"
            disabled={!ft}
            onClick={async () => {
              const p = await ft?.games.pickCover(g.id);
              if (p) setG({ ...g, cover: p });
            }}
          >
            <ImagePlus size={14} />
            {tr('غلاف')}
          </button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <input className="ft-input" value={g.name} placeholder={tr('اسم اللعبة')} onChange={(e) => setG({ ...g, name: e.target.value })} aria-label={tr('اسم اللعبة')} />
          <label className="flex flex-col gap-1.5 text-[12.5px]">
            <span className="text-muted">{tr('مكان التشغيل (ملف exe أو رابط steam://)')}</span>
            <div className="flex gap-2">
              <input className="ft-input ft-mono flex-1 text-[12px]!" dir="ltr" value={g.launch} onChange={(e) => setG({ ...g, launch: e.target.value })} aria-label={tr('مكان التشغيل')} />
              <button
                type="button"
                className="ft-btn"
                disabled={!ft}
                onClick={async () => {
                  const p = await ft?.games.pickExe();
                  if (p) setG({ ...g, launch: p, steamAppId: undefined });
                }}
              >
                {tr('اختر')}
              </button>
            </div>
          </label>
          <p className="text-faint text-[12px] leading-relaxed">{tr('اللعبة ما تشتغل من هنا. تشتغل بس من جائزة مفتوحة.')}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 border-t border-line pt-3">
        {!isNew && (
          <button
            type="button"
            className="ft-btn ft-btn-ghost hover:text-danger"
            onClick={() => {
              removeGame(initial.id);
              notify(tr('انحذفت «{0}»', initial.name), 'info', () => saveGame(initial));
              onClose();
            }}
          >
            <Trash2 size={14} />
            {tr('حذف')}
          </button>
        )}
        <button type="button" className="ft-btn ft-btn-ghost ms-auto" onClick={onClose}>
          {tr('إلغاء')}
        </button>
        <button
          type="button"
          className="ft-btn ft-btn-primary"
          disabled={!g.name.trim() || !g.launch.trim()}
          onClick={() => {
            saveGame({ ...g, name: g.name.trim(), launch: g.launch.trim() });
            onClose();
          }}
        >
          <Check size={15} />
          {tr('حفظ')}
        </button>
      </div>
    </Modal>
  );
}

function SteamImport({ source, onClose }: { source: 'steam' | 'folder'; onClose(): void }) {
  const have = useRewardStore((s) => s.games);
  const addGames = useRewardStore((s) => s.addGames);
  const notify = useAppStore((s) => s.notify);
  const [found, setFound] = useState<Game[] | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!ft) return setError(tr('هذا يشتغل بس داخل البرنامج على الويندوز.'));
    const run = source === 'steam' ? ft.games.scanSteam() : ft.games.scanFolder();
    void run.then((res) => {
      if (!res) return onClose();
      if (!res.ok) return setError(res.error ?? tr('لم أجد Steam'));
      const fresh = (res.data ?? []).filter((g) => !have.some((h) => h.id === g.id));
      setFound(fresh);
      setPicked(new Set(fresh.map((g) => g.id)));
    });
  }, [have, source]);

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Modal label={source === 'steam' ? tr('ألعاب ستيم') : tr('ألعاب من مجلد')} onClose={onClose} width="max-w-3xl">
      {error ? (
        <p className="text-muted text-[13px]">{error}</p>
      ) : !found ? (
        <p className="text-muted text-[13px]">{source === 'steam' ? tr('نبحث في مكتبات Steam على كل الأقراص…') : tr('نقرأ المجلد…')}</p>
      ) : !found.length ? (
        <p className="text-muted text-[13px]">{tr('كل ألعابك مضافة.')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="grid max-h-[55vh] grid-cols-5 gap-2.5 overflow-y-auto p-0.5">
            {found.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => toggle(g.id)} aria-pressed={picked.has(g.id)} className={`relative flex w-full flex-col gap-1 rounded-lg p-1 text-start ${picked.has(g.id) ? 'ring-accent ring-2' : 'opacity-60'}`}>
                  {g.cover ? <img src={imageUrl(g.cover)} alt="" className="aspect-[3/4] w-full rounded-md object-cover" loading="lazy" /> : <span className="bg-well grid aspect-[3/4] w-full place-items-center rounded-md"><Gamepad2 size={22} className="text-faint" /></span>}
                  <span className="line-clamp-2 text-[11.5px]">{g.name}</span>
                  {picked.has(g.id) && (
                    <span className="bg-accent text-accent-fg absolute top-2 end-2 grid h-5 w-5 place-items-center rounded-full">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 border-t border-line pt-3">
            <span className="text-muted text-[12.5px]">{tr('اخترت {0} من {1}', picked.size, found.length)}</span>
            <button type="button" className="ft-btn ft-btn-ghost ms-auto" onClick={onClose}>
              {tr('إلغاء')}
            </button>
            <button
              type="button"
              className="ft-btn ft-btn-primary"
              disabled={!picked.size}
              onClick={() => {
                const n = addGames(found.filter((g) => picked.has(g.id)));
                notify(tr('انضافت {0} لعبة', n), 'ok');
                onClose();
              }}
            >
              <Download size={15} />
              {tr('أضف')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------ الصفحة */

export function GamesPage() {
  const games = useRewardStore((s) => s.games);
  const rewards = useRewardStore((s) => s.rewards);
  const play = useRewardStore((s) => s.play);
  const tasks = useTaskStore((s) => s.tasks);
  const notify = useAppStore((s) => s.notify);
  const go = useAppStore((s) => s.go);
  const [edit, setEdit] = useState<Game | null>(null);
  const [from, setFrom] = useState<'steam' | 'folder' | false>(false);
  const [q, setQ] = useState('');
  const list = games.filter((g) => g.name.toLowerCase().includes(q.trim().toLowerCase()));
  const makeReward = (g: Game) => {
    const { saveReward, removeReward } = useRewardStore.getState();
    const id = newRewardId();
    saveReward(createReward({ id, kind: 'game', title: g.name, gameId: g.id, minutes: 60, goal: { type: 'sessions', count: 4 } }));
    notify(tr('«{0}» صارت جائزة: ساعة لعب بعد {1}', g.name, nSessions(4)), 'ok', () => removeReward(id));
  };
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 *:shrink-0">
      <PageHeader title={tr('ألعابي')} subtitle={tr('كل لعبة تفتح بعد أن تنجز هدفها، فتلعب بلا ذنب')}>
        {games.length > 8 && (
          <label className="relative">
            <Search size={14} className="text-faint absolute start-3 top-1/2 -translate-y-1/2" />
            <input className="ft-input w-44! ps-9!" value={q} placeholder={tr('ابحث')} aria-label={tr('ابحث')} onChange={(e) => setQ(e.target.value)} />
          </label>
        )}
        <button type="button" className="ft-btn" onClick={() => setFrom('steam')}><Download size={15} />{tr('من ستيم')}</button>
        <button type="button" className="ft-btn" onClick={() => setFrom('folder')} title={tr('لألعاب خارج ستيم: اختر المجلد الذي فيه ألعابك')}><FolderOpen size={15} />{tr('من مجلد')}</button>
        <button type="button" className="ft-btn ft-btn-primary" onClick={() => setEdit({ id: `game_${Date.now().toString(36)}`, name: '', launch: '' })}><Plus size={15} />{tr('لعبة')}</button>
      </PageHeader>
      {list.length ? (
        <ul className="ft-stagger grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-4">
          {list.map((g) => {
            const r = rewards.find((x) => x.gameId === g.id && !x.claimedAt);
            const p = r && rewardProgress(r, tasks);
            const ready = !!r?.unlockedAt || !!r?.banked || !!r?.bankedLeft;
            return (
              <li key={g.id} className="ft-tilt group ft-glass relative flex flex-col overflow-hidden">
                {g.cover ? <img src={imageUrl(g.cover)} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" /> : <span className="bg-well grid aspect-[3/4] w-full place-items-center"><Gamepad2 size={34} className="text-faint" /></span>}
                <button type="button" className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" aria-label={tr('تعديل الغلاف ومكان التشغيل')} title={tr('تعديل الغلاف ومكان التشغيل')} onClick={() => setEdit(g)}><Pencil size={14} /></button>
                <span className="flex flex-col gap-2 p-3">
                  <span className="truncate text-[14px] font-semibold" title={g.name}>{g.name}</span>
                  {!r ? (
                    <button type="button" className="ft-btn h-8!" onClick={() => makeReward(g)}><Gift size={14} className="text-accent" />{tr('اجعلها جائزة')}</button>
                  ) : ready ? (
                    <button type="button" className="ft-btn ft-btn-primary h-8!" disabled={!!play} onClick={() => void useRewardStore.getState().startPlay(r.id, !r.unlockedAt)}><Play size={14} />{tr('العب هسه')}</button>
                  ) : (
                    <button type="button" className="flex flex-col gap-1.5 text-start" onClick={() => go('rewards')}>
                      <span className="bg-hover h-1.5 overflow-hidden rounded-full"><span className="bg-accent block h-full rounded-full" style={{ width: `${p!.ratio * 100}%` }} /></span>
                      <span className="text-muted text-[12px]">{r.goal.type === 'sessions' ? tr('باقي {0}', nSessions(p!.left)) : tr('باقي {0} مهام', p!.left)}</span>
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid flex-1 place-items-center"><Empty icon={<Gamepad2 size={30} />} title={q ? tr('لا نتائج') : tr('ألعابي')} text={q ? undefined : tr('ماكو ألعاب. جيبها من ستيم أو ضيف لعبة بيدك. وإذا ما تلعب، الجوائز الثانية تكفي.')} /></div>
      )}
      {edit && <GameEditor initial={edit} onClose={() => setEdit(null)} />}
      {from && <SteamImport source={from} onClose={() => setFrom(false)} />}
    </div>
  );
}
