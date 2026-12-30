import { db } from '../core/db';
import { uid, type XPEvent } from '../core/models';
import { dayKey } from '../core/date';

/** Единственная точка начисления XP. Повтор с тем же sourceKey ничего не даёт. */
export async function award(sourceKey: string, amount: number, attribute: XPEvent['attribute'], source: XPEvent['source'], now = new Date()) {
  return db.transaction('rw', db.xp, async () => {
    if (await db.xp.where('sourceKey').equals(sourceKey).count()) return false;
    await db.xp.add({ id: uid(), sourceKey, amount, attribute, source, dayKey: dayKey(now), createdAt: now.getTime() });
    return true;
  });
}
