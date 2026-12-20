/** مواقيت الصلاة محلياً بمكتبة adhan (بدون إنترنت) */
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, Qibla } from 'adhan';
import { k } from './i18n';
import { PRAYERS, type Place, type PrayerId } from '@/store/useFaithStore';

export const PRAYER_LABEL: Record<PrayerId, string> = { fajr: k('الفجر'), dhuhr: k('الظهر'), asr: k('العصر'), maghrib: k('المغرب'), isha: k('العشاء') };

export const METHODS: Array<{ id: string; label: string }> = [
  { id: 'MuslimWorldLeague', label: k('رابطة العالم الإسلامي') },
  { id: 'UmmAlQura', label: k('أم القرى (السعودية)') },
  { id: 'Egyptian', label: k('الهيئة المصرية') },
  { id: 'Karachi', label: k('جامعة كراتشي') },
  { id: 'Dubai', label: k('دبي') },
  { id: 'Kuwait', label: k('الكويت') },
  { id: 'Qatar', label: k('قطر') },
  { id: 'Turkey', label: k('تركيا') },
  { id: 'Tehran', label: k('طهران (شيعي)') },
  { id: 'NorthAmerica', label: k('أمريكا الشمالية') },
  { id: 'Singapore', label: k('سنغافورة') },
];

const place = (name: string, lat: number, lng: number): Place => ({ name, lat, lng });
/** المدن الجاهزة — أي مكان ثاني بخط العرض والطول */
export const PLACES: Place[] = [
  place(k('بغداد'), 33.3152, 44.3661), place(k('البصرة'), 30.5085, 47.7804), place(k('الموصل'), 36.3456, 43.1575), place(k('أربيل'), 36.1911, 44.0092),
  place(k('النجف'), 32.0003, 44.3354), place(k('كربلاء'), 32.6160, 44.0249), place(k('كركوك'), 35.4681, 44.3922), place(k('السليمانية'), 35.5613, 45.4300),
  place(k('الناصرية'), 31.0580, 46.2573), place(k('الحلة'), 32.4637, 44.4196), place(k('الرمادي'), 33.4258, 43.2994), place(k('الديوانية'), 31.9929, 44.9255),
  place(k('مكة'), 21.4225, 39.8262), place(k('المدينة'), 24.4709, 39.6122), place(k('الرياض'), 24.7136, 46.6753), place(k('جدة'), 21.5433, 39.1728),
  place(k('دبي'), 25.2048, 55.2708), place(k('أبو ظبي'), 24.4539, 54.3773), place(k('الكويت'), 29.3759, 47.9774), place(k('الدوحة'), 25.2854, 51.5310),
  place(k('المنامة'), 26.2285, 50.5860), place(k('مسقط'), 23.5880, 58.3829), place(k('صنعاء'), 15.3694, 44.1910), place(k('عمّان'), 31.9539, 35.9106),
  place(k('القدس'), 31.7683, 35.2137), place(k('غزة'), 31.5017, 34.4668), place(k('بيروت'), 33.8938, 35.5018), place(k('دمشق'), 33.5138, 36.2765), place(k('حلب'), 36.2021, 37.1343),
  place(k('القاهرة'), 30.0444, 31.2357), place(k('الإسكندرية'), 31.2001, 29.9187), place(k('الخرطوم'), 15.5007, 32.5599), place(k('طرابلس'), 32.8872, 13.1913),
  place(k('تونس'), 36.8065, 10.1815), place(k('الجزائر'), 36.7538, 3.0588), place(k('الدار البيضاء'), 33.5731, -7.5898), place(k('إسطنبول'), 41.0082, 28.9784), place(k('أنقرة'), 39.9334, 32.8597),
  place(k('طهران'), 35.6892, 51.3890), place(k('كراتشي'), 24.8607, 67.0011), place(k('جاكرتا'), -6.2088, 106.8456), place(k('كوالالمبور'), 3.1390, 101.6869),
  place(k('لندن'), 51.5074, -0.1278), place(k('برلين'), 52.5200, 13.4050), place(k('باريس'), 48.8566, 2.3522), place(k('ستوكهولم'), 59.3293, 18.0686), place(k('أمستردام'), 52.3676, 4.9041),
  place(k('نيويورك'), 40.7128, -74.0060), place(k('ديترويت'), 42.3314, -83.0458), place(k('تورونتو'), 43.6532, -79.3832), place(k('سيدني'), -33.8688, 151.2093),
];

interface PrayerConfig {
  place: Place | null;
  method: string;
  hanafi: boolean;
  offsets: Record<PrayerId, number>;
}

export function prayerTimes(c: PrayerConfig, day = new Date()): Record<PrayerId | 'sunrise', Date> | null {
  if (!c.place) return null;
  const make = (CalculationMethod as unknown as Record<string, () => ReturnType<typeof CalculationMethod.MuslimWorldLeague>>)[c.method] ?? CalculationMethod.MuslimWorldLeague;
  const params = make();
  params.madhab = c.hanafi ? Madhab.Hanafi : Madhab.Shafi;
  const at = new Coordinates(c.place.lat, c.place.lng);
  params.highLatitudeRule = HighLatitudeRule.recommended(at);
  Object.assign(params.adjustments, c.offsets);
  const t = new PrayerTimes(at, day, params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

/** الصلاة الجاية (بعد العشاء = فجر باجر) */
export function nextPrayer(c: PrayerConfig, now = new Date()): { id: PrayerId; at: Date } | null {
  for (const add of [0, 1]) {
    const t = prayerTimes(c, new Date(now.getFullYear(), now.getMonth(), now.getDate() + add));
    if (!t) return null;
    const id = PRAYERS.find((p) => t[p] > now);
    if (id) return { id, at: t[id] };
  }
  return null;
}

export const qiblaOf = (p: Place): number => Math.round(Qibla(new Coordinates(p.lat, p.lng)));
