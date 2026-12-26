/**
 * The record definitions from the "Data contracts" tab of the plan.
 * Fields marked "added" were not in the plan; the current data needs them.
 */
import { anything, bool, count, isoDate, isoDateTime, list, lit, map, name, nullable, num, obj, oneOf, opt, positive, text, type Infer, type Schema } from './check';

export const Letter = lit('A', 'B', 'C', 'D', 'E');
export const AnswerVerification = lit('official', 'owner_verified', 'provisional', 'secondary', 'unrecorded', 'estimated', 'disputed', 'dropped', 'unknown');
const Level = lit('easy', 'medium', 'hard');

export const Exam = obj({ id: name, name, family: name, conductingAuthority: name, syllabusId: opt(name) });

export const QuestionAppearance = obj({
  position: positive, questionId: name, optionOrder: list(Letter, 4),
  unscored: opt(obj({ reason: name })), sourcePage: opt(positive),
});

export const SourcePaper = obj({
  id: name, examId: name, year: nullable(count), session: opt(text), series: opt(text),
  totalQuestions: positive, durationSec: nullable(positive), positiveMarks: nullable(num), negativeMarks: nullable(num),
  sourceDocument: opt(obj({ fileId: name, sha256: name })),
  keyStatus: AnswerVerification, release: lit('draft', 'review', 'pilot', 'ready'),
  appearances: list(QuestionAppearance),
});

export const Question = obj({
  id: name, version: positive, type: lit('single_choice', 'multiple_choice', 'numeric'),
  stem: name, options: list(obj({ key: Letter, text })),
  answer: nullable(oneOf(list(Letter, 1), num)),
  verification: AnswerVerification, answerSource: opt(text),
  explanation: opt(obj({ text: name, status: lit('draft', 'reviewed') })),
  origin: lit('pyq', 'non_pyq', 'unknown'), primaryExamId: opt(name), regions: list(name), subjectId: name,
  legacyMicrotopicId: opt(name),
  difficulty: opt(obj({ level: Level, method: lit('expert', 'heuristic', 'statistical') })),
  expectedTimeSec: opt(positive), aliases: opt(list(name, 1)), legacySerial: opt(positive),
  figure: opt(name),                                   // added: two diagrams and one question image
  qaStatus: opt(name),                                 // added: decides whether a question may be shown
  withheld: opt(bool),                                 // added: true when it must not be served
});

export const Competency = obj({
  id: name, taxonomyVersion: name, subjectId: name, topicIds: list(name), microtopicIds: list(name), name,
  prerequisites: list(obj({ competencyId: name, status: lit('proposed', 'reviewed') })),
});
export const QuestionCompetency = obj({
  questionId: name, competencyId: name, taxonomyVersion: name, role: lit('primary', 'secondary'),
  confidence: lit('high', 'medium', 'low'), method: lit('human', 'ai_proposed', 'imported'),
  review: obj({ status: lit('pending', 'approved', 'rejected'), by: opt(name), on: opt(isoDate) }),
});

const strings = opt(list(name));
export const SourceFilter = obj({
  examFamilies: strings, examIds: strings, years: opt(list(count)), origin: opt(list(lit('pyq', 'non_pyq'))),
  regions: strings, subjectIds: strings, topicIds: strings, competencyIds: strings, syllabusIds: strings,
});
export const SourcePolicy = obj({ id: name, version: positive, name, include: list(SourceFilter), exclude: list(SourceFilter) });

const Mix = obj({ easy: num, medium: num, hard: num });
export const Blueprint = obj({
  id: name, version: positive, examId: name, name, rulesVerified: bool,
  totalQuestions: positive, durationSec: positive, positiveMarks: num, negativeMarks: num,
  sections: list(obj({ id: name, name, questions: count, durationSec: opt(positive) })),
  quotas: list(obj({ filter: SourceFilter, share: num, tolerance: num })),
  difficultyMix: obj({ easy: Mix, medium: Mix, hard: Mix }),
  minVerification: list(AnswerVerification), submission: obj({ confirm: lit(true), showAnswersDuring: bool }),
  excludeSubjectIds: opt(list(name)),                  // added: aptitude stays out of GS mocks
  marking: name,                                       // added: the name the old Performance page scores by
  defaultPolicyId: name,                               // added
});
export const GeneratedMock = obj({
  seed: name, blueprintId: name, blueprintVersion: positive, policyId: name, policyVersion: positive, level: Level,
  questionIds: list(name), shortfalls: list(obj({ rule: name, wanted: count, found: count, relaxedTo: text })),
});

export const SessionSource = oneOf(
  obj({ kind: lit('mock'), mock: GeneratedMock }),
  obj({ kind: lit('paper'), paperId: name }),
  obj({ kind: lit('collection'), policyId: name }));

export const AssessmentSession = obj({
  id: name, userId: name, tenantId: nullable(name),
  mode: lit('practice', 'exam', 'retest'), purpose: lit('free_practice', 'mock', 'original_paper', 'remedial', 'diagnostic'),
  source: SessionSource,
  questions: list(obj({ questionId: name, version: positive, optionOrder: list(Letter, 4) }), 1),
  contentVersion: name, startedAt: isoDateTime, deadlineAt: nullable(isoDateTime), submittedAt: nullable(isoDateTime),
  submitReason: opt(lit('student', 'time_up')),
});

const Answer = oneOf(list(Letter, 1), num);
export const ResponseEvent = obj({
  id: name, sessionId: name, userId: name, tenantId: nullable(name), questionId: name, questionVersion: positive,
  kind: lit('viewed', 'answered', 'cleared', 'marked', 'unmarked', 'left'),
  answer: opt(Answer), correct: opt(bool), attemptNo: count, activeMs: count, awayMs: count, helpVisible: bool,
  confidence: opt(lit('sure', 'unsure', 'guess')), verificationAtTime: AnswerVerification,
  at: isoDateTime, schema: lit(1),
});

/** Added: events about the whole sitting, so a session can be rebuilt from its events alone. */
export const SessionEvent = oneOf(
  obj({ id: name, sessionId: name, kind: lit('started'), at: isoDateTime, schema: lit(1), session: AssessmentSession }),
  obj({ id: name, sessionId: name, kind: lit('paused', 'resumed'), at: isoDateTime, schema: lit(1) }),
  obj({ id: name, sessionId: name, kind: lit('submitted'), at: isoDateTime, schema: lit(1), reason: lit('student', 'time_up') }));

/** Added: an answer saved by the old pages. They did not record how long it took, and sometimes not when. */
export const ImportedAttempt = obj({
  id: name, questionId: name, originalQuestionId: name, answer: nullable(Letter), correct: nullable(bool),
  at: nullable(isoDateTime), timeKnown: bool, source: name, imported: lit(true),
});

export const Flashcard = obj({
  id: name, version: positive, front: name, back: name, explanation: opt(text), mode: lit('quick', 'concept'),
  format: lit('text', 'markdown_math'), questionIds: list(name), competencyIds: list(name), recallModuleId: opt(name),
  createdBy: lit('content', 'student'),
});
export const CardReview = obj({
  id: name, cardId: name, userId: name, tenantId: nullable(name), rating: lit('again', 'hard', 'good', 'easy'),
  intervalDays: count, dueOn: isoDate, at: isoDateTime,
});
export const LearningEvidence = obj({
  userId: name, competencyId: name, role: lit('primary', 'secondary'), responseEventId: name, correct: bool, at: isoDateTime,
  flags: list(lit('too_fast', 'interrupted', 'help_visible', 'repeat_exposure', 'weak_key')), usable: bool,
});
export const MasteryEstimate = obj({
  targetId: name, targetKind: lit('topic', 'competency'), distinctQuestions: count, distinctDays: count,
  state: lit('not_enough_evidence', 'early', 'estimated'), value: opt(num), low: opt(num), high: opt(num),
  modelId: name, modelVersion: name, reasons: list(text),
});

/** Added for B05: recall modules and topic lists keep their own inner shape. */
export const RecallModule = obj({ id: name, subjectId: name, title: name, version: positive, questionIds: list(name), body: map(anything) });
export const Taxonomy = obj({ id: name, subjectId: name, taxonomyVersion: name, body: map(anything) });

export type Exam = Infer<typeof Exam>;
export type SourcePaper = Infer<typeof SourcePaper>;
export type QuestionAppearance = Infer<typeof QuestionAppearance>;
export type Question = Infer<typeof Question>;
export type Letter = Infer<typeof Letter>;
export type AnswerVerification = Infer<typeof AnswerVerification>;
export type Competency = Infer<typeof Competency>;
export type QuestionCompetency = Infer<typeof QuestionCompetency>;
export type SourceFilter = Infer<typeof SourceFilter>;
export type SourcePolicy = Infer<typeof SourcePolicy>;
export type Blueprint = Infer<typeof Blueprint>;
export type GeneratedMock = Infer<typeof GeneratedMock>;
export type AssessmentSession = Infer<typeof AssessmentSession>;
export type ResponseEvent = Infer<typeof ResponseEvent>;
export type SessionEvent = Infer<typeof SessionEvent>;
export type ImportedAttempt = Infer<typeof ImportedAttempt>;
export type Flashcard = Infer<typeof Flashcard>;
export type CardReview = Infer<typeof CardReview>;
export type LearningEvidence = Infer<typeof LearningEvidence>;
export type MasteryEstimate = Infer<typeof MasteryEstimate>;
export type RecallModule = Infer<typeof RecallModule>;
export type Taxonomy = Infer<typeof Taxonomy>;
export interface MasteryModel { id: string; version: string; estimate(evidence: LearningEvidence[]): MasteryEstimate[] }
export type { Schema };
