import type { Attribute, XPEvent } from './models';
import { addDays, dayKey } from './date';

/** Сколько XP нужно, чтобы перейти с уровня L на L+1. */
export const xpToNext = (level: number) => 100 + 50 * (level - 1);

export function levelInfo(totalXP: number) {
  let level = 1, rest = Math.max(0, totalXP);
  while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
  return { level, current: rest, needed: xpToNext(level) };
}

export function totals(events: XPEvent[]) {
  const attributes: Record<Attribute, number> = { intellect: 0, strength: 0, discipline: 0, wisdom: 0 };
  let total = 0;
  for (const e of events) { total += e.amount; attributes[e.attribute] += e.amount; }
  return { total, attributes };
}

/** Серия дней подряд с положительным XP. Сегодняшний пустой день серию не обрывает. */
export function streak(events: XPEvent[], today = new Date()): number {
  const sums = new Map<string, number>();
  for (const e of events) sums.set(e.dayKey, (sums.get(e.dayKey) ?? 0) + e.amount);
  const active = (d: Date) => (sums.get(dayKey(d)) ?? 0) > 0;
  let d = active(today) ? today : addDays(today, -1), n = 0;
  while (active(d)) { n++; d = addDays(d, -1); }
  return n;
}
