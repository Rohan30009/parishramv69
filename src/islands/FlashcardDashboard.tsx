/** Additive read-only flashcard browser. Legacy scheduler owns every write. */
import { useEffect, useMemo, useState } from 'react';
import { useParishramState } from '../hooks/useParishramState';
import {
  createFlashcardViewModel, readFlashcardScheduler,
  type FlashcardSubjectBank, type FlashcardBankCard,
} from '../../engine/flashcard-view-model';

declare global {
  interface Window {
    ParishramFlashcardReadOnly?: {
      banks(): readonly FlashcardSubjectBank[] | null;
    };
  }
}
const panel: React.CSSProperties = { padding: 16, border: '1px solid #286d5b', borderRadius: 12, background: '#172725', color: '#fff' };
const muted: React.CSSProperties = { color: '#c8ded6', fontSize: 13 };
const control: React.CSSProperties = { background: '#263b37', color: '#fff', border: '1px solid #528879', borderRadius: 6, padding: 7 };
const statisticLabels = [
  ['total', 'Total Saved'], ['dueToday', 'Due Today'], ['overdue', 'Overdue'],
  ['newCards', 'New'], ['learning', 'Learning'],
  ['frequentlyForgotten', 'Lapsed (2+)'], ['maintenance', 'Maintenance'],
] as const;

export default function FlashcardDashboard() {
  const snapshot = useParishramState();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision(n => n + 1);
    window.addEventListener('parishram-flashcard-banks-ready', refresh);
    return () => window.removeEventListener('parishram-flashcard-banks-ready', refresh);
  }, []);
  const [subject, setSubject] = useState('all');
  const [search, setSearch] = useState('');
  const [showSaved, setShowSaved] = useState(false);
  const banks = useMemo(() => {
    try { return window.ParishramFlashcardReadOnly?.banks() ?? []; }
    catch { return []; }
  }, [revision]);
  const model = useMemo(
    () => createFlashcardViewModel(snapshot, banks, readFlashcardScheduler()),
    [snapshot, banks, revision],
  );
  const cards = useMemo(() => {
    const all = banks.flatMap(bank => bank.cards);
    const term = search.trim().toLowerCase();
    return all.filter(card => (subject === 'all' || card.subject_code === subject)
      && (!term || `${card.front ?? ''} ${card.back ?? ''} ${card.card_id}`.toLowerCase().includes(term)));
  }, [banks, subject, search]);
  const savedCards = useMemo(() => {
    if (!showSaved) return [];
    try { return Object.values(readFlashcardScheduler()?.loadStore().cards ?? {}); }
    catch { return []; }
  }, [revision, showSaved]);
  return <section aria-label="React Flashcard Dashboard comparison" style={panel}>
    <h2 style={{ fontSize: 19, margin: '0 0 8px' }}>React Flashcard Dashboard (comparison only)</h2>
    <p style={muted}>Read-only deck browser and review preview. Use the existing Flashcard Centre for saving, reviewing or scheduling cards.</p>
    <button type="button" style={control} onClick={() => setRevision(n => n + 1)}>Refresh flashcard snapshot</button>
    {!model.savedAvailable ? <p role="status" style={{ color: '#ffcfb3' }}>Legacy scheduler is unavailable. Saved-card statistics and due previews cannot be calculated.</p> : <>
      <h3>Saved-card statistics</h3>
      <dl style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {statisticLabels.map(([key, label]) => <div key={key} style={{ minWidth: 95 }}>
          <dt style={muted}>{label}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{model.stats?.[key] ?? 0}</dd>
        </div>)}
      </dl>
      <h3>Due-queue preview</h3>
      {(model.duePreview?.length ?? 0) === 0 ? <p style={muted}>No due cards in the preview.</p> :
        <ol style={{ paddingLeft: 22 }}>{model.duePreview?.map((card, i) => <li key={card.card_id ?? i} style={{ paddingBottom: 8 }}>
          {card.front || card.card_id || 'Saved card'} <span style={muted}>({card.subject || card.subject_code || 'Other'})</span>
        </li>)}</ol>}
      <label style={muted}><input type="checkbox" checked={showSaved} onChange={e => setShowSaved(e.target.checked)} /> Show saved-card list</label>
      {showSaved && <ul style={{ maxHeight: 220, overflowY: 'auto', paddingLeft: 22 }}>{savedCards.map((card, i) =>
        <li key={card.card_id ?? i}>{card.front || card.card_id || 'Saved card'}</li>)}</ul>}
    </>}
    <h3>Academic flashcard decks</h3>
    {banks.length === 0 ? <p role="status" style={{ color: '#ffcfb3' }}>Academic banks are not supplied by the optional read-only data bridge. No deck counts are inferred.</p> : <>
      <ul style={{ paddingLeft: 22 }}>{model.decks.map(deck => <li key={deck.subjectCode}>
        <strong>{deck.subjectName}</strong> ({deck.subjectCode}): {deck.availableCards} available · {deck.modulesCovered} modules · {deck.savedCards} saved
      </li>)}</ul>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <label style={muted}>Subject{' '}<select style={control} value={subject} onChange={e => setSubject(e.target.value)}>
          <option value="all">All subjects</option>
          {model.decks.map(deck => <option key={deck.subjectCode} value={deck.subjectCode}>{deck.subjectName}</option>)}
        </select></label>
        <label style={muted}>Search{' '}<input type="search" style={control} value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a card" /></label>
      </div>
      <p aria-live="polite" style={muted}>{cards.length} matching academic cards. Showing the first 50.</p>
      <div style={{ maxHeight: 420, overflowY: 'auto' }}>{cards.slice(0, 50).map((card: FlashcardBankCard) =>
        <details key={card.card_id} style={{ borderTop: '1px solid #35584f', padding: '8px 0' }}>
          <summary>{card.front || card.card_id}</summary><p style={muted}>{card.back || 'No answer supplied'}</p>
          <small style={muted}>{card.subject_code || ''} · {card.card_category || ''}</small>
        </details>)}</div>
    </>}
  </section>;
}
