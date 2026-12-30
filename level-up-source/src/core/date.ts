/** Ключ дня по местному времени: YYYY-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDays(d: Date, n: number): Date {
  const r = new Date(d); r.setDate(r.getDate() + n); return r;
}
export function startOfDay(d: Date): Date {
  const r = new Date(d); r.setHours(0, 0, 0, 0); return r;
}
/** Понедельник недели, к которой относится дата. */
export function weekKey(d: Date = new Date()): string {
  return dayKey(addDays(d, -((d.getDay() + 6) % 7)));
}
