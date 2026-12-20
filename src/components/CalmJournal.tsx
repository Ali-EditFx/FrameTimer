/** «احجي كلشي»: تكتب أو تحجي، وبعدها إنت تقرر: ينحفظ وترجعله، أو ينمسح. */
import { useState } from 'react';
import { BookHeart, Eraser, Save, Trash2 } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Empty } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';
import { useCalmStore } from '@/store/useCalmStore';

export function CalmJournal() {
  const journal = useCalmStore((s) => s.journal);
  const { addEntry, saveEntry, removeEntry } = useCalmStore.getState();
  const notify = useAppStore((s) => s.notify);
  // المسودة بالذاكرة فقط: ما تنكتب بملف إلا إذا ضغط «احفظه»
  const [text, setText] = useState('');
  const [released, setReleased] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
      <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('احجي كلشي')}>
        <div className="flex flex-col gap-1">
          <h2 className="text-[17px] font-semibold">{tr('احجي كلشي')}</h2>
          <p className="text-muted text-[13px] leading-relaxed">{released ? tr('طلع من راسك. خذ نفس طويل، وإذا باقي شي اكتبه هم.') : tr('شنو ببالك؟ اكتب أو احجي بدون ترتيب. ما ينحفظ شي إلا إذا إنت تريد.')}</p>
        </div>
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
              setReleased(true);
              notify(tr('انمسح وما انحفظ بأي مكان'), 'info', () => (setText(old), setReleased(false)));
            }}
          >
            <Eraser size={15} />
            {tr('امسحه، ما أريد أرجعله')}
          </button>
          <button type="button" className="ft-btn ft-btn-primary" disabled={!text.trim()} onClick={() => (addEntry(text.trim()), setText(''), setReleased(true), notify(tr('انحفظ على حاسبتك بس'), 'ok'))}>
            <Save size={15} />
            {tr('احفظه، يمكن أرجعله')}
          </button>
        </div>
      </section>
      <section className="ft-glass flex min-h-0 flex-col gap-3 p-4" aria-label={tr('اللي حفظته')}>
        <span className="ft-section-title">{tr('اللي حفظته')}</span>
        {journal.length ? (
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
            {journal.map((e) => (
              <li key={e.id} className="ft-inset flex flex-col gap-1.5 p-3">
                <div className="flex items-center gap-2">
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
                    {e.text}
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
