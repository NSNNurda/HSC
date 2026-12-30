import { db } from '../core/db';
import { DIFFICULTY, uid, type Completion, type Task } from '../core/models';
import { dayKey, weekKey } from '../core/date';
import { award } from './progress';

/** Действующее выполнение задачи в текущем периоде (день, неделя или вообще). */
export function activeCompletion(task: Task, completions: Completion[], now = new Date()) {
  return completions.find(c => c.taskId === task.id && !c.undone && (
    task.repeat === 'none' ||
    (task.repeat === 'daily' && c.dayKey === dayKey(now)) ||
    (task.repeat === 'weekly' && weekKey(new Date(c.completedAt)) === weekKey(now))
  ));
}

export async function toggleTask(task: Task, now = new Date()) {
  await db.transaction('rw', db.completions, db.xp, async () => {
    const list = await db.completions.where('taskId').equals(task.id).toArray();
    const done = activeCompletion(task, list, now);
    if (done) {
      await db.completions.update(done.id, { undone: 1 });
      const gained = await db.xp.where('sourceKey').equals(`task:${done.id}`).first();
      // Компенсация относится к тому же дню, чтобы не ломать серию.
      if (gained) await award(`undo:${done.id}`, -gained.amount, gained.attribute, 'task', new Date(done.completedAt));
    } else {
      const id = uid();
      await db.completions.add({ id, taskId: task.id, dayKey: dayKey(now), completedAt: now.getTime(), undone: 0 });
      await award(`task:${id}`, DIFFICULTY[task.difficulty].xp, task.attribute, 'task', now);
    }
  });
}

export async function deleteTask(id: string) {
  await db.transaction('rw', db.tasks, db.completions, async () => {
    await db.tasks.delete(id);
    await db.completions.where('taskId').equals(id).delete();
  });
}
