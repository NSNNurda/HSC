import { ATTRIBUTE, type Attribute } from '../core/models';
import { useHero, useTasks, useVocabulary } from '../viewmodels';
import { Bar, Empty, Screen } from '../ui/components';
import { TaskRow } from './Tasks';

export function Hero() {
  const h = useHero(), { today } = useTasks(), { due } = useVocabulary();
  return (
    <Screen title="LEVEL UP" action={<a className="back" href="#/settings" aria-label="Настройки">⚙︎</a>}>
      <section className="card hero">
        <div className="avatar">{h.character.avatar}</div>
        <div className="grow">
          <div className="row between"><h2>{h.character.name}</h2><span className="badge">Уровень {h.level}</span></div>
          <Bar value={h.current} max={h.needed} />
          <small>{h.current} / {h.needed} XP до уровня {h.level + 1}</small>
        </div>
      </section>
      <div className="stats">
        <div className="card"><b>🔥 {h.streak}</b><small>дней подряд</small></div>
        <div className="card"><b>+{h.today}</b><small>XP сегодня</small></div>
        <div className="card"><b>{h.total}</b><small>всего XP</small></div>
      </div>
      <section className="card">
        {(Object.keys(ATTRIBUTE) as Attribute[]).map(a => (
          <div className="attr" key={a}>
            <span>{ATTRIBUTE[a].icon} {ATTRIBUTE[a].label}</span>
            <Bar value={h.attributes[a] % 100} max={100} />
            <small>{Math.floor(Math.max(0, h.attributes[a]) / 100) + 1}</small>
          </div>
        ))}
      </section>
      {due.length > 0 && <a className="card link" href="#/words">🗂 Карточек на повторение: <b>{due.length}</b></a>}
      <h3>Дела на сегодня</h3>
      {today.length ? today.map(i => <TaskRow key={i.task.id} {...i} />) : <Empty icon="✨" text="На сегодня всё чисто. Добавьте задачу во вкладке «Задачи»." />}
    </Screen>
  );
}
