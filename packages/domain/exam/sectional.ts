/**
 * Timed sections that open one after another and lock. The timetable is fixed when the test starts:
 * every section ends at a known time, whether or not the page is open, and submitting a section early
 * does not move the next one. Selecting an option is not saving it.
 */
import type { Section } from './types';
import type { Response } from './score';

export interface SectionalItem { saved?: string; review: boolean; visited: boolean; ms: number }
export interface Sectional {
  startedAt: number;
  /** For each section: its first question, how many, and when it ends. */
  sections: { id: string; first: number; count: number; endsAt: number; submittedAt: number | null }[];
  items: SectionalItem[];
  section: number; current: number;
  /** The option picked on screen and not yet saved. */
  selected?: string;
  arrivedAt: number;
  /** The latest time seen. A device clock moved backwards cannot give time back. */
  lastSeenAt: number;
  submittedAt: number | null; reason?: 'student' | 'time_up';
}
export type Command =
  | { type: 'select'; letter: string } | { type: 'save' } | { type: 'mark' } | { type: 'clear' }
  | { type: 'go'; to: number } | { type: 'submitSection' } | { type: 'tick' };
export type Status = 'notVisited' | 'unanswered' | 'answered' | 'marked' | 'answeredMarked';

export function startSectional(sections: Section[], now: number): Sectional {
  let first = 0, endsAt = now;
  const plan = sections.map(s => {
    endsAt += s.minutes * 60_000;
    const out = { id: s.id, first, count: s.questions, endsAt, submittedAt: null };
    first += s.questions;
    return out;
  });
  const items = Array.from({ length: first }, (_, i) => ({ review: false, visited: i === 0, ms: 0 }));
  return { startedAt: now, sections: plan, items, section: 0, current: 0, arrivedAt: now, lastSeenAt: now, submittedAt: null };
}

/** True between an early section submission and the scheduled start of the next section. */
export const waiting = (s: Sectional) => !s.submittedAt && s.sections[s.section].submittedAt !== null;

export const statusOf = (i: SectionalItem): Status =>
  i.saved ? (i.review ? 'answeredMarked' : 'answered') : i.review ? 'marked' : i.visited ? 'unanswered' : 'notVisited';

/** Time on the question on screen is added up to `until`. */
function credit(s: Sectional, until: number): SectionalItem[] {
  if (waiting(s)) return s.items;
  return s.items.map((x, i) => (i === s.current ? { ...x, ms: x.ms + Math.max(0, until - s.arrivedAt) } : x));
}

/** Applies whatever the clock has decided since the state was last looked at. */
export function advance(state: Sectional, clock: number): Sectional {
  if (state.submittedAt) return state;
  const now = Math.max(clock, state.lastSeenAt);
  let s = { ...state, lastSeenAt: now };
  while (!s.submittedAt && now >= s.sections[s.section].endsAt) {
    const end = s.sections[s.section].endsAt;
    const items = credit(s, end);
    if (s.section === s.sections.length - 1) return { ...s, items, selected: undefined, submittedAt: end, reason: 'time_up' };
    const next = s.sections[s.section + 1];
    s = { ...s, section: s.section + 1, current: next.first, arrivedAt: end, selected: items[next.first].saved, items: items.map((x, i) => (i === next.first ? { ...x, visited: true } : x)) };
  }
  return s;
}

function show(s: Sectional, to: number, now: number): Sectional {
  const items = credit(s, now).map((x, i) => (i === to ? { ...x, visited: true } : x));
  return { ...s, items, current: to, arrivedAt: now, selected: items[to].saved };
}

export function act(state: Sectional, command: Command, clock: number): Sectional {
  const s = advance(state, clock);
  // An action aimed at a section that has just closed is dropped, never applied to the next one.
  if (s.submittedAt || s.section !== state.section || waiting(s)) return s;
  const now = s.lastSeenAt, plan = s.sections[s.section], item = s.items[s.current];
  const set = (patch: Partial<SectionalItem>) => s.items.map((x, i) => (i === s.current ? { ...x, ...patch } : x));
  const inside = (i: number) => i >= plan.first && i < plan.first + plan.count;
  const onward = (items: SectionalItem[]) => {
    const t = { ...s, items };
    return inside(s.current + 1) ? show(t, s.current + 1, now) : t;
  };
  switch (command.type) {
    case 'select': return { ...s, selected: command.letter };
    case 'save': return onward(set(s.selected ? { saved: s.selected, review: false } : { review: false }));
    case 'mark': return onward(set(s.selected ? { saved: s.selected, review: true } : { saved: item.saved, review: true }));
    case 'clear': return { ...s, selected: undefined, items: set({ saved: undefined }) };
    case 'go': return inside(command.to) && command.to !== s.current ? show(s, command.to, now) : s;
    case 'submitSection': {
      const items = credit(s, now), sections = s.sections.map((x, i) => (i === s.section ? { ...x, submittedAt: now } : x));
      const last = s.section === s.sections.length - 1;
      return { ...s, items, sections, selected: undefined, ...(last ? { submittedAt: now, reason: 'student' as const } : {}) };
    }
    default: return s;
  }
}

export const sectionSecondsLeft = (s: Sectional, now: number) => Math.max(0, Math.ceil((s.sections[s.section].endsAt - Math.max(now, s.lastSeenAt)) / 1000));
export const totalSecondsLeft = (s: Sectional, now: number) => Math.max(0, Math.ceil((s.sections[s.sections.length - 1].endsAt - Math.max(now, s.lastSeenAt)) / 1000));
export const responsesOf = (s: Sectional): Response[] => s.items.map(x => ({ answer: x.saved, marked: x.review, visited: x.visited, ms: x.ms }));
