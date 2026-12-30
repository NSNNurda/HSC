import { useEffect, useState, type ChangeEvent } from 'react';
import { db } from '../core/db';
import { importData, saveBackupFile } from '../services/backup';
import { useHero } from '../viewmodels';
import { Screen, toast } from '../ui/components';

const AVATARS = ['🧙', '🥷', '🦸', '🧝', '🧑‍🚀', '🦊', '🐺', '🐉'];

export function Settings() {
  const { character } = useHero();
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState('');
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted);
    navigator.storage?.estimate?.().then(e => setUsage(`${((e.usage ?? 0) / 1048576).toFixed(1)} МБ`));
  }, []);
  const save = (patch: Partial<typeof character>) => db.character.put({ ...character, ...patch });
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !confirm('Все текущие данные будут заменены данными из копии. Продолжить?')) return;
    try { await importData(await file.text()); toast('Данные восстановлены'); }
    catch (err) { alert((err as Error).message); }
  };
  return (
    <Screen title="Настройки" back="#/">
      <section className="card">
        <label>Имя персонажа</label>
        <input key={character.name} defaultValue={character.name} maxLength={30} onBlur={e => save({ name: e.target.value.trim() || 'Герой' })} />
        <label>Аватар</label>
        <div className="avatars">{AVATARS.map(a => <button key={a} className={a === character.avatar ? 'on' : ''} onClick={() => save({ avatar: a })}>{a}</button>)}</div>
      </section>
      <section className="card">
        <h2>Резервная копия</h2>
        <p className="muted">Данные хранятся только на этом устройстве. Сохраняйте копию в «Файлы» хотя бы раз в неделю.</p>
        <button className="primary" onClick={async () => { if (await saveBackupFile()) toast('Копия создана'); }}>Сохранить копию</button>
        <label className="button file">Восстановить из файла<input type="file" accept=".json,application/json" onChange={restore} /></label>
      </section>
      <section className="card">
        <small>Занято: {usage || '—'} · Постоянное хранилище: {persisted === null ? '—' : persisted ? 'да' : 'нет'}</small>
        <p className="muted">Установка на iPhone: откройте сайт в Safari → «Поделиться» → «На экран „Домой“».</p>
      </section>
    </Screen>
  );
}
