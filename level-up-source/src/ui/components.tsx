import { useEffect, useState, type ReactNode } from 'react';

export function Screen({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="screen">
      <header>
        {back && <a className="back" href={back} aria-label="Назад">‹</a>}
        <h1>{title}</h1>
        {action}
      </header>
      {children}
    </main>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between"><h2>{title}</h2><button className="ghost" onClick={onClose}>Закрыть</button></div>
        {children}
      </div>
    </div>
  );
}

export const Empty = ({ icon, text }: { icon: string; text: string }) =>
  <div className="empty"><span>{icon}</span><p>{text}</p></div>;

export const Bar = ({ value, max }: { value: number; max: number }) =>
  <div className="bar"><i style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>;

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map(([v, label]) => <button type="button" key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>{label}</button>)}
    </div>
  );
}

export function toast(message: string) { window.dispatchEvent(new CustomEvent('toast', { detail: message })); }

export function Toast() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let t: number;
    const on = (e: Event) => { setMsg((e as CustomEvent).detail); clearTimeout(t); t = window.setTimeout(() => setMsg(''), 2500); };
    window.addEventListener('toast', on);
    return () => window.removeEventListener('toast', on);
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}
