import { useEffect, useMemo, useState } from 'react';
import { Button, Loading, Problem } from '@ui';
import { browse, counts, filterKeys, readFilters, writeFilters, type FilterKey, type Filters } from '../../../../packages/domain/selection/browse';
import { select, type Item } from '../../../../packages/domain/selection';
import { cleanText } from '../../../../packages/domain/questions/format';
import { need, type Bank } from '../solver/bank';
import { openInSolver, savedPractice, startPractice } from '../solver/sitting';
import { examNames, field, keyNames, n, subjectNames } from '../labels';
import { readStudent } from '../student-data';

const PAGE = 10;
const order = Object.keys(subjectNames);
const query = () => window.location.hash.split('?')[1] ?? '';

export function QuestionBank({ bank }: { bank: Bank }) {
  const [filters, setFilters] = useState<Filters>(() => readFilters(query()));
  const [student] = useState(readStudent);
  const [page, setPage] = useState(0);
  const [text, setText] = useState<Set<string> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // On a phone the other filters stay folded away, so the questions are not pushed off the screen.
  const [more, setMore] = useState(false);
  const [shown, setShown] = useState<Item[]>([]);

  // An exam added by a content pack names itself.
  const examName = (v: string) => examNames[v] ?? bank.packs.find(p => p.examId === v)?.title ?? v;
  const set = (key: FilterKey, value: string) => {
    const next = { ...filters, [key]: value, ...(key === 'subject' ? { topic: '' } : {}) };
    setFilters(next); setPage(0); setError('');
    const q = writeFilters(next);
    window.history.replaceState(null, '', `#/bank${q ? '?' + q : ''}`);
  };
  useEffect(() => {
    const back = () => { if (window.location.hash.startsWith('#/bank')) { setFilters(readFilters(query())); setPage(0); } };
    window.addEventListener('hashchange', back);
    return () => window.removeEventListener('hashchange', back);
  }, []);

  // Subject by subject, so that the first page needs only one file.
  const matched = useMemo(() => browse(bank.items, bank.policies, filters, student).sort((a, b) => order.indexOf(a.subjectId) - order.indexOf(b.subjectId)), [bank, filters, student]);
  const search = filters.q.trim().toLowerCase();
  useEffect(() => {
    if (!search) { setText(null); return; }
    let live = true;
    setText(null);
    const wait = setTimeout(() => {
      need(bank, matched.map(q => q.id)).then(all => {
        if (live) setText(new Set(all.filter(q => `${q.stem} ${Object.values(q.options).join(' ')}`.toLowerCase().includes(search)).map(q => q.id)));
      }, () => live && setError('The search could not load the questions. Check your connection.'));
    }, 250);
    return () => { live = false; clearTimeout(wait); };
  }, [bank, matched, search]);

  const searching = !!search && !text;
  const found = useMemo(() => (search ? matched.filter(q => text?.has(q.id)) : matched), [matched, search, text]);
  const usable = found.filter(q => q.eligible);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  useEffect(() => {
    let live = true;
    const slice = found.slice(page * PAGE, page * PAGE + PAGE);
    need(bank, slice.map(q => q.id)).then(() => live && setShown(slice), () => live && setError('The questions did not load. Check your connection.'));
    return () => { live = false; };
  }, [bank, found, page]);

  const practise = async (ids: string[], count: number) => {
    const policy = bank.policies.find(p => p.id === filters.policy)!;
    const label = [policy.name, filters.exam && examName(filters.exam), filters.subject && subjectNames[filters.subject], filters.topic].filter(Boolean).join(', ');
    if (savedPractice() && !window.confirm('You have an unfinished practice set. Start a new one in its place? Your answers so far are kept.')) return;
    setBusy(true);
    try { openInSolver(await startPractice(bank, ids, count, label, writeFilters(filters) || 'all-sources')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setBusy(false); }
  };

  const choice = (key: FilterKey, label: string, of: (q: Item) => string, name: (v: string) => string, sort: (a: string, b: string) => number) => {
    const have = counts(browse(bank.items, bank.policies, filters, student, key), of);
    const values = [...new Set([...Object.keys(have), ...(filters[key] ? [filters[key]] : [])])].filter(v => v && v !== 'null').sort(sort);
    return (
      <label className="grid min-w-0 gap-1 text-[13px] text-mute">{label}
        <select className={field} value={filters[key]} onChange={e => set(key, e.target.value)}>
          <option value="">Any</option>
          {values.map(v => <option key={v} value={v}>{name(v)} ({n(have[v] ?? 0)})</option>)}
        </select>
      </label>
    );
  };
  const az = (a: string, b: string) => a.localeCompare(b);
  const plain = (label: string, key: FilterKey, options: [string, string][]) => (
    <label className="grid gap-1 text-[13px] text-mute">{label}
      <select className={field} value={filters[key]} onChange={e => set(key, e.target.value)}><option value="">Any</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  );
  const policy = bank.policies.find(p => p.id === filters.policy);
  const extra = filterKeys.filter(k => k !== 'policy' && k !== 'q' && filters[k]).length;
  const changed = filterKeys.some(k => k !== 'policy' && filters[k]) || filters.policy !== 'all-sources';

  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Question bank</h1>
      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label className="grid min-w-0 gap-1 text-[13px] text-mute">Source
          <select className={field} value={filters.policy} onChange={e => set('policy', e.target.value)}>
            {bank.policies.map(p => <option key={p.id} value={p.id}>{p.name} ({n(select(p, bank.items).length)})</option>)}
          </select>
        </label>
      <label className="grid gap-1 text-[13px] text-mute">Search question text
        <input type="search" className={field} value={filters.q} onChange={e => set('q', e.target.value)} />
      </label>

      </div>
      <Button look="secondary" className="mt-3 lg:hidden" aria-expanded={more} aria-controls="more-filters" onClick={() => setMore(!more)}>{more ? 'Hide filters' : `More filters${extra ? ` (${extra} in use)` : ''}`}</Button>
      <div id="more-filters" className={`mt-3 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-4 ${more ? 'grid' : 'hidden'}`}>
        {choice('exam', 'Exam', q => q.group, examName, az)}
        {choice('year', 'Year', q => String(q.year), v => v, (a, b) => Number(b) - Number(a))}
        {choice('subject', 'Subject', q => q.subjectId, v => subjectNames[v] ?? v, (a, b) => order.indexOf(a) - order.indexOf(b))}
        {choice('topic', 'Topic', q => q.topic, v => v, az)}
        {choice('key', 'Answer key', q => q.verification, v => keyNames[v] ?? v, az)}
        {plain('Previous-year', 'origin', [['pyq', 'Confirmed previous-year'], ['unknown', 'Not confirmed']])}
        {plain('Your answers', 'history', [['new', 'Not tried'], ['wrong', 'Last answer wrong'], ['right', 'Last answer right']])}
        {plain('Your collections', 'collection', [['revise', 'Revise'], ['critical', 'Critical'], ['wrong', 'Wrong']])}
      </div>

      {error && <div className="mt-4"><Problem title="Please check this">{error}</Problem></div>}
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <p role="status" data-testid="count" className="mr-auto font-semibold">
          {searching ? 'Searching' : <>{n(found.length)} {found.length === 1 ? 'question' : 'questions'}{usable.length !== found.length && <span className="font-normal text-mute">, {n(usable.length)} can be practised</span>}</>}
        </p>
        {changed && <Button look="quiet" onClick={() => { setFilters(readFilters('')); setPage(0); window.history.replaceState(null, '', '#/bank'); }}>Clear filters</Button>}
        {[10, 25, 50].filter((_, i) => i === 0 || usable.length > [10, 25, 50][i - 1]).map(c => (
          <Button key={c} look={c === 10 ? 'primary' : 'secondary'} disabled={busy || searching || !usable.length} onClick={() => void practise(usable.map(q => q.id), c)}>Practise {Math.min(c, usable.length || c)}</Button>
        ))}
      </div>

      {searching ? <Loading label="Searching" /> : !found.length ? (
        <p className="mt-4 text-mute">{policy && !select(policy, bank.items).length ? `The bank has no questions for “${policy.name}” yet.` : 'No question matches all of these filters. Remove one and try again.'}</p>
      ) : (
        <>
          <ol start={page * PAGE + 1} className="mt-3 divide-y divide-line border-y border-line">
            {shown.map(item => {
              const q = bank.byId.get(item.id)!;
              return (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="line-clamp-2 break-words">{cleanText(q.stem)}</p>
                    <p className="mt-1 text-[13px] text-mute">{q.exam} · {subjectNames[item.subjectId]}{item.verification === 'estimated' ? ' · Best estimated answer' : item.verification === 'provisional' ? ' · Provisional key' : ''}{item.eligible ? '' : ' · Held back: not scored or practised'}</p>
                  </div>
                  {item.eligible && <Button look="secondary" disabled={busy} aria-label={`Practise this question: ${cleanText(q.stem).slice(0, 60)}`} onClick={() => void practise([item.id], 1)}>Practise</Button>}
                </li>
              );
            })}
          </ol>
          <nav aria-label="Pages" className="mt-3 flex items-center justify-between gap-3">
            <Button look="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="text-[14px] text-mute">Page {n(page + 1)} of {n(pages)}</span>
            <Button look="secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
          </nav>
        </>
      )}
    </>
  );
}
