export type ID = string;
export type Difficulty = 'easy' | 'medium' | 'hard' | 'epic';
export type Attribute = 'intellect' | 'strength' | 'discipline' | 'wisdom';
export type Repeat = 'none' | 'daily' | 'weekly';
export type Grade = 'again' | 'hard' | 'good' | 'easy';
export type Origin = 'manual' | 'extractive' | 'pasted';

export interface Character { id: 'me'; name: string; avatar: string }
export interface Task { id: ID; title: string; notes: string; difficulty: Difficulty; attribute: Attribute; repeat: Repeat; dueDay?: string; createdAt: number }
export interface Completion { id: ID; taskId: ID; dayKey: string; completedAt: number; undone: 0 | 1 }
export interface XPEvent { id: ID; sourceKey: string; amount: number; attribute: Attribute; source: 'task' | 'book' | 'quiz' | 'review'; dayKey: string; createdAt: number }

export interface Book { id: ID; title: string; author: string; format: 'txt' | 'epub' | 'pdf'; lastChapter: number; createdAt: number }
export interface Chapter { id: ID; bookId: ID; index: number; title: string; text: string; read: 0 | 1 }
export interface Quote { id: ID; bookId: ID; chapterIndex: number; text: string; note: string; createdAt: number }
export interface Summary { id: ID; bookId: ID; chapterIndex: number; text: string; origin: Origin; createdAt: number }
export interface Question { id: ID; bookId: ID; chapterIndex: number; kind: 'open' | 'cloze'; prompt: string; answer: string; origin: Origin; createdAt: number }
export interface Attempt { id: ID; bookId: ID; questionId: ID; correct: boolean; date: number }

export interface Word { id: ID; term: string; translation: string; example: string; bookId?: ID; createdAt: number }
export interface Card { id: ID; wordId: ID; direction: 'en-ru' | 'ru-en'; due: number; interval: number; ease: number; reps: number; lapses: number }
export interface Review { id: ID; cardId: ID; date: number; grade: Grade; intervalBefore: number; intervalAfter: number }

export const DIFFICULTY: Record<Difficulty, { label: string; xp: number }> = {
  easy: { label: 'Лёгкая', xp: 10 }, medium: { label: 'Средняя', xp: 25 },
  hard: { label: 'Сложная', xp: 50 }, epic: { label: 'Эпическая', xp: 100 },
};
export const ATTRIBUTE: Record<Attribute, { label: string; icon: string }> = {
  intellect: { label: 'Интеллект', icon: '🧠' }, strength: { label: 'Сила', icon: '💪' },
  discipline: { label: 'Дисциплина', icon: '🎯' }, wisdom: { label: 'Мудрость', icon: '📜' },
};
export const XP_REVIEW = 2, XP_CHAPTER = 20, XP_QUIZ = 5;

export const uid = (): ID =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
