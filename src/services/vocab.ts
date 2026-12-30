import { db } from '../core/db';
import { uid, XP_REVIEW, type Card, type Grade, type Word } from '../core/models';
import { dayKey } from '../core/date';
import { schedule } from '../core/srs';
import { award } from './progress';

export async function addWord(data: { term: string; translation: string; example?: string; bookId?: string }, now = Date.now()) {
  const term = data.term.trim(), translation = data.translation.trim();
  if (!term || !translation) return false;
  return db.transaction('rw', db.words, db.cards, async () => {
    if (await db.words.where('term').equalsIgnoreCase(term).count()) return false;
    const id = uid();
    await db.words.add({ id, term, translation, example: data.example?.trim() ?? '', bookId: data.bookId, createdAt: now });
    const base = { wordId: id, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
    await db.cards.bulkAdd([{ ...base, id: uid(), direction: 'en-ru' }, { ...base, id: uid(), direction: 'ru-en' }]);
    return true;
  });
}

export async function deleteWord(word: Word) {
  await db.transaction('rw', db.words, db.cards, db.reviews, async () => {
    const ids = await db.cards.where('wordId').equals(word.id).primaryKeys();
    await db.reviews.where('cardId').anyOf(ids).delete();
    await db.cards.bulkDelete(ids);
    await db.words.delete(word.id);
  });
}

export async function review(card: Card, grade: Grade, now = new Date()) {
  const next = schedule(card, grade, now);
  await db.transaction('rw', db.cards, db.reviews, db.xp, async () => {
    await db.cards.put(next);
    await db.reviews.add({ id: uid(), cardId: card.id, date: now.getTime(), grade, intervalBefore: card.interval, intervalAfter: next.interval });
    // XP только за вспомненную карточку, по сроку и не чаще раза в день.
    if (grade !== 'again' && card.due <= now.getTime()) await award(`review:${card.id}:${dayKey(now)}`, XP_REVIEW, 'intellect', 'review', now);
  });
  return next;
}

/** Строки вида «word - перевод» или «word; перевод» (или через табуляцию). */
export function parseWordList(text: string) {
  return text.split('\n').map(line => {
    const m = line.match(/^\s*(.+?)(?:\s+[-–—]\s+|\s*[;\t]\s*)(.+?)\s*$/);
    return m ? { term: m[1], translation: m[2] } : null;
  }).filter((x): x is { term: string; translation: string } => x !== null);
}

export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.9;
  speechSynthesis.speak(u);
}
