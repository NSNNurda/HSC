import { db } from '../core/db';

export async function exportData() {
  const tables: Record<string, unknown[]> = {};
  await db.transaction('r', db.tables, async () => {
    for (const t of db.tables) tables[t.name] = await t.toArray();
  });
  return JSON.stringify({ app: 'levelup', version: 1, exportedAt: new Date().toISOString(), tables });
}

/** Полностью заменяет данные. Всё в одной транзакции: при ошибке старые данные остаются. */
export async function importData(json: string) {
  let data: any;
  try { data = JSON.parse(json); } catch { throw new Error('Файл не является резервной копией'); }
  if (data?.app !== 'levelup' || data.version !== 1 || !db.tables.every(t => Array.isArray(data.tables?.[t.name])))
    throw new Error('Файл не является резервной копией LEVEL UP');
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) { await t.clear(); await t.bulkAdd(data.tables[t.name]); }
  });
}

/** Возвращает false, если пользователь закрыл окно «Поделиться» без сохранения. */
export async function saveBackupFile() {
  const name = `levelup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([await exportData()], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
