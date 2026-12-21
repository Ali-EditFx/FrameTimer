/**
 * دفترك الخاص: صفحة لكل يوم بعنوان تختاره، ثيمات وألوان، خطوط، صور ونصوص تسحبها لأي مكان،
 * قلم وأشكال للتعليم والإشارة، و«صورة ← نص» بقارئ ويندوز المدمج. لا يغادر جهازك ولا يقرؤه المساعد.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  ArrowUpRight, Bold, BringToFront, ChevronLeft, ChevronRight, Circle, Eraser, FlipHorizontal2, FlipVertical2, GripHorizontal, Highlighter, ImagePlus, Loader2, Lock, Minus,
  MousePointer2, Palette, Pen, RotateCcw, RotateCw, ScanText, Search, Square, Trash2, Triangle, Type, Undo2, X,
} from 'lucide-react';
import { Card, imageUrl, PageHeader } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { lang, locale, tr } from '@/lib/i18n';
import { fontCss, NOTE_FONTS, registerNoteFonts } from '@/lib/noteFonts';
import { toJpeg } from '@/lib/toJpeg';
import { useAppStore } from '@/store/useAppStore';
import { todayKey } from '@/store/storage';
import {
  MAX_BOXES, MAX_IMAGES, NOTEBOOK_THEMES, PAGE_LIMIT, PATTERNS, pageOf, useNotebookStore,
  type NoteBox, type NoteImage, type NotePage, type Pattern, type Stroke, type StrokeKind, type TextStyle,
} from '@/store/useNotebookStore';

const shift = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d + n));
};
const longDate = (day: string) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${day}T12:00`));
const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const pickFile = (): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });

type Tool = 'select' | 'text' | StrokeKind | 'eraser' | 'eraseAll';
const TOOLS: { id: Tool; icon: ReactNode; label: string }[] = [
  { id: 'select', icon: <MousePointer2 size={15} />, label: 'تحديد وتحريك' },
  { id: 'text', icon: <Type size={15} />, label: 'نص حرّ: اضغط على الورقة' },
  { id: 'pen', icon: <Pen size={15} />, label: 'قلم' },
  { id: 'mark', icon: <Highlighter size={15} />, label: 'قلم تظليل' },
  { id: 'line', icon: <Minus size={15} />, label: 'خط' },
  { id: 'arrow', icon: <ArrowUpRight size={15} />, label: 'سهم' },
  { id: 'rect', icon: <Square size={15} />, label: 'مستطيل' },
  { id: 'ellipse', icon: <Circle size={15} />, label: 'دائرة' },
  { id: 'tri', icon: <Triangle size={15} />, label: 'مثلث' },
  { id: 'eraser', icon: <Eraser size={15} />, label: 'ممحاة الرسم فقط' },
  { id: 'eraseAll', icon: <span className="relative"><Eraser size={15} /><span className="absolute -end-1.5 -top-1.5 text-[10px] leading-none font-bold">+</span></span>, label: 'ممحاة كل شيء: رسم ونصوص وصور' },
];
const SWATCHES = ['#1f1a17', '#ffffff', '#e5484d', '#f5a524', '#f3d46b', '#30a46c', '#3e8ed0', '#8e4ec6'];
const WIDTHS = [{ v: 0, label: 'بعرض النافذة' }, { v: 700, label: 'صغيرة' }, { v: 1000, label: 'متوسطة' }, { v: 1400, label: 'كبيرة' }, { v: 2000, label: 'كبيرة جداً' }];

const hexA = (hex: string, a: number) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || a >= 1) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
function patternCss(p: Pattern, rgb: string) {
  if (p === 'grid')
    return {
      backgroundImage: `linear-gradient(rgba(${rgb},.28) 1px, transparent 1px), linear-gradient(90deg, rgba(${rgb},.28) 1px, transparent 1px), linear-gradient(rgba(${rgb},.12) 1px, transparent 1px), linear-gradient(90deg, rgba(${rgb},.12) 1px, transparent 1px)`,
      backgroundSize: '120px 120px, 120px 120px, 24px 24px, 24px 24px',
    };
  if (p === 'lines') return { backgroundImage: `linear-gradient(transparent 27px, rgba(${rgb},.3) 28px)`, backgroundSize: '100% 28px' };
  if (p === 'dots') return { backgroundImage: `radial-gradient(circle, rgba(${rgb},.45) 1.3px, transparent 1.6px)`, backgroundSize: '24px 24px' };
  return {};
}
const textCss = (s?: TextStyle, fallback?: string) => ({
  fontFamily: fontCss(s?.font),
  fontSize: s?.size ?? 16,
  fontWeight: s?.bold ? 700 : undefined,
  color: s?.color || fallback,
  lineHeight: 1.6,
});

/** أبعاد الورقة: W بالبكسل الظاهر، وk نسبة تكبير الواجهة (حجم الواجهة يكبّر الإحداثيات) */
function paperOf(el: HTMLElement) {
  const p = el.closest('[data-paper]') as HTMLElement;
  const r = p.getBoundingClientRect();
  return { r, W: r.width, k: r.width / (p.offsetWidth || r.width) };
}

/** سحب عام: يعطي الإزاحة منذ الضغط، وينادي done عند الإفلات */
function dragFrom(e: ReactPointerEvent, move: (dx: number, dy: number) => void, done?: () => void) {
  e.preventDefault();
  e.stopPropagation();
  const sx = e.clientX;
  const sy = e.clientY;
  const mv = (ev: PointerEvent) => move(ev.clientX - sx, ev.clientY - sy);
  const up = () => {
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', up);
    done?.();
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}

function strokePath(s: Stroke, W: number) {
  const p = (i: number) => [(s.pts[i] * W) / 100, s.pts[i + 1]] as const;
  if (s.kind === 'pen' || s.kind === 'mark') {
    let d = '';
    for (let i = 0; i < s.pts.length; i += 2) d += `${i ? 'L' : 'M'}${p(i).join(' ')}`;
    return d;
  }
  const [x1, y1] = p(0);
  const [x2, y2] = s.pts.length >= 4 ? p(2) : p(0);
  if (s.kind === 'line') return `M${x1} ${y1}L${x2} ${y2}`;
  if (s.kind === 'arrow') {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const h = 10 + s.width * 2.5;
    return `M${x1} ${y1}L${x2} ${y2}M${x2 - h * Math.cos(a - 0.45)} ${y2 - h * Math.sin(a - 0.45)}L${x2} ${y2}L${x2 - h * Math.cos(a + 0.45)} ${y2 - h * Math.sin(a + 0.45)}`;
  }
  if (s.kind === 'rect') return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;
  if (s.kind === 'tri') return `M${(x1 + x2) / 2} ${y1}L${x2} ${y2}L${x1} ${y2}Z`;
  const rx = Math.abs(x2 - x1) / 2;
  const ry = Math.abs(y2 - y1) / 2;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
}

/** صورة على الورقة: تُسحب، تُكبّر من الزاوية، وتُدار وتُقلب وتُشفّف من شريط التحديد */
function PaperImage({ img, selected, active, erasing, onSelect, onChange, onDone, onErase }: { img: NoteImage; selected: boolean; active: boolean; erasing: boolean; onSelect(): void; onChange(p: Partial<NoteImage>): void; onDone(): void; onErase(): void }) {
  const drag = (e: ReactPointerEvent, mode: 'move' | 'size') => {
    if (erasing) return (e.preventDefault(), onErase());
    onSelect();
    const { W, k } = paperOf(e.currentTarget as HTMLElement);
    const rtl = lang === 'ar' ? -1 : 1;
    const s = { x: img.x, y: img.y, w: img.w };
    dragFrom(
      e,
      (dx, dy) =>
        mode === 'move'
          ? onChange({ x: Math.min(98, Math.max(-20, s.x + ((dx / W) * 100) * rtl)), y: Math.max(0, s.y + dy / k) })
          : onChange({ w: Math.min(100, Math.max(5, s.w - ((dx / W) * 100) * rtl)) }),
      onDone,
    );
  };
  const tf = `rotate(${img.rot ?? 0}deg) scale(${img.flipX ? -1 : 1}, ${img.flipY ? -1 : 1})`;
  return (
    <div
      className={`absolute touch-none ${erasing ? 'cursor-not-allowed hover:opacity-60' : active ? 'cursor-move' : 'pointer-events-none'} ${selected ? 'outline-accent outline-2 outline-offset-4' : ''}`}
      style={{ insetInlineStart: `${img.x}%`, top: img.y, width: `${img.w}%`, zIndex: 10 }}
      onPointerDown={(e) => drag(e, 'move')}
      onPointerEnter={(e) => erasing && e.buttons === 1 && onErase()}
    >
      <img src={imageUrl(img.file)} alt="" draggable={false} className="w-full rounded-md shadow-lg select-none" style={{ transform: tf, opacity: img.opacity ?? 1 }} />
      {selected && <span className="bg-accent absolute -bottom-2 -start-2 h-4 w-4 cursor-nesw-resize rounded-full ring-2 ring-white" onPointerDown={(e) => drag(e, 'size')} aria-hidden />}
    </div>
  );
}

/** نص حرّ: يكبر مع الكتابة، يُسحب من أي مكان فيه، ونقرة واحدة تفتح الكتابة. الزاوية تحدد أقصى عرض */
function PaperBox({ box, selected, active, erasing, fg, onSelect, onChange, onDone, onErase, autoFocus }: { box: NoteBox; selected: boolean; active: boolean; erasing: boolean; fg: string; onSelect(): void; onChange(p: Partial<NoteBox>): void; onDone(): void; onErase(): void; autoFocus: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(autoFocus);
  useEffect(() => {
    if (autoFocus) setEditing(true);
  }, [autoFocus]);
  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (!selected) setEditing(false);
  }, [selected]);
  const move = (e: ReactPointerEvent, mode: 'move' | 'size') => {
    if (erasing) return (e.preventDefault(), onErase());
    if (mode === 'move' && editing && e.target === ref.current) return;
    onSelect();
    const { W, k } = paperOf(e.currentTarget as HTMLElement);
    const s = { x: box.x, y: box.y, w: box.w };
    let moved = false;
    dragFrom(
      e,
      (dx, dy) => {
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (!moved) return;
        if (mode === 'move') onChange({ x: Math.min(95, Math.max(-5, s.x + (dx / W) * 100)), y: Math.max(0, s.y + dy / k) });
        else onChange({ w: Math.min(100, Math.max(8, s.w + (dx / W) * 100)) });
      },
      () => (moved ? onDone() : mode === 'move' && setEditing(true)),
    );
  };
  const css = textCss(box, fg);
  return (
    <div
      className={`group absolute rounded-md ${erasing ? 'cursor-not-allowed hover:opacity-60' : active ? (editing ? '' : 'cursor-move') : 'pointer-events-none'} ${selected ? 'outline-accent outline-2 outline-dashed' : 'hover:outline-1 hover:outline-dashed hover:outline-current/30'}`}
      style={{ left: `${box.x}%`, top: box.y, width: 'max-content', minWidth: 48, maxWidth: `${Math.max(8, Math.min(box.w, 100 - box.x))}%`, zIndex: 20 }}
      onPointerDown={(e) => move(e, 'move')}
      onPointerEnter={(e) => erasing && e.buttons === 1 && onErase()}
      title={editing || erasing ? undefined : tr('اسحب لتحريك النص، وانقر للكتابة')}
    >
      <span
        className={`bg-accent absolute -top-5 left-1/2 flex h-4 w-10 -translate-x-1/2 cursor-move items-center justify-center rounded-t-md text-white ${selected ? '' : 'opacity-0 group-hover:opacity-100'}`}
        aria-hidden
      >
        <GripHorizontal size={12} />
      </span>
      <div className="grid">
        {/* نسخة مخفية من النص تحدد عرض الصندوق وطوله */}
        <span aria-hidden dir="auto" className="invisible px-1.5 py-0.5 break-words whitespace-pre-wrap" style={{ ...css, gridArea: '1 / 1' }}>
          {(box.text || tr('اكتب هنا…')) + ' '}
        </span>
        <textarea
          ref={ref}
          className="block h-full w-full resize-none overflow-hidden bg-transparent px-1.5 py-0.5 outline-none"
          style={{ ...css, gridArea: '1 / 1', pointerEvents: editing ? 'auto' : 'none' }}
          dir="auto"
          rows={1}
          readOnly={!editing}
          value={box.text}
          placeholder={tr('اكتب هنا…')}
          onChange={(e) => onChange({ text: e.target.value })}
          onBlur={() => (setEditing(false), onDone())}
        />
      </div>
      {selected && <span className="bg-accent absolute -end-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-ew-resize rounded-full ring-2 ring-white" onPointerDown={(e) => move(e, 'size')} title={tr('اسحب لتحديد أقصى عرض للنص')} aria-hidden />}
    </div>
  );
}

/** شريط رقمي: منزلق + رقم تكتبه بيدك */
function Slide({ label, value, min, max, unit, onStart, onChange }: { label: ReactNode; value: number; min: number; max: number; unit: string; onStart(): void; onChange(v: number): void }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  return (
    <label className="flex items-center gap-1">
      {label}
      <input type="range" min={min} max={max} value={value} className="w-24" onPointerDown={onStart} onChange={(e) => onChange(clamp(Number(e.target.value)))} />
      <input
        type="number"
        min={min}
        max={max}
        className="ft-input ft-mono h-7! w-14! px-1! text-center text-[12px]!"
        value={Math.round(value)}
        onFocus={onStart}
        onChange={(e) => e.target.value !== '' && onChange(clamp(Number(e.target.value)))}
      />
      <span className="text-faint">{unit}</span>
    </label>
  );
}

const Btn = ({ on, title, onClick, children, disabled }: { on?: boolean; title: string; onClick(): void; children: ReactNode; disabled?: boolean }) => (
  <button type="button" disabled={disabled} className={`grid h-8 min-w-8 place-items-center rounded-md px-1.5 text-[12.5px] transition ${on ? 'bg-accent text-white' : 'hover:bg-hover'} disabled:opacity-40`} title={tr(title)} aria-label={tr(title)} aria-pressed={on} onClick={onClick}>
    {children}
  </button>
);
const Sep = () => <span className="bg-line mx-1 h-6 w-px" />;

export function NotebookPage() {
  const { pages, theme, pattern, custom, alpha, setTheme, setLook, update, replace } = useNotebookStore();
  const notify = useAppStore((s) => s.notify);
  const today = todayKey();
  const [day, setDay] = useState(today);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<'image' | 'ocr' | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [color, setColor] = useState('#e5484d');
  const [width, setWidth] = useState(3);
  const [sel, setSel] = useState<{ kind: 'img' | 'box'; id: string } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [draft, setDraftState] = useState<Stroke | null>(null);
  // نسخة فورية من الرسم الجاري: أحداث المؤشر أسرع من إعادة الرسم
  const draftRef = useRef<Stroke | null>(null);
  const setDraft = (d: Stroke | null | ((p: Stroke | null) => Stroke | null)) => {
    draftRef.current = typeof d === 'function' ? d(draftRef.current) : d;
    setDraftState(draftRef.current);
  };
  const [paperW, setPaperW] = useState(900);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const history = useRef<Record<string, NotePage[]>>({});
  const page = pageOf(pages[day]);
  const boxes = page.boxes ?? [];
  const strokes = page.strokes ?? [];
  const base = NOTEBOOK_THEMES.find((t) => t.id === theme) ?? NOTEBOOK_THEMES[0];
  const bg = theme === 'custom' ? custom.bg : base.bg;
  const fg = theme === 'custom' ? custom.fg : base.fg;
  const lineRgb = theme === 'custom' ? (() => { const n = parseInt(custom.fg.slice(1), 16) || 0; return `${n >> 16},${(n >> 8) & 255},${n & 255}`; })() : base.line;
  const days = useMemo(() => Object.keys(pages).sort().reverse(), [pages]);
  const found = q.trim() ? days.filter((d) => { const p = pageOf(pages[d]); return `${p.title}\n${p.text}\n${(p.boxes ?? []).map((b) => b.text).join('\n')}`.toLowerCase().includes(q.trim().toLowerCase()); }) : days;
  const allText = `${page.text} ${boxes.map((b) => b.text).join(' ')}`.trim();
  const words = allText ? allText.split(/\s+/).length : 0;
  const contentLow = Math.max(
    ...page.images.map((i) => i.y + 480),
    ...boxes.map((b) => b.y + 120),
    ...strokes.map((s) => Math.max(...s.pts.filter((_, i) => i % 2)) + 60),
    320,
  );
  const lowest = Math.max(contentLow, page.height ?? 700);
  const selImg = sel?.kind === 'img' ? page.images.find((i) => i.id === sel.id) : undefined;
  const selBox = sel?.kind === 'box' ? boxes.find((b) => b.id === sel.id) : undefined;
  const textStyle: TextStyle = selBox ?? page.style ?? {};

  useEffect(registerNoteFonts, []);
  useEffect(() => setSel(null), [day]);
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [day, page.text, page.style]);
  useLayoutEffect(() => {
    const el = paperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPaperW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cur = () => pageOf(useNotebookStore.getState().pages[day]);
  /** يحفظ نسخة قبل كل تغيير حتى يرجعه زر التراجع */
  const snap = () => {
    const h = (history.current[day] ??= []);
    h.push(structuredClone(cur()));
    if (h.length > 60) h.shift();
  };
  const commit = (patch: Partial<NotePage>) => {
    snap();
    update(day, patch);
  };
  const undo = () => {
    const prev = history.current[day]?.pop();
    if (!prev) return notify(tr('لا يوجد ما يُتراجع عنه في هذه الصفحة'), 'info');
    replace(day, prev);
    setSel(null);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select');
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.preventDefault(), undo());
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) (e.preventDefault(), removeSel());
      if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const setImg = (id: string, p: Partial<NoteImage>) => update(day, { images: cur().images.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const setBox = (id: string, p: Partial<NoteBox>) => update(day, { boxes: (cur().boxes ?? []).map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const setStyle = (p: TextStyle) => {
    snap();
    if (selBox) setBox(selBox.id, p);
    else update(day, { style: { ...page.style, ...p } });
  };
  const removeSel = () => {
    if (!sel) return;
    snap();
    if (sel.kind === 'img') {
      update(day, { images: cur().images.filter((x) => x.id !== sel.id) });
      // shortcut: الملف يبقى بالقرص حتى يرجعه التراجع؛ يُنظَّف لاحقاً إن كبر المجلد
    } else update(day, { boxes: (cur().boxes ?? []).filter((x) => x.id !== sel.id) });
    setSel(null);
  };
  const front = () => {
    if (!selImg) return;
    commit({ images: [...page.images.filter((i) => i.id !== selImg.id), selImg] });
  };
  const addBox = (x: number, y: number, text = '') => {
    if (boxes.length >= MAX_BOXES) return notify(tr('الحد {0} نصاً حرّاً في الصفحة.', MAX_BOXES), 'warn');
    const id = uid('bx');
    commit({ boxes: [...boxes, { id, x, y, w: 90, text, ...(page.style ?? {}), ...(text ? {} : { color: undefined }) }] });
    setSel({ kind: 'box', id });
    setFresh(id);
    setTool('select');
  };

  /** الرسم: نقطة البداية إلى الإفلات */
  const pos = (e: { clientX: number; clientY: number }) => {
    const { r, k } = paperOf(paperRef.current!);
    return [((e.clientX - r.left) / r.width) * 100, (e.clientY - r.top) / k] as const;
  };
  const onPaperDown = (e: ReactPointerEvent) => {
    if (tool === 'select' || tool === 'eraser' || tool === 'eraseAll') return;
    setPaperW(paperRef.current!.clientWidth); // احتياط إن فات مراقب الحجم تغيير حجم الواجهة
    const [x, y] = pos(e);
    if (tool === 'text') return (e.preventDefault(), addBox(Math.max(0, Math.min(85, x)), y));
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDraft({ id: uid('st'), kind: tool, color, width: tool === 'mark' ? width * 4 : width, pts: [x, y] });
  };
  const onPaperMove = (e: ReactPointerEvent) => {
    if (!draftRef.current) return;
    const [x, y] = pos(e);
    setDraft((d) => (!d ? d : d.kind === 'pen' || d.kind === 'mark' ? { ...d, pts: [...d.pts, x, y] } : { ...d, pts: [d.pts[0], d.pts[1], x, y] }));
  };
  const onPaperUp = () => {
    const d = draftRef.current;
    if (!d) return;
    if (d.pts.length >= 4) commit({ strokes: [...(cur().strokes ?? []), d] });
    setDraft(null);
  };
  const erase = (id: string) => commit({ strokes: (cur().strokes ?? []).filter((s) => s.id !== id) });
  const eraseItem = (kind: 'img' | 'box', id: string) => {
    if (kind === 'img') commit({ images: cur().images.filter((x) => x.id !== id) });
    else commit({ boxes: (cur().boxes ?? []).filter((x) => x.id !== id) });
    setSel(null);
  };
  /** تطويل الورقة أو تقصيرها بسحب الحافة السفلية */
  const resizeHeight = (e: ReactPointerEvent) => {
    snap();
    const { k } = paperOf(paperRef.current!);
    const start = lowest;
    dragFrom(e, (_dx, dy) => update(day, { height: Math.max(contentLow, Math.round(start + dy / k)) }));
  };

  const addImage = async () => {
    if (!ft) return notify(tr('الصور تُحفظ داخل البرنامج على ويندوز فقط.'), 'warn');
    if (page.images.length >= MAX_IMAGES) return notify(tr('الحد {0} صور بالصفحة.', MAX_IMAGES), 'warn');
    const f = await pickFile();
    if (!f) return;
    setBusy('image');
    const url = URL.createObjectURL(f);
    try {
      const id = uid('nb');
      const res = await ft.album.save(id, (await toJpeg(url, 1600, 0.88)).base64);
      if (!res.ok || !res.data) throw new Error();
      const y = (paperRef.current?.parentElement?.scrollTop ?? 0) + 40;
      commit({ images: [...cur().images, { id, file: res.data, x: 5, y, w: 40 }] });
      setSel({ kind: 'img', id });
      setTool('select');
    } catch {
      notify(tr('لم تُحفظ الصورة'), 'warn');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(null);
    }
  };

  const imageToText = async () => {
    if (!ft) return notify(tr('قراءة النص من الصور تعمل داخل البرنامج على ويندوز فقط.'), 'warn');
    const f = await pickFile();
    if (!f) return;
    setBusy('ocr');
    const url = URL.createObjectURL(f);
    try {
      const res = await ft.ai.ocr((await toJpeg(url, 3000, 0.95)).base64);
      if (!res.ok) throw new Error(res.error);
      if (!res.data?.trim()) return notify(tr('لم نجد نصاً واضحاً في الصورة.'), 'warn');
      addBox(lang === 'ar' ? 55 : 5, (paperRef.current?.parentElement?.scrollTop ?? 0) + 40, res.data.trim());
      notify(tr('أُضيف النص إلى الصفحة كنص حرّ، اسحبه وغيّر خطه كما تريد.'), 'ok');
    } catch (e) {
      notify(e instanceof Error && e.message ? e.message : tr('تعذّرت قراءة النص من الصورة'), 'warn');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(null);
    }
  };

  const Prev = lang === 'ar' ? ChevronRight : ChevronLeft;
  const Next = lang === 'ar' ? ChevronLeft : ChevronRight;
  const drawing = tool !== 'select' && tool !== 'eraser' && tool !== 'eraseAll';
  const erasingAll = tool === 'eraseAll';
  const shown = draft ? [...strokes, draft] : strokes;

  return (
    <div className="ft-page flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <PageHeader title={tr('دفترك الخاص')} subtitle={<span className="inline-flex items-center gap-1.5"><Lock size={13} />{tr('يبقى على جهازك فقط، ولا يقرؤه المساعد.')}</span>}>
        <label className="text-muted flex items-center gap-1.5 text-[13px]">
          <Palette size={15} />
          <select className="ft-input h-9! w-40!" value={theme} aria-label={tr('شكل الورقة')} onChange={(e) => setTheme(e.target.value as typeof theme)}>
            {NOTEBOOK_THEMES.map((t) => (
              <option key={t.id} value={t.id}>{tr(t.label)}</option>
            ))}
          </select>
        </label>
        <select className="ft-input h-9! w-28!" value={pattern} aria-label={tr('خطوط الورقة')} onChange={(e) => setLook({ pattern: e.target.value as Pattern })}>
          {PATTERNS.map((p) => (
            <option key={p.id} value={p.id}>{tr(p.label)}</option>
          ))}
        </select>
        {theme === 'custom' && (
          <span className="flex items-center gap-1.5 text-[12px]">
            {tr('الورقة')} <input type="color" className="h-7 w-8 cursor-pointer rounded" value={custom.bg} onChange={(e) => setLook({ custom: { ...custom, bg: e.target.value } })} aria-label={tr('لون الورقة')} />
            {tr('الكتابة')} <input type="color" className="h-7 w-8 cursor-pointer rounded" value={custom.fg} onChange={(e) => setLook({ custom: { ...custom, fg: e.target.value } })} aria-label={tr('لون الكتابة')} />
          </span>
        )}
        <label className="text-muted flex items-center gap-1.5 text-[12px]" title={tr('شفافية الورقة')}>
          {tr('الشفافية')}
          <input type="range" min={0.3} max={1} step={0.05} value={alpha} onChange={(e) => setLook({ alpha: Number(e.target.value) })} aria-label={tr('شفافية الورقة')} />
        </label>
      </PageHeader>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_250px] gap-4 max-[1000px]:grid-cols-1">
        <Card className="min-h-[560px] min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="ft-btn h-8! px-2!" onClick={() => setDay(shift(day, -1))} aria-label={tr('اليوم السابق')}><Prev size={16} /></button>
            <span className="text-muted text-[13px]">{longDate(day)}</span>
            <button type="button" className="ft-btn h-8! px-2!" disabled={day >= today} onClick={() => setDay(shift(day, 1))} aria-label={tr('اليوم التالي')}><Next size={16} /></button>
            {day !== today && <button type="button" className="ft-btn h-8!" onClick={() => setDay(today)}>{tr('اليوم')}</button>}
            <span className="flex-1" />
            <button type="button" className="ft-btn h-8!" disabled={!!busy} onClick={() => void addImage()}>
              {busy === 'image' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
              {tr('أضف صورة')}
            </button>
            <button type="button" className="ft-btn h-8!" disabled={!!busy} onClick={() => void imageToText()} title={tr('يقرأ الكلام المكتوب بالصورة ويضيفه للصفحة')}>
              {busy === 'ocr' ? <Loader2 size={14} className="animate-spin" /> : <ScanText size={14} />}
              {tr('صورة ← نص')}
            </button>
          </div>
          <input className="ft-input text-[17px]! font-semibold" dir="auto" maxLength={120} value={page.title} placeholder={tr('عنوان الصفحة (اختياري، وإلا تُحفظ بتاريخ اليوم)')} aria-label={tr('عنوان الصفحة')} onChange={(e) => update(day, { title: e.target.value })} />

          {/* شريط الأدوات */}
          <div className="bg-panel/70 border-line sticky top-0 z-40 flex flex-wrap items-center gap-0.5 rounded-lg border p-1 backdrop-blur" role="toolbar" aria-label={tr('أدوات الدفتر')}>
            {TOOLS.map((t) => (
              <Btn key={t.id} on={tool === t.id} title={t.label} onClick={() => (setTool(t.id), t.id !== 'select' && setSel(null))}>{t.icon}</Btn>
            ))}
            <Sep />
            {SWATCHES.map((c) => (
              <button key={c} type="button" className={`h-5 w-5 rounded-full border border-black/20 ${color === c ? 'ring-accent ring-2 ring-offset-1' : ''}`} style={{ background: c }} aria-label={c} onClick={() => (setColor(c), selBox && setStyle({ color: c }))} />
            ))}
            <input type="color" className="h-6 w-7 cursor-pointer rounded" value={color} title={tr('لون مخصص')} aria-label={tr('لون مخصص')} onChange={(e) => setColor(e.target.value)} />
            <label className="text-muted flex items-center gap-1 px-1 text-[11.5px]" title={tr('سُمك القلم')}>
              {tr('السُّمك')}
              <input type="range" min={1} max={24} value={width} className="w-20" onChange={(e) => setWidth(Number(e.target.value))} aria-label={tr('سُمك القلم')} />
            </label>
            <Sep />
            <select className="ft-input h-8! w-36! text-[12.5px]!" value={textStyle.font ?? ''} aria-label={tr('نوع الخط')} title={selBox ? tr('خط النص المحدد') : tr('خط الصفحة')} onChange={(e) => setStyle({ font: e.target.value || undefined })}>
              {NOTE_FONTS.map((f) => (
                <option key={f.family} value={f.family} style={{ fontFamily: fontCss(f.family) }}>{tr(f.name)}</option>
              ))}
            </select>
            <select className="ft-input h-8! w-[68px]! text-[12.5px]!" value={textStyle.size ?? 16} aria-label={tr('حجم الخط')} onChange={(e) => setStyle({ size: Number(e.target.value) })}>
              {[12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <Btn on={!!textStyle.bold} title="عريض" onClick={() => setStyle({ bold: !textStyle.bold })}><Bold size={15} /></Btn>
            <Btn title="لوّن النص باللون المختار" onClick={() => setStyle({ color })}><span className="h-4 w-4 rounded-sm border border-black/20" style={{ background: textStyle.color || fg }} /></Btn>
            <Sep />
            <Btn title="تراجع (Ctrl+Z)" onClick={undo}><Undo2 size={15} /></Btn>
          </div>

          {/* شريط العنصر المحدد */}
          {selImg && (
            <div className="border-line flex flex-wrap items-center gap-3 rounded-lg border px-2 py-1 text-[12px]">
              <span className="font-medium">{tr('الصورة')}</span>
              <Slide label={tr('الشفافية')} value={(selImg.opacity ?? 1) * 100} min={10} max={100} unit="%" onStart={snap} onChange={(v) => setImg(selImg.id, { opacity: v / 100 })} />
              <Slide label={tr('الحجم')} value={selImg.w} min={5} max={100} unit="%" onStart={snap} onChange={(v) => setImg(selImg.id, { w: v })} />
              <Slide label={<span className="flex items-center gap-1"><RotateCw size={13} />{tr('الميلان')}</span>} value={selImg.rot ?? 0} min={-180} max={180} unit="°" onStart={snap} onChange={(v) => setImg(selImg.id, { rot: v })} />
              <Btn title="أرجع الصورة لوضعها الافتراضي" onClick={() => (snap(), setImg(selImg.id, { opacity: 1, w: 40, rot: 0, flipX: false, flipY: false }))}><RotateCcw size={15} /></Btn>
              <Btn title="اقلب يميناً ويساراً" onClick={() => (snap(), setImg(selImg.id, { flipX: !selImg.flipX }))}><FlipHorizontal2 size={15} /></Btn>
              <Btn title="اقلب للأعلى والأسفل" onClick={() => (snap(), setImg(selImg.id, { flipY: !selImg.flipY }))}><FlipVertical2 size={15} /></Btn>
              <Btn title="إلى الأمام" onClick={front}><BringToFront size={15} /></Btn>
              <Btn title="احذف الصورة" onClick={removeSel}><Trash2 size={15} /></Btn>
              <Btn title="إلغاء التحديد" onClick={() => setSel(null)}><X size={15} /></Btn>
            </div>
          )}
          {selBox && (
            <div className="border-line flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1 text-[12px]">
              <span className="font-medium">{tr('النص الحرّ: اسحبه من أي مكان فيه، وانقر عليه للكتابة، وغيّر خطه وحجمه ولونه من الشريط أعلاه.')}</span>
              <span className="flex-1" />
              <Btn title="احذف النص" onClick={removeSel}><Trash2 size={15} /></Btn>
              <Btn title="إلغاء التحديد" onClick={() => setSel(null)}><X size={15} /></Btn>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="text-muted">{tr('عرض الورقة')}</span>
            <div className="ft-segmented" role="radiogroup" aria-label={tr('عرض الورقة')}>
              {WIDTHS.map((w) => (
                <button key={w.v} type="button" role="radio" aria-checked={(page.width ?? 0) === w.v} data-active={(page.width ?? 0) === w.v} className="px-2.5 text-[12px] whitespace-nowrap" onClick={() => commit({ width: w.v || undefined })}>{tr(w.label)}</button>
              ))}
            </div>
            <span className="text-faint">{tr('لتطويل الورقة أو تقصيرها اسحب حافتها السفلية')}</span>
          </div>

          <div className="min-h-[460px] flex-1 overflow-auto rounded-lg">
            <div
              ref={paperRef}
              data-paper
              className={`relative rounded-lg ${page.width ? 'mx-auto shadow-lg' : ''}`}
              style={{
                width: page.width ? page.width : '100%',
                minHeight: lowest,
                backgroundColor: hexA(bg, alpha),
                color: fg,
                ...patternCss(pattern, lineRgb),
                backgroundAttachment: 'local',
                cursor: drawing ? (tool === 'text' ? 'text' : 'crosshair') : undefined,
              }}
              onPointerDown={(e) => {
                if (tool === 'select' && e.target === e.currentTarget) setSel(null);
              }}
            >
              <textarea
                ref={textRef}
                className="block w-full resize-none bg-transparent px-6 pt-6 pb-6 outline-none"
                style={{ ...textCss(page.style, fg), minHeight: lowest, pointerEvents: tool === 'select' ? undefined : 'none' }}
                dir="auto"
                value={page.text}
                maxLength={PAGE_LIMIT}
                placeholder={tr('اكتب ما في بالك… لا أحد يقرأ هذا غيرك.')}
                aria-label={tr('صفحة اليوم')}
                onFocus={() => setSel(null)}
                onChange={(e) => update(day, { text: e.target.value })}
              />
              {page.images.map((img) => (
                <PaperImage key={img.id} img={img} selected={sel?.id === img.id} active={tool === 'select'} erasing={erasingAll} onErase={() => eraseItem('img', img.id)} onSelect={() => (sel?.id !== img.id && setSel({ kind: 'img', id: img.id }), snap())} onChange={(p) => setImg(img.id, p)} onDone={() => undefined} />
              ))}
              {boxes.map((b) => (
                <PaperBox key={b.id} box={b} fg={fg} selected={sel?.id === b.id} active={tool === 'select'} erasing={erasingAll} onErase={() => eraseItem('box', b.id)} autoFocus={fresh === b.id} onSelect={() => sel?.id !== b.id && (snap(), setSel({ kind: 'box', id: b.id }))} onChange={(p) => setBox(b.id, p)} onDone={() => setFresh(null)} />
              ))}
              <svg className="absolute inset-0 h-full w-full" style={{ zIndex: 25, pointerEvents: 'none' }} aria-hidden>
                {shown.map((s) => {
                  const d = strokePath(s, paperW);
                  return (
                    <g key={s.id}>
                      <path d={d} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap={s.kind === 'mark' ? 'butt' : 'round'} strokeLinejoin="round" opacity={s.kind === 'mark' ? 0.35 : 1} />
                      {(tool === 'eraser' || erasingAll) && (
                        <path d={d} fill="none" stroke="transparent" strokeWidth={s.width + 14} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} onPointerDown={() => erase(s.id)} onPointerEnter={(e) => e.buttons === 1 && erase(s.id)} />
                      )}
                    </g>
                  );
                })}
              </svg>
              {drawing && tool !== 'text' && <div className="absolute inset-0" style={{ zIndex: 30, cursor: 'crosshair' }} onPointerDown={onPaperDown} onPointerMove={onPaperMove} onPointerUp={onPaperUp} />}
              {tool === 'text' && <div className="absolute inset-0" style={{ zIndex: 30, cursor: 'text' }} onPointerDown={onPaperDown} />}
            </div>
            <button
              type="button"
              className="text-faint hover:bg-hover hover:text-accent mx-auto mt-1 flex h-5 cursor-ns-resize touch-none items-center justify-center rounded-md"
              style={{ width: page.width ? page.width : '100%' }}
              onPointerDown={resizeHeight}
              onDoubleClick={() => commit({ height: undefined })}
              title={tr('اسحب لتطويل الورقة أو تقصيرها، وانقر مرتين للطول الافتراضي')}
              aria-label={tr('طول الورقة')}
            >
              <GripHorizontal size={16} />
            </button>
          </div>
          <span className="text-faint text-[12px]">{tr('{0} كلمة · يُحفظ تلقائياً', words)}</span>
        </Card>
        <Card>
          <div className="relative">
            <Search size={14} className="text-faint absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input className="ft-input ps-8!" dir="auto" value={q} placeholder={tr('ابحث في دفترك')} aria-label={tr('ابحث في دفترك')} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ul className="flex max-h-[560px] flex-col gap-1 overflow-y-auto">
            {found.map((d) => {
              const p = pageOf(pages[d]);
              return (
                <li key={d}>
                  <button type="button" className={`hover:bg-hover flex w-full flex-col rounded-lg px-2.5 py-2 text-start ${d === day ? 'bg-accent-soft' : ''}`} onClick={() => setDay(d)}>
                    <span className="text-[13px] font-medium" dir="auto">{p.title || longDate(d)}</span>
                    {p.title && <span className="text-faint text-[11.5px]">{longDate(d)}</span>}
                    <span className="text-muted line-clamp-2 text-[12px]" dir="auto">{(p.text || p.boxes?.[0]?.text || '').slice(0, 120)}</span>
                  </button>
                </li>
              );
            })}
            {!found.length && <li className="text-faint px-2 text-[12.5px]">{q ? tr('لا نتائج') : tr('لم تكتب شيئاً بعد')}</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
