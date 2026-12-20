/**
 * ألبوم البروجكت: ست خانات (قبل، بعد، قبل الموشن، بعد الموشن، التايم لاين، وين وقفت).
 * الإضافة: لصق Ctrl+V للخانة المحددة، سحب، اختيار ملف، أو لقطة شاشة.
 */
import { useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, FolderPlus, ImagePlus, Images, Trash2 } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Empty, imageUrl, Modal, PageHeader, Pills } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { formatDateTime } from '@/lib/format';
import { k, tr } from '@/lib/i18n';
import { toJpeg } from '@/lib/toJpeg';
import { MAX_SHOTS, useAlbumStore, type AlbumSlot, type Shot } from '@/store/useAlbumStore';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';

const SLOTS: Array<{ id: AlbumSlot; label: string; hint: string }> = [
  { id: 'before', label: k('قبل'), hint: k('اللقطة الخام قبل أي تعديل') },
  { id: 'after', label: k('بعد'), hint: k('نفس اللقطة بعد ما خلصت') },
  { id: 'timeline', label: k('التايم لاين'), hint: k('شكل التايم لاين عندك') },
  { id: 'motion_before', label: k('قبل الموشن'), hint: k('الفكرة أو السكتش') },
  { id: 'motion_after', label: k('بعد الموشن'), hint: k('الموشن النهائي') },
  { id: 'stopped', label: k('وين وقفت'), hint: k('صور المكان اللي وقفت عنده واكتب ليش') },
];
const PAIRS: Array<{ id: string; label: string; from: AlbumSlot; to: AlbumSlot }> = [
  { id: 'cut', label: k('قبل / بعد'), from: 'before', to: 'after' },
  { id: 'motion', label: k('الموشن'), from: 'motion_before', to: 'motion_after' },
];

function Compare({ a, b }: { a: Shot; b: Shot }) {
  const [at, setAt] = useState(50);
  return (
    <div className="flex flex-col gap-2" dir="ltr">
      <div className="bg-well relative aspect-video w-full overflow-hidden rounded-lg">
        <img src={imageUrl(b.file)} alt={tr('بعد')} className="absolute inset-0 h-full w-full object-contain" />
        <img src={imageUrl(a.file)} alt={tr('قبل')} className="bg-well absolute inset-0 h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,.6)]" style={{ left: `${at}%` }} />
        <input type="range" min={0} max={100} value={at} aria-label={tr('حرّك للمقارنة')} onChange={(e) => setAt(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
      </div>
      <div className="text-muted flex justify-between text-[12.5px]">
        <span>{tr('قبل')}</span>
        <span>{tr('بعد')}</span>
      </div>
    </div>
  );
}

function SlotCard({ slot, shots, selected, onSelect, onFiles, onCapture, onOpen }: { slot: (typeof SLOTS)[number]; shots: Shot[]; selected: boolean; onSelect(): void; onFiles(f: File[]): void; onCapture(): void; onOpen(s: Shot): void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [latest, ...older] = shots;
  return (
    <section
      aria-label={tr(slot.label)}
      className={`ft-glass flex min-h-0 flex-col gap-2 p-3 ${selected || over ? 'ring-accent ring-2' : ''}`}
      onClick={onSelect}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles([...e.dataTransfer.files]);
      }}
    >
      <div className="flex items-center gap-1.5">
        <h2 className="flex-1 text-[14.5px] font-semibold">
          {tr(slot.label)} {shots.length > 1 && <span className="text-faint ft-mono text-[12px] font-normal">{shots.length}</span>}
        </h2>
        <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" title={tr('لقطة شاشة')} aria-label={tr('لقطة شاشة')} disabled={!ft} onClick={onCapture}>
          <Camera size={15} />
        </button>
        <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" title={tr('اختر صور (أكثر من وحدة عادي)')} aria-label={tr('اختر صور (أكثر من وحدة عادي)')} onClick={() => fileRef.current?.click()}>
          <ImagePlus size={15} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (onFiles([...(e.target.files ?? [])]), (e.target.value = ''))} />
      </div>
      {latest ? (
        <button type="button" className="bg-well min-h-0 flex-1 overflow-hidden rounded-lg" onClick={() => onOpen(latest)} aria-label={tr('افتح الصورة')}>
          <img src={imageUrl(latest.file)} alt="" className="h-full w-full object-contain" />
        </button>
      ) : (
        <div className="text-faint grid min-h-28 flex-1 place-items-center rounded-lg border border-dashed border-line-strong px-4 text-center text-[12.5px] leading-relaxed">
          <span>
            {tr(slot.hint)}
            <br />
            {selected ? tr('هسه اضغط Ctrl+V') : tr('اضغط هنا وبعدها Ctrl+V، أو اسحب صورة')}
          </span>
        </div>
      )}
      {latest?.title && <p className="truncate text-[13px]" dir="auto">{latest.title}</p>}
      {latest?.note && <p className="text-muted line-clamp-2 text-[12.5px]" dir="auto">{latest.note}</p>}
      {older.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto">
          {older.map((s) => (
            <button key={s.id} type="button" className="shrink-0" onClick={() => onOpen(s)} aria-label={s.title || formatDateTime(s.at)} title={s.title || formatDateTime(s.at)}>
              <img src={imageUrl(s.file)} alt="" loading="lazy" className="h-10 w-16 rounded object-cover" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function AlbumPage() {
  const projects = useProjectStore((s) => s.projects);
  const project = useProjectStore(selectActiveProject);
  const setActive = useProjectStore((s) => s.setActiveProject);
  const shots = useAlbumStore((s) => s.shots);
  const { add, setNote, patch, remove } = useAlbumStore.getState();
  const notify = useAppStore((s) => s.notify);
  const [view, setView] = useState<'all' | 'compare'>('all');
  const [pair, setPair] = useState('cut');
  const [slot, setSlot] = useState<AlbumSlot>('before');
  const [openId, setOpenId] = useState<string | null>(null);

  const mine = shots.filter((s) => s.projectId === project?.id);
  const of = (id: AlbumSlot) => mine.filter((s) => s.slot === id);
  const opened = mine.find((s) => s.id === openId);

  /** يرجع معرّف الصورة إذا انحفظت. quiet = ضمن دفعة */
  const save = async (src: string, target: AlbumSlot, title = '', quiet = false): Promise<string | null> => {
    if (!project) return null;
    if (!ft) return notify(tr('الألبوم يحفظ بس داخل البرنامج على الويندوز.'), 'warn'), null;
    if (useAlbumStore.getState().shots.filter((s) => s.projectId === project.id).length >= MAX_SHOTS) return notify(tr('الألبوم وصل {0} صورة لهالبروجكت. احذف شي قديم أول.', MAX_SHOTS), 'warn'), null;
    try {
      const id = `shot_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const { base64 } = await toJpeg(src, 2560, 0.9);
      const res = await ft.album.save(id, base64);
      if (!res.ok || !res.data) throw new Error(res.error ?? tr('ما انحفظت الصورة'));
      add({ id, projectId: project.id, slot: target, file: res.data, note: '', title: title.slice(0, 120), at: Date.now() });
      if (quiet) return id;
      // «وين وقفت» بدون سبب ما تفيد باجر ⇒ نفتح الملاحظة مباشرة
      if (target === 'stopped') setOpenId(id);
      else notify(tr('انحفظت بـ«{0}»', tr(SLOTS.find((s) => s.id === target)!.label)), 'ok', () => useAlbumStore.getState().remove(id));
      return id;
    } catch (e) {
      notify(e instanceof Error ? e.message : tr('ما انحفظت الصورة'), 'warn');
      return null;
    }
  };
  const fromFiles = async (files: File[], target: AlbumSlot) => {
    const images = files.filter((x) => x.type.startsWith('image/'));
    const done: string[] = [];
    for (const f of images) {
      const url = URL.createObjectURL(f);
      // الملصوقة اسمها دائماً image.png ⇒ بدون اسم
      const id = await save(url, target, f.name === 'image.png' ? '' : f.name.replace(/\.\w+$/, ''), images.length > 1).finally(() => URL.revokeObjectURL(url));
      if (!id) break;
      done.push(id);
    }
    if (images.length > 1 && done.length) notify(tr('انحفظت {0} صور بـ«{1}»', done.length, tr(SLOTS.find((s) => s.id === target)!.label)), 'ok', () => done.forEach((id) => useAlbumStore.getState().remove(id)));
  };
  const capture = async (target: AlbumSlot) => {
    const res = await ft?.album.capture();
    if (res?.ok && res.data) await save(res.data, target);
    else notify(res?.error ?? tr('ما قدرت أصور الشاشة'), 'warn');
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      void fromFiles(files, slot);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [slot, project?.id]);

  const p = PAIRS.find((x) => x.id === pair)!;
  const [a, b] = [of(p.from)[0], of(p.to)[0]];

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 p-4">
      <PageHeader title={tr('ألبوم البروجكت')} subtitle={project ? tr('{0} من {1} صورة', mine.length, MAX_SHOTS) : tr('شلون بدا، شلون صار، ووين وقفت')}>
        <select className="ft-input w-56!" value={project?.id ?? ''} aria-label={tr('المشروع')} onChange={(e) => setActive(e.target.value || null)}>
          {!project && <option value="">{tr('— اختر —')}</option>}
          {projects.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <Pills<'all' | 'compare'> label={tr('العرض')} value={view} onChange={setView} options={[{ id: 'all', label: tr('كل الصور') }, { id: 'compare', label: tr('مقارنة') }]} />
      </PageHeader>

      {!project ? (
        <Empty icon={<FolderPlus size={26} />} title={tr('اختار بروجكت')} text={tr('كل بروجكت إله ألبوم وحده. سوي بروجكت من صفحة المهام أو اختار واحد من فوك.')} />
      ) : view === 'all' ? (
        <>
          <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-3">
            {SLOTS.map((s) => (
              <SlotCard key={s.id} slot={s} shots={of(s.id)} selected={slot === s.id} onSelect={() => setSlot(s.id)} onFiles={(f) => void fromFiles(f, s.id)} onCapture={() => void capture(s.id)} onOpen={(x) => setOpenId(x.id)} />
            ))}
          </div>
          <p className="text-faint flex items-center gap-1.5 text-[12px]">
            <ClipboardPaste size={13} />
            {tr('Win+Shift+S تصور جزء من الشاشة، وبعدها اضغط الخانة و Ctrl+V.')}
          </p>
        </>
      ) : (
        <section className="ft-glass flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto p-5">
          <Pills label={tr('مقارنة')} value={pair} onChange={setPair} options={PAIRS.map((x) => ({ id: x.id, label: tr(x.label) }))} />
          {a && b ? (
            <div className="w-full max-w-4xl">
              <Compare a={a} b={b} />
            </div>
          ) : (
            <Empty icon={<Images size={26} />} title={tr('تحتاج صورتين')} text={tr('ضيف صورة «{0}» وصورة «{1}» حتى تقارن.', tr(SLOTS.find((s) => s.id === p.from)!.label), tr(SLOTS.find((s) => s.id === p.to)!.label))} />
          )}
        </section>
      )}

      {opened && (
        <Modal label={tr(SLOTS.find((s) => s.id === opened.slot)!.label)} onClose={() => setOpenId(null)} width="max-w-4xl">
          <img src={imageUrl(opened.file)} alt="" className="bg-well max-h-[55vh] w-full rounded-lg object-contain" />
          <div className="flex gap-2">
            <input className="ft-input flex-1" dir="auto" value={opened.title ?? ''} maxLength={120} placeholder={tr('اسم الصورة')} aria-label={tr('اسم الصورة')} onChange={(e) => patch(opened.id, { title: e.target.value })} />
            <select className="ft-input w-44!" value={opened.slot} aria-label={tr('مكان الصورة')} onChange={(e) => patch(opened.id, { slot: e.target.value as AlbumSlot })}>
              {SLOTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {tr(s.label)}
                </option>
              ))}
            </select>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-muted text-[13px]">{opened.slot === 'stopped' ? tr('ليش وقفت هنا؟ وشنو أول شي تسويه من ترجع؟') : tr('ملاحظة')}</span>
            <span className="flex items-start gap-2">
              <textarea autoFocus className="ft-input min-h-20 flex-1 py-2! leading-relaxed" dir="auto" value={opened.note} onChange={(e) => setNote(opened.id, e.target.value)} />
              <DictateButton onText={(t) => setNote(opened.id, joinText(opened.note, t))} />
            </span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-faint flex-1 text-[12px]">{formatDateTime(opened.at)}</span>
            <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (setOpenId(null), notify(tr('انحذفت الصورة'), 'info', remove(opened.id)))}>
              <Trash2 size={14} />
              {tr('حذف')}
            </button>
            <button type="button" className="ft-btn ft-btn-primary" onClick={() => setOpenId(null)}>
              {tr('تم')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
