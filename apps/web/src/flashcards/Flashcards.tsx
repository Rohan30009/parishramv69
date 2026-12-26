/** Addresses: #/flashcards, ?study=1, ?deck=due, ?card=ID, ?module=ID, ?add=questionID, ?addModule=ID. */
import { useEffect } from 'react';
import { Loading } from '@ui';
import { old, load } from './cards';
import { dueCards } from './data';
import { Hub, study } from './Hub';
import { Workspace } from './Workspace';
import { AddCards, type Target } from './AddCards';

export const query = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '');
export const embedded = () => query().get('embed') === '1';
export function closeAdd() {
  if (embedded()) window.parent.postMessage({ type: 'parishram-flashcards-close' }, window.location.origin);
  else if (window.history.length > 1) window.history.back(); else window.location.hash = '#/flashcards';
}

function Open({ deck, card, module }: { deck: string | null; card: string | null; module: string | null }) {
  useEffect(() => {
    const code = module && old.FlashcardEngine.subjectForModule(module) || card?.split('-')[1];
    if (deck === 'due') { const due = dueCards(); if (due.length) study('Due today', 'due', due.map(d => d.id)); else window.location.replace('#/flashcards'); return; }
    if (!code) { window.location.replace('#/flashcards'); return; }
    load(code).then(s => {
      const mid = module ?? s.cardsById[card!]?.recall_module_id, list = s.cardsByModule[mid!] ?? [];
      if (!list.length) { window.location.replace('#/flashcards'); return; }
      study(list[0].module_title!, 'module', list.map(c => c.card_id), Math.max(0, list.findIndex(c => c.card_id === card)));
    }, () => window.location.replace('#/flashcards'));
  }, [deck, card, module]);
  return <Loading label="Opening cards" />;
}

export function Flashcards() {
  const q = query(), add = q.get('add'), addModule = q.get('addModule');
  if (add || addModule) {
    const target: Target = add ? { question: add, outcome: q.get('outcome') ?? undefined } : { module: addModule! };
    return <AddCards target={target} onClose={closeAdd} />;
  }
  if (q.get('study')) return <Workspace />;
  if (q.get('deck') || q.get('card') || q.get('module')) return <Open deck={q.get('deck')} card={q.get('card')} module={q.get('module')} />;
  return <Hub />;
}
