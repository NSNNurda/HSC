import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { levelInfo, streak, totals } from '../core/progression';
import { activeCompletion } from '../services/tasks';
import { dayKey } from '../core/date';

/** Перерисовка раз в минуту и при возврате в приложение: смена дня и подошедшие карточки. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

export function useHero() {
  const now = useNow();
  const events = useLiveQuery(() => db.xp.toArray(), []) ?? [];
  const character = useLiveQuery(() => db.character.get('me'), []);
  const { total, attributes } = totals(events);
  return {
    character: character ?? { id: 'me' as const, name: 'Герой', avatar: '🧙' },
    total, attributes, ...levelInfo(total), streak: streak(events, now),
    today: events.filter(e => e.dayKey === dayKey(now)).reduce((a, e) => a + e.amount, 0),
  };
}

export function useTasks() {
  const now = useNow();
  const tasks = useLiveQuery(() => db.tasks.orderBy('createdAt').toArray(), []) ?? [];
  const completions = useLiveQuery(() => db.completions.toArray(), []) ?? [];
  const items = tasks.map(task => ({ task, done: !!activeCompletion(task, completions, now) }));
  const open = items.filter(i => !i.done).sort((a, b) => (a.task.dueDay ?? '9999').localeCompare(b.task.dueDay ?? '9999'));
  return {
    open, done: items.filter(i => i.done),
    today: open.filter(i => i.task.repeat !== 'none' || !i.task.dueDay || i.task.dueDay <= dayKey(now)),
    todayKey: dayKey(now),
  };
}

export function useVocabulary() {
  const now = useNow();
  const words = useLiveQuery(() => db.words.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const cards = useLiveQuery(() => db.cards.toArray(), []) ?? [];
  // Новые приходят с due = время создания, поэтому сравниваем с настоящим «сейчас».
  const due = cards.filter(c => c.due <= Math.max(now.getTime(), Date.now())).sort((a, b) => a.due - b.due);
  return { words, cards, due };
}
