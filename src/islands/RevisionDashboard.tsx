/** Opt-in, read-only revision comparison island. Legacy revision UI remains authoritative. */
import { useMemo, useState } from 'react';
import { useParishramState } from '../hooks/useParishramState';
import {
  createRevisionViewModel, readRevisionTrackerMeta, selectRevisionOverview,
  selectRevisionBankPage, type RevisionQuestion, type RevisionQuestionBank,
  type RevisionCollectionKey, type RevisionSourceFilter, type RevisionStatusFilter,
} from '../../engine/revision-view-model';

declare global {
  interface Window {
    ParishramRevisionReadOnly?: { questions(): readonly RevisionQuestion[] | null };
  }
}

const panel: React.CSSProperties = { padding: 16, border: '1px solid #286d5b', borderRadius: 12, background: '#172725', color: '#fff' };
const small: React.CSSProperties = { color: '#c8ded6', fontSize: 13 };
const control: React.CSSProperties = { background: '#263b37', color: '#fff', border: '1px solid #528879', borderRadius: 6, padding: 7 };
const collectionLabels: Record<RevisionCollectionKey, string> = { revise: 'Revise', critical: 'Critical', wrong: 'Wrong' };
const collections: readonly RevisionCollectionKey[] = ['revise', 'critical', 'wrong'];

export default function RevisionDashboard() {
  const snapshot = useParishramState();
  const [refresh, setRefresh] = useState(0);
  const [bank, setBank] = useState<RevisionQuestionBank>('apsc_qb');
  const [collection, setCollection] = useState<RevisionCollectionKey>('revise');
  const [subject, setSubject] = useState('all');
  const [source, setSource] = useState<RevisionSourceFilter>('all');
  const [status, setStatus] = useState<RevisionStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const questions = useMemo(() => {
    try { return window.ParishramRevisionReadOnly?.questions() ?? undefined; }
    catch { return undefined; }
  }, [refresh, snapshot]);
  const tracker = useMemo(() => readRevisionTrackerMeta(), [refresh, snapshot]);
  const model = useMemo(() => createRevisionViewModel(snapshot, questions, tracker), [snapshot, questions, tracker]);
  const overview = useMemo(() => selectRevisionOverview(questions ?? [], tracker, bank), [questions, tracker, bank]);
  const results = useMemo(() => selectRevisionBankPage(model, {
    questionBank: bank, collection, subject, source, status, search, page,
  }), [model, bank, collection, subject, source, status, search, page]);

  const update = (change: () => void) => { change(); setPage(1); };
  const subjectNames = Object.keys(results.subjectCounts).sort();
  return (
    <section aria-label="React Revision Bank comparison" style={panel}>
      <h2 style={{ fontSize: 19, fontWeight: 700, margin: '0 0 8px' }}>React Revision Bank (comparison only)</h2>
      <p style={small}>Read-only island. Legacy revision, question actions and scheduling remain unchanged. Refresh to reread tracker metadata after legacy writes.</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <label style={small}>Question bank{' '}
          <select style={control} value={bank} onChange={e => update(() => setBank(e.target.value as RevisionQuestionBank))}>
            <option value="apsc_qb">APSC QB</option><option value="upsc_qb">UPSC QB</option><option value="entire_qb">Entire QB</option>
          </select>
        </label>
        <button type="button" style={{ ...control, cursor: 'pointer' }} onClick={() => setRefresh(n => n + 1)}>Refresh revision snapshot</button>
      </div>
      <p style={small}>State-store questions: {model.questionCount.toLocaleString()} · Topics: {model.topicCount.toLocaleString()}</p>
      {!model.questionsAvailable ? <p role="status" style={{ color: '#ffcfb3' }}>Question rows are not available from the legacy loader. No revision-bank counts are inferred from questionCount.</p> : <>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          {collections.map(key => <button key={key} type="button" aria-pressed={collection === key} style={{ ...control, cursor: 'pointer', borderColor: collection === key ? '#e9c778' : '#528879' }} onClick={() => update(() => setCollection(key))}>{collectionLabels[key]}: {overview.counts[key]}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <label style={small}>Subject{' '}
            <select style={control} value={subject} onChange={e => update(() => setSubject(e.target.value))}>
              <option value="all">All subjects</option>{subjectNames.map(key => <option key={key} value={key}>{key} ({results.subjectCounts[key]})</option>)}
            </select>
          </label>
          <label style={small}>Source{' '}
            <select style={control} value={source} onChange={e => update(() => setSource(e.target.value as RevisionSourceFilter))}>
              {['all','apsc','upsc','cds','capf','nda'].map(key => <option key={key} value={key}>{key.toUpperCase()}</option>)}
            </select>
          </label>
          <label style={small}>Status{' '}
            <select style={control} value={status} onChange={e => update(() => setStatus(e.target.value as RevisionStatusFilter))}>
              {['all','pending','studied','revised','incorrect','correct'].map(key => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
          <label style={small}>Search{' '}
            <input type="search" style={control} value={search} onChange={e => update(() => setSearch(e.target.value))} placeholder="Question text" />
          </label>
        </div>
        <p aria-live="polite" style={small}>{results.filteredCount} matching questions · Page {results.page} of {results.totalPages}</p>
        {results.questions.length === 0 ? <p style={small}>No questions match these filters.</p> :
          <ol start={(results.page - 1) * 12 + 1} style={{ paddingLeft: 24 }}>
            {results.questions.map(q => <li key={q.id} style={{ borderTop: '1px solid #35584f', padding: '9px 0' }}>
              <strong>{q.topicFull || q.topic || 'Unclassified'}</strong> · {q.exam || 'Source unspecified'}
              <p style={{ ...small, margin: '5px 0', overflowWrap: 'anywhere' }}>{q.stem || q.id}</p>
            </li>)}
          </ol>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" style={control} disabled={results.page <= 1} onClick={() => setPage(n => Math.max(1, n - 1))}>Previous</button>
          <button type="button" style={control} disabled={results.page >= results.totalPages} onClick={() => setPage(n => n + 1)}>Next</button>
        </div>
      </>}
    </section>
  );
}
