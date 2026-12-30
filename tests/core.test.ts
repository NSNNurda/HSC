import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/core/db';
import { levelInfo, streak, totals } from '../src/core/progression';
import { schedule } from '../src/core/srs';
import type { Card, Task, XPEvent } from '../src/core/models';
import { toggleTask } from '../src/services/tasks';
import { addWord, deleteWord, parseWordList, review } from '../src/services/vocab';
import { clozeQuestions, parseQA, splitAIAnswer, summarize } from '../src/services/text';
import { decodeText, parseTxt } from '../src/services/importBook';
import { exportData, importData } from '../src/services/backup';

beforeEach(async () => { for (const t of db.tables) await t.clear(); });
const card: Card = { id: 'c', wordId: 'w', direction: 'en-ru', due: 0, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
const task: Task = { id: 't', title: 'x', notes: '', difficulty: 'hard', attribute: 'strength', repeat: 'daily', createdAt: 0 };
const sum = async () => totals(await db.xp.toArray()).total;

describe('прогрессия', () => {
  it('пороги уровней', () => {
    expect([0, 99, 100, 249, 250, 450].map(x => levelInfo(x).level)).toEqual([1, 1, 2, 2, 3, 4]);
  });
  it('серия не обрывается пустым сегодняшним днём', () => {
    const e = (dayKey: string) => ({ dayKey, amount: 1 }) as XPEvent;
    const list = [e('2026-12-30'), e('2026-12-31'), e('2027-01-01')];
    expect(streak(list, new Date(2027, 0, 1))).toBe(3);
    expect(streak(list, new Date(2027, 0, 2))).toBe(3);
    expect(streak(list, new Date(2027, 0, 3))).toBe(0);
  });
});

describe('задачи', () => {
  it('выполнение, отмена, повторное выполнение', async () => {
    const day = new Date(2027, 0, 1, 10);
    await toggleTask(task, day); expect(await sum()).toBe(50);
    await toggleTask(task, day); expect(await sum()).toBe(0);
    await toggleTask(task, day); expect(await sum()).toBe(50);
    await toggleTask(task, new Date(2027, 0, 2, 10)); expect(await sum()).toBe(100);
  });
  it('двойное одновременное нажатие не удваивает XP', async () => {
    await Promise.all([toggleTask(task), toggleTask(task)]);
    expect(await sum()).toBe(0); // выполнено и отменено, но не +100
  });
});

describe('повторения', () => {
  it('интервалы растут, «снова» сбрасывает', () => {
    let c = card;
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) { c = schedule(c, 'good'); seen.push(c.interval); }
    expect(seen).toEqual([1, 3, 8, 20]);
    const again = schedule(c, 'again', new Date(1000));
    expect([again.interval, again.reps, again.lapses, again.due]).toEqual([0, 0, 1, 601000]);
  });
  it('XP раз в день, дубли слов отклоняются, удаление чистит карточки', async () => {
    expect(await addWord({ term: 'Apple', translation: 'яблоко' })).toBe(true);
    expect(await addWord({ term: 'apple', translation: 'яблоко' })).toBe(false);
    const [c] = await db.cards.toArray();
    const next = await review(c, 'good');
    await review(next, 'good');
    expect(await sum()).toBe(2);
    await deleteWord((await db.words.toArray())[0]);
    expect([await db.cards.count(), await db.reviews.count()]).toEqual([0, 0]);
  });
  it('разбор списка', () => {
    expect(parseWordList('well-being - благополучие\nrun; бежать\nмусор')).toEqual([
      { term: 'well-being', translation: 'благополучие' }, { term: 'run', translation: 'бежать' }]);
  });
});

describe('тексты и книги', () => {
  const text = 'Привычки формируют характер человека каждый день. Маленькие привычки складываются в большие перемены жизни. Погода вчера стояла пасмурная и дождливая весь вечер.';
  it('саммари и вопросы с пропуском', () => {
    expect(summarize(text, 1)).toContain('ривычки');
    const [q] = clozeQuestions(text, 1);
    expect(q.prompt).toContain('_____');
  });
  it('ответ внешнего ИИ', () => {
    const r = splitAIAnswer('Глава о привычках.\nВОПРОСЫ\n1. В: Что формирует характер?\nО: Привычки');
    expect(r.summary).toBe('Глава о привычках.');
    expect(r.questions).toEqual([{ prompt: 'Что формирует характер?', answer: 'Привычки' }]);
    expect(parseQA('Q: a?\nA: b')).toHaveLength(1);
  });
  it('главы TXT и кодировка Windows-1251', () => {
    expect(parseTxt('Глава 1\nтекст\nГлава 2\nещё').map(c => c.title)).toEqual(['Глава 1', 'Глава 2']);
    expect(decodeText(new Uint8Array([0xcf, 0xf0, 0xe8]).buffer)).toBe('При');
  });
});

describe('резервная копия', () => {
  it('восстанавливает и не портит данные при плохом файле', async () => {
    await addWord({ term: 'cat', translation: 'кот' });
    const copy = await exportData();
    await db.words.clear();
    await importData(copy);
    expect(await db.words.count()).toBe(1);
    await expect(importData('{"app":"x"}')).rejects.toThrow();
    const broken = JSON.parse(copy); broken.tables.words.push(broken.tables.words[0]);
    await expect(importData(JSON.stringify(broken))).rejects.toThrow();
    expect(await db.words.count()).toBe(1);
  });
});
