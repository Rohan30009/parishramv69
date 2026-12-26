/** What has actually been recorded, what is too little to judge, and one next step. */
import { useEffect, useMemo, useState } from 'react';
import { buttonClass, Loading, Problem } from '@ui';
import { estimate, firstPerQuestion, type Answer } from '../../../../packages/domain/evidence/minimum';
import { cardStats, intervene, strength, weeklyTrend, type Intervention, type Strength } from '../../../../packages/domain/recall/core';
import { mistakeQueue } from '../../../../packages/domain/revision';
import { survivingId } from '../../../../packages/domain/questions/aliases';
import { KEYS, readKey } from '../../../../packages/data/student/legacy-keys';
import { shared, type Bank } from '../solver/bank';
import { db, savedPractice, savedTest } from '../solver/sitting';
import { field, n, subjectNames } from '../labels';
import { allCards, load, loadTitles, subjects, topicTitle, type Card } from '../flashcards/cards';
import { bookmarks, dueCards, events } from '../flashcards/data';
import { readHistory } from '../student-data';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const safeTracker = () => { try { return readKey<any>(shared.SukaphaStore, KEYS.tracker, {}); } catch { return {}; } };

function useCards() {
  const [state, setState] = useState<{ cards?: Card[]; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({});
    Promise.all(subjects().map(s => Promise.all([load(s.code), loadTitles(s.code)]))).then(
      () => live && setState({ cards: subjects().flatMap(s => allCards(s.code)) }), () => live && setState({ failed: true }));
    return () => { live = false; };
  }, [attempt]);
  return { ...state, retry: () => setAttempt(attempt + 1) };
}
/** Median time on a question before its first answer, from the new question screen only. */
function useTimes() {
  const [times, setTimes] = useState<{ n: number; median: number }>();
  useEffect(() => {
    void db().then(async d => {
      const list = (await d.all('events')).filter((e: any) => e.kind === 'answered' && e.attemptNo === 1 && e.activeMs > 0).map((e: any) => e.activeMs as number).sort((a, b) => a - b);
      if (list.length) setTimes({ n: list.length, median: list[Math.floor(list.length / 2)] / 1000 });
    }).catch(() => {});
  }, []);
  return times;
}

const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div><dt className="text-[13px] text-mute">{label}</dt><dd className="text-2xl font-semibold tabular-nums">{value}</dd>{note && <dd className="text-[12px] text-mute">{note}</dd>}</div>
);
const RecallText = ({ s }: { s: Strength }) => <>{s.percent === null ? <span className="text-mute">No ratings</span> : <>{s.percent}% <span className="text-mute">({s.reviewed} of {n(s.available)} cards)</span></>}</>;

export function Dashboard({ bank }: { bank: Bank }) {
  const { cards, failed, retry } = useCards();
  const times = useTimes();
  const [subject, setSubject] = useState(''), [topic, setTopic] = useState(''), [module, setModule] = useState(''), [competency, setCompetency] = useState('');

  const tracker = useMemo(safeTracker, []);
  const answers = useMemo(() => {
    const out: (Answer & { subjectId: string; topic: string; module: string })[] = [];
    for (const [qid, tries] of Object.entries<any>(tracker.attemptHistory ?? {})) {
      const id = survivingId(qid), item = bank.itemById.get(id);
      if (!item || !Array.isArray(tries)) continue;
      // Old imported answers carry the time of the import, not of the answer, so they count without a date.
      for (const t of tries) if (typeof t?.correct === 'boolean') out.push({ questionId: id, correct: t.correct, at: t.source === 'prelims_migrated' ? null : t.ts ?? null, subjectId: item.subjectId, topic: item.topic, module: item.module });
    }
    return out;
  }, [bank, tracker]);

  const recall = events(), stats = cardStats(recall), due = dueCards().length, marked = Object.keys(bookmarks()).length;
  const history = readHistory(), queue = mistakeQueue(tracker, day), test = savedTest(), practice = savedPractice();

  const codeOfSubject = (id: string) => subjects().find(s => s.id === id)?.code;
  const inFilter = (c: Card) => (!subject || c.subject_code === codeOfSubject(subject)) && (!topic || c.parent_topic_id === topic) && (!module || c.recall_module_id === module) && (!competency || !!c.competency_ids?.includes(competency));
  const scoped = (cards ?? []).filter(inFilter), ids = new Set(scoped.map(c => c.card_id));
  const total = strength(stats, ids), trend = weeklyTrend(recall, ids);
  const modules = [...new Set((cards ?? []).map(c => c.recall_module_id!))].map(id => {
    const list = cards!.filter(c => c.recall_module_id === id), mine = list.map(c => stats.get(c.card_id)).filter(Boolean);
    return { id, title: list[0].module_title ?? id, code: list[0].subject_code, topic: list[0].parent_topic_id ?? '', strength: strength(stats, list.map(c => c.card_id)), run: Math.min(...mine.map(m => m!.confidentRun), mine.length ? Infinity : 0) };
  });
  const shownModules = modules.filter(m => (!subject || m.code === codeOfSubject(subject)) && (!topic || m.topic === topic) && (!module || m.id === module));
  const weakest = shownModules.filter(m => m.strength.percent !== null).sort((a, b) => a.strength.percent! - b.strength.percent!).slice(0, 5);
  const actions = shownModules.map(m => {
    const e = estimate(answers.filter(a => a.module === m.id));
    const step = intervene({ state: e.state, accuracy: e.accuracy }, m.strength, m.run);
    return step && { ...step, module: m, evidence: e };
  }).filter(Boolean).sort((a, b) => a!.priority - b!.priority) as (Intervention & { module: (typeof modules)[number]; evidence: ReturnType<typeof estimate> })[];
  const competencies = [...new Set((cards ?? []).flatMap(c => c.competency_ids ?? []))].sort();
  const unmapped = (cards ?? []).filter(c => !c.competency_ids?.length).length;

  const groups = (key: 'subjectId' | 'topic', within: typeof answers) => [...new Set(within.map(a => a[key]))].filter(Boolean).map(name => ({ name, e: estimate(within.filter(a => a[key] === name)) })).sort((a, b) => b.e.questions - a.e.questions);
  const scopedAnswers = answers.filter(a => (!subject || a.subjectId === subject) && (!module || a.module === module));
  const table = groups(subject ? 'topic' : 'subjectId', scopedAnswers);
  const all = firstPerQuestion(answers);

  const unfinished = test || practice;
  const next = unfinished ? { text: 'Finish the set you started.', href: '#/solve', label: 'Open it' }
    : due ? { text: `${n(due)} flashcards are due today.`, href: '#/flashcards?deck=due', label: 'Review cards' }
      : queue.length ? { text: `${n(queue.length)} questions you got wrong are waiting.`, href: '#/revision', label: 'Revise mistakes' }
        : { text: all.length ? 'Answer a few more questions so there is something to judge.' : 'Answer some questions to start your record.', href: '#/bank', label: 'Open the question bank' };
  const topics = [...new Map((cards ?? []).filter(c => c.subject_code === codeOfSubject(subject)).map(c => [c.parent_topic_id!, topicTitle(c) || c.parent_topic_id!]))].sort();

  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Performance</h1>
      <section aria-label="Suggested next step" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-soft p-4">
        <p className="font-medium">{next.text}</p><a className={buttonClass()} href={next.href}>{next.label}</a>
      </section>

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <label className="text-[13px] text-mute">Subject<select className={field} value={subject} onChange={e => { setSubject(e.target.value); setTopic(''); setModule(''); }}><option value="">All subjects</option>{subjects().map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-[13px] text-mute">Topic<select className={field} value={topic} disabled={!subject} onChange={e => { setTopic(e.target.value); setModule(''); }}><option value="">All topics</option>{topics.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
        <label className="text-[13px] text-mute">Microtopic<select className={field} value={module} disabled={!subject} onChange={e => setModule(e.target.value)}><option value="">All microtopics</option>{modules.filter(m => m.code === codeOfSubject(subject) && (!topic || m.topic === topic)).map(m => <option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
        <label className="text-[13px] text-mute">Competency<select className={field} value={competency} disabled={!competencies.length} onChange={e => setCompetency(e.target.value)}><option value="">{competencies.length ? 'All competencies' : 'None linked yet'}</option>{competencies.map(c => <option key={c}>{c}</option>)}</select></label>
      </div>

      <section aria-labelledby="answers-h" className="mt-8">
        <h2 id="answers-h" className="text-lg font-semibold">Answered questions</h2>
        <p className="text-[13px] text-mute">Only your first answer to each question counts. Fewer than 5 questions, or one day of work, is not enough to judge.</p>
        {!table.length ? <p className="mt-2 text-mute">Not enough evidence yet: no questions answered here.</p> : (
          <div className="mt-2 overflow-x-auto"><table className="w-full text-[14px]" data-testid="accuracy">
            <thead><tr className="text-left text-mute"><th className="py-1 font-normal">{subject ? 'Topic' : 'Subject'}</th><th className="py-1 font-normal">Questions</th><th className="py-1 font-normal">What can be said</th></tr></thead>
            <tbody>{table.map(g => <tr key={g.name} className="border-t border-line"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{subject ? g.name : subjectNames[g.name] ?? g.name}</th><td className="py-1.5 pr-3 tabular-nums">{g.e.questions}</td>
              <td className="py-1.5">{g.e.state === 'not_enough_evidence' ? <span className="text-mute">Not enough evidence yet ({g.e.questions})</span> : g.e.state === 'early' ? <>{pct(g.e.accuracy!)} correct ({g.e.correct} of {g.e.questions}), early</> : <>Estimate {pct(g.e.accuracy!)}, likely between {pct(g.e.low!)} and {pct(g.e.high!)}</>}</td></tr>)}</tbody>
          </table></div>
        )}
        {times && <p className="mt-2 text-[13px] text-mute">Typical time to a first answer: {Math.round(times.median)} s over {n(times.n)} answers. There is no benchmark yet, so this is not judged.</p>}
        {history.length > 0 && <><h3 className="mt-4 text-[15px] font-semibold">Recent tests</h3><ul className="mt-1 text-[14px]">{history.slice(0, 6).map(r => <li key={String(r.id)} className="flex justify-between gap-3 border-t border-line py-1.5"><a className="min-w-0 truncate underline" href={`#/results?id=${encodeURIComponent(String(r.id))}`}>{r.poolLabel ?? r.paperTitle ?? 'Test'}</a><span className="shrink-0 tabular-nums">{r.accuracy ?? 0}% accuracy</span></li>)}</ul></>}
      </section>

      <section aria-labelledby="recall-h" className="mt-9">
        <h2 id="recall-h" className="text-lg font-semibold">Flashcard recall</h2>
        <p className="text-[13px] text-mute">Your own ratings. They are kept apart from answered questions and are not proof of mastery.</p>
        {failed ? <div className="mt-3"><Problem title="Cards did not load" onRetry={retry}>Your ratings are saved.</Problem></div> : !cards ? <div className="mt-3"><Loading label="Loading cards" /></div> : (
          <>
            <dl data-testid="recall-stats" className="mt-3 flex flex-wrap gap-x-10 gap-y-4">
              <Stat label="Recall strength" value={total.percent === null ? '—' : `${total.percent}%`} note={total.percent === null ? 'No cards rated yet' : total.reviewed < 5 ? 'Very few cards: read with care' : `Recent-weighted ${total.weightedPercent}%`} />
              <Stat label="Cards reviewed" value={n(total.reviewed)} note={`Coverage ${total.coverage > 0 && total.coverage < 0.01 ? 'under 1%' : pct(total.coverage)} of ${n(total.available)}`} />
              <Stat label="Confident" value={total.reviewed ? pct(total.confident / total.reviewed) : '—'} />
              <Stat label="Partial" value={total.reviewed ? pct(total.partial / total.reviewed) : '—'} />
              <Stat label="Couldn’t recall" value={total.reviewed ? pct(total.none / total.reviewed) : '—'} />
              <Stat label="Due today" value={n(due)} />
              <Stat label="Bookmarked" value={n(marked)} />
            </dl>
            {trend.length > 0 && (
              <div className="mt-4" role="group" aria-label="Recall strength by week">
                <h3 className="text-[15px] font-semibold">By week</h3>
                <ul className="mt-1 grid gap-1 text-[13px]">{trend.map(w => <li key={w.week} className="grid grid-cols-[70px_1fr_110px] items-center gap-2"><span>{day(w.week)}</span><span className="h-2 rounded bg-brand-soft"><span className="block h-2 rounded bg-brand-edge" style={{ width: `${w.percent}%` }} /></span><span className="tabular-nums">{w.percent}% · {w.cards} cards</span></li>)}</ul>
              </div>
            )}
            {weakest.length > 0 && (
              <><h3 className="mt-4 text-[15px] font-semibold">Weakest recall</h3>
                <ul className="mt-1 text-[14px]">{weakest.map(m => <li key={m.id} className="flex flex-wrap justify-between gap-2 border-t border-line py-1.5"><a className="underline" href={`#/flashcards?module=${m.id}`}>{m.title}</a><span><RecallText s={m.strength} /></span></li>)}</ul></>
            )}
            {actions.length > 0 && (
              <details className="mt-4" open>
                <summary className="cursor-pointer text-[15px] font-semibold">What to do by microtopic ({actions.length})</summary>
                <ul className="mt-1 text-[14px]" data-testid="actions">{actions.slice(0, 8).map(a => <li key={a.module.id} className="border-t border-line py-2">
                  <a className="font-medium underline" href={`#/revision?module=${a.module.id}`}>{a.module.title}</a>
                  <p>{a.advice}</p>
                  <p className="text-[13px] text-mute">Recall <RecallText s={a.module.strength} /> · Questions: {a.evidence.accuracy === null ? `not enough evidence (${a.evidence.questions})` : `${pct(a.evidence.accuracy)} of ${a.evidence.questions}`}</p></li>)}</ul>
                <p className="mt-1 text-[12px] text-mute">These rules and their thresholds are provisional.</p>
              </details>
            )}
            <p className="mt-4 text-[13px] text-mute">Data gap: {n(unmapped)} of {n(cards.length)} flashcards have no competency link, so recall is reported by microtopic, not by competency.</p>
          </>
        )}
      </section>
      <p className="mt-8 text-[14px]"><a className="underline" href="../index.html#view=performance">Open the older performance page</a></p>
    </>
  );
}
