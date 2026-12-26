/** Add flashcards from a question or a recall module. Looking and flipping here records no recall evidence. */
import { useEffect, useState } from 'react';
import { Button, Loading, Problem } from '@ui';
import { loadBank, need } from '../solver/bank';
import { load, loadTitles, old, questionCard, related, type Card } from './cards';
import { bookmark, bookmarks, changed, deck, useStored } from './data';
import { Flashcard } from './Flashcard';
import { RelatedCarousel } from './Related';

export type Target = { question: string; outcome?: string } | { module: string };
interface Group { title: string; cards: Card[] }
interface Found { heading: string; groups: Group[]; warnings: string[] }

async function find(target: Target): Promise<Found> {
  const engine = old.FlashcardEngine, warnings: string[] = [];
  if ('module' in target) {
    const code = engine.subjectForModule(target.module);
    if (!code) throw new Error('Unknown module');
    await Promise.all([load(code), loadTitles(code)]);
    const cards = engine.getState(code)!.cardsByModule[target.module] ?? [];
    const core = cards.filter(c => ['core_concept', 'constitutional_provision'].includes(c.card_category));
    return { heading: cards[0]?.module_title ?? target.module, warnings, groups: [{ title: 'Underlying concepts', cards: core }, { title: 'Related and adjacent concepts', cards: cards.filter(c => !core.includes(c)) }] };
  }
  const bank = await loadBank(), [q] = await need(bank, [target.question]);
  if (!q || !engine.canOpenQuestion(q)) throw new Error('No cards for this question');
  const code = engine.subjectForQuestion(q)!;
  await Promise.all([load(code), loadTitles(code)]);
  const r = engine.recommendForQuestion(q, { outcome: target.outcome }), original = r.originalQuestion ? await questionCard(q) : null;
  if (r.ineligibleReason) warnings.push(`There is no card for the question itself (${r.ineligibleReason}). The concept cards can still be added.`);
  if (['HIS', 'ECO', 'GEO'].includes(code) && r.mappingLevel === 'module_fallback') warnings.push('These are general cards from the recall module. The match to this question is weak and awaits academic review.');
  return { heading: r.moduleId, warnings, groups: [
    { title: 'Original question', cards: original ? [original] : [] }, { title: 'Underlying concepts', cards: r.coreConcepts },
    { title: 'Related and adjacent concepts', cards: [...r.relatedConcepts, ...r.commonlyConfused, ...r.exceptions] },
  ] };
}

export function AddCards({ target, onClose }: { target: Target; onClose(): void }) {
  const [found, setFound] = useState<Found>();
  const [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState(0), [at, setAt] = useState(0), [flipped, setFlipped] = useState(false), [lang, setLang] = useState<'en' | 'as'>('en');
  const [other, setOther] = useState<Card>(), [message, setMessage] = useState('');
  useStored();
  useEffect(() => {
    let live = true;
    setFailed(false);
    find(target).then(f => { if (!live) return; setFound(f); setGroup(Math.max(0, f.groups.findIndex(g => g.cards.length))); }, () => live && setFailed(true));
    return () => { live = false; };
  }, [JSON.stringify(target), attempt]);

  // Over an old page the parent already shows a close button.
  const close = window.parent !== window ? null : <Button look="secondary" onClick={onClose}>Close</Button>;
  if (failed) return <div className="p-6"><Problem title="Could not load flashcards" onRetry={() => setAttempt(attempt + 1)}>Check your connection and try again.</Problem><div className="mt-4">{close}</div></div>;
  if (!found) return <div className="p-6"><Loading label="Loading flashcards" /><div className="mt-4">{close}</div></div>;

  const list = found.groups[group].cards, card = other ?? list[at], saved = deck(), marked = bookmarks();
  const candidates = [...new Map(found.groups.flatMap(g => g.cards).map(c => [c.card_id, c])).values()];
  const neighbours = card ? related(card) : [];
  const known = new Map([...candidates, ...neighbours.map(r => r.card)].map(c => [c.card_id, c]));
  const chosen = [...known.values()].filter(c => marked[c.card_id] && !saved[c.card_id]);
  const fresh = candidates.filter(c => !saved[c.card_id]);
  const add = (cards: Card[]) => {
    let added = 0, failures = 0;
    for (const { question: _q, ...c } of cards) { const r = old.FlashcardScheduler.addCard(c); if (r.added) added++; else if (r.reason === 'storage_failed') failures++; }
    setMessage(failures ? `${failures} cards could not be saved. Check browser storage and try again.` : `${added} ${added === 1 ? 'card' : 'cards'} added to your review deck.`);
    changed();
  };
  const show = (g: number, i = 0) => { setGroup(g); setAt(i); setOther(undefined); setFlipped(false); };
  return (
    <div className="mx-auto flex h-full min-h-[600px] w-full max-w-[980px] flex-col gap-2 px-3 py-2">
      <header className={`flex shrink-0 items-center justify-between gap-3 ${close ? '' : 'pr-12'}`}>
        <h1 tabIndex={-1} className="min-w-0 truncate text-[16px] font-bold text-fc-forest">Add flashcards: {found.heading}</h1>{close}
      </header>
      {found.warnings.map(w => <p key={w} className="shrink-0 rounded-lg bg-flag-soft px-3 py-1 text-[13px] text-flag">{w}</p>)}
      <div role="group" aria-label="Card category" className="flex shrink-0 flex-wrap gap-2">
        {found.groups.map((g, i) => <button key={g.title} type="button" aria-pressed={i === group && !other} disabled={!g.cards.length} onClick={() => show(i)}
          className={`min-h-10 rounded-lg border px-3 text-[13px] font-semibold disabled:opacity-40 ${i === group && !other ? 'border-fc-forest bg-fc-sage text-fc-forest' : 'border-fc-sage/70 bg-white text-fc-char'}`}>{g.title} ({g.cards.length})</button>)}
      </div>
      <div className="min-h-[330px] flex-1">{card ? <Flashcard card={card} flipped={flipped} lang={lang} bookmarked={!!marked[card.card_id]} onLang={setLang} onBookmark={() => bookmark(card)} /> : <p>No cards for this choice.</p>}</div>
      {card && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
          {other ? <Button look="secondary" onClick={() => show(group, at)}>Back to candidates</Button> : <Button look="secondary" disabled={at === 0} onClick={() => show(group, at - 1)}>Previous</Button>}
          <Button className="min-w-[140px] !bg-fc-forest" onClick={() => setFlipped(!flipped)}>{flipped ? 'Flip back' : 'Flip card'}</Button>
          {!other && <Button look="secondary" disabled={at >= list.length - 1} onClick={() => show(group, at + 1)}>Next</Button>}
          <span className="text-[13px] text-fc-char" data-testid="candidate">{other ? 'Related card' : `${at + 1} of ${list.length}`}{saved[card.card_id] ? ' · already in your deck' : ''}</span>
        </div>
      )}
      <RelatedCarousel cards={neighbours} saved={marked} subjectKey={card?.card_id ?? ''} onOpen={cid => { setOther(known.get(cid)); setFlipped(false); }} />
      <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-fc-sage/50 pt-2">
        <p role="status" className="mr-auto text-[13px] text-fc-forest">{message || 'Bookmarks are saved at once. “Add” puts cards in your review deck.'}</p>
        <Button look="secondary" disabled={!fresh.length} onClick={() => add(fresh)}>Add all recommended ({fresh.length})</Button>
        <Button className="!bg-fc-forest" disabled={!chosen.length} onClick={() => add(chosen)}>Add bookmarked cards ({chosen.length})</Button>
      </footer>
    </div>
  );
}
