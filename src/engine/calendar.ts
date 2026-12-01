/**
 * The IAPS plan covers twelve Jalali months, 1 Mordad 1405 to 31 Tir 1406.
 * Days are counted from 0 (1 Mordad 1405) to 364 (31 Tir 1406).
 */
import { fa } from "./scenario";

export const PLAN_MONTHS = [
  { y: 1405, m: 5, name: "مرداد", days: 31 },
  { y: 1405, m: 6, name: "شهریور", days: 31 },
  { y: 1405, m: 7, name: "مهر", days: 30 },
  { y: 1405, m: 8, name: "آبان", days: 30 },
  { y: 1405, m: 9, name: "آذر", days: 30 },
  { y: 1405, m: 10, name: "دی", days: 30 },
  { y: 1405, m: 11, name: "بهمن", days: 30 },
  { y: 1405, m: 12, name: "اسفند", days: 29 },
  { y: 1406, m: 1, name: "فروردین", days: 31 },
  { y: 1406, m: 2, name: "اردیبهشت", days: 31 },
  { y: 1406, m: 3, name: "خرداد", days: 31 },
  { y: 1406, m: 4, name: "تیر", days: 31 },
] as const;
export const PLAN_DAYS = PLAN_MONTHS.reduce((a, m) => a + m.days, 0);
const starts = PLAN_MONTHS.map((_, i) => PLAN_MONTHS.slice(0, i).reduce((a, m) => a + m.days, 0));

export interface Period { from: number; to: number } // inclusive day indexes

export const monthStart = (i: number) => starts[i];
export const monthPeriod = (i: number): Period => ({ from: starts[i], to: starts[i] + PLAN_MONTHS[i].days - 1 });
export function dayToDate(d: number) {
  let i = 11;
  while (i > 0 && starts[i] > d) i--;
  return { mi: i, day: d - starts[i] + 1, ...PLAN_MONTHS[i] };
}
export const dateLabel = (d: number, withYear = true) => { const x = dayToDate(d); return `${fa(x.day)} ${x.name}${withYear ? ` ${fa(x.y).replace(/٬/g, "")}` : ""}`; };
export function periodLabel(p: Period) {
  const a = dayToDate(p.from), b = dayToDate(p.to);
  if (a.mi === b.mi && a.day === 1 && b.day === b.days) return `${a.name} ${fa(a.y).replace(/٬/g, "")}`;
  if (p.from === 0 && p.to === PLAN_DAYS - 1) return "کل سال برنامه";
  return `${dateLabel(p.from, a.y !== b.y)} تا ${dateLabel(p.to)}`;
}
export const periodDays = (p: Period) => p.to - p.from + 1;
/** Share of each plan month the period covers. */
export function periodWeights(p: Period) {
  return PLAN_MONTHS.map((m, i) => {
    const s = starts[i], e = s + m.days - 1;
    const ov = Math.max(0, Math.min(e, p.to) - Math.max(s, p.from) + 1);
    return ov / m.days;
  });
}
export const firstMonth = (p: Period) => dayToDate(p.from).mi;

/** "Today" for the demo: 10 Azar 1405, inside the plan year. */
export const TODAY = monthStart(4) + 9;
