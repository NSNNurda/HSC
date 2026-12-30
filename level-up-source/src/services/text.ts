/** Разбор текста без ИИ и без сети: саммари из ключевых предложений и вопросы с пропуском. */
const STOP = new Set(('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это который которые которая свой своей своих очень просто ' +
  'the a an and or but if of to in on at for with from by as is are was were be been being it its this that these those he she they we you i his her their our your my me him them us not no so do does did have has had will would can could should may might must there here what which who whom when where why how all any each more most other some such only own same than too very just about into over after before between out up down then once again also because while during').split(/\s+/));

export const normalize = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function sentences(text: string): string[] {
  const flat = text.replace(/\s*\n\s*/g, ' ');
  const Seg = (Intl as any).Segmenter;
  const parts: string[] = Seg
    ? Array.from(new Seg(undefined, { granularity: 'sentence' }).segment(flat) as Iterable<{ segment: string }>, x => x.segment)
    : flat.split(/(?<=[.!?…])\s+/);
  return parts.map(s => s.trim()).filter(s => s.length > 20);
}

const words = (s: string) => (s.match(/\p{L}[\p{L}’'-]*/gu) ?? []);
const key = (w: string) => w.toLowerCase().replace(/ё/g, 'е');
const meaningful = (w: string) => w.length > 3 && !STOP.has(key(w));

function frequencies(list: string[]) {
  const f = new Map<string, number>();
  for (const s of list) for (const w of words(s)) if (meaningful(w)) f.set(key(w), (f.get(key(w)) ?? 0) + 1);
  return f;
}

function ranked(list: string[]) {
  const f = frequencies(list);
  return list.map((s, i) => {
    const w = words(s).filter(meaningful);
    return { s, i, score: w.reduce((a, x) => a + (f.get(key(x)) ?? 0), 0) / Math.max(8, w.length) };
  }).sort((a, b) => b.score - a.score);
}

export function summarize(text: string, count = 6): string {
  const list = sentences(text).filter(s => s.length < 400);
  return ranked(list).slice(0, count).sort((a, b) => a.i - b.i).map(x => x.s).join(' ');
}

export function clozeQuestions(text: string, count = 5) {
  const list = sentences(text).filter(s => s.length >= 40 && s.length <= 240);
  const f = frequencies(list), used = new Set<string>(), out: { prompt: string; answer: string }[] = [];
  for (const { s } of ranked(list)) {
    const answer = words(s).filter(w => meaningful(w) && w.length > 4 && !used.has(key(w)))
      .sort((a, b) => (f.get(key(b)) ?? 0) - (f.get(key(a)) ?? 0) || b.length - a.length)[0];
    if (!answer) continue;
    used.add(key(answer));
    out.push({ prompt: s.replace(new RegExp(`(?<![\\p{L}])${answer}(?![\\p{L}])`, 'gu'), '_____'), answer });
    if (out.length === count) break;
  }
  return out;
}

/** Ответ внешнего ИИ в формате «В: …» / «О: …» (или Q:/A:). */
export function parseQA(text: string) {
  const out: { prompt: string; answer: string }[] = [];
  let q = '', a = '', mode: 'q' | 'a' | null = null;
  const flush = () => { if (q.trim() && a.trim()) out.push({ prompt: q.trim(), answer: a.trim() }); q = a = ''; };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\*\*/g, '').trim();
    const mq = line.match(/^(?:\d+[.)]\s*)?(?:В|Q|Вопрос|Question)\s*[:.]\s*(.*)$/i);
    const ma = line.match(/^(?:О|A|А|Ответ|Answer)\s*[:.]\s*(.*)$/i);
    if (mq) { flush(); q = mq[1]; mode = 'q'; }
    else if (ma) { a = ma[1]; mode = 'a'; }
    else if (line && mode === 'q') q += ' ' + line;
    else if (line && mode === 'a') a += ' ' + line;
  }
  flush();
  return out;
}

export const aiPrompt = (title: string, chapter: string, text: string) =>
  `Ниже глава «${chapter}» из книги «${title}».\n1) Сделай краткое саммари.\n2) Затем напиши слово ВОПРОСЫ на отдельной строке и 5 вопросов строго в формате:\nВ: вопрос\nО: ответ\n\n${text}`;

export function splitAIAnswer(answer: string) {
  const m = answer.match(/^[#*\s]*ВОПРОСЫ[*:\s]*$/im);
  const head = m ? answer.slice(0, m.index) : /^\s*(?:\d+[.)]\s*)?(?:\*\*)?(В|Q)\s*:/m.test(answer) ? '' : answer;
  return { summary: head.replace(/^[#*\s]*(краткое )?саммари[*:\s]*\n/i, '').trim(), questions: parseQA(m ? answer.slice(m.index! + m[0].length) : answer) };
}
