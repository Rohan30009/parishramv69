import { useEffect, useMemo, useState } from 'react';
import { Button, buttonClass, Loading, Problem } from '@ui';
import { RATINGS, type RatingId } from '../../../../packages/domain/recall/config';
import { related, resolveCards, subjectName, topicTitle, type Card } from './cards';
import { bookmark, bookmarks, rate, ratingFor, useStored } from './data';
import { attemptOf, currentCard, goBack, move, openRelated, requeue, saveSession, savedSession, type Session } from './session';
import { Flashcard } from './Flashcard';
import { RelatedCarousel } from './Related';

const Side = ({ left, label, disabled, onClick }: { left?: boolean; label: string; disabled: boolean; onClick(): void }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
    className="flex h-12 w-9 shrink-0 items-center justify-center self-center rounded-xl border border-fc-sage/70 bg-fc-mist text-fc-forest shadow-sm disabled:opacity-35 sm:h-14 sm:w-12">
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
  </button>
);

export function Workspace() {
  const [session, setSession] = useState(savedSession);
  const [cards, setCards] = useState<Map<string, Card>>();
  const [failed, setFailed] = useState(0), [attempt, setAttempt] = useState(0), [notSaved, setNotSaved] = useState(false);
  useStored();
  useEffect(() => {
    if (!session) return;
    let live = true;
    setFailed(0);
    resolveCards(session.cards).then(found => {
      if (!live) return;
      // Cards that no longer exist are dropped from the run; the student's saved records are untouched.
      const left = session.cards.filter(id => found.has(id));
      if (left.length !== session.cards.length) apply({ ...session, cards: left, index: Math.max(0, Math.min(session.index, left.length - 1)) });
      setCards(found);
    }, () => live && setFailed(1));
    return () => { live = false; };
  }, [session?.id, attempt]);

  function apply(next: Session) {
    try { saveSession(next); setNotSaved(false); } catch { setNotSaved(true); }
    setSession(next);
  }
  const id = session ? currentCard(session) : '';
  const card = cards?.get(id);
  const list = useMemo(() => (card ? related(card) : []), [card]);
  // Cards reached through the related list are kept with the run.
  useEffect(() => { if (card) list.forEach(r => cards!.set(r.card.card_id, r.card)); }, [list]);
  useEffect(() => {
    if (cards && id && !cards.has(id)) resolveCards([id]).then(found => { const c = found.get(id); if (c) setCards(new Map([...cards, [id, c]])); });
  }, [id, cards]);

  const rating = session && card ? ratingFor(attemptOf(session).attemptId, card.card_id) : null;
  const [seen, setSeen] = useState<string>('');
  const here = session && card ? attemptOf(session).attemptId + card.card_id : '';
  const revealed = !!session && (session.flipped || seen === here || !!rating);

  /** Leaving a seen answer unrated is recorded as unrated, never as a failure. */
  function leave(next: Session) {
    if (next === session) return;
    if (card && revealed && !rating) try { rate(card, attemptOf(session!), null); } catch { setNotSaved(true); }
    apply(next);
  }
  function flip() { if (!session) return; setSeen(here); apply({ ...session, flipped: !session.flipped }); }
  function assess(value: RatingId) {
    if (!session || !card || !revealed) return;
    try { rate(card, attemptOf(session), value); apply(requeue(session, card.card_id, value)); } catch { setNotSaved(true); }
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!session || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
      const onControl = (e.target as HTMLElement).closest?.('button,a,input,select,textarea');
      if (e.key === 'ArrowLeft') leave(move(session, -1));
      else if (e.key === 'ArrowRight') leave(move(session, 1));
      else if ((e.key === ' ' || e.key === 'Enter') && !onControl) { e.preventDefault(); flip(); }
      else if (['1', '2', '3'].includes(e.key)) assess(RATINGS[+e.key - 1].id);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  if (!session) return <div className="p-6"><h1 tabIndex={-1} className="text-xl font-bold">No study session is open</h1><a className={`${buttonClass()} mt-4`} href="#/flashcards">Choose cards</a></div>;
  if (failed) return <div className="p-6"><Problem title="The cards did not load" onRetry={() => setAttempt(attempt + 1)}>Check your connection. Your saved progress is safe.</Problem></div>;
  if (!cards) return <div className="p-6"><Loading label="Loading cards" /></div>;
  if (!card) return <div className="p-6"><h1 tabIndex={-1} className="text-xl font-bold">These cards are no longer available</h1><a className={`${buttonClass()} mt-4`} href="#/flashcards">Choose other cards</a></div>;

  const away = session.explore.length > 0, total = session.cards.length, last = session.index >= total - 1;
  const topic = topicTitle(card) || card.module_title;
  return (
    <div className="mx-auto flex h-full min-h-[600px] w-full max-w-[1080px] flex-col gap-2 px-2 py-2 sm:px-4">
      <header className="flex shrink-0 items-center gap-3 border-b border-fc-sage/40 pb-1.5">
        <a href="#/flashcards" aria-label="Exit to flashcards" onClick={() => leave({ ...session, explore: [], flipped: false })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fc-forest hover:bg-fc-mist">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </a>
        <h1 tabIndex={-1} className="min-w-0 max-w-[50%] truncate text-[15px] font-bold text-fc-forest" title={`${subjectName(card.subject_code)} / ${topic}`}>{subjectName(card.subject_code)} / {topic}</h1>
        <div role="progressbar" aria-label="Session progress" aria-valuemin={1} aria-valuemax={total} aria-valuenow={session.index + 1} className="h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-fc-mist">
          <div className="h-full bg-fc-forest" style={{ width: `${((session.index + 1) / total) * 100}%` }} />
        </div>
        <p className="shrink-0 text-[14px] font-semibold tabular-nums text-fc-forest" data-testid="position">Card {session.index + 1} of {total}</p>
      </header>

      <div className="flex min-h-[230px] flex-1 items-stretch gap-1.5 sm:gap-4">
        <Side left label="Previous card" disabled={session.index === 0 && !away} onClick={() => leave(move(session, -1))} />
        <div className="flex min-w-0 flex-1 flex-col">
          {away && (
            <div className="mb-1 flex shrink-0 items-center justify-between gap-2 rounded-lg bg-fc-mist px-3 py-1 text-[13px] text-fc-forest">
              <span>Exploring a related card. Your place is kept.</span>
              <button type="button" className="min-h-8 shrink-0 font-semibold underline" onClick={() => leave({ ...session, explore: [], flipped: false })}>Back to card {session.index + 1}</button>
              {session.explore.length > 1 && <button type="button" className="min-h-8 shrink-0 underline" onClick={() => leave(goBack(session))}>One step back</button>}
            </div>
          )}
          <div className="min-h-0 flex-1">
            <Flashcard card={card} flipped={session.flipped} lang={session.lang} bookmarked={!!bookmarks()[card.card_id]} onLang={lang => apply({ ...session, lang })} onBookmark={() => bookmark(card)} />
          </div>
        </div>
        <Side label="Next card" disabled={last && !away} onClick={() => leave(move(session, 1))} />
      </div>

      <div className="flex shrink-0 justify-center"><Button className="min-w-[180px] !bg-fc-forest" aria-pressed={session.flipped} onClick={flip}>{session.flipped ? 'Flip back' : 'Flip card'}</Button></div>

      <fieldset className="shrink-0 rounded-xl bg-fc-mist px-3 py-2">
        <div className="flex flex-col items-center justify-center gap-1.5 md:flex-row md:gap-5">
          <legend className="contents"><span className="text-[14px] font-bold text-fc-forest" id="recall-q">How well did you recall this?</span></legend>
          <div role="group" aria-labelledby="recall-q" className="grid w-full grid-cols-3 gap-2 md:w-auto">
            {RATINGS.map(r => (
              <button key={r.id} type="button" disabled={!revealed} aria-pressed={rating === r.id} onClick={() => assess(r.id)}
                className={`min-h-10 rounded-lg border px-2 text-[13px] font-semibold text-fc-forest disabled:cursor-not-allowed disabled:opacity-50 md:min-w-[150px] ${rating === r.id ? 'border-fc-forest bg-fc-sage' : 'border-fc-sage bg-fc-ivory hover:bg-white'}`}>{r.label}</button>
            ))}
          </div>
        </div>
        {!revealed && <p className="sr-only">Flip the card to rate your recall.</p>}
      </fieldset>
      {notSaved && <p role="alert" className="shrink-0 text-center text-sm font-semibold text-wrong">This could not be saved. Check browser storage and export your progress.</p>}

      <RelatedCarousel cards={list} saved={bookmarks()} subjectKey={card.card_id} onOpen={next => leave(openRelated(session, next))} />
    </div>
  );
}
