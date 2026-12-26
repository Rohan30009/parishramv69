/** The shape of an exam pack: an exam added by content alone, under content/packs/<id>/. */
import type { Letter } from '../../contracts/src';

/** A fraction, so that a penalty such as 5/6 is never rounded. */
export type Ratio = [number, number];
export interface Section { id: string; name: string; subjectId: string; questions: number; marks: number; minutes: number }
export interface Paper { id: string; title: string; year: number; date?: string; session?: string; shift?: string; booklet?: string }
export interface Pack {
  schema: 1; id: string;
  /** What the Mock Test selector is grouped by, for example "UPSC" or "Bank Exams". */
  authority: string; exam: string; stage?: string; subject?: string; title: string; examId: string;
  /** "focused": one overall clock, any question at any time. "sectional": timed sections that lock. */
  runner: 'focused' | 'sectional';
  /** Also offer these questions in the Question bank and its filters. */
  bank?: boolean;
  marking: { correct: Ratio; wrong: Ratio; label: string };
  sections: Section[];
  verification: string;
  papers: Paper[];
}
export type Block = { type: 'text'; text: string } | { type: 'table'; head: string[]; rows: string[][] } | { type: 'image'; file: string; alt: string };
export interface Stimulus { id: string; blocks: Block[] }
export interface PackQuestion {
  id: string; number: number; section: string; subject: string; topic: string; microtopic?: string;
  stem: string; blocks?: Block[]; stimulusId?: string; options: { key: Letter; text: string }[];
}
/** provisional: scored, and labelled. review or unresolved: kept in place but never scored. */
export type KeyStatus = 'official' | 'provisional' | 'review' | 'unresolved';
export interface Key {
  id: string; answer: Letter | null; status: KeyStatus; reviewNote?: string; sourceAnswer?: string;
  guide: string[]; hint: string; solution: string; shortcut?: string; mistake?: string;
}
export interface Mapping { topicId: string | null; competencyId: string | null; confidence: number }

export const scoredKey = (k: Key | undefined): k is Key & { answer: Letter } => !!k && !!k.answer && (k.status === 'official' || k.status === 'provisional');
export const totals = (p: Pack) => p.sections.reduce((t, s) => ({ questions: t.questions + s.questions, marks: t.marks + s.marks, minutes: t.minutes + s.minutes }), { questions: 0, marks: 0, minutes: 0 });
export const mappingKey = (q: PackQuestion) => [q.subject, q.topic, q.microtopic ?? ''].join('|');
