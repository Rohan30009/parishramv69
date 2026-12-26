/** The result of one attempt, solution review and topic-by-topic analysis. */
import { useEffect, useMemo, useState } from 'react';
import { Button, buttonClass, Loading, OptionList, Problem } from '@ui';
import { clock } from '../../../../packages/domain/assessment/history';
import { score, showMarks, summarise, type Outcome, type Row } from '../../../../packages/domain/exam/score';
import { mappingKey, scoredKey, type Key, type Mapping, type PackQuestion } from '../../../../packages/domain/exam/types';
import { setMembership } from '../../../../packages/domain/revision';
import { KEYS, readKey } from '../../../../packages/data/student/legacy-keys';
import type { Attempt } from '../../../../packages/data/student/exam-store';
import { loadBank } from '../solver/bank';
import { shared } from '../solver/store';
import { openInSolver, startPractice } from '../solver/sitting';
import { field } from '../labels';
import { Blocks, QuestionText } from './Content';
import { loadKeys, loadMapping, loadNames } from './packs';
import type { Loaded } from './ExamRoute';
import { MathText } from './MathText';

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const secs = (ms: number | null) => (ms === null ? '–' : clock(Math.round(ms / 1000)));
const filters: [string, string][] = [['all', 'All'], ['incorrect', 'Incorrect'], ['correct', 'Correct'], ['unattempted', 'Unattempted'], ['marked', 'Marked'], ['flagged', 'Academically flagged']];
const outcomeWords: Record<Outcome, string> = { correct: 'Correct', incorrect: 'Incorrect', unattempted: 'Not attempted', excluded: 'Not scored' };

interface Data { keys: Map<string, Key>; mapping: Record<string, Mapping>; names: Map<string, string> }

export function Results({ loaded, attempt, query }: { loaded: Loaded; attempt: Attempt; query: string | undefined }) {
  const { pack, paper, content } = loaded;
  const params = new URLSearchParams(query), view = params.get('view') ?? 'summary', filter = params.get('filter') ?? 'all';
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    Promise.all([loadKeys(pack.id, paper.id), loadMapping(pack.id), loadNames(pack.sections.map(s => s.subjectId)).catch(() => new Map<string, string>())])
      .then(([keys, mapping, names]) => live && setData({ keys, mapping, names }), () => live && setFailed(true));
    return () => { live = false; };
  }, [pack, paper, tries]);

  // The same questions, in the same order, as when the test was taken.
  const changed = attempt.questionIds.length !== content.questions.length || content.questions.some((q, i) => q.id !== attempt.questionIds[i]);
  const result = useMemo(() => (data && !changed ? score(pack, content.questions, data.keys, attempt.responses) : null), [data, changed, pack, content, attempt]);

  if (changed) return <Problem title="This paper has changed since you took it">Your answers are still stored, but they cannot be matched to the new version.</Problem>;
  if (failed) return <Problem title="The answers did not load" onRetry={() => setTries(tries + 1)}>Your result is saved. Check your connection.</Problem>;
  if (!data || !result) return <Loading label="Working out your result" />;

  const base = `#/exam/${pack.id}/${paper.id}?attempt=${encodeURIComponent(attempt.id)}`;
  const link = (v: string, f?: string) => `${base}&view=${v}${f ? `&filter=${f}` : ''}`;
  if (view === 'review') return <Review key={filter} loaded={loaded} attempt={attempt} data={data} outcomes={result.rows.map(r => r.outcome)} filter={filter} base={base} />;
  if (view === 'analysis') return <Analysis loaded={loaded} attempt={attempt} data={data} result={result} base={base} />;

  const all = result.all;
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Result</h1>
      <p className="mt-1 text-mute">{paper.title} · {new Date(attempt.submittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{attempt.reason === 'time_up' ? ' · submitted when time ended' : ''}</p>
      <p data-testid="score" className="mt-4 text-4xl font-bold tabular-nums">{showMarks(all.score)} <span className="text-xl font-medium text-mute">of {showMarks(all.max)} scorable marks</span></p>
      <p className="mt-2 max-w-[70ch] rounded-lg bg-flag-soft p-3 text-sm text-flag">
        Provisional score, not an official one. {pack.verification} {result.provisional} positions are scored on provisional answers. {all.excluded} are flagged or unresolved and not scored{all.excludedAnswered ? ` (you answered ${all.excludedAnswered} of them)` : ''}, so the paper’s {pack.sections.reduce((t, s) => t + s.marks, 0)} marks are not all available. The score is not scaled up.
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {([['Correct', all.correct], ['Incorrect', all.incorrect], ['Not attempted', all.unattempted], ['Accuracy', pct(all.accuracy)], ['Attempted', `${all.attempted} of ${all.total} (${pct(all.attemptRate)})`],
          ['Negative marks', showMarks(all.negative)], ['Total time', clock(Math.round((attempt.submittedAt - attempt.startedAt) / 1000))], ['Average time per answer', secs(all.averageMs)],
          ['Scored positions', all.scored], ['Not scored', all.excluded]] as [string, string | number][]).map(([k, v]) => <div key={k}><dt className="text-[13px] text-mute">{k}</dt><dd className="text-xl font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      {pack.sections.length > 1 && (
        <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Section results">
          <RowTable first="Section" rows={result.sections} />
        </div>
      )}
      <nav aria-label="What next" className="mt-6 flex flex-wrap gap-3">
        <a className={buttonClass()} href={link('review')}>Review Solutions</a>
        <a className={buttonClass('secondary')} href={link('review', 'incorrect')}>View Incorrect</a>
        <a className={buttonClass('secondary')} href={link('review', 'unattempted')}>View Unattempted</a>
        <a className={buttonClass('secondary')} href={link('review', 'marked')}>Review Marked</a>
        <a className={buttonClass('secondary')} href={link('analysis')}>View Competency Analysis</a>
        <a className={buttonClass('secondary')} href={`#/exam/${pack.id}/${paper.id}`}>Reattempt Mock</a>
      </nav>
    </>
  );
}

function RowTable({ first, rows }: { first: string; rows: (Row & { name: string })[] }) {
  const cell = 'border border-line px-2.5 py-1.5 text-right tabular-nums';
  return (
    <table className="w-full border-collapse text-[14px]">
      <thead><tr>{[first, 'Score', 'Correct', 'Incorrect', 'Not attempted', 'Not scored', 'Accuracy', 'Time spent', 'Average per answer', 'Negative'].map((h, i) => <th key={h} scope="col" className={`border border-line bg-brand-soft px-2.5 py-1.5 ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={r.name}><th scope="row" className="border border-line px-2.5 py-1.5 text-left font-medium">{r.name}</th><td className={cell}>{showMarks(r.score)} / {showMarks(r.max)}</td><td className={cell}>{r.correct}</td><td className={cell}>{r.incorrect}</td><td className={cell}>{r.unattempted}</td><td className={cell}>{r.excluded}</td><td className={cell}>{pct(r.accuracy)}</td><td className={cell}>{secs(r.ms)}</td><td className={cell}>{secs(r.averageMs)}</td><td className={cell}>{showMarks(r.negative)}</td></tr>)}</tbody>
    </table>
  );
}

/** Practice outside the test, on questions from this paper or with the same competency. */
function PracticeButton({ ids, label, children }: { ids: (bank: Awaited<ReturnType<typeof loadBank>>) => string[]; label: string; children: string }) {
  const [note, setNote] = useState('');
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button look="secondary" onClick={async () => {
        try {
          const bank = await loadBank(), found = ids(bank).filter(id => bank.itemById.get(id)?.eligible);
          if (!found.length) { setNote('No other scorable question is available for this yet.'); return; }
          openInSolver(await startPractice(bank, found, 20, label, 'exam-review'));
        } catch (e) { setNote(e instanceof Error ? e.message : 'Practice could not start.'); }
      }}>{children}</Button>
      {note && <span role="status" className="text-sm text-mute">{note}</span>}
    </span>
  );
}

function Analysis({ loaded: { pack, paper, content }, attempt, data, result, base }: { loaded: Loaded; attempt: Attempt; data: Data; result: ReturnType<typeof score>; base: string }) {
  const of = (q: PackQuestion) => data.mapping[mappingKey(q)];
  const ids = [...new Set(content.questions.map(q => of(q)?.competencyId ?? '').filter(Boolean))];
  const rows = ids.map(id => ({ id, ...summarise(result.rows.filter(r => of(r.q)?.competencyId === id), pack.marking) }))
    .sort((a, b) => b.incorrect - a.incorrect || b.attempted - a.attempted);
  const evidence = rows.filter(r => r.correct + r.incorrect > 0).length;
  const unmapped = content.questions.filter(q => !of(q)?.competencyId).length;
  const weak = result.topics.filter(t => t.correct + t.incorrect >= 2 && (t.accuracy ?? 1) < 0.5).sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0));
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Competency analysis</h1>
      <p className="mt-1 text-mute">{paper.title}. <a className="inline-flex min-h-11 items-center text-brand-bright underline" href={base}>Back to the result</a></p>
      <p className="mt-3 max-w-[70ch] text-[15px]">This paper gave scored evidence on {evidence} of the {ids.length} competencies it covers. {unmapped} of its questions have no competency yet. One paper is too little to show mastery of any of them. The links between questions and competencies are proposed by AI and not yet reviewed.</p>
      <section aria-labelledby="next" className="mt-6">
        <h2 id="next" className="text-lg font-semibold">What to work on next</h2>
        {weak.length ? (
          <ul className="mt-2 grid gap-2">
            {weak.slice(0, 5).map(t => <li key={t.name} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2"><span><strong>{t.name}</strong>: {t.correct} of {t.correct + t.incorrect} answers correct</span>
              <PracticeButton label={`${pack.title}: ${t.name}`} ids={bank => [...bank.itemById.values()].filter(i => i.topic === t.name && (i as any).pack === pack.id).map(i => i.id)}>Practise this topic</PracticeButton></li>)}
          </ul>
        ) : <p className="mt-2 text-mute">No topic has two or more scored answers with accuracy below 50%.</p>}
      </section>
      <h2 className="mt-7 text-lg font-semibold">By topic</h2>
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Topic results"><RowTable first="Topic" rows={result.topics} /></div>
      <h2 className="mt-7 text-lg font-semibold">By competency</h2>
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Competency results">
        <RowTable first="Competency" rows={rows.map(r => ({ ...r, name: `${data.names.get(r.id) ?? r.id} (${r.id})` }))} />
      </div>
      <p className="mt-2 text-[13px] text-mute">Attempt {new Date(attempt.submittedAt).toLocaleDateString('en-IN')}. {pack.verification}</p>
    </>
  );
}

function Review({ loaded: { pack, paper, content }, attempt, data, outcomes, filter, base }: { loaded: Loaded; attempt: Attempt; data: Data; outcomes: Outcome[]; filter: string; base: string }) {
  const [topic, setTopic] = useState(''), [micro, setMicro] = useState('');
  const [at, setAt] = useState(0);
  const [learning, setLearning] = useState(true), [retry, setRetry] = useState(false);
  const list = content.questions.map((q, i) => ({ q, i })).filter(({ q, i }) =>
    (filter === 'all' || (filter === 'marked' ? attempt.responses[i].marked : filter === 'flagged' ? outcomes[i] === 'excluded' : outcomes[i] === filter))
    && (!topic || q.topic === topic) && (!micro || q.microtopic === micro));
  const names = (of: (q: PackQuestion) => string | undefined, from = content.questions) => [...new Set(from.map(of).filter(Boolean) as string[])].sort();
  const micros = names(q => q.microtopic, content.questions.filter(q => !topic || q.topic === topic));
  const index = Math.min(at, Math.max(0, list.length - 1)), shown = list[index];
  const go = (f: string) => { window.location.hash = `${base}&view=review&filter=${f}`.slice(1); };
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Review solutions</h1>
      <p className="mt-1 text-mute">{paper.title}. <a className="inline-flex min-h-11 items-center text-brand-bright underline" href={base}>Back to the result</a></p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-[13px] text-mute">Show<select className={field} value={filter} onChange={e => go(e.target.value)}>{filters.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="grid gap-1 text-[13px] text-mute">Topic<select className={field} value={topic} onChange={e => { setTopic(e.target.value); setMicro(''); setAt(0); }}><option value="">Any</option>{names(q => q.topic).map(t => <option key={t}>{t}</option>)}</select></label>
        {micros.length > 0 && <label className="grid gap-1 text-[13px] text-mute">Microtopic<select className={field} value={micro} onChange={e => { setMicro(e.target.value); setAt(0); }}><option value="">Any</option>{micros.map(t => <option key={t}>{t}</option>)}</select></label>}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
        <div role="group" aria-label="Review mode" className="flex gap-2">
          <Button look={retry ? 'secondary' : 'primary'} aria-pressed={!retry} onClick={() => setRetry(false)}>Answer review</Button>
          <Button look={retry ? 'primary' : 'secondary'} aria-pressed={retry} onClick={() => setRetry(true)}>Guided retry</Button>
        </div>
        {!retry && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={learning} onChange={e => setLearning(e.target.checked)} />Hide the correct answer until I ask</label>}
      </div>
      {!shown ? <p className="mt-6 text-mute">No question matches these choices.</p> : (
        <>
          <p role="status" className="mt-4 text-[13px] text-mute">{index + 1} of {list.length} shown</p>
          <One key={shown.q.id + retry} pack={pack} content={content} q={shown.q} response={attempt.responses[shown.i]} outcome={outcomes[shown.i]} data={data} learning={learning} retry={retry}
            nav={<>
              <Button look="secondary" disabled={index === 0} onClick={() => setAt(index - 1)}>Previous</Button>
              <label className="flex items-center gap-2 text-[13px] text-mute">Go to
                <select className={field} value={index} onChange={e => setAt(Number(e.target.value))}>{list.map((x, k) => <option key={x.q.id} value={k}>Question {x.q.number}</option>)}</select>
              </label>
              <Button className="ml-auto" disabled={index >= list.length - 1} onClick={() => setAt(index + 1)}>Next</Button>
            </>} />
        </>
      )}
    </>
  );
}

type Tracker = { collections?: Record<string, { revise?: boolean; critical?: boolean; wrong?: boolean }> };
const readCollections = (id: string) => { try { return readKey<Tracker>(shared.SukaphaStore, KEYS.tracker, {}).collections?.[id] ?? {}; } catch { return {}; } };

function One({ pack, content, q, response, outcome, data, learning, retry, nav }: {
  pack: Loaded['pack']; content: Loaded['content']; q: PackQuestion; response: Attempt['responses'][number]; outcome: Outcome; data: Data; learning: boolean; retry: boolean; nav: React.ReactNode;
}) {
  const key = data.keys.get(q.id)!, map = data.mapping[mappingKey(q)];
  const [revealed, setRevealed] = useState(false), [again, setAgain] = useState<string>();
  const [saved, setSaved] = useState(() => readCollections(q.id)), [note, setNote] = useState('');
  const known = scoredKey(key);
  const open = retry ? revealed || !!again : !learning || revealed;
  const stimulus = q.stimulusId ? content.stimuli.get(q.stimulusId) : undefined;
  const toggle = (c: 'revise' | 'critical') => {
    try {
      const tracker = setMembership(readKey<any>(shared.SukaphaStore, KEYS.tracker, {}), q.id, c, !saved[c], new Date().toISOString());
      shared.SukaphaStore.setItem(KEYS.tracker, JSON.stringify(tracker));
      setSaved(readCollections(q.id)); setNote('');
    } catch { setNote('That could not be saved.'); }
  };
  const max = pack.marking.correct[0] / pack.marking.correct[1], penalty = pack.marking.wrong[0] / pack.marking.wrong[1];
  const marks = outcome === 'correct' ? `+${showMarks(max)}` : outcome === 'incorrect' ? showMarks(-penalty) : '0';
  return (
    <article aria-label={`Question ${q.number}`} className="mt-2 rounded-xl border border-line bg-white p-4 sm:p-6">
      <header className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-mute">
        <span className="font-semibold text-ink">Question {q.number}</span>
        {!retry && (open || outcome === 'excluded') && <span>{outcomeWords[outcome]}</span>}
        {!retry && (open || outcome === 'excluded') && <span>Marks: {marks}</span>}
        <span>Time: {secs(response.ms)}</span>
        {response.marked && <span>Marked for review</span>}
        <span>{[q.subject, q.topic, q.microtopic].filter(Boolean).join(' · ')}</span>
        <span>{map?.competencyId ? `${data.names.get(map.competencyId) ?? 'Competency'} (${map.competencyId}, proposed)` : 'Competency not assigned'}</span>
      </header>
      <p className="mt-1 text-[12px] text-mute">ID {q.id}</p>
      {!known && <p role="status" className="mt-3 rounded-lg bg-flag-soft p-3 text-sm text-flag"><strong>Not scored.</strong> {key.status === 'unresolved' ? 'No reliable answer could be given for this question.' : 'The answer needs academic review.'} {key.reviewNote}</p>}
      {stimulus && <div className="mt-3 rounded-lg border border-line bg-page p-3 leading-7"><p className="mb-1.5 text-[13px] font-semibold text-mute">Shared information</p><Blocks blocks={stimulus.blocks} packId={pack.id} /></div>}
      <div className="my-4 max-w-[80ch] text-[16.5px] leading-7"><QuestionText stem={q.stem} blocks={q.blocks} packId={pack.id} /></div>
      {retry
        ? <OptionList options={q.options.map(o => ({ key: o.key, text: <MathText text={o.text} /> }))} picked={again} answer={again && known ? key.answer : undefined} onPick={setAgain} />
        : <OptionList options={q.options.map(o => ({ key: o.key, text: <MathText text={o.text} /> }))} picked={response.answer} answer={open && known ? key.answer : undefined} onPick={() => {}} />}
      {!retry && <p className="mt-2 text-sm">{response.answer ? `Your answer: ${response.answer}.` : 'You did not answer.'} {open && known ? `Provisional answer: ${key.answer}.` : ''}</p>}
      {retry && <p role="status" className="mt-2 text-sm">{again ? (known ? (again === key.answer ? 'Correct.' : 'Not this one. Open a hint and try again.') : 'This question is not scored.') : 'Try it again. Your test score does not change.'}</p>}
      {!open && !retry && <Button look="secondary" className="mt-2" onClick={() => setRevealed(true)}>Show the correct answer</Button>}
      <div className="mt-4 grid gap-2">
        <Tier title="Guide Me">{key.guide.length ? <ol className="list-decimal pl-5">{key.guide.map((g, i) => <li key={i}><MathText text={g} /></li>)}</ol> : <p>Not available for this question.</p>}</Tier>
        <Tier title="Give Me a Hint"><p>{key.hint ? <MathText text={key.hint} /> : 'Not available for this question.'}</p></Tier>
        <Tier title="Show Solution" onOpen={() => setRevealed(true)}>
          <p>{key.solution ? <MathText text={key.solution} /> : 'Not available for this question.'}</p>
          {key.shortcut && <p className="mt-2"><strong>Exam shortcut: </strong><MathText text={key.shortcut} /></p>}
          {key.mistake && <p className="mt-2"><strong>Common mistake: </strong><MathText text={key.mistake} /></p>}
          {key.reviewNote && <p className="mt-2 text-flag"><strong>Academic review: </strong>{key.reviewNote}</p>}
        </Tier>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button look="secondary" aria-pressed={!!saved.critical} onClick={() => toggle('critical')}>{saved.critical ? 'Bookmarked' : 'Bookmark'}</Button>
        <Button look="secondary" aria-pressed={!!saved.revise} onClick={() => toggle('revise')}>{saved.revise ? 'In revision' : 'Add to revision'}</Button>
        <PracticeButton label={`${pack.title}: ${q.topic}`} ids={bank => [...bank.itemById.values()].filter(i => i.topic === q.topic && (i as any).pack === pack.id && i.id !== q.id).map(i => i.id)}>Practise related questions</PracticeButton>
        {map?.competencyId && <PracticeButton label={`Competency ${map.competencyId}`} ids={bank => [...bank.itemById.values()].filter(i => (i as any).competencyId === map.competencyId && i.id !== q.id).map(i => i.id)}>Practise the same competency</PracticeButton>}
      </div>
      <p className="mt-2 text-[13px] text-mute">No flashcards are linked to this question yet.</p>
      {note && <p role="alert" className="text-sm text-wrong">{note}</p>}
      <footer className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">{nav}</footer>
    </article>
  );
}

function Tier({ title, children, onOpen }: { title: string; children: React.ReactNode; onOpen?: () => void }) {
  return (
    <details className="rounded-lg border border-line" onToggle={e => { if ((e.target as HTMLDetailsElement).open) onOpen?.(); }}>
      <summary className="flex min-h-11 cursor-pointer items-center px-3 font-medium">{title}</summary>
      <div className="border-t border-line px-3 py-2.5 text-[15px] leading-7">{children}</div>
    </details>
  );
}
