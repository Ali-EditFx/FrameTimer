/** رقم يتحرك لقيمته بنعومة. مع «بدون حركة» يطلع جاهز. */
import { useEffect, useRef, useState } from 'react';

const MS = 700;

export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const base = from.current;
    let id = 0;
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - start) / MS));
      const v = base + (value - base) * (1 - (1 - p) ** 3);
      from.current = v;
      setShown(v);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <>{shown.toFixed(digits)}</>;
}
