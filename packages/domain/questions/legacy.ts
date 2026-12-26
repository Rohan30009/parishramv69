/** Turns one record of today's data/questions/prelims.json into the contract Question. */
import type { AnswerVerification, Letter, Question } from '../../contracts/src';

export type LegacyQuestion = Record<string, any>;

const statuses: Record<string, AnswerVerification> = {
  '': 'unrecorded', official_verified: 'official', official_key_series_a: 'official', official_provisional: 'provisional',
  // "verified" does not say who verified it, so it is not claimed as official or owner-verified.
  verified: 'unrecorded', academic_verified: 'unrecorded',
  secondary_key_aligned: 'secondary', secondary_unverified: 'secondary',
  best_estimated: 'estimated', provisional: 'unknown', unverified: 'unknown', dropped: 'dropped',
};
export function verificationOf(status: string | undefined): AnswerVerification {
  const v = statuses[status ?? ''];
  if (!v) throw new Error('Unknown answer status: ' + status);
  return v;
}

export const examIds: Record<string, string> = { cce: 'apsc-cce-prelims', allied: 'apsc-allied', upsc: 'upsc-cse-prelims-gs1', cds: 'upsc-cds-gk', capf: 'upsc-capf', nda: 'upsc-nda-gat' };
export const subjectIds: Record<string, string> = { i: 'current', ii: 'history', iii: 'geography', iv: 'polity', v: 'economy', vi: 'environment', vii: 'science', viii: 'aptitude' };
const moduleKeys: Record<string, string> = { i: 'current', ii: 'history', iii: 'geography', iv: 'polity', v: 'economy', vi: 'environment', vii: 'science', viii: 'aptitude' };

export function toQuestion(q: LegacyQuestion, opts: { pyq?: boolean; withheld?: boolean } = {}): Question {
  const verification = verificationOf(q.answerStatus);
  const sure = verification !== 'dropped' && verification !== 'unknown' && /^[A-D]$/.test(q.answer);
  const prefix = moduleKeys[q.topic];
  const microtopic: string | undefined = q[`${prefix}RecallModuleId`] || q[`${prefix}MicroId`] || undefined;
  const level = String(q[`${prefix}Difficulty`] ?? '').toLowerCase();
  const figure: string | undefined = q.figure || q.questionImage || undefined;
  return {
    id: q.id, version: 1, type: 'single_choice', stem: q.stem,
    options: (['A', 'B', 'C', 'D'] as Letter[]).map(key => ({ key, text: String(q.options[key] ?? '') })),
    answer: sure ? [q.answer as Letter] : null, verification,
    ...(q.answerSource ? { answerSource: q.answerSource } : {}),
    ...(q.expl ? { explanation: { text: q.expl, status: 'draft' as const } } : {}),
    origin: opts.pyq ? 'pyq' : 'unknown', primaryExamId: examIds[q.examGroup], regions: q.assam ? ['assam'] : [], subjectId: subjectIds[q.topic],
    ...(microtopic ? { legacyMicrotopicId: microtopic } : {}),
    ...(['easy', 'medium', 'hard'].includes(level) ? { // Only Polity and Economics carry labels, and they are the owner's own.
      difficulty: { level: level as 'easy', method: 'expert' as const } } : {}),
    ...(q.id === `upsc-pre-${q.qnum}` ? { legacySerial: q.qnum } : {}),
    ...(figure ? { figure } : {}),
    ...(q.qaStatus ? { qaStatus: q.qaStatus } : {}),
    ...(opts.withheld ? { withheld: true } : {}),
  };
}
