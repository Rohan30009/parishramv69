/** Shown before a test. The clock does not start until the Start button. */
import { useState } from 'react';
import { Button } from '@ui';
import { showMarks } from '../../../../packages/domain/exam/score';
import { totals } from '../../../../packages/domain/exam/types';
import type { Loaded } from './ExamRoute';

export function Instructions({ loaded: { pack, paper, content }, onStart }: { loaded: Loaded; onStart: () => void }) {
  const sectional = pack.runner === 'sectional', all = totals(pack);
  const [step, setStep] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const last = !sectional || step === 2;
  const excluded = pack.verification;
  return (
    <div className="max-w-[760px]">
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">{paper.title}</h1>
      <p className="mt-1 text-mute">{content.questions.length} questions, {all.marks} marks, {all.minutes} minutes, {pack.marking.label}</p>
      <p className="mt-3 rounded-lg bg-flag-soft p-3 text-sm text-flag">{excluded} Questions whose answer is flagged or unresolved stay in the paper but add and remove no marks.</p>

      {(!sectional || step === 1) && (
        <section aria-labelledby="rules" className="mt-6">
          <h2 id="rules" className="text-lg font-semibold">Instructions{sectional ? ' (1 of 2)' : ''}</h2>
          <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-[15.5px] leading-6">
            {sectional ? (
              <>
                <li>The paper has {pack.sections.length} sections, taken in order: {pack.sections.map(s => `${s.name} (${s.minutes} minutes)`).join(', ')}.</li>
                <li>Each section has its own clock. When it reaches zero, your saved answers are locked and the next section opens by itself.</li>
                <li>You cannot return to a finished section, move ahead to a later one, or pause.</li>
                <li>If you submit a section early it locks for good. The next section still opens at its scheduled time; unused time is not carried over. Submitting the last section ends the test.</li>
                <li>Picking an option does not save it. <strong>Save &amp; Next</strong> saves it and moves on. <strong>Mark for Review &amp; Next</strong> saves it, flags it and moves on. <strong>Clear Response</strong> removes your answer.</li>
                <li>Opening another question from the palette does not save the option on screen.</li>
                <li>A question marked for review that has a saved answer is scored. One marked with no answer counts as not attempted.</li>
              </>
            ) : (
              <>
                <li>One clock for the whole paper: {all.minutes} minutes. There are no section timers.</li>
                <li>Move to any question and change your answer at any time. Picking an option saves it.</li>
                <li><strong>Mark for review</strong> flags a question. A marked question with an answer is scored.</li>
                <li>Submit when you are ready. The test submits itself when the time ends.</li>
              </>
            )}
            <li>Marking: {pack.marking.label}{pack.marking.wrong[1] > 4 ? ` (each wrong answer loses exactly ${pack.marking.wrong[0]}/${pack.marking.wrong[1]} mark)` : ''}. No marks are lost for a question left unanswered.</li>
            <li>Refreshing or closing the page does not stop or restart the clock.</li>
            <li>No answers, hints or explanations are shown until you have submitted.</li>
            <li>This is practice on your own device, not a supervised examination. Changing the device clock or browser storage can affect the timing.</li>
          </ul>
          {sectional && (
            <div className="mt-4">
              <p className="text-[15px] font-semibold">Question palette</p>
              <ul className="mt-1.5 grid gap-1 text-sm sm:grid-cols-2">
                {['Not visited', 'Visited, not answered', 'Answered', 'Marked for review, not answered', 'Answered and marked for review'].map((t, i) => (
                  <li key={t} className="flex items-center gap-2"><span aria-hidden="true" className={`cbt-key cbt-${['notVisited', 'unanswered', 'answered', 'marked', 'answeredMarked'][i]}`}>{i + 1}</span>{t}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {last && sectional && (
        <section aria-labelledby="sections" className="mt-6">
          <h2 id="sections" className="text-lg font-semibold">Sections (2 of 2)</h2>
          <table className="mt-2 w-full border-collapse text-[15px]">
            <thead><tr>{['Section', 'Questions', 'Marks', 'Time'].map(h => <th key={h} scope="col" className="border border-line bg-brand-soft px-3 py-2 text-left">{h}</th>)}</tr></thead>
            <tbody>
              {pack.sections.map(s => <tr key={s.id}><th scope="row" className="border border-line px-3 py-2 text-left font-medium">{s.name}</th><td className="border border-line px-3 py-2">{s.questions}</td><td className="border border-line px-3 py-2">{showMarks(s.marks)}</td><td className="border border-line px-3 py-2">{s.minutes} minutes</td></tr>)}
              <tr className="font-semibold"><th scope="row" className="border border-line px-3 py-2 text-left">Total</th><td className="border border-line px-3 py-2">{all.questions}</td><td className="border border-line px-3 py-2">{all.marks}</td><td className="border border-line px-3 py-2">{all.minutes} minutes</td></tr>
            </tbody>
          </table>
          <label className="mt-4 flex min-h-11 items-start gap-3 text-[15px]">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
            I have read and understood the instructions.
          </label>
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {sectional && step === 2 && <Button look="secondary" onClick={() => setStep(1)}>Back</Button>}
        {sectional && step === 1 && <Button onClick={() => setStep(2)}>Next</Button>}
        {last && <Button disabled={sectional && !agreed} onClick={onStart}>{sectional ? 'Start Examination' : 'Start Mock Test'}</Button>}
        <a className="inline-flex min-h-11 items-center text-brand-bright underline" href="#/mocks">Back to mock tests</a>
      </div>
    </div>
  );
}
