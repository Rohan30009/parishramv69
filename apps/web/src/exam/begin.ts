import { saveActive, type Active } from '../../../../packages/data/student/exam-store';
import { startSectional } from '../../../../packages/domain/exam/sectional';
import { iso, start } from '../../../../packages/domain/assessment/session';
import { totals } from '../../../../packages/domain/exam/types';
import { shared } from '../solver/store';
import type { Loaded } from './ExamRoute';

/** Creates and saves a new attempt. Nothing is timed until this is called. */
export function begin({ pack, paper, content }: Loaded): Active {
  const now = Date.now(), base = { packId: pack.id, paperId: paper.id, startedAt: now, rev: 0 };
  if (pack.runner === 'sectional') return saveActive(shared.SukaphaStore, { ...base, kind: 'sectional', state: startSectional(pack.sections, now) });
  const state = start({
    id: `exam-${paper.id}-${now}`, userId: 'local', tenantId: null, mode: 'exam', purpose: 'original_paper', source: { kind: 'paper', paperId: paper.id },
    questions: content.questions.map(q => ({ questionId: q.id, version: 1, optionOrder: q.options.map(o => o.key) })),
    contentVersion: shared.SukaphaDataLoader.DATA_VERSION, startedAt: iso(now), deadlineAt: iso(now + totals(pack).minutes * 60_000), submittedAt: null,
  }, () => ({ correct: null, verification: 'unknown' }));
  return saveActive(shared.SukaphaStore, { ...base, kind: 'focused', events: state.events });
}
