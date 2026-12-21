/**
 * البحث عن المدينة: تظهر الاقتراحات مع كل حرف (عربي أو إنجليزي، مدينة أو دولة) من قائمة داخل البرنامج،
 * وإن لم تكفِ نسأل Open-Meteo تلقائياً (يُرسل اسم المدينة فقط).
 */
import { useEffect, useState } from 'react';
import { Loader2, MapPin, Search } from 'lucide-react';
import { searchWorld } from '@/data/places';
import { lang, tr } from '@/lib/i18n';
import type { Place } from '@/store/useFaithStore';

interface Hit extends Place {
  where: string;
}

export function CitySearch({ value, onPick }: { value: Place | null; onPick(p: Place): void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle');
  const local: Hit[] = searchWorld(q).map(([ar, en, cAr, cEn, lat, lng]) => (lang === 'ar' ? { name: ar, where: cAr, lat, lng } : { name: en, where: cEn, lat, lng }));

  const search = async (term = q.trim()) => {
    if (!term) return;
    setState('busy');
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?count=8&format=json&language=${lang}&name=${encodeURIComponent(term)}`;
      const res = await fetch(url);
      const data = (await res.json()) as { results?: Array<{ name: string; latitude: number; longitude: number; country?: string; admin1?: string }> };
      setHits((data.results ?? []).map((r) => ({ name: r.name, lat: r.latitude, lng: r.longitude, where: [r.admin1, r.country].filter(Boolean).join('، ') })));
      setState('idle');
    } catch {
      setState('fail');
    }
  };
  // قائمتنا لم تجد شيئاً كافياً ⇒ نبحث بالإنترنت بعد توقفك عن الكتابة
  useEffect(() => {
    const term = q.trim();
    if (term.length < 3 || local.length >= 3) return;
    const t = setTimeout(() => void search(term), 600);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (p: Hit) => {
    onPick({ name: p.where ? `${p.name}${lang === 'ar' ? '، ' : ', '}${p.where}` : p.name, lat: p.lat, lng: p.lng });
    setHits(null);
    setQ('');
  };
  const all = [...local, ...(hits ?? []).filter((h) => !local.some((l) => Math.abs(l.lat - h.lat) < 0.05 && Math.abs(l.lng - h.lng) < 0.05))];

  return (
    <div className="flex flex-col gap-2">
      {value && (
        <span className="text-muted inline-flex items-center gap-1.5 text-[14px]">
          <MapPin size={15} className="text-accent" />
          {tr(value.name)}
        </span>
      )}
      <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), all[0] ? pick(all[0]) : void search())}>
        <input className="ft-input flex-1" dir="auto" value={q} placeholder={tr('اكتب مدينتك أو دولتك بالعربي أو الإنجليزي')} aria-label={tr('اكتب مدينتك أو دولتك بالعربي أو الإنجليزي')} onChange={(e) => (setQ(e.target.value), setHits(null))} />
        <button type="button" className="ft-btn" disabled={!q.trim() || state === 'busy'} onClick={() => void search()}>
          {state === 'busy' ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
          {tr('ابحث')}
        </button>
      </form>
      {state === 'fail' && <span className="text-faint text-[12.5px]">{tr('تعذّر البحث. تحقّق من اتصال الإنترنت، أو اختر من القائمة.')}</span>}
      {all.length > 0 && (
        <ul className="border-line flex max-h-56 flex-col overflow-y-auto rounded-lg border" role="listbox" aria-label={tr('اقتراحات')}>
          {all.map((h) => (
            <li key={`${h.lat},${h.lng},${h.name}`}>
              <button type="button" className="hover:bg-hover flex w-full items-center gap-2 px-3 py-2 text-start text-[13.5px]" onClick={() => pick(h)}>
                <MapPin size={14} className="text-faint shrink-0" />
                <span>{h.name}</span>
                {h.where && <span className="text-faint text-[12px]">{h.where}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim().length >= 2 && hits && !all.length && <span className="text-faint text-[12.5px]">{tr('لم نجد مدينة بهذا الاسم.')}</span>}
    </div>
  );
}
