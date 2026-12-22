/** المساحات: زر التبديل أعلى البرنامج، بطاقات «من أنت؟»، ونافذة تخصيص كل مساحة و«الكل». */
import { useEffect, useState } from 'react';
import { Check, ChevronDown, Layers, Plus, Settings2, Trash2 } from 'lucide-react';
import { Ico, IconPicker } from '@/components/Icons';
import { Modal, Pills } from '@/components/ui';
import { Switch } from '@/components/FocusLockMenu';
import { NAV } from '@/components/layout/SideNav';
import { ROLES, type RoleId } from '@/data/spaces';
import { tr } from '@/lib/i18n';
import { openSpace, removeSpace, spaceName } from '@/lib/spaces';
import { useAppStore, type Page } from '@/store/useAppStore';
import { useProjectStore } from '@/store/useProjectStore';
import { roleSpaceId, spaceIdOf, useSpaceStore, type Space } from '@/store/useSpaceStore';

export function SpaceBadge({ space, size = 26 }: { space: Pick<Space, 'icon' | 'color'>; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-lg" style={{ width: size, height: size, color: space.color, background: `color-mix(in srgb, ${space.color} 18%, transparent)` }}>
      <Ico name={space.icon} size={Math.round(size * 0.58)} />
    </span>
  );
}

export function SpaceSwitch() {
  const { spaces, current } = useSpaceStore();
  const [open, setOpen] = useState(false);
  const [manage, setManage] = useState(false);
  const cur = spaces.find((s) => s.id === current);
  const pick = (id: string) => (setOpen(false), openSpace(id));
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const item = 'hover:bg-hover flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start text-[13.5px]';
  return (
    <span className="relative">
      <button type="button" className="ft-btn h-8! gap-2! px-2!" aria-haspopup="menu" aria-expanded={open} title={tr('بدّل المساحة')} onClick={() => setOpen(!open)}>
        {cur ? <SpaceBadge space={cur} size={22} /> : <Layers size={16} className="text-accent" />}
        <span className="max-w-32 truncate">{cur ? spaceName(cur) : tr('الكل')}</span>
        <ChevronDown size={14} className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="menu" className="ft-glass ft-pop absolute start-0 top-full z-50 mt-1.5 flex w-64 flex-col gap-0.5 p-1.5" style={{ background: 'var(--ft-bg-elevated)' }}>
            <button type="button" role="menuitemradio" aria-checked={current === 'all'} className={item} onClick={() => pick('all')}>
              <span className="bg-accent-soft text-accent grid h-[26px] w-[26px] place-items-center rounded-lg"><Layers size={15} /></span>
              <span className="flex-1">{tr('الكل')}</span>
              {current === 'all' && <Check size={15} className="text-accent" />}
            </button>
            {spaces.map((s) => (
              <button key={s.id} type="button" role="menuitemradio" aria-checked={current === s.id} className={item} onClick={() => pick(s.id)}>
                <SpaceBadge space={s} />
                <span className="min-w-0 flex-1 truncate">{spaceName(s)}</span>
                {current === s.id && <Check size={15} className="text-accent" />}
              </button>
            ))}
            <button type="button" className={`${item} text-muted border-line mt-1 border-t`} onClick={() => (setOpen(false), setManage(true))}>
              <Settings2 size={16} className="mx-[5px]" />
              {tr('أضف مساحة أو خصّصها')}
            </button>
          </div>
        </>
      )}
      {manage && <SpacesManager onClose={() => setManage(false)} />}
    </span>
  );
}

/** بطاقات «من أنت؟»: أكثر من دور مسموح */
export function RolePicker() {
  const { spaces, add } = useSpaceStore();
  const [name, setName] = useState('');
  const toggle = (id: RoleId) => {
    const has = spaces.find((s) => s.id === roleSpaceId(id));
    if (!has) return void add(id);
    const other = spaces.find((s) => s.id !== has.id);
    if (other) removeSpace(has.id, other.id);
    else useAppStore.getState().notify(tr('تبقى مساحة واحدة على الأقل. اختر غيرها أولاً.'), 'info');
  };
  const customs = spaces.filter((s) => s.id !== roleSpaceId(s.role));
  return (
    <div className="flex flex-col gap-3">
      <div className="ft-stagger grid grid-cols-5 gap-2.5">
        {ROLES.filter((r) => r.id !== 'custom').map((r) => {
          const on = spaces.some((s) => s.id === roleSpaceId(r.id));
          return (
            <button key={r.id} type="button" aria-pressed={on} onClick={() => toggle(r.id)} className={`ft-glass ft-lift relative flex flex-col items-center gap-2 px-2 py-4 text-center ${on ? 'border-accent! bg-accent-soft!' : ''}`}>
              {on && <Check size={15} strokeWidth={3} className="text-accent absolute end-2 top-2" />}
              <SpaceBadge space={r} size={44} />
              <span className="text-[14px] font-semibold">{tr(r.label)}</span>
              <span className="text-muted text-[11.5px]">{tr(r.hint)}</span>
            </button>
          );
        })}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) (add('custom', name), setName(''));
        }}
      >
        <input className="ft-input flex-1" dir="auto" maxLength={40} value={name} placeholder={tr('شيء آخر؟ اكتبه: معلم، محامٍ، صانع محتوى…')} aria-label={tr('مساحة خاصة')} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="ft-btn" disabled={!name.trim()}>
          <Plus size={15} />
          {tr('أضف')}
        </button>
      </form>
      {customs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {customs.map((s) => (
            <span key={s.id} className="ft-chip gap-1.5!">
              <SpaceBadge space={s} size={20} />
              {spaceName(s)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** الصفحات التي لا تُخفى: بدونها لا يبقى للبرنامج معنى */
const KEEP: Page[] = ['timer', 'tasks'];
function PageToggles({ hidden, onChange }: { hidden: Page[]; onChange(p: Page[]): void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {NAV.filter((n) => !KEEP.includes(n.id)).map((n) => {
        const on = !hidden.includes(n.id);
        return (
          <button key={n.id} type="button" aria-pressed={on} className={`ft-chip ${on ? 'border-accent! text-fg' : 'opacity-50'}`} onClick={() => onChange(on ? [...hidden, n.id] : hidden.filter((x) => x !== n.id))}>
            <n.Icon size={13} />
            {tr(n.label)}
          </button>
        );
      })}
    </div>
  );
}

function SpaceEditor({ space, only }: { space: Space; only: boolean }) {
  const { patch, spaces } = useSpaceStore();
  const count = useProjectStore((s) => s.projects.filter((p) => spaceIdOf(p) === space.id).length);
  const others = spaces.filter((s) => s.id !== space.id);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <IconPicker value={space.icon} color={space.color} onChange={(icon) => patch(space.id, { icon: icon ?? 'star' })} />
        <input className="ft-input flex-1" dir="auto" maxLength={40} value={space.name} placeholder={spaceName({ ...space, name: '' })} aria-label={tr('اسم المساحة')} onChange={(e) => patch(space.id, { name: e.target.value })} />
        <input type="color" className="h-9 w-10 cursor-pointer rounded bg-transparent" value={space.color} aria-label={tr('لون المساحة')} onChange={(e) => patch(space.id, { color: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13.5px] font-medium">{tr('مهام القائمة العامة')}</span>
        <Pills<'keep' | 'fresh'> label={tr('مهام القائمة العامة')} value={space.daily ? 'fresh' : 'keep'} onChange={(v) => patch(space.id, { daily: v === 'fresh' })} options={[{ id: 'keep', label: tr('تبقى حتى أنجزها') }, { id: 'fresh', label: tr('تبدأ جديدة كل يوم') }]} />
        <span className="text-faint text-[12px]">{space.daily ? tr('مهام الأمس لا تضيع: زر واحد يرجعها. والمشاريع لا تتأثر.') : tr('كل مهمة تبقى في مكانها إلى أن تنجزها أو تحذفها.')}</span>
      </div>
      <label className="flex items-center gap-3 text-[13.5px]">
        <span className="flex-1">{tr('تظهر ضمن «الكل»')}</span>
        <Switch checked={space.inAll} onChange={(inAll) => patch(space.id, { inAll })} label={tr('تظهر ضمن «الكل»')} />
      </label>
      <div className="flex flex-col gap-2">
        <span className="text-[13.5px] font-medium">{tr('صفحات هذه المساحة')}</span>
        <PageToggles hidden={space.hidden} onChange={(hidden) => patch(space.id, { hidden })} />
      </div>
      {!only && (
        <div className="border-line flex flex-wrap items-center gap-2 border-t pt-3 text-[13px]">
          {asking ? (
            <>
              <span className="text-muted">{count ? tr('فيها {0} من القوائم والمشاريع. انقلها إلى:', count) : tr('تُحذف المساحة فقط، ولا شيء بداخلها.')}</span>
              {count > 0 && (
                <select className="ft-input h-8! w-auto!" value={to} aria-label={tr('انقل إلى')} onChange={(e) => setTo(e.target.value)}>
                  {others.map((s) => (
                    <option key={s.id} value={s.id}>{spaceName(s)}</option>
                  ))}
                </select>
              )}
              <button type="button" className="ft-btn h-8! text-danger!" onClick={() => removeSpace(space.id, to || others[0].id)}>{tr('احذف المساحة')}</button>
              <button type="button" className="ft-btn ft-btn-ghost h-8!" onClick={() => setAsking(false)}>{tr('إلغاء')}</button>
            </>
          ) : (
            <button type="button" className="ft-btn ft-btn-ghost text-muted hover:text-danger h-8!" onClick={() => setAsking(true)}>
              <Trash2 size={14} />
              {tr('احذف المساحة')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function SpacesManager({ onClose }: { onClose(): void }) {
  const { spaces, current, allHidden, tint, set, patch } = useSpaceStore();
  const [at, setAt] = useState<string>(current);
  const space = spaces.find((s) => s.id === at);
  const tab = (on: boolean) => `flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13.5px] ${on ? 'bg-accent-soft' : 'hover:bg-hover'}`;
  return (
    <Modal label={tr('مساحاتك')} onClose={onClose} width="max-w-3xl">
      <div className="grid min-h-[380px] grid-cols-[200px_minmax(0,1fr)] gap-5">
        <nav className="border-line flex flex-col gap-1 border-e pe-3" aria-label={tr('مساحاتك')}>
          <button type="button" className={tab(at === 'all')} onClick={() => setAt('all')}>
            <Layers size={17} className="text-accent mx-1" />
            {tr('الكل')}
          </button>
          {spaces.map((s) => (
            <button key={s.id} type="button" className={tab(at === s.id)} onClick={() => setAt(s.id)}>
              <SpaceBadge space={s} size={24} />
              <span className="truncate">{spaceName(s)}</span>
            </button>
          ))}
          <button type="button" className={`${tab(at === 'add')} text-muted`} onClick={() => setAt('add')}>
            <Plus size={17} className="mx-1" />
            {tr('أضف مساحة')}
          </button>
        </nav>
        {space ? (
          <SpaceEditor key={space.id} space={space} only={spaces.length < 2} />
        ) : at === 'add' ? (
          <RolePicker />
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-muted text-[13px] leading-relaxed">{tr('«الكل» يجمع مهام مساحاتك في مكان واحد. اختر ما يدخل فيه، وأخفِ ما لا تحتاجه.')}</p>
            <div className="flex flex-col gap-2">
              <span className="text-[13.5px] font-medium">{tr('ماذا يجمع؟')}</span>
              <div className="flex flex-wrap gap-2">
                {spaces.map((s) => (
                  <button key={s.id} type="button" aria-pressed={s.inAll} className={`ft-btn ${s.inAll ? 'border-accent! bg-accent-soft!' : 'opacity-60'}`} onClick={() => patch(s.id, { inAll: !s.inAll })}>
                    <SpaceBadge space={s} size={20} />
                    {spaceName(s)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[13.5px] font-medium">{tr('الصفحات الظاهرة في «الكل»')}</span>
              <PageToggles hidden={allHidden} onChange={(h) => set({ allHidden: h })} />
            </div>
            <label className="flex items-center gap-3 text-[13.5px]">
              <span className="flex-1">{tr('لوّن البرنامج بلون المساحة المفتوحة')}</span>
              <Switch checked={tint} onChange={(v) => set({ tint: v })} label={tr('لوّن البرنامج بلون المساحة المفتوحة')} />
            </label>
          </div>
        )}
      </div>
    </Modal>
  );
}
