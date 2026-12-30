import { useState, type FormEvent } from 'react';
import { db } from '../core/db';
import { ATTRIBUTE, DIFFICULTY, uid, type Attribute, type Difficulty, type Repeat, type Task } from '../core/models';
import { deleteTask, toggleTask } from '../services/tasks';
import { useTasks } from '../viewmodels';
import { Empty, Screen, Segmented, Sheet, toast } from '../ui/components';

const REPEAT: [Repeat, string][] = [['none', 'Один раз'], ['daily', 'Каждый день'], ['weekly', 'Каждую неделю']];

export function TaskRow({ task, done, onEdit }: { task: Task; done: boolean; onEdit?: () => void }) {
  const xp = DIFFICULTY[task.difficulty].xp;
  const overdue = !done && task.repeat === 'none' && task.dueDay && task.dueDay < new Date().toLocaleDateString('sv');
  const toggle = async () => { await toggleTask(task); toast(done ? `Отменено: −${xp} XP` : `+${xp} XP · ${ATTRIBUTE[task.attribute].label}`); };
  return (
    <div className={'card task' + (done ? ' done' : '')}>
      <button className="check" aria-label={(done ? 'Отменить: ' : 'Выполнить: ') + task.title} onClick={toggle}>{done ? '✓' : ''}</button>
      <button className="plain grow" onClick={onEdit} disabled={!onEdit}>
        <span className="title">{task.title}</span>
        <small className={overdue ? 'danger' : ''}>
          {ATTRIBUTE[task.attribute].icon} {xp} XP
          {task.repeat !== 'none' && ' · ↻ ' + REPEAT.find(r => r[0] === task.repeat)![1].toLowerCase()}
          {task.repeat === 'none' && task.dueDay && ' · до ' + task.dueDay.split('-').reverse().join('.')}
        </small>
      </button>
    </div>
  );
}

function TaskForm({ task, onClose }: { task?: Task; onClose: () => void }) {
  const [f, set] = useState<Omit<Task, 'id' | 'createdAt'>>(task ?? { title: '', notes: '', difficulty: 'medium', attribute: 'discipline', repeat: 'none' });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return;
    await db.tasks.put({ ...f, title: f.title.trim(), id: task?.id ?? uid(), createdAt: task?.createdAt ?? Date.now() });
    onClose();
  };
  const remove = async () => { if (confirm('Удалить задачу? Полученный XP сохранится.')) { await deleteTask(task!.id); onClose(); } };
  return (
    <Sheet title={task ? 'Задача' : 'Новая задача'} onClose={onClose}>
      <form onSubmit={save}>
        <input placeholder="Что сделать?" value={f.title} onChange={e => set({ ...f, title: e.target.value })} required />
        <textarea placeholder="Заметки" rows={2} value={f.notes} onChange={e => set({ ...f, notes: e.target.value })} />
        <label>Сложность</label>
        <Segmented<Difficulty> value={f.difficulty} onChange={difficulty => set({ ...f, difficulty })}
          options={(Object.keys(DIFFICULTY) as Difficulty[]).map(k => [k, DIFFICULTY[k].label])} />
        <label>Характеристика</label>
        <select value={f.attribute} onChange={e => set({ ...f, attribute: e.target.value as Attribute })}>
          {(Object.keys(ATTRIBUTE) as Attribute[]).map(k => <option key={k} value={k}>{ATTRIBUTE[k].icon} {ATTRIBUTE[k].label}</option>)}
        </select>
        <label>Повтор</label>
        <Segmented<Repeat> value={f.repeat} options={REPEAT} onChange={repeat => set({ ...f, repeat })} />
        {f.repeat === 'none' && <><label>Срок (необязательно)</label>
          <input type="date" value={f.dueDay ?? ''} onChange={e => set({ ...f, dueDay: e.target.value || undefined })} /></>}
        <button className="primary">Сохранить</button>
        {task && <button type="button" className="ghost danger" onClick={remove}>Удалить</button>}
      </form>
    </Sheet>
  );
}

export function Tasks() {
  const { open, done } = useTasks();
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  return (
    <Screen title="Задачи" action={<button className="add" aria-label="Новая задача" onClick={() => setEdit('new')}>＋</button>}>
      {!open.length && !done.length && <Empty icon="⚔️" text="Создайте первую задачу и получите за неё XP." />}
      {open.map(i => <TaskRow key={i.task.id} {...i} onEdit={() => setEdit(i.task)} />)}
      {done.length > 0 && <h3>Выполнено</h3>}
      {done.map(i => <TaskRow key={i.task.id} {...i} onEdit={() => setEdit(i.task)} />)}
      {edit && <TaskForm task={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </Screen>
  );
}
