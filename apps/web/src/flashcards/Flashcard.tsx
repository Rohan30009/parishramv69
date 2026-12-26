import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Dialog } from '@ui';
import { cleanText, parseStem, type Entry } from '../../../../packages/domain/questions/format';
import { categoryLabel, type Card } from './cards';
import { useAssamese } from './translate';
import { Fit } from './Fit';
import { Bookmark } from './Bookmark';

const LETTERS = ['A', 'B', 'C', 'D'];
/** Cards mark bold as **text** and emphasis as *text*. */
export const Marked = ({ text }: { text: string }) => <>{text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).map((p, i) =>
  p.startsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith('*') && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : p)}</>;

interface Block { text: string; label?: string; kind: 'text' | 'item' | 'option' | 'answer' | 'soft' | 'note' }
/** A face is a list of labelled pieces, so English and Assamese share one layout. */
function faces(card: Card): { front: Block[]; back: Block[]; figure: string | null } {
  const q = card.question, explanation = cleanText(card.explanation ?? '');
  const back: Block[] = [{ text: card.back, kind: 'answer' }];
  if (explanation) back.push({ text: explanation, kind: 'soft' });
  if (!q) return { front: card.front.split('\n').filter(Boolean).map(text => ({ text, kind: 'text' })), back, figure: null };
  const p = parseStem(q.stem), front: Block[] = [];
  const add = (text: string | undefined, kind: Block['kind'] = 'text', label?: string) => { if (text?.trim()) front.push({ text, kind, label }); };
  const rows = (items: Entry[] | undefined) => items?.forEach(x => add(x.text, 'item', x.label));
  if (p.type === 'matching') { add(p.intro); p.columns!.forEach((c, i) => { add(p.headers![i], 'note'); rows(c); }); add(p.tail); }
  else if (p.items) { add(p.intro); rows(p.items); add(p.tail); }
  else add(p.text || q.stem);
  LETTERS.forEach(k => add(cleanText(q.options?.[k]), 'option', k + '.'));
  const path = q.figure || q.paperSourceImage;
  return { front, back, figure: typeof path === 'string' && /^assets\/papers\/[\w/-]+\.(png|jpg)$/.test(path) ? '../' + path : null };
}

function Body({ blocks, text, figure }: { blocks: Block[]; text: string[] | null; figure: string | null }) {
  const plain = blocks.length === 1 && blocks[0].kind === 'text';
  return (
    <div className={plain || blocks.every(b => b.kind === 'answer' || b.kind === 'soft') ? 'mx-auto max-w-[34em] text-center' : 'mx-auto max-w-[40em] text-left'}>
      {blocks.map((b, i) => {
        const value = <Marked text={text?.[i] ?? b.text} />;
        if (b.kind === 'answer') return <p key={i} className="font-semibold">{value}</p>;
        if (b.kind === 'soft') return <p key={i} className="mt-[0.7em] whitespace-pre-line text-[0.72em] text-fc-char">{value}</p>;
        if (b.kind === 'note') return <p key={i} className="mt-[0.4em] text-[0.8em] font-semibold">{value}</p>;
        if (b.label) return <p key={i} className={`mt-[0.25em] flex gap-[0.5em] ${b.kind === 'option' ? 'text-[0.9em]' : 'text-[0.95em]'}`}><span className="shrink-0 font-semibold">{b.label}</span><span className="min-w-0 whitespace-pre-line">{value}</span></p>;
        return <p key={i} className="whitespace-pre-line first:mt-0 mt-[0.4em] font-medium">{value}</p>;
      })}
      {figure && <img src={figure} alt="Figure for this question" className="mx-auto mt-2 max-h-[9em] max-w-full" />}
    </div>
  );
}

interface Props { card: Card; flipped: boolean; lang: 'en' | 'as'; bookmarked: boolean; onLang(l: 'en' | 'as'): void; onBookmark(): void }
export function Flashcard({ card, flipped, lang, bookmarked, onLang, onBookmark }: Props) {
  const all = useMemo(() => faces(card), [card]);
  const blocks = flipped ? all.back : all.front;
  const as = useAssamese(lang === 'as', useMemo(() => blocks.map(b => b.text), [blocks]));
  const [full, setFull] = useState(false);
  useEffect(() => setFull(false), [card.card_id, flipped]);
  const source = [card.module_title, card.source_reference !== card.module_title ? card.source_reference : ''].filter(Boolean).join(' · ');
  const link = /^https:\/\//i.test(card.source_url ?? '') ? <a className="ml-1 underline" href={card.source_url} target="_blank" rel="noopener noreferrer">Read source</a> : null;
  const pill = (l: 'en' | 'as', children: ReactNode) => (
    <button type="button" aria-pressed={lang === l} onClick={() => onLang(l)} className={`min-h-9 px-1.5 text-[13px] font-semibold sm:px-3 sm:text-sm ${lang === l ? 'bg-fc-sage/60 text-fc-forest' : 'text-fc-char hover:bg-fc-mist'}`}>{children}</button>
  );
  const body = <div lang={as.text ? 'as' : 'en'}><Body blocks={blocks} text={as.text} figure={flipped ? null : all.figure} /></div>;
  return (
    <article key={flipped ? 'back' : 'front'} aria-label={flipped ? 'Answer side' : 'Question side'} data-card={card.card_id} data-face={flipped ? 'back' : 'front'}
      className="fc-face relative flex h-full min-h-0 w-full flex-col rounded-2xl border border-fc-sage/60 bg-fc-ivory px-2.5 pb-3 pt-3 shadow-[0_4px_18px_rgb(23_62_53/0.08)] sm:px-7">
      <header className="flex shrink-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate rounded-md bg-fc-mist px-1.5 py-1 text-[12px] sm:px-2.5 sm:text-[13px] font-semibold text-fc-forest">{categoryLabel(card.card_category)}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span role="group" aria-label="Card language" className="flex overflow-hidden rounded-lg border border-fc-sage/70 bg-white">{pill('en', 'English')}{pill('as', <span lang="as">অসমীয়া</span>)}</span>
          <Bookmark on={bookmarked} label="this card" onToggle={onBookmark} />
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col py-2 font-card text-fc-forest" aria-live="polite">
        <Fit min={16} max={flipped || !card.question ? 30 : 22} watch={`${card.card_id}|${flipped}|${as.text?.join()}`} onReadFull={() => setFull(true)}>{body}</Fit>
      </div>
      {/* Always the same height, so changing language or side moves nothing. */}
      <footer className="h-9 shrink-0 overflow-hidden text-center text-xs leading-[18px] text-fc-char">
        {lang === 'as' && (as.status ? <p role="status" className="truncate">{as.status}{as.failed && <button type="button" className="ml-2 font-semibold underline" onClick={as.retry}>Try again</button>}</p>
          : <p className="truncate">AI translation; English is authoritative.{as.fallback ? ' Some parts are kept in English.' : ''}</p>)}
        {flipped && <p className="truncate italic">{source}{link}</p>}
      </footer>
      <Dialog open={full} title={flipped ? 'Full answer' : 'Full question'} onClose={() => setFull(false)} actions={<Button onClick={() => setFull(false)}>Close</Button>}>
        {full && <div className="max-h-[60vh] overflow-y-auto font-card text-[17px] leading-7 text-fc-forest" tabIndex={0}>{body}{flipped && <p className="mt-3 text-sm italic">{source}{link}</p>}</div>}
      </Dialog>
    </article>
  );
}
