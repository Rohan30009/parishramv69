/** The ordinary timed test screen, for a pack with one overall clock. It is the same screen mocks use. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Loading, Problem } from '@ui';
import { Conflict, saveActive, type Active } from '../../../../packages/data/student/exam-store';
import { rebuild, run, type Command, type KeyOf } from '../../../../packages/domain/assessment/session';
import { totals } from '../../../../packages/domain/exam/types';
import { Run } from '../solver/Solver';
import type { Sitting } from '../solver/sitting';
import { shared } from '../solver/store';
import { toRecord } from './packs';
import { finish } from './finish';
import type { Loaded } from './ExamRoute';

/** No answers are known while the test runs. */
const noKey: KeyOf = () => ({ correct: null, verification: 'unknown' });
export interface RunnerProps { loaded: Loaded; saved: Active; onDone: (attemptId: string) => void; onReload: () => void }

export function FocusedRunner({ loaded, saved, onDone, onReload }: RunnerProps) {
  const { pack, paper, content } = loaded;
  const make = (): Sitting => ({
    kind: 'test', title: paper.title,
    questions: content.questions.map(q => toRecord(pack, paper, content, q)),
    state: rebuild((saved as Extract<Active, { kind: 'focused' }>).events),
    test: { mode: 'exam_pack', marking: 'paper', pool: 'exam_pack', startedAt: saved.startedAt, durationSec: totals(pack).minutes * 60 },
  });
  const [sitting, setSitting] = useState<Sitting>(make);
  const live = useRef(sitting), record = useRef(saved);
  const [error, setError] = useState('');

  const apply = useCallback((command: Command) => {
    const before = live.current, state = run(before.state, noKey, command, Date.now());
    if (state === before.state) return;
    live.current = { ...before, state };
    setSitting(live.current);
    try {
      record.current = saveActive(shared.SukaphaStore, { ...record.current, kind: 'focused', events: state.events } as Active);
      setError('');
    } catch (e) {
      if (e instanceof Conflict) onReload();
      else setError('Your last action is shown here but could not be saved. Browser storage may be full. Keep this page open.');
    }
  }, [onReload]);

  const submitted = sitting.state.session.submittedAt;
  const complete = useCallback(() => {
    const s = live.current.state;
    finish(pack, content.questions, {
      paperId: paper.id, startedAt: saved.startedAt, submittedAt: Date.parse(s.session.submittedAt!), reason: s.session.submitReason === 'time_up' ? 'time_up' : 'student',
      responses: s.items.map((x, i) => ({ answer: x.answer, marked: x.marked, visited: s.events.some(e => e.kind === 'viewed' && e.questionId === content.questions[i].id), ms: x.activeMs })),
    }).then(onDone, () => setError('Your answers are saved, but the result could not be worked out. Check your connection and try again.'));
  }, [pack, paper, content, saved.startedAt, onDone]);
  useEffect(() => { if (submitted) complete(); }, [submitted, complete]);

  // The clock is checked as soon as the page opens, and time away is noted.
  useEffect(() => {
    const visibility = () => apply({ type: document.hidden ? 'pause' : 'resume' });
    visibility();
    apply({ type: 'resume' });
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [apply]);

  if (submitted) return error ? <Problem title="Please check this" onRetry={() => { setError(''); complete(); }}>{error}</Problem> : <Loading label="Submitting your answers" />;
  return (
    <>
      {error && <div className="mb-4"><Problem title="Please check this">{error}</Problem></div>}
      <Run s={sitting} apply={apply} onLeave={() => { window.location.hash = '#/mocks'; }} />
      <p className="mt-3 text-[13px] text-mute">The clock keeps running if you leave. {pack.marking.label} marks. {pack.verification}</p>
      <Button look="quiet" className="mt-1" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}>Full screen</Button>
    </>
  );
}
