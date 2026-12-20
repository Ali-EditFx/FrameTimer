/** مكتبة الهدوء: أدعية بمصدرها، نوم، تفكير، تهدئة — بحث ومفضلة و«اختارلي». */
import { useMemo, useState } from 'react';
import { Dices, Heart, Search } from 'lucide-react';
import { Empty, Pills } from '@/components/ui';
import { CALM_ITEMS, type CalmCat, type CalmItem } from '@/data/calm';
import { tr } from '@/lib/i18n';
import { normalizeArabic } from '@/lib/taskTextParser';
import { useCalmStore } from '@/store/useCalmStore';

type Filter = 'all' | CalmCat | 'fav';
/** نص المصحف بيه حروف خاصة (ٱ، ۡ، ٰ) — نشيلها للبحث بس */
const plain = (s: string) => normalizeArabic(s.replace(/[\u0610-\u061a\u06d6-\u06ed]/g, ''));
const textOf = (i: CalmItem) => (i.source ? i.text : tr(i.text));

function Item({ item, big = false }: { item: CalmItem; big?: boolean }) {
  const fav = useCalmStore((s) => s.favorites.includes(item.id));
  const toggle = useCalmStore((s) => s.toggleFavorite);
  return (
    <article className={`ft-inset flex flex-col gap-2 p-3.5 ${big ? 'border-accent!' : ''}`}>
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-[14px] font-semibold">{tr(item.title)}</h3>
        <button type="button" className={fav ? 'text-accent' : 'text-faint hover:text-fg'} aria-pressed={fav} aria-label={tr('مفضلة')} onClick={() => toggle(item.id)}>
          <Heart size={16} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <p dir={item.source ? 'rtl' : 'auto'} lang={item.source ? 'ar' : undefined} className={item.source ? 'ft-scripture' : 'text-muted text-[13.5px] leading-relaxed'}>
        {textOf(item)}
      </p>
      {item.source && (
        <span className="text-faint text-[12px]" dir="rtl">
          {item.source}
        </span>
      )}
    </article>
  );
}

export function CalmLibrary() {
  const favorites = useCalmStore((s) => s.favorites);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<CalmItem | null>(null);

  const list = useMemo(() => {
    const q = plain(query.trim());
    return CALM_ITEMS.filter((i) => (filter === 'all' || (filter === 'fav' ? favorites.includes(i.id) : i.cat === filter)) && (!q || plain(`${tr(i.title)} ${textOf(i)} ${i.source ?? ''}`).includes(q)));
  }, [filter, query, favorites]);

  return (
    <section className="ft-glass flex min-h-0 flex-1 flex-col gap-3 p-4" aria-label={tr('مكتبة الهدوء')}>
      <div className="flex flex-wrap items-center gap-2">
        <Pills<Filter>
          label={tr('القسم')}
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: `${tr('الكل')} ${CALM_ITEMS.length}` },
            { id: 'dua', label: tr('أدعية وآيات') },
            { id: 'sleep', label: tr('النوم') },
            { id: 'think', label: tr('التفكير') },
            { id: 'calm', label: tr('التهدئة السريعة') },
            { id: 'fav', label: tr('المفضلة') },
          ]}
        />
        <label className="relative min-w-40 flex-1">
          <Search size={14} className="text-faint absolute top-1/2 start-3 -translate-y-1/2" />
          <input className="ft-input ps-9!" value={query} placeholder={tr('دوّر…')} aria-label={tr('دوّر…')} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="ft-btn ft-btn-primary" disabled={!list.length} onClick={() => setPicked(list[Math.floor(Math.random() * list.length)])}>
          <Dices size={15} />
          {tr('اختارلي')}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {picked && (
          <div className="mb-3">
            <Item item={picked} big />
          </div>
        )}
        {list.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
            {list.map((i) => (
              <Item key={i.id} item={i} />
            ))}
          </div>
        ) : (
          <Empty icon={<Heart size={24} />} title={filter === 'fav' && !query ? tr('ماكو مفضلة بعد') : tr('ما لكينا شي')} text={filter === 'fav' && !query ? tr('اضغط القلب على أي شي تحبه ويطلع هنا.') : undefined} />
        )}
      </div>
    </section>
  );
}
