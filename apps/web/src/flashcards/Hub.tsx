import { useEffect, useState } from 'react';
import { Button, buttonClass, Dialog, Loading, Problem } from '@ui';
import { field, n } from '../labels';
import { load, old, subjects, type Card } from './cards';
import { bookmarks, changed, deck, dueCards, useStored } from './data';
import { newSession, saveSession, savedSession } from './session';
import type { ReviewSource } from '../../../../packages/domain/recall/core';

/** Saves a new run and opens it. */
export function study(title: string, source: ReviewSource, ids: string[], start = 0) {
  saveSession(newSession(title, source, ids, start));
  window.location.hash = '#/flashcards?study=1';
}

export function Hub() {
  useStored();
  const due = dueCards(), saved = deck(), marked = Object.keys(bookmarks()), resume = savedSession(), stats = old.FlashcardScheduler.getStats();
  const [confirm, setConfirm] = useState(false);
  const exportAnki = () => {
    const url = URL.createObjectURL(new Blob([old.FlashcardScheduler.exportAnkiTSV()], { type: 'text/tab-separated-values;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'parishram_flashcards_anki.tsv' });
    document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const row = 'flex flex-wrap items-center justify-between gap-3 py-4';
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Flashcards</h1>
      <p className="mt-1 text-mute">One card at a time. Recall it, flip it, and say how it went.</p>
      <div className="mt-6 divide-y divide-line border-y border-line">
        <div className={row}>
          <div><h2 className="font-semibold">Due today</h2><p className="text-[14px] text-mute" data-testid="due-count">{due.length ? `${n(due.length)} to review, weakest first` : 'Nothing is due.'}</p></div>
          <Button disabled={!due.length} onClick={() => study('Due today', 'due', due.map(d => d.id))}>Review due cards</Button>
        </div>
        {resume && <div className={row}><div><h2 className="font-semibold">Last session</h2><p className="text-[14px] text-mute">{resume.title}: card {resume.index + 1} of {resume.cards.length}</p></div><a className={buttonClass('secondary')} href="#/flashcards?study=1">Continue</a></div>}
        <div className={row}>
          <div><h2 className="font-semibold">Bookmarked</h2><p className="text-[14px] text-mute">{marked.length ? `${n(marked.length)} cards` : 'Bookmark a card to find it here.'}</p></div>
          <Button look="secondary" disabled={!marked.length} onClick={() => study('Bookmarked', 'bookmarks', marked)}>Study bookmarks</Button>
        </div>
      </div>
      <Browse />
      <section className="mt-8" aria-labelledby="deck">
        <h2 id="deck" className="text-lg font-semibold">Your review deck</h2>
        <p className="mt-1 text-[14px] text-mute">{n(stats.total)} cards saved. Cards you add from questions and recall notes are scheduled here.</p>
        {Object.keys(saved).length > 0 && <div className="mt-3 flex flex-wrap gap-3"><Button look="secondary" onClick={exportAnki}>Export Anki TSV</Button><Button look="quiet" onClick={() => setConfirm(true)}>Clear the deck</Button></div>}
        <Dialog open={confirm} title="Clear the review deck?" onClose={() => setConfirm(false)}
          actions={<><Button look="secondary" onClick={() => setConfirm(false)}>Keep it</Button><Button onClick={() => { old.FlashcardScheduler.clearAll(); changed(); setConfirm(false); }}>Clear {n(stats.total)} cards</Button></>}>
          Saved cards and their review dates are removed. Answers to questions, bookmarks and recall history stay.
        </Dialog>
      </section>
    </>
  );
}

function Browse() {
  const [code, setCode] = useState('POL');
  const [cards, setCards] = useState<{ code: string; list?: Card[]; failed?: boolean }>({ code: '' });
  const [module, setModule] = useState('');
  useEffect(() => {
    let live = true;
    setModule(''); setCards({ code });
    load(code).then(s => live && setCards({ code, list: Object.values(s.cardsById) }), () => live && setCards({ code, failed: true }));
    return () => { live = false; };
  }, [code]);
  const modules = [...new Map((cards.list ?? []).map(c => [c.recall_module_id!, c.module_title!]))].sort((a, b) => a[0].localeCompare(b[0]));
  const chosen = (cards.list ?? []).filter(c => c.recall_module_id === (module || modules[0]?.[0]));
  return (
    <section className="mt-8" aria-labelledby="browse">
      <h2 id="browse" className="text-lg font-semibold">Study a topic</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <label className="text-[13px] text-mute">Subject<select className={field} value={code} onChange={e => setCode(e.target.value)}>{subjects().map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
        <label className="text-[13px] text-mute">Microtopic<select className={field} value={module} onChange={e => setModule(e.target.value)} disabled={!modules.length}>{modules.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <Button disabled={!chosen.length} onClick={() => study(chosen[0].module_title!, 'module', chosen.map(c => c.card_id))}>Study {chosen.length || ''} cards</Button>
      </div>
      {cards.failed ? <div className="mt-3"><Problem title="Cards did not load" onRetry={() => setCode(code)}>Check your connection.</Problem></div> : !cards.list && <div className="mt-3"><Loading label="Loading cards" /></div>}
    </section>
  );
}
