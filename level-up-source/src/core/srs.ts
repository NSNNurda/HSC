import type { Card, Grade } from './models';
import { addDays, startOfDay } from './date';

/** Упрощённый SM-2. Чистая функция: на входе карточка и оценка, на выходе новое расписание. */
export function schedule(card: Card, grade: Grade, now = new Date()): Card {
  let { interval, ease, reps, lapses } = card;
  if (grade === 'again') {
    return { ...card, interval: 0, reps: 0, lapses: lapses + 1, ease: Math.max(1.3, ease - 0.2), due: now.getTime() + 10 * 60_000 };
  }
  if (grade === 'hard') { ease -= 0.15; interval = reps === 0 ? 1 : Math.max(interval + 1, Math.round(interval * 1.2)); }
  if (grade === 'good') { interval = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(interval + 1, Math.round(interval * ease)); }
  if (grade === 'easy') { interval = reps === 0 ? 4 : Math.max(interval + 2, Math.round(interval * ease * 1.3)); ease += 0.15; }
  interval = Math.min(interval, 3650);
  return { ...card, interval, ease: Math.max(1.3, ease), reps: reps + 1, lapses, due: startOfDay(addDays(now, interval)).getTime() };
}
