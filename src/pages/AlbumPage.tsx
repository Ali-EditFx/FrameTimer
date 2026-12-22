/**
 * ألبوم المشروع: قسم واحد ظاهر في كل مرة (قبل/بعد، الموشن، المؤثرات، الصوت، الألوان، التايم لاين، أين توقفت).
 * كل خانة رزمة صور فوق بعضها بحركة ثلاثية الأبعاد خفيفة، تقلّبها بالأسهم، وتضغط الصورة لملاحظاتها.
 * الإضافة: لصق Ctrl+V للخانة المحددة، سحب، اختيار ملف، أو لقطة شاشة.
 */
import { useEffect, useRef, useState } from 'react';
import { AudioLines, BookImage, Box, Camera, CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, ClipboardPaste, FolderPlus, ImagePlus, Images, Library, Minus, Music, NotebookPen, Palette, PauseCircle, Plus, RotateCw, Rows3, Sparkles, Trash2, type LucideIcon } from 'lucide-react';
import { DictateButton, joinText } from '@/components/DictateButton';
import { Empty, imageUrl, Modal, PageHeader, Pills } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { formatDateTime } from '@/lib/format';
import { k, lang, tr } from '@/lib/i18n';
import { isList } from '@/lib/spaces';
import { toJpeg } from '@/lib/toJpeg';
import { transit } from '@/lib/transition';
import { shownSpaces, spaceIdOf, useSpaceStore } from '@/store/useSpaceStore';
import type { EditorProject } from '@/types/app';
import { MAX_SHOTS, useAlbumStore, type AlbumSlot, type Shot } from '@/store/useAlbumStore';
import { useAppStore } from '@/store/useAppStore';
import { selectActiveProject, useProjectStore } from '@/store/useProjectStore';

const SLOTS: Array<{ id: AlbumSlot; label: string; hint: string }> = [
  { id: 'before', label: k('قبل'), hint: k('اللقطة الخام قبل أي تعديل') },
  { id: 'after', label: k('بعد'), hint: k('اللقطة نفسها بعد أن أنهيتها') },
  { id: 'timeline', label: k('التايم لاين'), hint: k('شكل التايم لاين عندك') },
  { id: 'motion_before', label: k('قبل الموشن'), hint: k('الفكرة أو السكتش') },
  { id: 'motion_after', label: k('بعد الموشن'), hint: k('الموشن النهائي') },
  { id: 'sfx_before', label: k('المؤثرات الصوتية: قبل'), hint: k('التايم لاين قبل إضافة المؤثرات') },
  { id: 'sfx_after', label: k('المؤثرات الصوتية: بعد'), hint: k('التايم لاين بعد المؤثرات') },
  { id: 'audio_before', label: k('ترتيب الصوت: قبل'), hint: k('مسارات الصوت الخام') },
  { id: 'audio_after', label: k('ترتيب الصوت: بعد'), hint: k('الصوت بعد الترتيب والمكساج') },
  { id: 'color_before', label: k('الكاميرا والألوان: قبل'), hint: k('اللقطة قبل التصحيح') },
  { id: 'color_after', label: k('الكاميرا والألوان: بعد'), hint: k('اللقطة بعد تصحيح الألوان') },
  { id: 'stopped', label: k('أين توقفت'), hint: k('صوّر المكان الذي توقفت عنده واكتب السبب') },
];
const slotLabel = (id: AlbumSlot) => tr(SLOTS.find((s) => s.id === id)!.label);

/** الأقسام: كل قسم قبل/بعد أو خانة واحدة */
const SECTIONS: Array<{ id: string; label: string; icon: LucideIcon; slots: AlbumSlot[] }> = [
  { id: 'cut', label: k('قبل / بعد'), icon: Clapperboard, slots: ['before', 'after'] },
  { id: 'motion', label: k('الموشن'), icon: Sparkles, slots: ['motion_before', 'motion_after'] },
  { id: 'sfx', label: k('المؤثرات الصوتية'), icon: Music, slots: ['sfx_before', 'sfx_after'] },
  { id: 'audio', label: k('ترتيب الصوت'), icon: AudioLines, slots: ['audio_before', 'audio_after'] },
  { id: 'color', label: k('الكاميرا والألوان'), icon: Palette, slots: ['color_before', 'color_after'] },
  { id: 'timeline', label: k('التايم لاين'), icon: Rows3, slots: ['timeline'] },
  { id: 'stopped', label: k('أين توقفت'), icon: PauseCircle, slots: ['stopped'] },
  { id: 'notes', label: k('ملاحظات'), icon: NotebookPen, slots: [] },
];
/** غير المونتاج: أقسامه عامة، وما فيه صور يبقى ظاهراً */
const GENERAL = ['cut', 'timeline', 'stopped', 'notes'];
const turned = (s: Shot): React.CSSProperties | undefined => (s.rot ? { transform: `rotate(${s.rot}deg)${s.rot % 180 ? ' scale(.5625)' : ''}` } : undefined);

function Compare({ a, b }: { a: Shot; b: Shot }) {
  const [at, setAt] = useState(50);
  return (
    <div className="flex flex-col gap-2" dir="ltr">
      <div className="bg-well relative aspect-video w-full overflow-hidden rounded-xl">
        <img src={imageUrl(b.file)} alt={tr('بعد')} className="absolute inset-0 h-full w-full object-contain" style={turned(b)} />
        <span className="bg-well absolute inset-0" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}>
          <img src={imageUrl(a.file)} alt={tr('قبل')} className="h-full w-full object-contain" style={turned(a)} />
        </span>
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

/** رزمة صور: الحالية بالأمام والأقدم خلفها بميلان ثلاثي الأبعاد */
function Deck({ slot, shots, selected, onSelect, onFiles, onCapture, onOpen, deep }: { deep: boolean; slot: AlbumSlot; shots: Shot[]; selected: boolean; onSelect(): void; onFiles(f: File[]): void; onCapture(): void; onOpen(s: Shot): void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [idx, setIdx] = useState(0);
  const n = shots.length;
  const i = n ? ((idx % n) + n) % n : 0;
  const cur = shots[i];
  useEffect(() => setIdx(0), [n]);
  const Prev = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;
  const info = SLOTS.find((s) => s.id === slot)!;
  return (
    <section
      aria-label={tr(info.label)}
      className={`flex min-w-0 flex-1 flex-col gap-3 rounded-xl p-4 transition ${selected || over ? 'ring-accent ring-2 ring-inset' : ''}`}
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
        <h2 className="flex-1 text-[15px] font-semibold">
          {tr(info.label)} {n > 0 && <span className="text-faint ft-mono text-[12px] font-normal">{i + 1}/{n}</span>}
        </h2>
        <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" title={tr('لقطة شاشة')} aria-label={tr('لقطة شاشة')} disabled={!ft} onClick={onCapture}>
          <Camera size={15} />
        </button>
        <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn h-8! w-8!" title={tr('اختر صوراً (يمكن أكثر من واحدة)')} aria-label={tr('اختر صوراً (يمكن أكثر من واحدة)')} onClick={() => fileRef.current?.click()}>
          <ImagePlus size={15} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (onFiles([...(e.target.files ?? [])]), (e.target.value = ''))} />
      </div>
      {cur ? (
        <div className="relative aspect-video w-full" style={{ perspective: 1200 }}>
          {shots
            .map((s, j) => ({ s, d: (j - i + n) % n }))
            .filter((x) => x.d < (deep ? 4 : 1))
            .map(({ s, d }) => (
              <button
                key={s.id}
                type="button"
                className="bg-well absolute inset-0 overflow-hidden rounded-xl shadow-[0_10px_30px_rgba(0,0,0,.35)] transition-all duration-500 ease-out"
                style={{
                  transform: `translate3d(${d * (lang === 'ar' ? -22 : 22)}px, ${d * -10}px, ${d * -60}px) rotateY(${d * (lang === 'ar' ? 6 : -6)}deg)`,
                  zIndex: 10 - d,
                  opacity: 1 - d * 0.22,
                  pointerEvents: d ? 'none' : undefined,
                }}
                onClick={() => onOpen(s)}
                aria-label={tr('افتح الصورة وملاحظاتها')}
                tabIndex={d ? -1 : 0}
              >
                <img src={imageUrl(s.file)} alt="" loading="lazy" className="h-full w-full object-contain" style={turned(s)} />
              </button>
            ))}
          {n > 1 && (
            <>
              <button type="button" className="absolute start-2 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75" aria-label={tr('السابقة')} onClick={(e) => (e.stopPropagation(), setIdx(i - 1))}>
                <Prev size={18} />
              </button>
              <button type="button" className="absolute end-2 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75" aria-label={tr('التالية')} onClick={(e) => (e.stopPropagation(), setIdx(i + 1))}>
                <Next size={18} />
              </button>
            </>
          )}
        </div>
      ) : (
        <button type="button" className="text-faint hover:text-muted grid aspect-video w-full place-items-center rounded-xl border-2 border-dashed border-line-strong text-center text-[13px]" onClick={() => fileRef.current?.click()}>
          <span className="flex flex-col items-center gap-2">
            <ImagePlus size={28} />
            {tr(info.hint)}
          </span>
        </button>
      )}
      <p className="text-muted min-h-5 truncate text-[12.5px]" dir="auto">
        {cur ? cur.title || cur.note || formatDateTime(cur.at) : selected ? tr('الآن اضغط Ctrl+V أو اسحب صورة') : tr('اضغط هنا ثم Ctrl+V، أو اسحب صورة')}
      </p>
    </section>
  );
}

/** تكبير بالعجلة أو الأزرار، وسحب للتحريك */
function ZoomImage({ shot }: { shot: Shot }) {
  const [z, setZ] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const zoom = (next: number) => {
    const v = Math.min(6, Math.max(1, next));
    setZ(v);
    if (v === 1) setAt({ x: 0, y: 0 });
  };
  return (
    <div
      className="bg-well relative h-[55vh] w-full touch-none overflow-hidden rounded-lg"
      onWheel={(e) => zoom(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2))}
      onPointerDown={(e) => {
        if (z === 1 || (e.target as HTMLElement).closest('button')) return;
        drag.current = { x: e.clientX - at.x, y: e.clientY - at.y };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => drag.current && setAt({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={() => zoom(z > 1 ? 1 : 2.5)}
      style={{ cursor: z > 1 ? 'grab' : 'zoom-in' }}
    >
      <div className="h-full w-full" style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${z})` }}>
        <img src={imageUrl(shot.file)} alt="" draggable={false} className="h-full w-full object-contain" style={turned(shot)} />
      </div>
      <div className="absolute end-2 bottom-2 flex items-center gap-1 rounded-full bg-black/60 p-1 text-white">
        <button type="button" className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/20" aria-label={tr('تصغير')} onClick={() => zoom(z / 1.4)}><Minus size={14} /></button>
        <span className="ft-mono w-11 text-center text-[12px]">{Math.round(z * 100)}%</span>
        <button type="button" className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/20" aria-label={tr('تكبير')} onClick={() => zoom(z * 1.4)}><Plus size={14} /></button>
        <button type="button" className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/20" aria-label={tr('تدوير')} title={tr('تدوير')} onClick={() => useAlbumStore.getState().patch(shot.id, { rot: ((shot.rot ?? 0) + 90) % 360 })}><RotateCw size={14} /></button>
      </div>
    </div>
  );
}

/** الرف: كل مشروع كتاب، ينفتح غلافه عند المرور ويظهر آخر ما فيه */
function Shelf({ list, shots, onOpen }: { list: EditorProject[]; shots: Shot[]; onOpen(id: string): void }) {
  const { deep, size } = useAlbumStore();
  const spaces = useSpaceStore((s) => s.spaces);
  return (
    <div className="ft-shelf ft-stagger" data-flat={!deep} style={{ '--z': size } as React.CSSProperties}>
      {list.map((p) => {
        const mine = shots.filter((s) => s.projectId === p.id);
        const last = mine[0];
        const cover = p.cover ?? (mine.find((s) => s.slot === 'after') ?? last)?.file;
        return (
          <button key={p.id} type="button" className="ft-book" style={{ '--c': p.color ?? spaces.find((s) => s.id === spaceIdOf(p))?.color ?? 'var(--ft-accent)' } as React.CSSProperties} onClick={() => onOpen(p.id)}>
            <span className="ft-book-body">
              <span className="ft-book-page">{last ? <img src={imageUrl(last.file)} alt="" loading="lazy" /> : <span className="p-3 text-center text-[12px]">{tr('صفحات تنتظر صورك')}</span>}</span>
              <span className="ft-book-cover">
                {cover ? <img src={imageUrl(cover)} alt="" loading="lazy" /> : <BookImage size={40} strokeWidth={1.4} className="opacity-70" />}
                <span className="ft-book-title" dir="auto">{p.name}</span>
              </span>
              <span className="ft-book-spine" />
            </span>
            <span className="flex w-full items-center gap-1.5 text-[12.5px]">
              {p.completedAt && <CheckCircle2 size={13} className="text-ok shrink-0" />}
              <span className="text-muted">{mine.length ? tr('الصور: {0}', mine.length) : tr('فارغ')}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** ملاحظات المشروع، وكل ما كُتب على صوره في مكان واحد */
function NotesPages({ project, shots, onOpen }: { project: EditorProject; shots: Shot[]; onOpen(id: string): void }) {
  const save = (description: string) => useProjectStore.getState().patchProject(project.id, { description: description.slice(0, 4000) });
  const written = shots.filter((s) => s.note || s.title);
  return (
    <>
      <div className="ft-leaf flex flex-col gap-2 p-5" style={{ viewTransitionName: 'ft-leaf-right' }}>
        <span className="text-[15px] font-semibold">{tr('ملاحظات المشروع')}</span>
        <textarea className="ft-ruled min-h-72 flex-1" dir="auto" value={project.description ?? ''} placeholder={tr('اكتب الفكرة، المراجع، أو ما تعلمته من هذا المشروع…')} aria-label={tr('ملاحظات المشروع')} onChange={(e) => save(e.target.value)} />
        <DictateButton onText={(t) => save(joinText(project.description ?? '', t))} />
      </div>
      <div className="ft-leaf flex flex-col gap-2 p-5" style={{ viewTransitionName: 'ft-leaf-left' }}>
        <span className="text-[15px] font-semibold">{tr('ما كتبته على الصور')}</span>
        {written.length ? (
          <ul className="flex max-h-[420px] flex-col gap-1 overflow-y-auto">
            {written.map((s) => (
              <li key={s.id}>
                <button type="button" className="hover:bg-hover flex w-full items-center gap-3 rounded-lg p-2 text-start" onClick={() => onOpen(s.id)}>
                  <img src={imageUrl(s.file)} alt="" loading="lazy" className="h-12 w-20 shrink-0 rounded-md object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="text-faint block text-[11.5px]">{slotLabel(s.slot)}</span>
                    <span className="line-clamp-2 text-[13px]" dir="auto">{[s.title, s.note].filter(Boolean).join(' — ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted text-[13px] leading-relaxed">{tr('اضغط أي صورة واكتب ملاحظتها، فتجتمع هنا.')}</p>
        )}
      </div>
    </>
  );
}

export function AlbumPage() {
  const projects = useProjectStore((s) => s.projects);
  const project = useProjectStore(selectActiveProject);
  const setActive = useProjectStore((s) => s.setActiveProject);
  const setCompleted = useProjectStore((s) => s.setCompleted);
  const shots = useAlbumStore((s) => s.shots);
  const { add, setNote, patch, remove } = useAlbumStore.getState();
  const notify = useAppStore((s) => s.notify);
  const { deep, size, setView: setLook } = useAlbumStore();
  const spaces = shownSpaces(useSpaceStore());
  const [shelf, setShelf] = useState(true);
  const [view, setView] = useState<'all' | 'compare'>('all');
  const [section, setSection] = useState('cut');
  const [slot, setSlot] = useState<AlbumSlot>('before');
  const [openId, setOpenId] = useState<string | null>(null);

  const mine = shots.filter((s) => s.projectId === project?.id);
  const of = (id: AlbumSlot) => mine.filter((s) => s.slot === id);
  const opened = mine.find((s) => s.id === openId);
  const sec = SECTIONS.find((x) => x.id === section)!;
  const sections = SECTIONS.filter((x) => (project?.kind ?? 'edit') === 'edit' || GENERAL.includes(x.id) || x.slots.some((s) => of(s).length));
  useEffect(() => void (sec.slots[0] && setSlot(sec.slots[0])), [section]);
  useEffect(() => void (sections.some((x) => x.id === section) || setSection('cut')), [project?.id]);
  const turn = (id: string) => {
    if (id === section) return;
    const next = SECTIONS.findIndex((x) => x.id === id) > SECTIONS.findIndex((x) => x.id === section);
    if (deep && view === 'all') transit(next ? 'leaf-next' : 'leaf-prev', () => setSection(id));
    else setSection(id);
  };
  const flip = (open: string | null) => transit(open ? 'book-open' : 'book-close', () => (open && setActive(open), setShelf(!open)));
  const books = projects.filter((p) => !p.archived && !isList(p) && spaces.some((s) => s.id === spaceIdOf(p))).sort((x, y) => (y.lastOpenedAt ?? y.createdAt) - (x.lastOpenedAt ?? x.createdAt));
  const inBook = !shelf && !!project;

  /** يرجع معرّف الصورة إذا حُفظت. quiet = ضمن دفعة */
  const save = async (src: string, target: AlbumSlot, title = '', quiet = false): Promise<string | null> => {
    if (!project) return null;
    if (!ft) return notify(tr('الألبوم يحفظ داخل البرنامج على ويندوز فقط.'), 'warn'), null;
    if (useAlbumStore.getState().shots.filter((s) => s.projectId === project.id).length >= MAX_SHOTS) return notify(tr('وصل الألبوم إلى {0} صورة لهذا المشروع. احذف شيئاً قديماً أولاً.', MAX_SHOTS), 'warn'), null;
    try {
      const id = `shot_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const { base64 } = await toJpeg(src, 2560, 0.9);
      const res = await ft.album.save(id, base64);
      if (!res.ok || !res.data) throw new Error(res.error ?? tr('لم تُحفظ الصورة'));
      add({ id, projectId: project.id, slot: target, file: res.data, note: '', title: title.slice(0, 120), at: Date.now() });
      if (quiet) return id;
      // «أين توقفت» بدون سبب لا تفيد غداً ⇒ نفتح الملاحظة مباشرة
      if (target === 'stopped') setOpenId(id);
      else notify(tr('حُفظت في «{0}»', slotLabel(target)), 'ok', () => useAlbumStore.getState().remove(id));
      return id;
    } catch (e) {
      notify(e instanceof Error ? e.message : tr('لم تُحفظ الصورة'), 'warn');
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
    if (images.length > 1 && done.length) notify(tr('حُفظت {0} صور في «{1}»', done.length, slotLabel(target)), 'ok', () => done.forEach((id) => useAlbumStore.getState().remove(id)));
  };
  const capture = async (target: AlbumSlot) => {
    const res = await ft?.album.capture();
    if (res?.ok && res.data) await save(res.data, target);
    else notify(res?.error ?? tr('لم أستطع تصوير الشاشة'), 'warn');
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/'));
      if (!files.length || shelf) return;
      e.preventDefault();
      void fromFiles(files, slot);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [slot, project?.id, shelf]);

  const pairs = SECTIONS.filter((x) => x.slots.length === 2);
  const cmp = pairs.find((x) => x.id === section) ?? pairs[0];
  const [a, b] = [of(cmp.slots[0])[0], of(cmp.slots[1])[0]];
  const toggleDone = () => {
    if (!project) return;
    const done = !project.completedAt;
    setCompleted(project.id, done);
    notify(done ? tr('مبارك! أُعلن «{0}» مكتملاً.', project.name) : tr('أُعيد «{0}» إلى قيد العمل.', project.name), done ? 'ok' : 'info', () => setCompleted(project.id, !done));
  };

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('ألبوم المشروع')} subtitle={inBook ? tr('الصور: {0} من {1}', mine.length, MAX_SHOTS) : tr('كل مشروع كتاب: كيف بدأ، وكيف أصبح، وأين توقفت')}>
        <div className="flex items-center gap-1">
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('تصغير')} title={tr('تصغير')} disabled={size <= 0.7} onClick={() => setLook({ size: size - 0.15 })}>
            <Minus size={15} />
          </button>
          <button type="button" className="ft-btn ft-btn-ghost ft-icon-btn" aria-label={tr('تكبير')} title={tr('تكبير')} disabled={size >= 1.8} onClick={() => setLook({ size: size + 0.15 })}>
            <Plus size={15} />
          </button>
          <button type="button" className="ft-btn" aria-pressed={deep} title={tr('شكل ثلاثي الأبعاد')} onClick={() => setLook({ deep: !deep })}>
            <Box size={15} className={deep ? 'text-accent' : ''} />
            {deep ? tr('ثلاثي الأبعاد') : tr('مسطّح')}
          </button>
        </div>
        {inBook && (
          <button type="button" className="ft-btn" onClick={() => flip(null)}>
            <Library size={15} />
            {tr('الرف')}
          </button>
        )}
        {inBook && <select className="ft-input w-56!" value={project?.id ?? ''} aria-label={tr('المشروع')} onChange={(e) => setActive(e.target.value || null)}>
          {!project && <option value="">{tr('— اختر —')}</option>}
          {books.map((x) => (
            <option key={x.id} value={x.id}>
              {x.completedAt ? '✓ ' : ''}
              {x.name}
            </option>
          ))}
        </select>}
        {inBook && (
          <button type="button" className={`ft-btn ${project.completedAt ? 'ft-btn-primary' : ''}`} onClick={toggleDone} aria-pressed={!!project.completedAt}>
            <CheckCircle2 size={15} />
            {project.completedAt ? tr('مكتمل') : tr('اكتمل المشروع')}
          </button>
        )}
        {inBook && <Pills<'all' | 'compare'> label={tr('العرض')} value={view} onChange={setView} options={[{ id: 'all', label: tr('الصور') }, { id: 'compare', label: tr('مقارنة') }]} />}
      </PageHeader>

      {!inBook ? (
        books.length ? <Shelf list={books} shots={shots} onOpen={flip} /> : <Empty icon={<FolderPlus size={26} />} title={tr('رفّك فارغ')} text={tr('لكل مشروع كتاب يحفظ صوره. أنشئ مشروعاً من صفحة المهام ليظهر كتابه هنا.')} />
      ) : (
        <>
          <nav className="flex flex-wrap gap-1.5" aria-label={tr('أقسام الألبوم')}>
            {sections.map((x) => {
              const count = x.slots.reduce((m, s) => m + of(s).length, 0);
              const Icon = x.icon;
              const on = x.id === section;
              return (
                <button key={x.id} type="button" onClick={() => turn(x.id)} aria-pressed={on} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] transition ${on ? 'bg-accent text-accent-fg shadow' : 'bg-panel hover:bg-hover text-muted'}`}>
                  <Icon size={14} />
                  {x.id === 'timeline' && project.kind === 'life' ? tr('صور العمل') : tr(x.label)}
                  {count > 0 && <span className={`rounded-full px-1.5 text-[11px] ${on ? 'bg-white/25' : 'bg-hover'}`}>{count}</span>}
                </button>
              );
            })}
          </nav>
          {view === 'all' ? (
            <>
              <div className="shrink-0 overflow-x-auto">
              <div className="ft-openbook" data-flat={!deep} style={{ width: `${size * 100}%` }}>
                {!sec.slots.length && <NotesPages project={project} shots={mine} onOpen={setOpenId} />}
                {sec.slots.map((s, n) => (
                  <div key={s} className="ft-leaf flex" style={{ viewTransitionName: n ? 'ft-leaf-left' : 'ft-leaf-right' }}>
                  <Deck deep={deep} slot={s} shots={of(s)} selected={slot === s} onSelect={() => setSlot(s)} onFiles={(f) => void fromFiles(f, s)} onCapture={() => void capture(s)} onOpen={(x) => setOpenId(x.id)} />
                  </div>
                ))}
                {sec.slots.length === 1 && (
                  <div className="ft-leaf flex flex-col gap-3 p-5" style={{ viewTransitionName: 'ft-leaf-left' }}>
                    <span className="text-[15px] font-semibold">{tr('ملاحظات هذه الصفحة')}</span>
                    {of(sec.slots[0])[0] ? (
                      <>
                        <textarea className="ft-ruled min-h-40 flex-1" dir="auto" value={of(sec.slots[0])[0].note} placeholder={tr('اكتب ملاحظة عن آخر صورة…')} aria-label={tr('ملاحظة')} onChange={(e) => setNote(of(sec.slots[0])[0].id, e.target.value)} />
                        <DictateButton onText={(t) => setNote(of(sec.slots[0])[0].id, joinText(of(sec.slots[0])[0].note, t))} />
                      </>
                    ) : (
                      <p className="text-muted text-[13px] leading-relaxed">{tr('أضف صورة في الصفحة المقابلة، ثم اكتب عنها هنا.')}</p>
                    )}
                  </div>
                )}
              </div>
              </div>
              <p className="text-faint flex items-center gap-1.5 text-[12px]">
                <ClipboardPaste size={13} />
                {tr('Win+Shift+S يصوّر جزءاً من الشاشة، ثم اضغط الخانة و Ctrl+V.')}
              </p>
            </>
          ) : (
            <section className="ft-glass flex flex-col items-center gap-4 p-5">
              {a && b ? (
                <div className="w-full max-w-4xl">
                  <Compare a={a} b={b} />
                </div>
              ) : (
                <Empty icon={<Images size={26} />} title={tr('تحتاج صورتين')} text={tr('أضف صورة «{0}» وصورة «{1}» لتقارن.', slotLabel(cmp.slots[0]), slotLabel(cmp.slots[1]))} />
              )}
            </section>
          )}
        </>
      )}

      {opened && (
        <Modal label={slotLabel(opened.slot)} onClose={() => setOpenId(null)} width="max-w-4xl">
          <ZoomImage key={opened.id} shot={opened} />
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
            <span className="text-muted text-[13px]">{opened.slot === 'stopped' ? tr('لماذا توقفت هنا؟ وما أول شيء ستفعله عند عودتك؟') : tr('ملاحظة')}</span>
            <span className="flex items-start gap-2">
              <textarea autoFocus className="ft-input min-h-20 flex-1 py-2! leading-relaxed" dir="auto" value={opened.note} onChange={(e) => setNote(opened.id, e.target.value)} />
              <DictateButton onText={(t) => setNote(opened.id, joinText(opened.note, t))} />
            </span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-faint flex-1 text-[12px]">{formatDateTime(opened.at)}</span>
            <button type="button" className="ft-btn ft-btn-ghost hover:text-danger" onClick={() => (setOpenId(null), notify(tr('حُذفت الصورة'), 'info', remove(opened.id)))}>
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
