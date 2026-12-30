import { useState, type FormEvent } from 'react';
import { db } from '../core/db';
import type { Card, Grade, Word } from '../core/models';
import { schedule } from '../core/srs';
import { addWord, deleteWord, parseWordList, review, speak } from '../services/vocab';
import { useVocabulary } from '../viewmodels';
import { Empty, Screen, Segmented, Sheet, toast } from '../ui/components';

const GRADES: [Grade, string][] = [['again', 'Снова'], ['hard', 'Трудно'], ['good', 'Хорошо'], ['easy', 'Легко']];

export function WordForm({ word, initial, bookId, onClose }: { word?: Word; initial?: { term?: string; example?: string }; bookId?: string; onClose: () => void }) {
  const [f, set] = useState({ term: word?.term ?? initial?.term ?? '', translation: word?.translation ?? '', example: word?.example ?? initial?.example ?? '' });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (word) await db.words.update(word.id, f);
    else if (!(await addWord({ ...f, bookId }))) return toast('Такое слово уже есть');
    toast('Сохранено'); onClose();
  };
  return (
    <Sheet title={word ? 'Слово' : 'Новое слово'} onClose={onClose}>
      <form onSubmit={save}>
        <input placeholder="English word" autoCapitalize="none" value={f.term} onChange={e => set({ ...f, term: e.target.value })} required />
        <input placeholder="Перевод" value={f.translation} onChange={e => set({ ...f, translation: e.target.value })} required />
        <textarea placeholder="Пример (необязательно)" rows={2} value={f.example} onChange={e => set({ ...f, example: e.target.value })} />
        <button className="primary">Сохранить</button>
        {word && <button type="button" className="ghost danger" onClick={async () => { if (confirm('Удалить слово?')) { await deleteWord(word); onClose(); } }}>Удалить</button>}
      </form>
    </Sheet>
  );
}

function ImportList({ onClose }: { onClose: () => void }) {
  const [text, set] = useState('');
  const rows = parseWordList(text);
  const run = async () => {
    let n = 0;
    for (const r of rows) if (await addWord(r)) n++;
    toast(`Добавлено слов: ${n}`); onClose();
  };
  return (
    <Sheet title="Добавить списком" onClose={onClose}>
      <textarea rows={8} placeholder={'apple - яблоко\nimprove; улучшать'} autoCapitalize="none" value={text} onChange={e => set(e.target.value)} />
      <button className="primary" disabled={!rows.length} onClick={run}>Добавить ({rows.length})</button>
    </Sheet>
  );
}

function Session({ queue, words, onExit }: { queue: Card[]; words: Word[]; onExit: () => void }) {
  const [list, setList] = useState(queue);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = list[0];
  const word = card && words.find(w => w.id === card.wordId);
  if (!card || !word) return (
    <Screen title="Повторение"><Empty icon="🎉" text="Все карточки на сейчас повторены." /><button className="primary" onClick={onExit}>Готово</button></Screen>
  );
  const enFirst = card.direction === 'en-ru';
  const grade = async (g: Grade) => {
    if (busy) return;
    setBusy(true);
    const next = await review(card, g);
    // «Снова» возвращает карточку в конец очереди этой же сессии.
    setList(l => (g === 'again' ? [...l.slice(1), next] : l.slice(1)));
    setFlipped(false); setBusy(false);
  };
  const when = (g: Grade) => (g === 'again' ? '10 мин' : `${schedule(card, g).interval} дн`);
  return (
    <Screen title={`Осталось: ${list.length}`} action={<button className="ghost" onClick={onExit}>Выйти</button>}>
      <button className="flashcard" onClick={() => setFlipped(true)}>
        <b>{enFirst ? word.term : word.translation}</b>
        {flipped ? <><hr /><b className="accent">{enFirst ? word.translation : word.term}</b>{word.example && <p>{word.example}</p>}</> : <small>Нажмите, чтобы увидеть ответ</small>}
      </button>
      {(enFirst || flipped) && <button className="ghost" onClick={() => speak(word.term)}>🔊 Произнести</button>}
      {flipped && <div className="grades">{GRADES.map(([g, label]) => <button key={g} className={g} onClick={() => grade(g)}>{label}<small>{when(g)}</small></button>)}</div>}
    </Screen>
  );
}

export function Words() {
  const { words, cards, due } = useVocabulary();
  const [edit, setEdit] = useState<Word | 'new' | 'list' | null>(null);
  const [session, setSession] = useState<Card[] | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'all' | 'hard'>('all');
  if (session) return <Session queue={session} words={words} onExit={() => setSession(null)} />;
  const hard = new Set(cards.filter(c => c.lapses >= 2).map(c => c.wordId));
  const shown = words.filter(w => (sort === 'all' || hard.has(w.id)) && (w.term + ' ' + w.translation).toLowerCase().includes(query.toLowerCase()));
  return (
    <Screen title="Слова" action={<button className="add" aria-label="Новое слово" onClick={() => setEdit('new')}>＋</button>}>
      <button className="primary" disabled={!due.length} onClick={() => setSession(due.slice(0, 40))}>
        {due.length ? `Повторить карточки (${due.length})` : 'Сейчас нечего повторять'}
      </button>
      <button className="ghost" onClick={() => setEdit('list')}>Добавить списком</button>
      {words.length > 0 && <>
        <input type="search" placeholder="Поиск" value={query} onChange={e => setQuery(e.target.value)} />
        <Segmented value={sort} onChange={setSort} options={[['all', `Все (${words.length})`], ['hard', `Трудные (${hard.size})`]]} />
      </>}
      {!words.length && <Empty icon="🔤" text="Добавьте первое английское слово." />}
      {shown.map(w => (
        <div className="card row between" key={w.id}>
          <button className="plain grow" onClick={() => setEdit(w)}><span className="title">{w.term}</span><small>{w.translation}</small></button>
          <button className="ghost" aria-label={'Произнести ' + w.term} onClick={() => speak(w.term)}>🔊</button>
        </div>
      ))}
      {edit === 'list' && <ImportList onClose={() => setEdit(null)} />}
      {edit && edit !== 'list' && <WordForm word={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </Screen>
  );
}
