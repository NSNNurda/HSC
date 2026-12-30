import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../core/db';
import { uid, XP_CHAPTER, XP_QUIZ, type Book, type Chapter, type Origin, type Question } from '../core/models';
import { deleteBook, importBook } from '../services/importBook';
import { aiPrompt, clozeQuestions, normalize, splitAIAnswer, summarize } from '../services/text';
import { award } from '../services/progress';
import { Bar, Empty, Screen, Segmented, Sheet, toast } from '../ui/components';
import { WordForm } from './Words';

export function Books() {
  const books = useLiveQuery(() => db.books.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const chapters = useLiveQuery(async () => {
    const m = new Map<string, { read: number; total: number }>();
    await db.chapters.each(c => { const s = m.get(c.bookId) ?? { read: 0, total: 0 }; s.total++; s.read += c.read; m.set(c.bookId, s); });
    return m;
  }, []);
  const [busy, setBusy] = useState(false);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { location.hash = `#/books/${await importBook(file)}`; }
    catch (err) { alert('Не удалось открыть книгу: ' + (err as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Screen title="Книги">
      <label className="primary file">{busy ? 'Импортирую…' : 'Добавить книгу (TXT, EPUB, PDF)'}
        <input type="file" accept=".txt,.epub,.pdf,text/plain,application/epub+zip,application/pdf" onChange={pick} disabled={busy} />
      </label>
      {!books.length && <Empty icon="📚" text="Импортируйте книгу из приложения «Файлы»." />}
      {books.map(b => {
        const s = chapters?.get(b.id);
        return (
          <a className="card link" key={b.id} href={`#/books/${b.id}`}>
            <span className="title">{b.title}</span>
            <small>{b.author || b.format.toUpperCase()} · прочитано {s?.read ?? 0} из {s?.total ?? 0}</small>
            <Bar value={s?.read ?? 0} max={s?.total || 1} />
          </a>
        );
      })}
    </Screen>
  );
}

type Tab = 'chapters' | 'summary' | 'quotes' | 'quiz';

export function BookView({ id, tab }: { id: string; tab: Tab }) {
  const book = useLiveQuery(() => db.books.get(id), [id]);
  const chapters = useLiveQuery(() => db.chapters.where('bookId').equals(id).sortBy('index'), [id]);
  const quotes = useLiveQuery(() => db.quotes.where('bookId').equals(id).reverse().sortBy('createdAt'), [id]) ?? [];
  if (!book || !chapters) return <Screen title="Книга" back="#/books"><p className="muted">Загрузка…</p></Screen>;
  const remove = async () => {
    if (!confirm(`Удалить «${book.title}» вместе с цитатами, саммари и вопросами?`)) return;
    await deleteBook(id); location.hash = '#/books';
  };
  const go = (t: Tab) => location.replace(`#/books/${id}/${t}`);
  return (
    <Screen title={book.title} back="#/books">
      <Segmented<Tab> value={tab} onChange={go} options={[['chapters', 'Главы'], ['summary', 'Саммари'], ['quotes', 'Цитаты'], ['quiz', 'Вопросы']]} />
      {tab === 'chapters' && <>
        <a className="primary button" href={`#/read/${id}/${book.lastChapter}`}>Продолжить чтение</a>
        {chapters.map(c => <a className="card link row between" key={c.id} href={`#/read/${id}/${c.index}`}><span>{c.title}</span><span className="accent">{c.read ? '✓' : ''}</span></a>)}
        <button className="ghost danger" onClick={remove}>Удалить книгу</button>
      </>}
      {tab === 'quotes' && (quotes.length ? quotes.map(q => (
        <div className="card" key={q.id}>
          <blockquote>{q.text}</blockquote>
          <div className="row between">
            <a className="muted" href={`#/read/${id}/${q.chapterIndex}`}>{chapters[q.chapterIndex]?.title}</a>
            <button className="ghost danger" onClick={() => confirm('Удалить цитату?') && db.quotes.delete(q.id)}>Удалить</button>
          </div>
        </div>
      )) : <Empty icon="❝" text="Выделите текст при чтении и нажмите «Цитата»." />)}
      {(tab === 'summary' || tab === 'quiz') && <Study book={book} chapters={chapters} mode={tab} />}
    </Screen>
  );
}

function Study({ book, chapters, mode }: { book: Book; chapters: Chapter[]; mode: 'summary' | 'quiz' }) {
  const [index, setIndex] = useState(book.lastChapter);
  const chapter = chapters[index] ?? chapters[0];
  const summaries = useLiveQuery(() => db.summaries.where('bookId').equals(book.id).filter(s => s.chapterIndex === chapter.index).sortBy('createdAt'), [book.id, chapter.index]) ?? [];
  const questions = useLiveQuery(() => db.questions.where('bookId').equals(book.id).filter(q => q.chapterIndex === chapter.index).sortBy('createdAt'), [book.id, chapter.index]) ?? [];
  const [sheet, setSheet] = useState<'manual' | 'ai' | null>(null);
  const [quiz, setQuiz] = useState<Question[] | null>(null);

  const base = () => ({ id: uid(), bookId: book.id, chapterIndex: chapter.index, createdAt: Date.now() });
  const addSummary = (text: string, origin: Origin) => db.summaries.add({ ...base(), text, origin });
  const auto = async () => {
    if (mode === 'summary') {
      const text = summarize(chapter.text);
      if (!text) return toast('Слишком мало текста');
      await db.summaries.where('bookId').equals(book.id).filter(s => s.chapterIndex === chapter.index && s.origin === 'extractive').delete();
      await addSummary(text, 'extractive');
    } else {
      const known = new Set(questions.map(q => q.prompt));
      const fresh = clozeQuestions(chapter.text).filter(q => !known.has(q.prompt));
      if (!fresh.length) return toast('Новых вопросов не получилось');
      await db.questions.bulkAdd(fresh.map(q => ({ ...base(), ...q, kind: 'cloze' as const, origin: 'extractive' as const })));
    }
  };

  if (quiz) return <Quiz questions={quiz} onExit={() => setQuiz(null)} />;
  return <>
    <select value={chapter.index} onChange={e => setIndex(+e.target.value)} aria-label="Глава">
      {chapters.map(c => <option key={c.id} value={c.index}>{c.title}</option>)}
    </select>
    <div className="actions">
      <button onClick={auto}>⚙︎ Авто</button>
      <button onClick={() => setSheet('manual')}>✎ Вручную</button>
      <button onClick={() => setSheet('ai')}>✦ Внешний ИИ</button>
    </div>
    {mode === 'summary' && (summaries.length ? summaries.map(s => (
      <div className="card" key={s.id}>
        <p className="pre">{s.text}</p>
        <div className="row between">
          <small>{{ manual: 'своё', extractive: 'ключевые предложения', pasted: 'из внешнего ИИ' }[s.origin]}</small>
          <button className="ghost danger" onClick={() => confirm('Удалить саммари?') && db.summaries.delete(s.id)}>Удалить</button>
        </div>
      </div>
    )) : <Empty icon="📝" text="Саммари этой главы пока нет." />)}
    {mode === 'quiz' && (questions.length ? <>
      <button className="primary" onClick={() => setQuiz(questions)}>Начать проверку ({questions.length})</button>
      {questions.map(q => (
        <div className="card row between" key={q.id}>
          <span className="grow">{q.prompt}</span>
          <button className="ghost danger" aria-label="Удалить вопрос" onClick={() => confirm('Удалить вопрос?') && db.questions.delete(q.id)}>✕</button>
        </div>
      ))}
    </> : <Empty icon="❓" text="Вопросов по этой главе пока нет." />)}
    {sheet === 'manual' && <Manual mode={mode} onClose={() => setSheet(null)} onSave={async (a, b) => {
      if (mode === 'summary') await addSummary(a, 'manual');
      else await db.questions.add({ ...base(), prompt: a, answer: b, kind: 'open', origin: 'manual' });
      setSheet(null);
    }} />}
    {sheet === 'ai' && <External prompt={aiPrompt(book.title, chapter.title, chapter.text)} onClose={() => setSheet(null)} onSave={async answer => {
      const r = splitAIAnswer(answer);
      if (r.summary) await addSummary(r.summary, 'pasted');
      await db.questions.bulkAdd(r.questions.map(q => ({ ...base(), ...q, kind: 'open' as const, origin: 'pasted' as const })));
      toast(`Саммари: ${r.summary ? 1 : 0}, вопросов: ${r.questions.length}`); setSheet(null);
    }} />}
  </>;
}

function Manual({ mode, onSave, onClose }: { mode: 'summary' | 'quiz'; onSave: (a: string, b: string) => void; onClose: () => void }) {
  const [a, setA] = useState(''), [b, setB] = useState('');
  return (
    <Sheet title={mode === 'summary' ? 'Своё саммари' : 'Свой вопрос'} onClose={onClose}>
      <textarea rows={mode === 'summary' ? 8 : 3} placeholder={mode === 'summary' ? 'Главные мысли главы' : 'Вопрос'} value={a} onChange={e => setA(e.target.value)} />
      {mode === 'quiz' && <textarea rows={3} placeholder="Ответ" value={b} onChange={e => setB(e.target.value)} />}
      <button className="primary" disabled={!a.trim() || (mode === 'quiz' && !b.trim())} onClick={() => onSave(a.trim(), b.trim())}>Сохранить</button>
    </Sheet>
  );
}

function External({ prompt, onSave, onClose }: { prompt: string; onSave: (answer: string) => void; onClose: () => void }) {
  const [answer, set] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); toast('Запрос скопирован'); }
    catch { toast('Не удалось скопировать'); }
  };
  return (
    <Sheet title="Внешний ИИ" onClose={onClose}>
      <p className="muted">Скопируйте запрос с текстом главы, вставьте в любой ИИ-чат, а ответ верните сюда. Текст главы при этом уйдёт в выбранный вами сервис.</p>
      <button onClick={copy}>1. Скопировать запрос ({Math.ceil(prompt.length / 1000)} тыс. знаков)</button>
      <textarea rows={8} placeholder="2. Вставьте ответ" value={answer} onChange={e => set(e.target.value)} />
      <button className="primary" disabled={!answer.trim()} onClick={() => onSave(answer)}>3. Сохранить</button>
    </Sheet>
  );
}

function Quiz({ questions, onExit }: { questions: Question[]; onExit: () => void }) {
  const [i, setI] = useState(0), [input, setInput] = useState(''), [shown, setShown] = useState(false), [score, setScore] = useState(0);
  const q = questions[i];
  if (!q) return <div className="card center"><h2>{score} из {questions.length}</h2><button className="primary" onClick={onExit}>Готово</button></div>;
  const right = normalize(input) === normalize(q.answer);
  const answer = async (correct: boolean) => {
    await db.attempts.add({ id: uid(), bookId: q.bookId, questionId: q.id, correct, date: Date.now() });
    if (correct) { setScore(s => s + 1); if (await award(`quiz:${q.id}`, XP_QUIZ, 'wisdom', 'quiz')) toast(`+${XP_QUIZ} XP`); }
    setI(i + 1); setInput(''); setShown(false);
  };
  return (
    <div className="card">
      <small>Вопрос {i + 1} из {questions.length}</small>
      <p>{q.prompt}</p>
      <textarea rows={2} placeholder="Ваш ответ" autoCapitalize="none" value={input} onChange={e => setInput(e.target.value)} />
      {!shown ? <button className="primary" onClick={() => setShown(true)}>Проверить</button> : <>
        <p>Ответ: <b className="accent">{q.answer}</b></p>
        {q.kind === 'cloze'
          ? <button className="primary" onClick={() => answer(right)}>{right ? '✓ Верно, дальше' : 'Неверно, дальше'}</button>
          : <div className="actions"><button onClick={() => answer(false)}>Не знал</button><button onClick={() => answer(true)}>Ответил верно</button></div>}
      </>}
      <button className="ghost" onClick={onExit}>Прервать</button>
    </div>
  );
}

export function Reader({ bookId, index }: { bookId: string; index: number }) {
  const chapter = useLiveQuery(() => db.chapters.where('[bookId+index]').equals([bookId, index]).first(), [bookId, index]);
  const total = useLiveQuery(() => db.chapters.where('bookId').equals(bookId).count(), [bookId]) ?? 0;
  const [size, setSize] = useState(() => { try { return +(localStorage.getItem('fontSize') || 18); } catch { return 18; } });
  const [selection, setSelection] = useState('');
  const [word, setWord] = useState<{ term: string; example: string } | null>(null);
  const article = useRef<HTMLElement>(null);

  useEffect(() => { db.books.update(bookId, { lastChapter: index }); window.scrollTo(0, 0); setSelection(''); }, [bookId, index]);
  useEffect(() => {
    const on = () => {
      const s = window.getSelection();
      const text = s?.toString().trim() ?? '';
      setSelection(text && article.current?.contains(s!.anchorNode) ? text : '');
    };
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  }, []);
  const resize = (d: number) => {
    const n = Math.min(28, Math.max(14, size + d));
    setSize(n);
    try { localStorage.setItem('fontSize', String(n)); } catch { /* не критично */ }
  };
  if (!chapter) return <Screen title="Чтение" back={`#/books/${bookId}`}><p className="muted">Загрузка…</p></Screen>;

  const quote = async () => {
    await db.quotes.add({ id: uid(), bookId, chapterIndex: index, text: selection, note: '', createdAt: Date.now() });
    window.getSelection()?.removeAllRanges(); toast('Цитата сохранена');
  };
  const toWord = () => {
    const example = chapter.text.split(/(?<=[.!?…])\s+|\n/).find(s => s.includes(selection))?.slice(0, 300) ?? '';
    setWord({ term: selection, example });
  };
  const finish = async () => {
    await db.chapters.update(chapter.id, { read: 1 });
    if (await award(`chapter:${chapter.id}`, XP_CHAPTER, 'wisdom', 'book')) toast(`Глава прочитана: +${XP_CHAPTER} XP`);
  };
  return (
    <Screen title={chapter.title} back={`#/books/${bookId}`} action={<div className="row"><button className="ghost" aria-label="Меньше шрифт" onClick={() => resize(-2)}>A−</button><button className="ghost" aria-label="Больше шрифт" onClick={() => resize(2)}>A+</button></div>}>
      <article ref={article} style={{ fontSize: size }}>{chapter.text.split('\n').map((p, i) => <p key={i}>{p}</p>)}</article>
      <button className={chapter.read ? 'ghost' : 'primary'} disabled={!!chapter.read} onClick={finish}>{chapter.read ? '✓ Глава прочитана' : 'Отметить прочитанной'}</button>
      <div className="actions">
        {index > 0 && <a className="button" href={`#/read/${bookId}/${index - 1}`}>‹ Назад</a>}
        {index + 1 < total && <a className="button" href={`#/read/${bookId}/${index + 1}`}>Дальше ›</a>}
      </div>
      {selection && !word && (
        <div className="selection" onPointerDown={e => e.preventDefault()}>
          <button onClick={quote}>❝ Цитата</button>
          {selection.length < 40 && /[a-z]/i.test(selection) && <button onClick={toWord}>＋ В словарь</button>}
        </div>
      )}
      {word && <WordForm initial={word} bookId={bookId} onClose={() => setWord(null)} />}
    </Screen>
  );
}
