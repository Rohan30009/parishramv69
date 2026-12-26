import { useEffect, useMemo, useState } from 'react';
import { Button, buttonClass, Loading, OptionList, Problem, QuestionCard } from '@ui';
import { breakdown, nextStep, relatedCards, rows, type Card, type Group, type Module, type Outcome, type Row } from '../../../../packages/domain/results';
import { difficultyOf, clock } from '../../../../packages/domain/assessment/history';
import { writeFilters, readFilters } from '../../../../packages/domain/selection/browse';
import { cleanText } from '../../../../packages/domain/questions/format';
import { json, need, shared, type Bank } from '../solver/bank';
import { readAttempts } from '../../../../packages/data/student/exam-store';
import { showMarks } from '../../../../packages/domain/exam/score';
import { resultHref } from '../exam/finish';
import { Stem } from '../solver/Stem';
import { keyNames, n, subjectNames } from '../labels';
import { readHistory } from '../student-data';
import { CardsButton } from '../flashcards/Overlay';
import { old } from '../flashcards/cards';

/** Recall notes and cards mark bold as **text** and emphasis as *text*. */
function Marked({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).map((part, i) =>
    part.startsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('*') && part.length > 2 ? <em key={i}>{part.slice(1, -1)}</em> : part)}</>;
}
const idFromAddress = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('id');
const kind = (r: Record<string, any>) => (r.attemptType === 'original_paper' || r.paperId ? 'Original paper' : 'Mock');
const scoreOf = (r: Record<string, any>) => r.scoreText ?? String(r.score ?? '');

export function Results({ bank }: { bank: Bank }) {
  const [id, setId] = useState(idFromAddress);
  const [history] = useState(readHistory);
  useEffect(() => {
    const change = () => setId(idFromAddress());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const record = history.find(r => String(r.id) === id);

  if (record) return <One key={id} bank={bank} record={record} />;
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Results</h1>
      {id && <p className="mt-3" role="alert">That result is not saved in this browser.</p>}
      <ExamAttempts packs={bank.packs} />
      {!history.length ? (
        !bank.packs.some(p => attemptsOf(p.id).length) && <><p className="mt-3 text-mute">No finished tests yet.</p><a className={`${buttonClass()} mt-4`} href="#/mocks">Start a test</a></>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {history.map(r => (
            <li key={String(r.id)}>
              <a href={`#/results?id=${encodeURIComponent(String(r.id))}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:underline">
                <span className="min-w-0"><span className="block font-medium">{r.poolLabel ?? r.paperTitle ?? 'Test'}</span><span className="block text-[13px] text-mute">{kind(r)} · {r.dateTime ?? r.date}</span></span>
                <span className="font-semibold tabular-nums">{scoreOf(r)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const attemptsOf = (packId: string) => { try { return readAttempts(shared.SukaphaStore).filter(a => a.packId === packId); } catch { return []; } };
/** Attempts at pack exams open in their own result screen. */
function ExamAttempts({ packs }: { packs: Bank['packs'] }) {
  const list = packs.flatMap(p => attemptsOf(p.id).map(a => ({ a, title: p.papers.find(x => x.id === a.paperId)?.title ?? a.paperId }))).sort((x, y) => y.a.submittedAt - x.a.submittedAt);
  if (!list.length) return null;
  return (
    <section aria-labelledby="exam-attempts" className="mt-4">
      <h2 id="exam-attempts" className="text-lg font-semibold">Exam mocks</h2>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {list.map(({ a, title }) => (
          <li key={a.id}><a href={resultHref(a.packId, a.paperId, a.id)} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:underline">
            <span className="min-w-0"><span className="block font-medium">{title}</span><span className="block text-[13px] text-mute">{new Date(a.submittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · provisional</span></span>
            <span className="font-semibold tabular-nums">{showMarks(a.summary.score)} of {showMarks(a.summary.max)}</span>
          </a></li>
        ))}
      </ul>
    </section>
  );
}

function Table({ title, groups, note }: { title: string; groups: Group[]; note?: string }) {
  if (!groups.length) return null;
  return (
    <section className="min-w-0">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {note && <p className="text-[13px] text-mute">{note}</p>}
      <table className="mt-2 w-full text-[14px]">
        <thead><tr className="text-left text-mute"><th className="py-1 font-normal">Group</th>{['Correct', 'Wrong', 'Left', 'Of'].map(h => <th key={h} className="py-1 pl-2 text-right font-normal">{h}</th>)}</tr></thead>
        <tbody>{groups.map(g => <tr key={g.name} className="border-t border-line"><th scope="row" className="py-1.5 text-left font-normal">{g.name}</th>{[g.correct, g.wrong, g.skipped, g.total].map((v, i) => <td key={i} className="py-1.5 pl-2 text-right tabular-nums">{v}</td>)}</tr>)}</tbody>
      </table>
    </section>
  );
}

const views: [Outcome | 'all' | 'marked', string][] = [['all', 'All'], ['wrong', 'Wrong'], ['skipped', 'Not answered'], ['correct', 'Correct'], ['marked', 'Marked'], ['unscored', 'Unscored']];

function One({ bank, record }: { bank: Bank; record: Record<string, any> }) {
  const [list, setList] = useState<Row[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<Outcome | 'all' | 'marked'>('all');
  const [at, setAt] = useState(0);
  const [links, setLinks] = useState<Record<string, { modules: Module[]; cards: Card[] }>>({});

  useEffect(() => {
    let live = true;
    setFailed(false);
    need(bank, record.questionIds ?? []).then(() => live && setList(rows(record, bank.byId)), () => live && setFailed(true));
    return () => { live = false; };
  }, [bank, record, attempt]);

  const shown = useMemo(() => (list ?? []).filter(r => view === 'all' || (view === 'marked' ? r.marked : r.outcome === view)), [list, view]);
  const row = shown[Math.min(at, shown.length - 1)];
  const item = row ? bank.itemById.get(row.id) : undefined;

  // Recall notes and flashcards are fetched per subject, when a question of that subject is shown.
  const subject = item?.subjectId;
  useEffect(() => {
    if (!subject || links[subject]) return;
    let live = true;
    Promise.all([json(`content/recall/${subject}.json`), json(`content/flashcards/${subject}.json`)])
      .then(([modules, cards]) => live && setLinks(l => ({ ...l, [subject]: { modules, cards } })), () => live && setLinks(l => ({ ...l, [subject]: { modules: [], cards: [] } })));
    return () => { live = false; };
  }, [subject, links]);

  const total = record.total ?? record.questionIds?.length ?? 0;
  const facts: [string, string][] = [
    ['Score', scoreOf(record)], ['Accuracy', `${record.accuracy ?? 0}%`], ['Correct', String(record.correct ?? 0)], ['Wrong', String(record.wrong ?? 0)], ['Not answered', String(record.skipped ?? 0)],
    ...(record.unscored ? [['Unscored', String(record.unscored)] as [string, string]] : []),
    ...(record.timeUsedSec !== undefined ? [['Time used', clock(record.timeUsedSec)] as [string, string]] : []),
    ...(record.timeUsedSec !== undefined && total ? [['Average per question', `${Math.round(record.timeUsedSec / total)} s`] as [string, string]] : []),
  ];
  const level = (r: Row) => { const d = bank.itemById.get(r.id)?.difficulty.level ?? (r.q ? difficultyOf(r.q).toLowerCase() : 'unknown'); return d[0].toUpperCase() + d.slice(1); };
  const labelled = (list ?? []).filter(r => bank.itemById.get(r.id)?.difficulty.method === 'expert').length;

  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Your result</h1>
      <p className="mt-1 text-mute">{record.poolLabel ?? record.paperTitle} · {kind(record)} · {record.dateTime ?? record.date}</p>
      {String(record.submitReason ?? '').startsWith("Time's up") && <p role="status" className="mt-1 text-mute">Time was up, so your saved answers were submitted.</p>}
      <dl data-testid="totals" className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-mute">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      {record.unscored > 0 && <p className="mt-2 text-[14px] text-mute">Pilot score, not official.</p>}
      <div className="mt-4 flex flex-wrap gap-3"><a className={buttonClass('secondary')} href="#/mocks">Mocks and papers</a><a className={buttonClass('secondary')} href="#/results">All results</a></div>

      {failed ? <div className="mt-6"><Problem title="The questions did not load" onRetry={() => setAttempt(attempt + 1)}>Your result is saved. Try again to review it.</Problem></div>
        : !list ? <Loading label="Loading your answers" /> : !list.length ? <p className="mt-6 text-mute">This older result did not record its questions, so only the totals can be shown.</p> : (
        <>
          <div className="mt-7 grid gap-x-10 gap-y-6 md:grid-cols-2">
            <Table title="By subject" groups={breakdown(list, r => subjectNames[bank.itemById.get(r.id)?.subjectId ?? ''] ?? 'Other')} />
            <Table title="By difficulty" note={`Your own label for ${n(labelled)} questions; an estimate for the rest.`} groups={breakdown(list, level).sort((a, b) => ['Easy', 'Medium', 'Hard'].indexOf(a.name) - ['Easy', 'Medium', 'Hard'].indexOf(b.name))} />
          </div>

          <h2 className="mt-8 text-lg font-semibold">Review</h2>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Show">
            {views.map(([v, label]) => {
              const count = list.filter(r => v === 'all' || (v === 'marked' ? r.marked : r.outcome === v)).length;
              return v === 'unscored' && !count ? null : <Button key={v} look={view === v ? 'primary' : 'secondary'} aria-pressed={view === v} onClick={() => { setView(v); setAt(0); }}>{label} ({count})</Button>;
            })}
          </div>
          {!row ? <p className="mt-4 text-mute">No questions here.</p> : (
            <div className="mt-4">
              <QuestionCard number={list.indexOf(row) + 1} total={list.length} source={row.q?.exam ?? ''} estimated={row.q?.answerStatus === 'best_estimated'}
                body={row.q ? <Stem q={{ ...row.q, stem: row.stem }} /> : <p className="my-4">This question is no longer in the bank.</p>}
                footer={<><Button look="secondary" disabled={at <= 0} onClick={() => setAt(at - 1)}>Previous</Button><span className="text-[13px] text-mute">{Math.min(at, shown.length - 1) + 1} of {shown.length}</span><Button className="ml-auto" disabled={at >= shown.length - 1} onClick={() => setAt(at + 1)}>Next</Button></>}>
                {item && ['provisional', 'secondary', 'unrecorded'].includes(item.verification) && <p className="mb-3 text-[13px] font-medium text-flag">{keyNames[item.verification]}</p>}
                {row.outcome === 'unscored' && <p className="mb-3 text-sm font-semibold text-flag">Unscored: the answer key for this question needs review.</p>}
                {row.outcome === 'skipped' && <p className="mb-3 text-sm font-semibold">Not answered</p>}
                <OptionList options={'ABCD'.split('').map(k => ({ key: k, text: cleanText(row.options[k]) || 'Option unavailable' }))} picked={row.picked} answer={row.correct} onPick={() => {}} />
                {row.explanation && <div className="mt-4 rounded-lg bg-page p-3 text-[14.5px] leading-6"><p className="font-semibold">Explanation</p><p className="whitespace-pre-line">{cleanText(row.explanation)}</p></div>}
                {item && row.q && <Revise key={row.id} row={row} item={item} links={links[item.subjectId]} />}
              </QuestionCard>
            </div>
          )}
        </>
      )}
    </>
  );
}

const practiseHref = (subject: string, topic: string) => `#/bank?${writeFilters({ ...readFilters(''), subject, topic })}`;

function Revise({ row, item, links }: { row: Row; item: { module: string; topic: string; subjectId: string }; links?: { modules: Module[]; cards: Card[] } }) {
  if (!links) return <Loading label="Finding revision material" />;
  const step = nextStep(row.id, item, links.modules, links.cards);
  const cards = relatedCards(row.id, item.module, links.cards).slice(0, 5);
  const topic = item.topic || subjectNames[item.subjectId];
  const card = (front: string, back: string) => <details key={front} className="rounded-lg border border-line bg-white p-3"><summary className="cursor-pointer font-medium"><Marked text={front} /></summary><p className="mt-2 whitespace-pre-line"><Marked text={back} /></p></details>;
  return (
    <section aria-label="Revise this" className="mt-4 grid gap-3 text-[14.5px] leading-6">
      {row.outcome === 'wrong' && (
        <div data-testid="next-step" className="rounded-lg bg-brand-soft p-3">
          <p className="font-semibold">Do this next</p>
          {step.kind === 'recall' ? <details className="mt-1"><summary className="cursor-pointer font-medium">Read the recall note: {step.title}</summary><p className="mt-2 whitespace-pre-line"><Marked text={step.text} /></p></details>
            : step.kind === 'card' ? <div className="mt-2">{card(step.front, step.back)}</div>
              : <a className="font-medium text-brand underline" href={practiseHref(step.subject, step.topic)}>Practise more on {topic}</a>}
        </div>
      )}
      {cards.length > 0 && <details><summary className="cursor-pointer font-medium">Related flashcards ({cards.length})</summary><div className="mt-2 grid gap-2">{cards.map(c => card(c.front, c.back))}</div></details>}
      {row.q && old.FlashcardEngine.canOpenQuestion(row.q) && <div><CardsButton key={row.id} target={{ question: row.id }}>Flip, translate and add flashcards</CardsButton></div>}
      {!(row.outcome === 'wrong' && step.kind === 'practise') && <p><a className="font-medium text-brand underline" href={practiseHref(item.subjectId, item.topic)}>Related questions on {topic}</a></p>}
    </section>
  );
}
