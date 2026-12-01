export type NewsEffect =
  | { kind: "fx"; pct: number }
  | { kind: "fuel"; pct: number }
  | { kind: "family"; family: string; riskAdd?: number; etaAdd?: number; capMul?: number; freightMul?: number }
  | { kind: "status"; status: string; riskAdd?: number; etaAdd?: number; capMul?: number }
  | { kind: "sea"; freightMul: number; riskAdd?: number };

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  when: string;
  topic: "fx" | "fuel" | "conflict" | "weather" | "transit" | "insurance";
  effect: NewsEffect;
  impact: string;
}

// Sample headlines for the demo. They are illustrative, not live news; the effect sizes are editable assumptions.
export const NEWS: NewsItem[] = [
  { id: "n1", topic: "fx", title: "نرخ دلار در بازار آزاد ۸٪ بالا رفت", source: "نمونه خبر", when: "۲ ساعت پیش",
    effect: { kind: "fx", pct: 8 }, impact: "هزینه ریالی همه مسیرها به یک نسبت بالا می‌رود؛ ترتیب مسیرها عوض نمی‌شود." },
  { id: "n2", topic: "fuel", title: "قیمت گازوئیل حمل جاده‌ای ۱۵٪ گران شد", source: "نمونه خبر", when: "امروز",
    effect: { kind: "fuel", pct: 15 }, impact: "کرایه مسیرهای جاده‌ای بیشتر از ریلی و دریایی بالا می‌رود." },
  { id: "n3", topic: "conflict", title: "تشدید درگیری در دریای سیاه؛ بیمه کشتی‌ها گران شد", source: "نمونه خبر", when: "دیروز",
    effect: { kind: "status", status: "DISRUPTED_BLACK_SEA", riskAdd: 0.15, etaAdd: 3, capMul: 0.5 }, impact: "ظرفیت مسیرهای نووروسیسک نصف و ریسکشان بیشتر می‌شود." },
  { id: "n4", topic: "weather", title: "طوفان زمستانی، بارگیری بنادر شمالی خزر را کند کرد", source: "نمونه خبر", when: "۳ روز پیش",
    effect: { kind: "family", family: "CASPIAN", etaAdd: 2, capMul: 0.8 }, impact: "مسیرهای دریایی خزر ۲ روز کندتر و ۲۰٪ کم‌ظرفیت‌تر می‌شوند." },
  { id: "n5", topic: "transit", title: "بازرسی‌های تازه در گذرگاه‌های غرب عراق", source: "نمونه خبر", when: "این هفته",
    effect: { kind: "family", family: "IRAQ_WEST", riskAdd: 0.12, etaAdd: 2 }, impact: "ترانزیت برنج از عراق کندتر و پرریسک‌تر می‌شود." },
  { id: "n6", topic: "insurance", title: "حق بیمه حمل دریایی در خلیج فارس ۱۰٪ افزایش یافت", source: "نمونه خبر", when: "این هفته",
    effect: { kind: "sea", freightMul: 1.1, riskAdd: 0.03 }, impact: "کرایه بخش دریایی مسیرهای جنوبی و خزر بالا می‌رود." },
];
