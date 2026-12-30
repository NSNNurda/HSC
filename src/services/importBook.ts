import JSZip from 'jszip';
import { db } from '../core/db';
import { uid, type Book } from '../core/models';

export interface Parsed { title: string; author: string; format: Book['format']; chapters: { title: string; text: string }[] }
const CHUNK = 9000;

export function decodeText(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return new TextDecoder('windows-1251').decode(buf); } // старые русские TXT
}

function chunk(title: string, text: string) {
  const parts: string[] = [];
  let cur = '';
  for (const p of text.split('\n')) {
    if (cur.length + p.length > CHUNK && cur) { parts.push(cur); cur = ''; }
    cur += (cur ? '\n' : '') + p;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((t, i) => ({ title: parts.length > 1 ? `${title} (${i + 1})` : title, text: t }));
}

export function parseTxt(text: string) {
  const sections: { title: string; lines: string[] }[] = [{ title: 'Начало', lines: [] }];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (/^(глава|часть|chapter|part)\s+[\dIVXLC]+/i.test(line) && line.length < 80) sections.push({ title: line, lines: [] });
    else if (line) sections[sections.length - 1].lines.push(line);
  }
  return sections.filter(s => s.lines.length).flatMap(s => chunk(s.title, s.lines.join('\n')));
}

const xml = (s: string, type: DOMParserSupportedType = 'application/xml') => new DOMParser().parseFromString(s, type);

async function parseEpub(buf: ArrayBuffer): Promise<Omit<Parsed, 'format'>> {
  const zip = await JSZip.loadAsync(buf);
  const read = async (path: string) => {
    const f = zip.file(path);
    if (!f) throw new Error('Повреждённый EPUB: нет файла ' + path);
    return f.async('string');
  };
  const opfPath = xml(await read('META-INF/container.xml')).getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
  if (!opfPath) throw new Error('Повреждённый EPUB');
  const opf = xml(await read(opfPath));
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const meta = (n: string) => opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', n)[0]?.textContent?.trim() ?? '';
  const items = new Map(Array.from(opf.getElementsByTagName('item'), i => [i.getAttribute('id'), i.getAttribute('href')]));
  const chapters: Parsed['chapters'] = [];
  for (const ref of Array.from(opf.getElementsByTagName('itemref'))) {
    const href = items.get(ref.getAttribute('idref'));
    if (!href) continue;
    const path = new URL(href, 'http://x/' + base).pathname.slice(1);
    const doc = xml(await read(decodeURIComponent(path)), 'text/html');
    doc.querySelectorAll('script,style,nav').forEach(e => e.remove());
    doc.querySelectorAll('br,p,div,li,h1,h2,h3,h4,tr,blockquote').forEach(e => e.append('\n'));
    const text = (doc.body?.textContent ?? '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    if (text.length < 200) continue; // обложки, титульные листы
    const title = doc.querySelector('h1,h2,h3')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) || `Глава ${chapters.length + 1}`;
    const body = text.startsWith(title + '\n') ? text.slice(title.length + 1) : text; // заголовок не повторяем
    chapters.push(...chunk(title, body));
  }
  return { title: meta('title'), author: meta('creator'), chapters };
}

async function parsePdf(buf: ArrayBuffer): Promise<Omit<Parsed, 'format'>> {
  // legacy-сборка поддерживает более старые версии Safari; грузится только при импорте PDF
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(buf) });
  const doc = await task.promise;
  const chapters: Parsed['chapters'] = [];
  for (let start = 1; start <= doc.numPages; start += 10) {
    const end = Math.min(start + 9, doc.numPages);
    let text = '';
    for (let n = start; n <= end; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      for (const item of content.items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
      text += '\n';
    }
    text = text.replace(/-\n(?=\p{Ll})/gu, '').replace(/([^.!?…:\n])\n(?=\p{Ll})/gu, '$1 ').replace(/\n{2,}/g, '\n').trim();
    if (text) chapters.push({ title: `Страницы ${start}–${end}`, text });
  }
  const info: any = (await doc.getMetadata().catch(() => null))?.info;
  await task.destroy();
  return { title: info?.Title ?? '', author: info?.Author ?? '', chapters };
}

export async function parseBook(file: File): Promise<Parsed> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  const buf = await file.arrayBuffer();
  const fallback = file.name.replace(/\.[^.]+$/, '');
  let parsed: Parsed;
  if (ext === 'txt') parsed = { title: fallback, author: '', format: 'txt', chapters: parseTxt(decodeText(buf)) };
  else if (ext === 'epub') parsed = { ...(await parseEpub(buf)), format: 'epub' };
  else if (ext === 'pdf') parsed = { ...(await parsePdf(buf)), format: 'pdf' };
  else throw new Error('Поддерживаются только TXT, EPUB и PDF');
  if (!parsed.chapters.length) throw new Error('В файле не найден текст (сканы без текстового слоя не поддерживаются)');
  return { ...parsed, title: parsed.title || fallback };
}

export async function importBook(file: File) {
  const p = await parseBook(file);
  const id = uid();
  await db.transaction('rw', db.books, db.chapters, async () => {
    await db.books.add({ id, title: p.title, author: p.author, format: p.format, lastChapter: 0, createdAt: Date.now() });
    await db.chapters.bulkAdd(p.chapters.map((c, index) => ({ id: uid(), bookId: id, index, ...c, read: 0 as const })));
  });
  return id;
}

export async function deleteBook(id: string) {
  await db.transaction('rw', [db.books, db.chapters, db.quotes, db.summaries, db.questions, db.attempts], async () => {
    await db.books.delete(id);
    for (const t of [db.chapters, db.quotes, db.summaries, db.questions, db.attempts]) await t.where('bookId').equals(id).delete();
  });
}
