/** «الأشخاص»: تكتب عن شخص، ويطلعلك كلام لطيف ونصايح تعامل مبنية على كلامك إنت. محلي بالكامل. */
import { useState } from 'react';
import { Cake, Check, Copy, HeartHandshake, ImagePlus, MessageCircleHeart, Trash2, UserPlus, Users } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { pickImage, saveImage } from '@/lib/pickImage';
import { Empty, imageUrl, Pills } from '@/components/ui';
import { cardFor, MOODS, RELATIONS } from '@/data/people';
import { nDays, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { daysToBirthday, dueToTalk, newCalmId, useCalmStore, type Mood, type Person, type Relation } from '@/store/useCalmStore';

const blank = (): Person => ({ id: newCalmId('per'), name: '', relation: 'friend', mood: 'good', likes: '', dislikes: '', notes: '', updatedAt: Date.now() });

const MOOD_COLOR: Record<Mood, string> = { good: '#5fae8a', distant: '#c9b75c', upset_with_me: '#d99a5f', upset_with_them: '#d9705f' };
function Face({ p, size }: { p: Person; size: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full border-2 font-semibold" style={{ width: size, height: size, fontSize: size * 0.4, borderColor: MOOD_COLOR[p.mood], background: `color-mix(in srgb, ${MOOD_COLOR[p.mood]} 20%, transparent)` }}>
      {p.image ? <img src={imageUrl(p.image)} alt="" className="h-full w-full object-cover" /> : p.name.trim().slice(0, 1) || '؟'}
    </span>
  );
}

function Field({ label, value, onChange, placeholder, rows = 1 }: { label: string; value: string; onChange(v: string): void; placeholder: string; rows?: number }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12.5px]">
      <span className="text-muted">{label}</span>
      <span className="flex items-start gap-2">
        <textarea rows={rows} dir="auto" className="ft-input min-h-10 flex-1 resize-none py-2! text-[13.5px]!" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        <DictateButton onText={(t) => onChange(joinText(value, t))} />
      </span>
    </label>
  );
}

export function CalmPeople() {
  const people = useCalmStore((s) => s.people);
  const { savePerson, removePerson } = useCalmStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [p, setP] = useState<Person | null>(null);
  const set = (patch: Partial<Person>) => setP((old) => old && { ...old, ...patch });
  const saved = !!p && people.some((x) => x.id === p.id);
  const order = [...people].sort((a, b) => Number(dueToTalk(b)) - Number(dueToTalk(a)) || a.name.localeCompare(b.name));
  const photo = async () => {
    const img = await pickImage();
    if (!img) return;
    const res = await saveImage(img, 320);
    if (res.path) set({ image: res.path });
    else notify(res.error, 'warn');
  };
  const talked = () => {
    if (!p) return;
    const next = { ...p, lastAt: Date.now() };
    setP(next);
    if (saved) savePerson(next);
    notify(tr('سُجّل تواصلك مع {0} اليوم', p.name), 'ok');
  };
  const card = p?.name.trim() ? cardFor({ ...p, name: p.name.trim() }) : null;

  const save = () => {
    if (!p?.name.trim()) return;
    const next = { ...p, name: p.name.trim(), updatedAt: Date.now() };
    savePerson(next);
    setP(next);
    notify(tr('انحفظ على حاسبتك بس'), 'ok');
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[250px_minmax(0,1fr)_minmax(0,1fr)] gap-4">
      <aside className="ft-glass flex min-h-0 flex-col gap-2 p-3">
        <button type="button" className="ft-btn ft-btn-primary" onClick={() => setP(blank())}>
          <UserPlus size={15} />
          {tr('شخص جديد')}
        </button>
        <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {order.map((x) => (
            <li key={x.id}>
              <button type="button" aria-current={p?.id === x.id} className={`flex w-full items-center gap-2.5 rounded-[var(--ft-radius-control)] px-3 py-2 text-start ${p?.id === x.id ? 'bg-accent-soft' : 'hover:bg-hover'}`} onClick={() => setP(x)}>
                <Face p={x} size={36} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium" dir="auto">{x.name}</span>
                  <span className={`truncate text-[12px] ${dueToTalk(x) ? 'text-accent' : 'text-faint'}`}>{x.birthday && daysToBirthday(x.birthday) <= 7 ? (daysToBirthday(x.birthday) ? tr('عيد ميلاده بعد {0}', nDays(daysToBirthday(x.birthday))) : tr('عيد ميلاده اليوم')) : dueToTalk(x) ? tr('حان وقت السؤال عنه') : `${tr(RELATIONS[x.relation])} · ${tr(MOODS[x.mood])}`}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {p ? (
        <>
          <section className="ft-glass flex min-h-0 flex-col gap-3 overflow-y-auto p-4" aria-label={tr('عن الشخص')}>
            <div className="flex items-center gap-3">
              <button type="button" className="group relative rounded-full" title={tr('صورة')} aria-label={tr('صورة')} onClick={() => void photo()}>
                <Face p={p} size={64} />
                <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"><ImagePlus size={18} /></span>
              </button>
              <input className="ft-input min-w-0 flex-1 text-[16px]! font-semibold" dir="auto" autoFocus={!saved} value={p.name} placeholder={tr('الاسم، مثلاً: مهند')} aria-label={tr('الاسم')} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <label className="flex items-center justify-between gap-3 text-[13px]">
              <span className="text-muted">{tr('شنو يصير منك؟')}</span>
              <select className="ft-input w-44!" value={p.relation} onChange={(e) => set({ relation: e.target.value as Relation })}>
                {(Object.keys(RELATIONS) as Relation[]).map((r) => (
                  <option key={r} value={r}>
                    {tr(RELATIONS[r])}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-muted text-[12.5px]">{tr('شلون العلاقة هسه؟')}</span>
              <Pills<Mood> label={tr('شلون العلاقة هسه؟')} value={p.mood} onChange={(mood) => set({ mood })} options={(Object.keys(MOODS) as Mood[]).map((m) => ({ id: m, label: tr(MOODS[m]) }))} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-[12.5px]">
              <label className="flex flex-col gap-1.5">
                <span className="text-muted flex items-center gap-1.5"><Cake size={13} />{tr('عيد ميلاده')}</span>
                <input type="date" className="ft-input" value={p.birthday ? `2000-${p.birthday}` : ''} onChange={(e) => set({ birthday: e.target.value.slice(5) || undefined })} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-muted">{tr('ذكّرني أن أسأل عنه')}</span>
                <select className="ft-input" value={p.every ?? 0} onChange={(e) => set({ every: +e.target.value })}>
                  <option value={0}>{tr('بلا تذكير')}</option>
                  <option value={7}>{tr('كل أسبوع')}</option>
                  <option value={14}>{tr('كل أسبوعين')}</option>
                  <option value={30}>{tr('كل شهر')}</option>
                </select>
              </label>
            </div>
            <Field label={tr('شنو يحب؟')} value={p.likes} onChange={(likes) => set({ likes })} placeholder={tr('القهوة، الكورة، السوالف بالليل')} />
            <Field label={tr('شنو يضايقه؟')} value={p.dislikes} onChange={(dislikes) => set({ dislikes })} placeholder={tr('التأخير، الصوت العالي')} />
            <Field label={tr('ملاحظاتك')} value={p.notes} onChange={(notes) => set({ notes })} placeholder={tr('آخر مرة حجينا عن…')} rows={4} />
            <div className="mt-auto flex items-center gap-2 border-t border-line pt-3">
              {saved && (
                <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (removePerson(p.id), setP(null), notify(tr('انحذف'), 'info', () => savePerson(p)))}>
                  <Trash2 size={14} />
                  {tr('حذف')}
                </button>
              )}
              <button type="button" className="ft-btn ms-auto" disabled={!p.name.trim()} onClick={talked}>
                <MessageCircleHeart size={15} />
                {tr('تواصلت معه')}
              </button>
              <button type="button" className="ft-btn ft-btn-primary" disabled={!p.name.trim()} onClick={save}>
                <Check size={15} />
                {tr('حفظ')}
              </button>
            </div>
          </section>

          <section className="ft-glass flex min-h-0 flex-col gap-4 overflow-y-auto p-4" aria-label={tr('كلام طيب')}>
            {card ? (
              <>
                <div className="flex items-start gap-3">
                  <HeartHandshake size={18} className="text-accent mt-1 shrink-0" />
                  <div className="flex flex-col gap-2">
                    {card.words.map((w) => (
                      <p key={w} className="text-[15px] leading-relaxed">{w}</p>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="ft-section-title">{tr('شلون تتعامل هسه')}</span>
                  <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[13.5px] leading-relaxed">
                    {card.tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <div className="ft-inset flex flex-col gap-2 p-3">
                  <span className="text-faint text-[12px]">{tr('رسالة جاهزة، عدّلها مثل ما تحب')}</span>
                  <p className="text-[14px] leading-relaxed" dir="auto">{card.message}</p>
                  <button type="button" className="ft-btn self-start" onClick={() => void navigator.clipboard.writeText(card.message).then(() => notify(tr('انسخت'), 'ok'))}>
                    <Copy size={14} />
                    {tr('نسخ')}
                  </button>
                </div>
                <p className="text-faint mt-auto text-[12px] leading-relaxed">{tr('هذا كلام لطيف مبني على اللي كتبته إنت. مو تحليل نفسي ولا حكم على الشخص، وما يطلع من حاسبتك.')}</p>
              </>
            ) : (
              <p className="text-muted m-auto text-[13.5px]">{tr('اكتب الاسم ويطلعلك الكلام هنا.')}</p>
            )}
          </section>
        </>
      ) : (
        <section className="ft-glass col-span-2 grid place-items-center">
          <Empty icon={<Users size={26} />} title={tr('منو ببالك؟')} text={tr('ضيف شخص تهتم إله، واكتب شنو يحب وشنو يضايقه. يطلعلك كلام طيب وخطوات بسيطة.')} />
        </section>
      )}
    </div>
  );
}
