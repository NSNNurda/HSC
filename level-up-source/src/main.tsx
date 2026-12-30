import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './ui/styles.css';
import { Toast } from './ui/components';
import { Hero } from './views/Hero';
import { Tasks } from './views/Tasks';
import { Words } from './views/Words';
import { BookView, Books, Reader } from './views/Books';
import { Settings } from './views/Settings';

const TABS = [['', '🧙', 'Герой'], ['tasks', '✅', 'Задачи'], ['books', '📚', 'Книги'], ['words', '🔤', 'Слова']];

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [page = '', a, b] = hash.replace(/^#\/?/, '').split('/');
  const view =
    page === 'tasks' ? <Tasks /> :
    page === 'words' ? <Words /> :
    page === 'books' && a ? <BookView key={a} id={a} tab={(b as any) || 'chapters'} /> :
    page === 'books' ? <Books /> :
    page === 'read' && a ? <Reader key={a + b} bookId={a} index={Number(b) || 0} /> :
    page === 'settings' ? <Settings /> : <Hero />;
  return <>
    {view}
    {page !== 'read' && (
      <nav>{TABS.map(([id, icon, label]) => <a key={id} href={'#/' + id} className={page === id ? 'on' : ''}><span>{icon}</span>{label}</a>)}</nav>
    )}
    <Toast />
  </>;
}

registerSW({ immediate: true });
navigator.storage?.persist?.();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
