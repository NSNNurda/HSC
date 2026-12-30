import Dexie, { type Table } from 'dexie';
import type * as M from './models';

export class LevelUpDB extends Dexie {
  character!: Table<M.Character, string>;
  tasks!: Table<M.Task, string>;
  completions!: Table<M.Completion, string>;
  xp!: Table<M.XPEvent, string>;
  books!: Table<M.Book, string>;
  chapters!: Table<M.Chapter, string>;
  quotes!: Table<M.Quote, string>;
  summaries!: Table<M.Summary, string>;
  questions!: Table<M.Question, string>;
  attempts!: Table<M.Attempt, string>;
  words!: Table<M.Word, string>;
  cards!: Table<M.Card, string>;
  reviews!: Table<M.Review, string>;

  constructor() {
    super('levelup');
    // При изменении схемы добавлять version(2) с миграцией, version(1) не менять.
    this.version(1).stores({
      character: 'id',
      tasks: 'id, createdAt',
      completions: 'id, taskId, dayKey',
      xp: 'id, &sourceKey, dayKey',
      books: 'id, createdAt',
      chapters: 'id, bookId, [bookId+index]',
      quotes: 'id, bookId',
      summaries: 'id, bookId',
      questions: 'id, bookId',
      attempts: 'id, bookId, questionId',
      words: 'id, createdAt, term',
      cards: 'id, wordId, due',
      reviews: 'id, cardId, date',
    });
  }
}
export const db = new LevelUpDB();
