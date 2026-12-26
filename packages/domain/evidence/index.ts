import type { LearningEvidence, QuestionCompetency, ResponseEvent } from '../../contracts/src';
import type { EngineEvent } from '../assessment/session';

const isAnswer = (e: EngineEvent): e is ResponseEvent => e.kind === 'answered';

/** Only the first answer to a question in a sitting counts as evidence. Later clicks are kept, not counted. */
export const firstAnswers = (events: EngineEvent[]) => events.filter(isAnswer).filter(e => e.attemptNo === 1);

/** `timeSpent` is the time on the question before the first answer. Competency links arrive with batch B20. */
export function evidenceFrom(events: EngineEvent[], links: QuestionCompetency[], seenBefore: ReadonlySet<string> = new Set()): LearningEvidence[] {
  const viewed = new Map<string, number>();
  const out: LearningEvidence[] = [];
  for (const e of events) {
    if (e.kind === 'viewed') viewed.set(e.questionId, Date.parse(e.at));
    if (!isAnswer(e) || e.attemptNo !== 1 || e.correct === undefined) continue;
    const flags: LearningEvidence['flags'] = [];
    if (Date.parse(e.at) - (viewed.get(e.questionId) ?? 0) < 3000) flags.push('too_fast');
    if (e.helpVisible) flags.push('help_visible');
    if (seenBefore.has(e.questionId)) flags.push('repeat_exposure');
    if (e.verificationAtTime === 'estimated' || e.verificationAtTime === 'unknown') flags.push('weak_key');
    for (const l of links) if (l.questionId === e.questionId && l.review.status === 'approved')
      out.push({ userId: e.userId, competencyId: l.competencyId, role: l.role, responseEventId: e.id, correct: e.correct, at: e.at, flags, usable: flags.length === 0 });
  }
  return out;
}
