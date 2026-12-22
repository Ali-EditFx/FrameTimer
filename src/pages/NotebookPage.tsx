/**
 * دفترك الخاص: لوح مفتوح بملء النافذة لكل يوم (تحريك وتقريب بلا حدود)، ثيمات وألوان، خطوط، صور ونصوص تسحبها لأي مكان،
 * قلم وأشكال للتعليم والإشارة، و«صورة ← نص» بقارئ ويندوز المدمج. لا يغادر جهازك ولا يقرؤه المساعد.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  ArrowUpRight, Bold, BringToFront, ChevronLeft, ChevronRight, Circle, Eraser, FlipHorizontal2, FlipVertical2, GripHorizontal, Hand, Highlighter, ImagePlus, List, Loader2, Lock, Maximize, Minus,
  MousePointer2, Palette, Pen, Plus, RotateCcw, RotateCw, ScanText, Search, Square, Trash2, Triangle, Type, Undo2, X,
} from 'lucide-react';
import { BackButton, imageUrl } from '@/components/ui';
import { ft } from '@/lib/bridge';
import { plural, lang, locale, tr } from '@/lib/i18n';
import { fontCss, NOTE_FONTS, registerNoteFonts } from '@/lib/noteFonts';
import { toJpeg } from '@/lib/toJpeg';
import { useAppStore } from '@/store/useAppStore';
import { todayKey } from '@/store/storage';
import {
  freeText, MAX_BOXES, MAX_IMAGES, NOTEBOOK_THEMES, PATTERNS, pageOf, useNotebookStore,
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

type Tool = 'select' | 'hand' | 'text' | StrokeKind | 'eraser' | 'eraseAll';
const TOOLS: { id: Tool; icon: ReactNode; label: string }[] = [
  { id: 'select', icon: <MousePointer2 size={15} />, label: 'تحديد وتحريك' },
  { id: 'hand', icon: <Hand size={15} />, label: 'يد: اسحب لتحريك اللوح' },
  { id: 'text', icon: <Type size={15} />, label: 'نص حرّ: اضغط في أي مكان' },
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

/** عرض مرجعي تُنسب إليه قيم x٪ — ليس حداً، فاللوح مفتوح */
const PAPER = 1000;
const ZOOM = { min: 0.05, max: 4 };
/** حارس ضد الأرقام الفاسدة فقط (مليون بكسل بكل اتجاه)، لا يصل إليه أحد باليد */
const clampX = (v: number) => Math.min(1e5, Math.max(-1e5, v));
const clampY = (v: number) => Math.min(1e6, Math.max(-1e6, v));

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
          ? onChange({ x: clampX(s.x + (dx / W) * 100 * rtl), y: clampY(s.y + dy / k) })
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
function PaperBox({ box, selected, active, erasing, fg, onSelect, onChange, onDone, onErase, onDrop, autoFocus }: { box: NoteBox; selected: boolean; active: boolean; erasing: boolean; fg: string; onSelect(): void; onChange(p: Partial<NoteBox>): void; onDone(): void; onErase(): void; onDrop(): void; autoFocus: boolean }) {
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
        if (mode === 'move') onChange({ x: clampX(s.x + (dx / W) * 100), y: clampY(s.y + dy / k) });
        else onChange({ w: Math.min(400, Math.max(8, s.w + ((box.end ? -dx : dx) / W) * 100)) });
      },
      () => (moved ? onDone() : mode === 'move' && setEditing(true)),
    );
  };
  const css = textCss(box, fg);
  return (
    <div
      className={`group absolute rounded-md ${erasing ? 'cursor-not-allowed hover:opacity-60' : active ? (editing ? '' : 'cursor-move') : 'pointer-events-none'} ${selected ? 'outline-accent outline-2 outline-dashed' : 'hover:outline-1 hover:outline-dashed hover:outline-current/30'}`}
      style={{ ...(box.end ? { right: `${100 - box.x}%` } : { left: `${box.x}%` }), top: box.y, width: 'max-content', minWidth: 48, maxWidth: `${box.w}%`, zIndex: 20 }}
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
          className="block h-full w-full resize-none overflow-hidden bg-transparent [text-shadow:inherit] px-1.5 py-0.5 outline-none"
          style={{ ...css, gridArea: '1 / 1', pointerEvents: editing ? 'auto' : 'none' }}
          dir="auto"
          rows={1}
          readOnly={!editing}
          value={box.text}
          placeholder={tr('اكتب هنا…')}
          onChange={(e) => onChange({ text: e.target.value })}
          onBlur={(e) => {
            setEditing(false);
            // نص فارغ تركته: يُزال، إلا إن ذهبت لشريط الأدوات أو لبرنامج آخر
            if (!box.text.trim() && document.hasFocus() && !e.relatedTarget?.closest('[role=toolbar]')) onDrop();
            else onDone();
          }}
        />
      </div>
      {selected && <span className={`bg-accent absolute ${box.end ? '-left-1.5' : '-right-1.5'} -bottom-1.5 h-3.5 w-3.5 cursor-ew-resize rounded-full ring-2 ring-white`} onPointerDown={(e) => move(e, 'size')} title={tr('اسحب لتحديد أقصى عرض للنص')} aria-hidden />}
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
  const [list, setList] = useState(false);
  const [look, setLookOpen] = useState(false);
  /** موضع اللوح وتقريبه */
  const [view, setView] = useState({ x: 0, y: 76, z: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [panning, setPanning] = useState(false);
  const space = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);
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
  const paperW = page.width || PAPER;
  const selImg = sel?.kind === 'img' ? page.images.find((i) => i.id === sel.id) : undefined;
  const selBox = sel?.kind === 'box' ? boxes.find((b) => b.id === sel.id) : undefined;
  const textStyle: TextStyle = selBox ?? page.style ?? {};

  useEffect(registerNoteFonts, []);
  useEffect(() => setSel(null), [day]);
  useLayoutEffect(() => {
    if (page.text.trim()) replace(day, freeText(page));
  }, [day, page, replace]);
  /** أبعاد اللوح الظاهر، وu نسبة حجم الواجهة (تكبّر إحداثيات المؤشر) */
  const boardBox = () => {
    const el = boardRef.current!;
    const r = el.getBoundingClientRect();
    return { r, w: el.clientWidth, h: el.clientHeight, u: r.width / (el.offsetWidth || r.width) };
  };
  const zoomAt = useCallback((next: (z: number) => number, client?: { x: number; y: number }) => {
    const { r, w, h, u } = boardBox();
    const cx = client ? (client.x - r.left) / u : w / 2;
    const cy = client ? (client.y - r.top) / u : h / 2;
    setView((v) => {
      const z = Math.min(ZOOM.max, Math.max(ZOOM.min, next(v.z)));
      return { z, x: cx - ((cx - v.x) * z) / v.z, y: cy - ((cy - v.y) * z) / v.z };
    });
  }, []);
  /** يُظهر الورقة وكل ما حولها */
  const fit = useCallback(() => {
    const p = pageOf(useNotebookStore.getState().pages[day]);
    const W = p.width || PAPER;
    const xs = [0, 100];
    const ys = [0];
    for (const i of p.images) {
      const left = lang === 'ar' ? 100 - i.x - i.w : i.x;
      xs.push(left, left + i.w);
      ys.push(i.y);
    }
    for (const b of p.boxes ?? []) (xs.push(b.x, b.x + (b.end ? -20 : 20)), ys.push(b.y));
    for (const s of p.strokes ?? []) s.pts.forEach((v, i) => (i % 2 ? ys : xs).push(v));
    const { w, h } = boardBox();
    const left = (Math.min(...xs) / 100) * W;
    const width = ((Math.max(...xs) - Math.min(...xs)) / 100) * W;
    const top = Math.min(...ys);
    const z = Math.max(ZOOM.min, Math.min(1, (w - 64) / width));
    setView({ z, x: (w - width * z) / 2 - left * z, y: Math.min(76, h / 4) - top * z });
  }, [day]);
  useLayoutEffect(fit, [fit]);
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    // passive: false حتى لا يكبّر المتصفح الصفحة كلها مع Ctrl
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt((z) => z * Math.exp(-e.deltaY / 400), { x: e.clientX, y: e.clientY });
      else setView((v) => (e.shiftKey && !e.deltaX ? { ...v, x: v.x - e.deltaY } : { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    const onSpace = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.type === 'keyup') return void (space.current = false);
      if ((e.target as HTMLElement).closest('input, textarea:not([readonly]), select, button')) return;
      e.preventDefault();
      space.current = true;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onSpace);
    window.addEventListener('keyup', onSpace);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onSpace);
      window.removeEventListener('keyup', onSpace);
    };
  }, [zoomAt]);
  /** ضغط على اللوح أو الورقة نفسها، لا على شيء فوقها */
  const isEmpty = (e: { target: EventTarget; currentTarget: EventTarget }) => e.target === e.currentTarget || e.target === paperRef.current;
  /** تحريك اللوح: باليد، أو المسافة، أو زر الماوس الأوسط، أو سحب المساحة الفارغة */
  const pan = (e: ReactPointerEvent) => {
    const empty = tool === 'select' && isEmpty(e);
    if (!(e.button === 1 || space.current || tool === 'hand' || empty)) return;
    // نقرة على مساحة فارغة تبدأ الكتابة هناك؛ وإن كان شيء محدداً فالنقرة الأولى تتركه
    const [x, y] = pos(e);
    const write = empty && e.button === 0 && !space.current && !sel;
    if (empty) (setSel(null), (document.activeElement as HTMLElement | null)?.blur());
    let moved = false;
    const { u } = boardBox();
    const from = viewRef.current;
    setPanning(true);
    dragFrom(
      e,
      (dx, dy) => {
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (moved) setView({ ...from, x: from.x + dx / u, y: from.y + dy / u });
      },
      () => {
        setPanning(false);
        if (write && !moved) addBox(x, y);
      },
    );
  };
  /** نقطة على الورقة عند منتصف ما يظهر الآن: x٪ وy بكسل */
  const middle = () => {
    const { w, h } = boardBox();
    return { x: ((w / 2 - view.x) / view.z / paperW) * 100, y: (h / 3 - view.y) / view.z };
  };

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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') (e.preventDefault(), e.stopImmediatePropagation(), undo());
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) (e.preventDefault(), removeSel());
      if (e.key === 'Escape' && (sel || tool !== 'select')) (e.stopImmediatePropagation(), setSel(null), setTool('select'));
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) (e.preventDefault(), zoomAt((z) => z * 1.2));
      if ((e.ctrlKey || e.metaKey) && e.key === '-') (e.preventDefault(), zoomAt((z) => z / 1.2));
      if ((e.ctrlKey || e.metaKey) && e.key === '0') (e.preventDefault(), fit());
    };
    // capture: يسبق زر الرجوع العام، فأول Esc يلغي التحديد وثانيه يرجع
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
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
    commit({ boxes: [...boxes, { id, x: clampX(x), y: clampY(y - 14), w: 70, end: lang === 'ar', text, ...(page.style ?? {}), ...(text ? {} : { color: undefined }) }] });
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
    if (tool === 'select' || tool === 'hand' || tool === 'eraser' || tool === 'eraseAll' || e.button !== 0 || space.current) return;
    const [x, y] = pos(e);
    if (tool === 'text') return (e.preventDefault(), addBox(x, y));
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
      const m = middle();
      commit({ images: [...cur().images, { id, file: res.data, x: clampX((lang === 'ar' ? 100 - m.x : m.x) - 20), y: m.y, w: 40 }] });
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
      addBox(middle().x + (lang === 'ar' ? 20 : -20), middle().y, res.data.trim());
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
  const drawing = tool !== 'select' && tool !== 'hand' && tool !== 'eraser' && tool !== 'eraseAll';
  const erasingAll = tool === 'eraseAll';
  const shown = draft ? [...strokes, draft] : strokes;

  const grid = patternCss(pattern, lineRgb) as { backgroundImage?: string; backgroundSize?: string };
  // نقوش الورقة تتحرك وتتقرّب مع اللوح كله، فتبدو المساحة بلا نهاية
  const board = grid.backgroundImage
    ? { backgroundImage: grid.backgroundImage, backgroundSize: grid.backgroundSize!.replace(/([\d.]+)px/g, (_, n) => `${+n * view.z * (view.z < 0.35 ? 5 : 1)}px`), backgroundPosition: `${view.x}px ${view.y}px` }
    : {};

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-line bg-panel flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <BackButton />
        <Btn on={list} title="كل الصفحات" onClick={() => setList(!list)}><List size={17} /></Btn>
        <input className="ft-input w-64! text-[15px]! font-semibold" dir="auto" maxLength={120} value={page.title} placeholder={tr('عنوان الصفحة (اختياري)')} aria-label={tr('عنوان الصفحة')} onChange={(e) => update(day, { title: e.target.value })} />
            <button type="button" className="ft-btn h-8! px-2!" onClick={() => setDay(shift(day, -1))} aria-label={tr('اليوم السابق')}><Prev size={16} /></button>
            <span className="text-muted text-[13px]">{longDate(day)}</span>
            <button type="button" className="ft-btn h-8! px-2!" disabled={day >= today} onClick={() => setDay(shift(day, 1))} aria-label={tr('اليوم التالي')}><Next size={16} /></button>
            {day !== today && <button type="button" className="ft-btn h-8!" onClick={() => setDay(today)}>{tr('اليوم')}</button>}
        <span className="flex-1" />
        <span className="text-faint inline-flex items-center gap-1 text-[12px]"><Lock size={12} />{tr('يبقى على جهازك فقط، ولا يقرؤه المساعد.')}</span>
            <button type="button" className="ft-btn h-8!" disabled={!!busy} onClick={() => void addImage()}>
              {busy === 'image' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
              {tr('أضف صورة')}
            </button>
            <button type="button" className="ft-btn h-8!" disabled={!!busy} onClick={() => void imageToText()} title={tr('يقرأ الكلام المكتوب بالصورة ويضيفه للصفحة')}>
              {busy === 'ocr' ? <Loader2 size={14} className="animate-spin" /> : <ScanText size={14} />}
              {tr('صورة ← نص')}
            </button>
        <Btn on={look} title="شكل الورقة" onClick={() => setLookOpen(!look)}><Palette size={17} /></Btn>
      </header>
      {look && (
        <div className="border-line bg-panel flex flex-wrap items-center gap-3 border-b px-3 py-2 text-[12px]">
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
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {list && (
          <aside className="border-line bg-panel flex w-64 shrink-0 flex-col gap-2 border-e p-3" aria-label={tr('كل الصفحات')}>
          <div className="relative">
            <Search size={14} className="text-faint absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input className="ft-input ps-8!" dir="auto" value={q} placeholder={tr('ابحث في دفترك')} aria-label={tr('ابحث في دفترك')} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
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
          </aside>
        )}
        <div className="relative min-w-0 flex-1">
          <div
            ref={boardRef}
            className={`absolute inset-0 touch-none overflow-hidden ${panning ? 'cursor-grabbing' : tool === 'hand' ? 'cursor-grab' : tool === 'select' ? 'cursor-text' : ''}`}
            aria-label={tr('لوح الدفتر')}
            style={{
              backgroundColor: hexA(bg, alpha),
              color: fg,
              ...board,
            }}
            onPointerDown={pan}
          >
            <div
              ref={paperRef}
              data-paper
              className="absolute top-0 left-0 h-px"
              style={{ width: paperW, transformOrigin: '0 0', transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`, pointerEvents: tool === 'hand' ? 'none' : undefined, textShadow: bg === 'transparent' ? undefined : Array(4).fill(`0 0 3px ${bg}`).join(', ') }}
            >
              {page.images.map((img) => (
                <PaperImage key={img.id} img={img} selected={sel?.id === img.id} active={tool === 'select'} erasing={erasingAll} onErase={() => eraseItem('img', img.id)} onSelect={() => (sel?.id !== img.id && setSel({ kind: 'img', id: img.id }), snap())} onChange={(p) => setImg(img.id, p)} onDone={() => undefined} />
              ))}
              {boxes.map((b) => (
                <PaperBox key={b.id} box={b} fg={fg} selected={sel?.id === b.id} active={tool === 'select'} erasing={erasingAll} onErase={() => eraseItem('box', b.id)} onDrop={() => (setFresh(null), update(day, { boxes: (cur().boxes ?? []).filter((x) => x.id !== b.id) }), setSel((s) => (s?.id === b.id ? null : s)))} autoFocus={fresh === b.id} onSelect={() => sel?.id !== b.id && (snap(), setSel({ kind: 'box', id: b.id }))} onChange={(p) => setBox(b.id, p)} onDone={() => setFresh(null)} />
              ))}
              <svg className="absolute inset-0 h-full w-full overflow-visible" style={{ zIndex: 25, pointerEvents: 'none' }} aria-hidden>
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
            </div>
            {!allText && !boxes.length && !page.images.length && !strokes.length && !draft && (
              <p className="pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[20px] opacity-55">{tr('انقر في أي مكان واكتب. المساحة مفتوحة من كل الجهات.')}</p>
            )}
            {drawing && <div className="absolute inset-0" style={{ zIndex: 30, cursor: tool === 'text' ? 'text' : 'crosshair' }} onPointerDown={onPaperDown} onPointerMove={onPaperMove} onPointerUp={onPaperUp} />}
          </div>

          <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-3 *:pointer-events-auto">
            <div className="ft-glass bg-elevated! flex flex-wrap items-center justify-center gap-0.5 p-1" role="toolbar" aria-label={tr('أدوات الدفتر')}>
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
          {selImg && (
            <div className="ft-glass bg-elevated! flex flex-wrap items-center gap-3 px-2 py-1 text-[12px]">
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
            <div className="ft-glass bg-elevated! flex flex-wrap items-center gap-2 px-2 py-1 text-[12px]">
              <span className="font-medium">{tr('النص الحرّ: اسحبه من أي مكان فيه، وانقر عليه للكتابة، وغيّر خطه وحجمه ولونه من الشريط أعلاه.')}</span>
              <span className="flex-1" />
              <Btn title="احذف النص" onClick={removeSel}><Trash2 size={15} /></Btn>
              <Btn title="إلغاء التحديد" onClick={() => setSel(null)}><X size={15} /></Btn>
            </div>
          )}

          </div>

          <div className="ft-glass bg-elevated! absolute bottom-3 left-3 z-40 flex items-center gap-0.5 p-1" dir="ltr" role="group" aria-label={tr('التقريب')}>
            <Btn title="تصغير" onClick={() => zoomAt((z) => z / 1.2)}><Minus size={15} /></Btn>
            <button type="button" className="ft-mono hover:bg-hover h-8 w-14 rounded-md text-[12px]" title={tr('الحجم الأصلي')} onClick={() => zoomAt(() => 1)}>{Math.round(view.z * 100)}%</button>
            <Btn title="تكبير" onClick={() => zoomAt((z) => z * 1.2)}><Plus size={15} /></Btn>
            <Btn title="أظهر كل شيء (Ctrl+0)" onClick={fit}><Maximize size={15} /></Btn>
          </div>
          <span className="ft-glass bg-elevated! text-muted pointer-events-none absolute right-3 bottom-3 z-40 max-w-[calc(100%-230px)] px-3 py-1.5 text-[12px]">
            {tr('نقرة للكتابة في أي مكان · اسحب للتحريك · Ctrl مع العجلة للتقريب')} · {plural(words, ['كلمة', 'كلمتان', 'كلمات'], ['word', 'words'])} · {tr('يُحفظ تلقائياً')}
          </span>
        </div>
      </div>
    </div>
  );
}
