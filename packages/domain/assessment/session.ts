/**
 * One engine for practice, mocks and papers. Every change is an event, and the state is only ever
 * built by applying events, so a sitting can be rebuilt from its events alone.
 */
import type { AssessmentSession, AnswerVerification, Letter, ResponseEvent, SessionEvent } from '../../contracts/src';

export type EngineEvent = ResponseEvent | SessionEvent;
export interface Item { answer?: Letter; marked: boolean; tries: number; activeMs: number }
export interface SessionState {
  session: AssessmentSession; items: Item[]; current: number; paused: boolean; events: EngineEvent[];
  /** Working values for timing the question on screen. */
  arrivedAt: number; awayMs: number; pausedAt: number | null;
}
/** What the engine needs to know about a question: the right letter as displayed, and how sure we are of it. */
export type KeyOf = (questionId: string) => { correct: Letter | null; verification: AnswerVerification };

export const iso = (ms: number) => new Date(ms).toISOString();
const ms = (s: string) => Date.parse(s);

export function apply(state: SessionState | null, e: EngineEvent): SessionState {
  if (e.kind === 'started') {
    const at = ms(e.at);
    return { session: e.session, items: e.session.questions.map(() => ({ marked: false, tries: 0, activeMs: 0 })), current: 0, paused: false, events: [e], arrivedAt: at, awayMs: 0, pausedAt: null };
  }
  if (!state) throw new Error('A session starts with a "started" event.');
  const next: SessionState = { ...state, events: [...state.events, e] };
  if (e.kind === 'paused') return { ...next, paused: true, pausedAt: ms(e.at) };
  if (e.kind === 'resumed') return { ...next, paused: false, pausedAt: null, awayMs: state.awayMs + (state.pausedAt === null ? 0 : ms(e.at) - state.pausedAt) };
  if (e.kind === 'submitted') return { ...next, session: { ...state.session, submittedAt: e.at, submitReason: e.reason } };
  const r = e as ResponseEvent;
  const i = state.session.questions.findIndex(q => q.questionId === r.questionId);
  if (i < 0) throw new Error('Event for a question that is not in this session: ' + r.questionId);
  const items = state.items.slice(), item = { ...items[i] };
  items[i] = item;
  if (r.kind === 'viewed') return { ...next, items, current: i, arrivedAt: ms(r.at), awayMs: 0 };
  if (r.kind === 'left') item.activeMs += r.activeMs;
  if (r.kind === 'answered') { item.answer = (r.answer as Letter[])[0]; item.tries++; }
  if (r.kind === 'cleared') delete item.answer;
  if (r.kind === 'marked') item.marked = true;
  if (r.kind === 'unmarked') item.marked = false;
  return { ...next, items };
}

export function rebuild(events: EngineEvent[]): SessionState {
  const state = events.reduce<SessionState | null>(apply, null);
  if (!state) throw new Error('No events to rebuild from.');
  return state;
}

const eventId = (sessionId: string, n: number) => `${sessionId}:${String(n).padStart(5, '0')}`;

function response(state: SessionState, key: KeyOf, kind: ResponseEvent['kind'], at: number, extra: Partial<ResponseEvent> = {}, index = state.current): ResponseEvent {
  const q = state.session.questions[index];
  return {
    id: eventId(state.session.id, state.events.length), sessionId: state.session.id, userId: state.session.userId, tenantId: state.session.tenantId,
    questionId: q.questionId, questionVersion: q.version, kind, attemptNo: state.items[index].tries, activeMs: 0, awayMs: 0,
    helpVisible: state.session.mode === 'practice' && state.items[index].tries > 0,
    verificationAtTime: key(q.questionId).verification, at: iso(at), schema: 1, ...extra,
  };
}

export function start(session: AssessmentSession, key: KeyOf): SessionState {
  const state = apply(null, { id: eventId(session.id, 0), sessionId: session.id, kind: 'started', at: session.startedAt, schema: 1, session });
  return apply(state, response(state, key, 'viewed', ms(session.startedAt)));
}

export type Command =
  | { type: 'answer'; letter: Letter } | { type: 'clear' } | { type: 'mark' } | { type: 'move'; to: number }
  | { type: 'pause' } | { type: 'resume' } | { type: 'submit' };

function leave(state: SessionState, key: KeyOf, at: number): SessionState {
  const away = state.awayMs + (state.pausedAt === null ? 0 : Math.max(0, at - state.pausedAt));
  return apply(state, response(state, key, 'left', at, { awayMs: Math.max(0, Math.round(away)), activeMs: Math.max(0, Math.round(at - state.arrivedAt - away)) }));
}

function finish(state: SessionState, key: KeyOf, at: number, reason: 'student' | 'time_up'): SessionState {
  const left = leave(state, key, at);
  return apply(left, { id: eventId(left.session.id, left.events.length), sessionId: left.session.id, kind: 'submitted', at: iso(at), schema: 1, reason });
}

/** The deadline is a real time. Once it passes, the only thing that can happen is submission, dated at the deadline. */
export function expire(state: SessionState, key: KeyOf, now: number): SessionState {
  const deadline = state.session.deadlineAt;
  return !state.session.submittedAt && deadline && now >= ms(deadline) ? finish(state, key, ms(deadline), 'time_up') : state;
}

export function run(input: SessionState, key: KeyOf, command: Command, now: number): SessionState {
  const state = expire(input, key, now);
  if (state.session.submittedAt) return state;
  const item = state.items[state.current], id = state.session.id;
  switch (command.type) {
    case 'answer': {
      if (item.answer === command.letter) return state;
      const right = key(state.session.questions[state.current].questionId).correct;
      return apply(state, response(state, key, 'answered', now, { answer: [command.letter], attemptNo: item.tries + 1, ...(right ? { correct: right === command.letter } : {}) }));
    }
    case 'clear': return item.answer ? apply(state, response(state, key, 'cleared', now)) : state;
    case 'mark': return apply(state, response(state, key, item.marked ? 'unmarked' : 'marked', now));
    case 'move': {
      if (command.to === state.current || command.to < 0 || command.to >= state.items.length) return state;
      const left = leave(state, key, now);
      return apply(left, response(left, key, 'viewed', now, {}, command.to));
    }
    case 'pause': return state.paused ? state : apply(state, { id: eventId(id, state.events.length), sessionId: id, kind: 'paused', at: iso(now), schema: 1 });
    case 'resume': return state.paused ? apply(state, { id: eventId(id, state.events.length), sessionId: id, kind: 'resumed', at: iso(now), schema: 1 }) : state;
    case 'submit': return finish(state, key, now, 'student');
  }
}

export const secondsLeft = (state: SessionState, now: number) =>
  state.session.deadlineAt ? Math.max(0, Math.ceil((ms(state.session.deadlineAt) - now) / 1000)) : null;
