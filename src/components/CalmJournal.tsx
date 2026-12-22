/** «احجي كلشي»: تكتب أو تحجي، وبعدها إنت تقرر: ينحفظ وترجعله، أو ينمسح. */
import { useState } from 'react';
import { Angry, BookHeart, Eraser, Frown, Laugh, Meh, Save, Smile, Trash2 } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Empty } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { k, tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useCalmStore } from '@/store/useCalmStore';

export const FEELINGS = [
  { v: 1, label: k('متضايق جداً'), Icon: Angry, color: '#d9705f' },
  { v: 2, label: k('حزين'), Icon: Frown, color: '#d99a5f' },
  { v: 3, label: k('عادي'), Icon: Meh, color: '#c9b75c' },
  { v: 4, label: k('مرتاح'), Icon: Smile, color: '#8db870' },
  { v: 5, label: k('بخير'), Icon: Laugh, color: '#5fae8a' },
];
export function FeelingPicker({ value, onChange }: { value?: number; onChange(v: number | undefined): void }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label={tr('كيف تشعر؟')}>
      {FEELINGS.map(({ v, label, Icon, color }) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} title={tr(label)} className={`flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[12px] transition hover:-translate-y-0.5 ${value === v ? 'border-current' : 'text-muted border-transparent hover:bg-hover'}`} style={value === v ? { color, background: `color-mix(in srgb, ${color} 16%, transparent)` } : undefined} onClick={() => onChange(value === v ? undefined : v)}>
          <Icon size={26} strokeWidth={1.7} style={{ color }} />
          <span className="truncate">{tr(label)}</span>
        </button>
      ))}
    </div>
  );
}

export function CalmJournal() {
  const journal = useCalmStore((s) => s.journal);
  const { addEntry, saveEntry, removeEntry } = useCalmStore.getState();
  const notify = useAppStore((s) => s.notify);
  // المسودة بالذاكرة فقط: ما تنكتب بملف إلا إذا ضغط «احفظه»
  const [text, setText] = useState('');
  const [mood, setMood] = useState<number | undefined>();
  const [released, setReleased] = useState(false);
  const moods = journal.filter((e) => e.mood).slice(0, 14).reverse();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
      <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('احجي كلشي')}>
        <div className="flex flex-col gap-1">
          <h2 className="text-[17px] font-semibold">{tr('احجي كلشي')}</h2>
          <p className="text-muted text-[13px] leading-relaxed">{released ? tr('طلع من راسك. خذ نفس طويل، وإذا باقي شي اكتبه هم.') : tr('شنو ببالك؟ اكتب أو احجي بدون ترتيب. ما ينحفظ شي إلا إذا إنت تريد.')}</p>
        </div>
        <FeelingPicker value={mood} onChange={setMood} />
        <textarea className="ft-input min-h-0 flex-1 resize-none py-3! text-[15px]! leading-loose" dir="auto" value={text} aria-label={tr('احجي كلشي')} placeholder={tr('اليوم…')} onChange={(e) => (setText(e.target.value), setReleased(false))} />
        <div className="flex flex-wrap items-center gap-2">
          <DictateButton label={tr('بالصوت')} onText={(t) => (setText((old) => joinText(old, t, '\n')), setReleased(false))} />
          <span className="flex-1" />
          <button
            type="button"
            className="ft-btn"
            disabled={!text.trim()}
            onClick={() => {
              const old = text;
              setText('');
              setMood(undefined);
              setReleased(true);
              notify(tr('انمسح وما انحفظ بأي مكان'), 'info', () => (setText(old), setReleased(false)));
            }}
          >
            <Eraser size={15} />
            {tr('امسحه، ما أريد أرجعله')}
          </button>
          <button type="button" className="ft-btn ft-btn-primary" disabled={!text.trim() && !mood} onClick={() => (addEntry(text.trim(), mood), setText(''), setMood(undefined), setReleased(true), notify(tr('انحفظ على حاسبتك بس'), 'ok'))}>
            <Save size={15} />
            {tr('احفظه، يمكن أرجعله')}
          </button>
        </div>
      </section>
      <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('اللي حفظته')}>
        <span className="ft-section-title">{tr('اللي حفظته')}</span>
        {moods.length > 1 && (
          <div className="flex h-16 items-end gap-1.5" role="img" aria-label={tr('مزاجك في آخر {0} كتابات', moods.length)}>
            {moods.map((e) => {
              const m = FEELINGS[e.mood! - 1];
              return <span key={e.id} className="ft-grow flex-1 rounded-t-md" title={`${formatDateTime(e.at)} — ${tr(m.label)}`} style={{ height: `${m.v * 20}%`, background: m.color }} />;
            })}
          </div>
        )}
        {journal.length ? (
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            {journal.map((e) => (
              <li key={e.id} className="ft-inset flex flex-col gap-1.5 p-3">
                <div className="flex items-center gap-2">
                  {e.mood && (() => { const m = FEELINGS[e.mood - 1]; return <m.Icon size={17} style={{ color: m.color }} aria-label={tr(m.label)} />; })()}
                  <button type="button" className="text-faint hover:text-fg flex-1 text-start text-[12px]" aria-expanded={openId === e.id} onClick={() => setOpenId(openId === e.id ? null : e.id)}>
                    {formatDateTime(e.at)}
                  </button>
                  <button type="button" className="text-muted hover:text-danger" aria-label={tr('حذف')} onClick={() => (removeEntry(e.id), notify(tr('انحذف'), 'info', () => saveEntry(e)))}>
                    <Trash2 size={14} />
                  </button>
                </div>
                {openId === e.id ? (
                  <textarea className="ft-input min-h-40 py-2! text-[13.5px]! leading-relaxed" dir="auto" value={e.text} aria-label={tr('تعديل')} onChange={(ev) => saveEntry({ ...e, text: ev.target.value })} />
                ) : (
                  <button type="button" dir="auto" className="line-clamp-3 text-start text-[13.5px] leading-relaxed" onClick={() => setOpenId(e.id)}>
                    {e.text || tr('مزاج بلا كتابة')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={<BookHeart size={24} />} title={tr('ماكو شي محفوظ')} text={tr('كلشي تحفظه يبقى بملف البرنامج على حاسبتك.')} />
        )}
      </section>
    </div>
  );
}
