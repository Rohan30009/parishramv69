/**
 * A sitting on screen: the engine's state, plus saving after every action.
 * The old-format keys are written at once (they survive a refresh); the database gets the full event record.
 */
import { run, secondsLeft, start, iso, type Command, type SessionState, type EngineEvent, rebuild } from '../../../../packages/domain/assessment/session';
import { historyRecord, markingFor, type Finished } from '../../../../packages/domain/assessment/history';
import { modeOfBlueprint, presets, shuffle } from '../../../../packages/domain/assessment/mock';
import { memoryDb, type Db } from '../../../../packages/data/student/db';
import { openIdb } from '../../../../packages/data/student/idb';
import { importLegacy } from '../../../../packages/data/student/import';
import { loadEvents, saveEvents } from '../../../../packages/data/student/records';
import { KEYS, readKey, recordAttempt, recordPracticePick, recordRecall } from '../../../../packages/data/student/legacy-keys';
import type { AssessmentSession, GeneratedMock, Letter } from '../../../../packages/contracts/src';
import { keyOf, loadPaper, need, shared, type Bank, type Q } from './bank';

export interface Sitting {
  kind: 'practice' | 'test'; title: string; questions: Q[]; state: SessionState;
  /** Present for mocks and papers: what the old pages need to resume or score this test. */
  test?: { mode: string; marking: string; pool: string; startedAt: number; durationSec: number; paper?: Finished['paper']; mock?: GeneratedMock; label?: string };
}

let database: Promise<Db> | null = null;
export function db(): Promise<Db> {
  database ??= openIdb().catch(e => { console.warn('No database; progress is still saved in the old format', e); return memoryDb(); });
  return database;
}
const report = (e: unknown) => console.warn('The detailed record could not be saved', e);
export const importOldProgress = () => db().then(d => importLegacy(d, shared.SukaphaStore.exportSnapshot())).catch(report);
const keep = (events: EngineEvent[]) => { void db().then(d => saveEvents(d, events)).catch(report); };

const store = () => shared.SukaphaStore;
const write = (key: string, value: unknown) => store().setItem(key, JSON.stringify(value));

function newSession(id: string, questions: Q[], startedAt: number, extra: Pick<AssessmentSession, 'mode' | 'purpose' | 'source'> & { durationSec?: number }): AssessmentSession {
  return {
    id, userId: 'local', tenantId: null, mode: extra.mode, purpose: extra.purpose, source: extra.source,
    questions: questions.map(q => ({ questionId: q.id, version: 1, optionOrder: q.canonicalOptionOrder ?? ['A', 'B', 'C', 'D'] })),
    contentVersion: shared.SukaphaDataLoader.DATA_VERSION, startedAt: iso(startedAt),
    deadlineAt: extra.durationSec ? iso(startedAt + extra.durationSec * 1000) : null, submittedAt: null,
  };
}

export interface SavedTest { startedAt: number; durationSec: number; mode: string; marking: string; pool: string; paperId: string | null; title: string | null; questionIds: string[]; answers: Record<string, Letter>; marked: Record<string, boolean>; currentIdx: number }
export function savedTest(): SavedTest | null {
  try {
    const s = readKey<any>(store(), KEYS.activeTest, {});
    return s.version === 1 && s.questionIds?.length && s.answers && Number.isFinite(s.startedAt) ? s : null;
  } catch { return null; }
}
export interface SavedPractice { title: string; answered: number; total: number; state: SessionState }
/** The unfinished practice, read without loading any questions. */
export function savedPractice(): SavedPractice | null {
  try {
    const saved = readKey<{ title?: string; events?: EngineEvent[] }>(store(), KEYS.solver, {});
    if (!saved.events?.length) return null;
    const state = rebuild(saved.events);
    return state.session.submittedAt ? null : { title: saved.title!, answered: state.items.filter(i => i.answer).length, total: state.items.length, state };
  } catch (e) { report(e); return null; }
}
export async function openPractice(bank: Bank): Promise<Sitting> {
  const saved = savedPractice();
  if (!saved) throw new Error('There is no unfinished practice.');
  const questions = await need(bank, saved.state.session.questions.map(q => q.questionId));
  if (questions.some(q => !q)) throw new Error('The question bank changed since this practice was saved.');
  return { kind: 'practice', title: saved.title, questions, state: saved.state };
}

function saveTest(s: Sitting) {
  const t = s.test!, items = s.state.items;
  const current = savedTest();
  if (current && current.startedAt !== t.startedAt) throw new Error('Another test has been started in a different tab, so this one is no longer being saved.');
  write(KEYS.activeTest, {
    version: 1, savedAt: Date.now(), startedAt: t.startedAt, durationSec: t.durationSec, mode: t.mode, marking: t.marking, pool: t.pool,
    paperId: t.paper?.paperId ?? null, title: t.paper?.title ?? t.label ?? null, questionIds: s.questions.map(q => q.id),
    answers: Object.fromEntries(items.flatMap((x, i) => (x.answer ? [[i, x.answer]] : []))),
    marked: Object.fromEntries(items.flatMap((x, i) => (x.marked ? [[i, true]] : []))), currentIdx: s.state.current,
  });
}
const savePractice = (s: Sitting) => write(KEYS.solver, { title: s.title, events: s.state.events });

function testSitting(questions: Q[], test: NonNullable<Sitting['test']>, title: string, sessionSource: AssessmentSession['source']): Sitting {
  const session = newSession(`test-${test.startedAt}`, questions, test.startedAt, { mode: 'exam', purpose: test.paper ? 'original_paper' : 'mock', source: sessionSource, durationSec: test.durationSec });
  return { kind: 'test', title, questions, test, state: start(session, keyOf(questions)) };
}
/** A mock saved by the old pages has no generator record, so one is described from what was saved. */
const oldMockSource = (mode: string, questions: Q[], seed: number): AssessmentSession['source'] => ({
  kind: 'mock', mock: { seed: String(seed), blueprintId: mode, blueprintVersion: 1, policyId: 'saved', policyVersion: 1, level: 'medium', questionIds: questions.map(q => q.id), shortfalls: [] },
});

function begin(s: Sitting): Sitting {
  if (s.kind === 'test') saveTest(s); else savePractice(s);
  keep(s.state.events);
  return s;
}

/** Practice on the chosen questions. Those not tried yet come first. */
export async function startPractice(bank: Bank, ids: string[], count: number, label: string, collection: string): Promise<Sitting> {
  if (!ids.length) throw new Error('There are no questions for that choice.');
  let done: Record<string, unknown> = {};
  try { done = readKey<any>(store(), KEYS.tracker, {}).lastAttempted ?? {}; } catch (e) { report(e); }
  const chosen = [...shuffle(ids.filter(id => !done[id])), ...shuffle(ids.filter(id => done[id]))].slice(0, count);
  const questions = await need(bank, chosen);
  const session = newSession(`practice-${Date.now()}`, questions, Date.now(), { mode: 'practice', purpose: 'free_practice', source: { kind: 'collection', policyId: collection } });
  return begin({ kind: 'practice', title: label, questions, state: start(session, keyOf(questions)) });
}

export async function startMock(bank: Bank, mock: GeneratedMock, label: string): Promise<Sitting> {
  const blueprint = bank.blueprints.find(b => b.id === mock.blueprintId)!, mode = modeOfBlueprint[blueprint.id];
  const questions = await need(bank, mock.questionIds), startedAt = Date.now();
  const record: GeneratedMock = { seed: mock.seed, blueprintId: mock.blueprintId, blueprintVersion: mock.blueprintVersion, policyId: mock.policyId, policyVersion: mock.policyVersion, level: mock.level, questionIds: mock.questionIds, shortfalls: mock.shortfalls };
  store().removeItem(KEYS.activeTest);
  return begin(testSitting(questions, { mode, marking: blueprint.marking, pool: mock.policyId, startedAt, durationSec: blueprint.durationSec, mock: record, label }, label, { kind: 'mock', mock: record }));
}

/** Hands a newly opened sitting to the question screen. */
export const handoff: { current: Sitting | null } = { current: null };
export function openInSolver(s: Sitting) { handoff.current = s; window.location.hash = '#/solve'; }

const paperTitle = (p: Q) => `${p.authority} ${p.exam} ${p.year} · ${p.paper}${p.session ? ' · ' + p.session : ''}${p.series ? ' · Series ' + p.series : ''}`;
const paperInfo = (p: Q) => ({ paperId: p.paperId, title: paperTitle(p), positiveMarks: p.positiveMarks, negativeMarks: p.negativeMarks, maximumMarks: p.maximumMarks });

export async function startPaper(bank: Bank, paperId: string): Promise<Sitting> {
  const { paper, questions } = await loadPaper(bank, paperId), startedAt = Date.now();
  store().removeItem(KEYS.activeTest);
  return begin(testSitting(questions, { mode: paper.mode || 'apsc_mode', marking: 'paper', pool: 'original_paper', startedAt, durationSec: paper.durationSec, paper: paperInfo(paper) }, paperTitle(paper), { kind: 'paper', paperId }));
}

/** Opens the unfinished test, whether it was started here or in the old pages. */
export async function resumeTest(bank: Bank): Promise<Sitting> {
  const s = savedTest();
  if (!s) throw new Error('There is no unfinished test.');
  const loaded = s.paperId ? await loadPaper(bank, s.paperId) : null;
  const questions: Q[] = loaded ? loaded.questions : await need(bank, s.questionIds);
  if (questions.length !== s.questionIds.length || questions.some((q, i) => !q || q.id !== s.questionIds[i])) throw new Error('The question bank changed since this test was saved, so it cannot be resumed. Your answers are still stored.');
  const test: NonNullable<Sitting['test']> = { mode: s.mode, marking: s.marking, pool: s.pool, startedAt: s.startedAt, durationSec: s.durationSec, ...(loaded ? { paper: paperInfo(loaded.paper) } : {}) };
  const title = loaded ? paperTitle(loaded.paper) : s.title || `${(presets as any)[s.mode]?.label ?? 'Mock'} mock`;
  const key = keyOf(questions), id = `test-${s.startedAt}`;
  let state: SessionState | null = null;
  try { const events = await loadEvents(await db(), id); if (events.length) state = rebuild(events); } catch (e) { report(e); }
  // The event record remembers how a mock was generated, even if the old pages have saved over the rest.
  const source = state?.session.source;
  if (!loaded && source?.kind === 'mock' && source.mock.policyId !== 'saved') Object.assign(test, { mock: source.mock, label: s.title ?? undefined });
  const sitting: Sitting = state ? { kind: 'test', title, questions, test, state } : testSitting(questions, test, title, loaded ? { kind: 'paper', paperId: s.paperId! } : oldMockSource(s.mode, questions, s.startedAt));
  // The saved answers win over the event record, which may be behind or may predate changes made in the old pages.
  let st = sitting.state;
  // Changes are dated no later than the deadline's last moment, so a late return cannot lose saved answers.
  const at = Math.min(Date.now(), s.startedAt + s.durationSec * 1000 - 1);
  if (st.paused) st = run(st, key, { type: 'resume' }, at);
  for (let i = 0; i < questions.length; i++) {
    const want = s.answers[i], mark = !!s.marked[i];
    if (st.items[i].answer === want && st.items[i].marked === mark) continue;
    st = run(st, key, { type: 'move', to: i }, at);
    if (want && st.items[i].answer !== want) st = run(st, key, { type: 'answer', letter: want }, at);
    if (!want && st.items[i].answer) st = run(st, key, { type: 'clear' }, at);
    if (st.items[i].marked !== mark) st = run(st, key, { type: 'mark' }, at);
  }
  st = run(st, key, { type: 'move', to: Math.min(Math.max(0, s.currentIdx || 0), questions.length - 1) }, at);
  keep(st.events);
  return { ...sitting, state: st };
}

/** Writes the result where the old Performance and Revision pages look for it. */
function finishTest(s: Sitting) {
  const t = s.test!, items = s.state.items;
  const history = readKey<any[]>(store(), KEYS.testHistory, []);
  if (history.some(r => r.id === `mock-${t.startedAt}`)) return;
  const record = historyRecord({
    mode: t.mode, marking: t.marking, pool: t.pool, questions: s.questions, startedAt: t.startedAt, durationSec: t.durationSec, paper: t.paper,
    endedAt: Date.parse(s.state.session.submittedAt!), timeUp: s.state.session.submitReason === 'time_up', topics: bankTopics,
    answers: Object.fromEntries(items.flatMap((x, i) => (x.answer ? [[i, x.answer]] : []))),
    marked: Object.fromEntries(items.flatMap((x, i) => (x.marked ? [[i, true]] : []))),
  }, shared.SukaphaExamConfig.scoring);
  // A generated mock and an original paper must never be mistaken for each other in history.
  if (!t.paper) Object.assign(record, { attemptType: 'generated_mock' }, t.label ? { poolLabel: t.label } : {}, t.mock ? { mock: t.mock } : {});
  write(KEYS.testHistory, [record, ...history]);
  const at = record.iso;
  s.questions.forEach((q, i) => {
    const picked = items[i].answer;
    if (!picked || q.paperUnscored) return;
    const correct = picked === q.answer;
    recordAttempt(store(), q.id, shared.SukaphaPapers.canonicalPick(q, picked), correct, t.paper ? 'original_paper' : 'mock', at);
    recordRecall(store(), shared.SukaphaSubjects.list, q, correct, at);
  });
  store().removeItem(KEYS.activeTest);
}
let bankTopics: Bank['topics'] = [];
export const setTopics = (topics: Bank['topics']) => { bankTopics = topics; };

/** Applies one action and saves it. Returns the same object if nothing changed. */
export function act(s: Sitting, command: Command, now = Date.now()): Sitting {
  const state = run(s.state, keyOf(s.questions), command, now);
  if (state === s.state) return s;
  const next = { ...s, state };
  const fresh = state.events.slice(s.state.events.length);
  const submitted = !!state.session.submittedAt;
  if (s.kind === 'practice') {
    for (const e of fresh) if (e.kind === 'answered' && e.attemptNo === 1) {
      const q = s.questions[state.current], correct = e.answer && (e.answer as Letter[])[0] === q.answer;
      recordPracticePick(store(), q.id, (e.answer as Letter[])[0], !!correct);
      recordAttempt(store(), q.id, (e.answer as Letter[])[0], !!correct, 'prelims', e.at);
      recordRecall(store(), shared.SukaphaSubjects.list, q, !!correct, e.at);
    }
    if (submitted) store().removeItem(KEYS.solver); else savePractice(next);
  } else if (submitted) finishTest(next);
  else if (command.type !== 'pause' && command.type !== 'resume') saveTest(next);
  keep(fresh);
  return next;
}

export const timeLeft = (s: Sitting, now = Date.now()) => secondsLeft(s.state, now);
export const marking = (s: Sitting) => (s.test ? markingFor(s.test, shared.SukaphaExamConfig.scoring) : null);
