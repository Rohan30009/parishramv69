import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { Related } from '../../../../packages/domain/recall/related';
import type { Card } from './cards';
import { Bookmark } from './Bookmark';
import { bookmark } from './data';

const Arrow = ({ left, label, onClick }: { left?: boolean; label: string; onClick(): void }) => (
  <button type="button" aria-label={label} onClick={onClick} className="hidden h-10 w-9 shrink-0 items-center justify-center rounded-lg border border-fc-sage/70 bg-fc-mist text-fc-forest sm:flex">
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
  </button>
);
/** Scrolling and bookmarking here never change the main card or the student's place. */
export function RelatedCarousel({ cards, saved, subjectKey, onOpen }: { cards: Related<Card>[]; saved: Record<string, unknown>; subjectKey: string; onOpen(id: string): void }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo({ left: 0 }); }, [subjectKey]);
  const page = (by: 1 | -1) => list.current?.scrollBy({ left: by * list.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    const all = [...list.current!.querySelectorAll<HTMLButtonElement>('[data-open]')], at = all.findIndex(b => b.closest('li')!.contains(document.activeElement));
    all[Math.max(0, Math.min(all.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))]?.focus();
  };
  return (
    <section aria-label="Related flashcards" className="shrink-0 rounded-xl border border-fc-sage/60 bg-fc-ivory px-3 py-2">
      <h2 className="text-[15px] font-bold text-fc-forest">Related flashcards <span className="ml-2 hidden text-xs font-normal italic text-fc-char sm:inline">Explore and bookmark</span></h2>
      {!cards.length ? <p className="flex h-[76px] items-center text-sm text-fc-char">No related cards are recorded for this one.</p> : (
        <div className="mt-1 flex items-center gap-2" onKeyDown={keys}>
          <Arrow left label="Scroll related cards left" onClick={() => page(-1)} />
          <ul ref={list} className="flex min-w-0 flex-1 snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {cards.map(({ card, relation }) => (
              <li key={card.card_id} className={`relative flex h-[76px] shrink-0 basis-[78%] snap-start rounded-lg border sm:basis-[calc((100%-1.5rem)/3)] ${saved[card.card_id] ? 'border-fc-sage bg-fc-mist' : 'border-fc-sage/60 bg-white'}`}>
                <button type="button" data-open={card.card_id} onClick={() => onOpen(card.card_id)} className="min-w-0 flex-1 rounded-lg px-3 py-1.5 text-left hover:bg-fc-mist">
                  <span className="line-clamp-2 font-card text-[14px] font-medium leading-5 text-fc-forest">{card.front.split('\n')[0]}</span>
                  <span className="mt-0.5 block text-[11px] text-fc-char">{relation}</span>
                </button>
                <Bookmark small on={!!saved[card.card_id]} label={card.front.slice(0, 80)} onToggle={() => bookmark(card)} />
              </li>
            ))}
          </ul>
          <Arrow label="Scroll related cards right" onClick={() => page(1)} />
        </div>
      )}
    </section>
  );
}
