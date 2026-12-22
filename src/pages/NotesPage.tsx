/** ملاحظاتك السريعة: رقم هاتف، حساب، عنوان… تُنسخ بضغطة، ويُخفى الحساس منها. */
import { useState } from 'react';
import { Copy, Eye, EyeOff, ImagePlus, Pin, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Ico, IconPicker } from '@/components/Icons';
import { Empty, imageUrl, Modal, PageHeader } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { keepNumbers, k, tr } from '@/lib/i18n';
import { pickImage, saveImage } from '@/lib/pickImage';
import { newNote, useNotesStore, type Note } from '@/store/useNotesStore';
import { useAppStore } from '@/store/useAppStore';

const COLORS = ['#f2b33d', '#ff7a45', '#e8679b', '#a978f0', '#4a9eed', '#2bb3a3', '#5fb98a', '#8c9bb0'];
const STARTERS: Array<{ title: string; icon: string; hidden?: boolean }> = [
  { title: k('رقم الحساب البنكي'), icon: 'coins', hidden: true },
  { title: k('رقم الهاتف'), icon: 'phone' },
  { title: k('العنوان'), icon: 'house' },
  { title: k('أفكار'), icon: 'idea' },
];
export const copyText = (text: string) => {
  if (ft) ft.app.copyText(text);
  else void navigator.clipboard.writeText(text);
  useAppStore.getState().notify(tr('نُسخ'), 'ok');
};

function Editor({ note, onClose }: { note: Note; onClose(): void }) {
  const [n, setN] = useState(note);
  const { save, remove } = useNotesStore.getState();
  const notify = useAppStore((s) => s.notify);
  const close = () => {
    if (n.title.trim() || n.text.trim() || n.image) save(n);
    onClose();
  };
  const image = async () => {
    const f = await pickImage();
    if (!f) return;
    const res = await saveImage(f);
    if (res.path) setN((x) => ({ ...x, image: res.path }));
    else notify(res.error, 'warn');
  };
  return (
    <Modal label={tr('ملاحظة')} onClose={close} width="max-w-2xl">
      <div className="flex items-center gap-2">
        <IconPicker value={n.icon ?? 'star'} color={n.color} onChange={(icon) => setN({ ...n, icon })} />
        <input autoFocus={!n.title} className="ft-input flex-1 text-[15px]! font-semibold" dir="auto" maxLength={120} value={n.title} placeholder={tr('العنوان')} aria-label={tr('العنوان')} onChange={(e) => setN({ ...n, title: e.target.value })} />
      </div>
      <div className="flex items-start gap-2">
        <textarea className="ft-input min-h-48 flex-1 py-2.5! leading-relaxed" dir="auto" value={n.text} placeholder={tr('اكتب هنا…')} aria-label={tr('نص الملاحظة')} onChange={(e) => setN({ ...n, text: e.target.value })} />
        <DictateButton onText={(t) => setN((x) => ({ ...x, text: joinText(x.text, t) }))} />
      </div>
      {n.image && (
        <span className="relative self-start">
          <img src={imageUrl(n.image)} alt="" className="max-h-52 rounded-lg" />
          <button type="button" className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white" aria-label={tr('أزل الصورة')} onClick={() => setN({ ...n, image: undefined })}><X size={14} /></button>
        </span>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {COLORS.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={n.color === c} className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${n.color === c ? 'ring-accent ring-2 ring-offset-2 ring-offset-black/30' : ''}`} style={{ background: c }} onClick={() => setN({ ...n, color: c })} />
        ))}
        <span className="flex-1" />
        <button type="button" className="ft-btn" onClick={() => void image()}><ImagePlus size={15} />{tr('صورة')}</button>
        <button type="button" className="ft-btn" aria-pressed={!!n.hidden} title={tr('يبقى النص مخفياً في القائمة حتى تضغط العين')} onClick={() => setN({ ...n, hidden: !n.hidden })}>
          {n.hidden ? <EyeOff size={15} className="text-accent" /> : <Eye size={15} />}
          {n.hidden ? tr('مخفية') : tr('ظاهرة')}
        </button>
        <button type="button" className="ft-btn ft-icon-btn hover:text-danger" aria-label={tr('حذف')} onClick={() => (notify(tr('حُذفت الملاحظة'), 'info', remove(n.id)), onClose())}><Trash2 size={15} /></button>
        <button type="button" className="ft-btn ft-btn-primary" onClick={close}>{tr('تم')}</button>
      </div>
    </Modal>
  );
}

export function NotesPage() {
  const notes = useNotesStore((s) => s.notes);
  const save = useNotesStore((s) => s.save);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Note | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const list = notes.filter((n) => `${n.title} ${n.text}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at);
  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('ملاحظات')} subtitle={tr('أرقام وعناوين وأشياء تعود إليها كثيراً، تنسخها بضغطة.')}>
        <label className="relative">
          <Search size={14} className="text-faint absolute start-3 top-1/2 -translate-y-1/2" />
          <input className="ft-input w-56! ps-9!" dir="auto" value={q} placeholder={tr('ابحث في ملاحظاتك')} aria-label={tr('ابحث في ملاحظاتك')} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" className="ft-btn ft-btn-primary" onClick={() => setOpen(newNote())}><Plus size={15} />{tr('ملاحظة جديدة')}</button>
      </PageHeader>
      {list.length ? (
        <div className="ft-stagger grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] items-start gap-3">
          {list.map((n) => {
            const masked = n.hidden && seen !== n.id;
            return (
              <article key={n.id} className="ft-glass ft-lift group relative flex flex-col gap-2 overflow-hidden p-4" style={{ borderTop: `3px solid ${n.color}` }}>
                <button type="button" className="flex flex-col gap-2 text-start" onClick={() => setOpen(n)}>
                  <span className="flex items-center gap-2">
                    <span style={{ color: n.color }}><Ico name={n.icon ?? 'star'} size={17} /></span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold" dir="auto">{n.title || tr('بلا عنوان')}</span>
                  </span>
                  {n.image && <img src={imageUrl(n.image)} alt="" className="max-h-36 w-full rounded-lg object-cover" />}
                  {n.text && <span className={`text-muted line-clamp-6 text-[13.5px] leading-relaxed whitespace-pre-wrap ${masked ? 'blur-[6px] select-none' : ''}`} dir="auto">{masked ? '•••• •••• ••••' : keepNumbers(n.text)}</span>}
                </button>
                <div className="flex items-center gap-1">
                  <button type="button" className="ft-btn ft-btn-ghost h-8! px-2!" disabled={!n.text} onClick={() => copyText(n.text)}><Copy size={14} />{tr('انسخ')}</button>
                  <span className="flex-1" />
                  {n.hidden && <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" aria-label={masked ? tr('أظهر') : tr('أخفِ')} onClick={() => setSeen(masked ? n.id : null)}>{masked ? <Eye size={14} /> : <EyeOff size={14} />}</button>}
                  <button type="button" className={`ft-btn ft-btn-ghost ft-icon-btn h-8! w-8! ${n.pinned ? 'text-accent!' : ''}`} aria-pressed={!!n.pinned} aria-label={tr('ثبّت في الأعلى')} title={tr('ثبّت في الأعلى')} onClick={() => save({ ...n, pinned: !n.pinned })}><Pin size={14} /></button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid flex-1 place-items-center">
          <Empty icon={<StickyNote size={28} />} title={q ? tr('لا نتائج') : tr('لا ملاحظات بعد')} text={q ? undefined : tr('ابدأ بشيء تبحث عنه كثيراً:')}>
            {!q && STARTERS.map((s) => <button key={s.title} type="button" className="ft-btn" onClick={() => setOpen({ ...newNote(), title: tr(s.title), icon: s.icon, hidden: s.hidden })}><Ico name={s.icon} size={15} className="text-accent" />{tr(s.title)}</button>)}
          </Empty>
        </div>
      )}
      {open && <Editor key={open.id} note={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
