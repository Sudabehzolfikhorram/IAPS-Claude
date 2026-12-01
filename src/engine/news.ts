export type NewsEffect =
  | { kind: "fx"; pct: number }
  | { kind: "fuel"; pct: number }
  | { kind: "family"; family: string; riskAdd?: number; etaAdd?: number; capMul?: number; freightMul?: number }
  | { kind: "status"; status: string; riskAdd?: number; etaAdd?: number; capMul?: number }
  | { kind: "sea"; freightMul: number; riskAdd?: number }
  | { kind: "country"; iso: string; riskAdd?: number; etaAdd?: number; capMul?: number };

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  when: string;
  topic: "fx" | "fuel" | "conflict" | "weather" | "transit" | "insurance";
  effect: NewsEffect;
  impact: string;
  /** 0..2, how strongly the event is applied (1 = as written) */
  level?: number;
  /** where the event happens, for the map */
  where?: string;
}

// Sample events for the demo. They are illustrative, not live news; their strength is an editable assumption.
export const NEWS: NewsItem[] = [
  { id: "n1", topic: "fx", title: "دلار در بازار آزاد ۸٪ گران شد", source: "رویداد نمونه", when: "۲ ساعت پیش", where: "ایران",
    effect: { kind: "fx", pct: 8 }, impact: "هزینه‌ی ریالی همه‌ی مسیرها به یک نسبت بالا می‌رود. ترتیب مسیرها عوض نمی‌شود." },
  { id: "n2", topic: "fuel", title: "گازوئیل حمل جاده‌ای ۱۵٪ گران شد", source: "رویداد نمونه", when: "امروز", where: "ایران و کشورهای همسایه",
    effect: { kind: "fuel", pct: 15 }, impact: "کرایه‌ی مسیرهای جاده‌ای بیشتر از ریلی و دریایی بالا می‌رود." },
  { id: "n3", topic: "conflict", title: "ناامنی در دریای سیاه؛ بیمه‌ی کشتی‌ها بالا رفت", source: "رویداد نمونه", when: "دیروز", where: "دریای سیاه",
    effect: { kind: "status", status: "DISRUPTED_BLACK_SEA", riskAdd: 0.15, etaAdd: 3, capMul: 0.5 }, impact: "ظرفیت مسیرهای نووروسیسک نصف می‌شود، ۳ روز کندتر و پرریسک‌تر." },
  { id: "n4", topic: "weather", title: "طوفان زمستانی بارگیری بنادر شمال خزر را کند کرد", source: "رویداد نمونه", when: "۳ روز پیش", where: "دریای خزر",
    effect: { kind: "family", family: "CASPIAN", etaAdd: 2, capMul: 0.8 }, impact: "مسیرهای دریایی خزر ۲ روز کندتر و ۲۰٪ کم‌ظرفیت‌تر می‌شوند." },
  { id: "n5", topic: "transit", title: "بازرسی‌های تازه در گذرگاه‌های غرب عراق", source: "رویداد نمونه", when: "این هفته", where: "عراق",
    effect: { kind: "family", family: "IRAQ_WEST", riskAdd: 0.12, etaAdd: 2 }, impact: "ترانزیت از عراق ۲ روز کندتر و پرریسک‌تر می‌شود." },
  { id: "n6", topic: "insurance", title: "حق بیمه‌ی حمل دریایی خلیج فارس ۱۰٪ بالا رفت", source: "رویداد نمونه", when: "این هفته", where: "خلیج فارس",
    effect: { kind: "sea", freightMul: 1.1, riskAdd: 0.03 }, impact: "کرایه‌ی بخش دریایی مسیرهای جنوبی و خزر بالا می‌رود." },
];

/** News feeds the operational version would read from. Listed for setup; the demo does not fetch them. */
export const FEEDS = ["Reuters", "Bloomberg", "AP", "Lloyd's List", "ایرنا", "ایسنا", "تسنیم"];

/** A what-if event on one country: every route that crosses it gets slower, riskier and smaller. */
export function countryEvent(iso: string, nameFa: string, severity: number): NewsItem {
  return {
    id: `c-${iso}`, topic: "conflict", title: `اختلال فرضی در ${nameFa}`, source: "سناریوی کاربر", when: "اکنون", where: nameFa, level: 1,
    effect: { kind: "country", iso, riskAdd: 0.3 * severity, etaAdd: Math.round(6 * severity), capMul: Math.max(0, 1 - 0.7 * severity) },
    impact: `مسیرهایی که از ${nameFa} می‌گذرند ${Math.round(6 * severity)} روز کندتر می‌شوند و ${Math.round(70 * severity)}٪ ظرفیتشان را از دست می‌دهند.`,
  };
}
