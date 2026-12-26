import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, buttonClass, Dialog, Loading, OptionList, Palette, Problem, QuestionCard } from '@ui';
import { clock } from '../../../../packages/domain/assessment/history';
import { presets } from '../../../../packages/domain/assessment/mock';
import { tally } from '../../../../packages/domain/assessment/scoring';
import type { Command } from '../../../../packages/domain/assessment/session';
import { cleanText } from '../../../../packages/domain/questions/format';
import type { Letter } from '../../../../packages/contracts/src';
import { loadBank, type Bank } from './bank';
import { Stem } from './Stem';
import { CardsButton } from '../flashcards/Overlay';
import { old } from '../flashcards/cards';
import { act, handoff, importOldProgress, openPractice, resumeTest, savedPractice, savedTest, setTopics, timeLeft, type Sitting } from './sitting';
import { MathText } from '../exam/MathText';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function Solver() {
  const [bank, setBank] = useState<Bank>();
  const [failed, setFailed] = useState(false);
  const [sitting, setSitting] = useState<Sitting | null>(() => handoff.current);
  const [error, setError] = useState('');
  const live = useRef<Sitting | null>(sitting);

  const show = useCallback((s: Sitting | null) => { live.current = s; setSitting(s); setError(''); }, []);
  const apply = useCallback((command: Command) => {
    if (!live.current) return;
    try { const next = act(live.current, command); if (next !== live.current) show(next); }
    catch (e) { setError(message(e) + ' Your last action was not saved.'); }
  }, [show]);
  const load = useCallback(() => {
    setFailed(false);
    loadBank().then(b => { setTopics(b.topics); setBank(b); void importOldProgress(); }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);
  useEffect(() => { handoff.current = null; }, []);

  // A finished test is explained on the Results screen.
  const finished = sitting?.kind === 'test' && sitting.state.session.submittedAt ? sitting.test!.startedAt : null;
  useEffect(() => { if (finished) window.location.replace(`#/results?id=mock-${finished}`); }, [finished]);

  // Time away is noted, and the clock is checked, while a sitting is open.
  const open = !!sitting && !sitting.state.session.submittedAt;
  useEffect(() => {
    if (!open) return;
    const visibility = () => apply({ type: document.hidden ? 'pause' : 'resume' });
    const hide = () => apply({ type: 'pause' });
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', hide);
    visibility();
    return () => { document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', hide); hide(); };
  }, [open, apply]);

  if (failed) return <Problem title="The questions did not load" onRetry={load}>Check your connection. Your saved progress is safe.</Problem>;
  if (!bank || finished) return <Loading label="Loading questions" />;
  return (
    <>
      {error && <div className="mb-4"><Problem title="Please check this">{error}</Problem></div>}
      {!sitting ? <Start bank={bank} onStart={show} onError={setError} />
        : sitting.state.session.submittedAt ? <Result s={sitting} onClose={() => show(null)} />
          : <Run key={sitting.state.session.id} s={sitting} apply={apply} onLeave={() => { apply({ type: 'pause' }); show(null); }} />}
    </>
  );
}

function Start({ bank, onStart, onError }: { bank: Bank; onStart: (s: Sitting) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const test = savedTest(), practice = savedPractice();
  const go = async (make: () => Promise<Sitting>) => {
    setBusy(true);
    try { onStart(await make()); } catch (e) { onError(message(e)); setBusy(false); }
  };
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Solve</h1>
      {(test || practice) && (
        <section aria-label="Unfinished" className="mt-5 grid gap-3 rounded-xl bg-brand-soft p-4">
          {test && <div className="flex flex-wrap items-center justify-between gap-3"><p>{test.title || `${(presets as any)[test.mode]?.label ?? 'Mock'} mock`}: {Object.keys(test.answers).length} of {test.questionIds.length} answered</p><Button disabled={busy} onClick={() => void go(() => resumeTest(bank))}>Resume test</Button></div>}
          {practice && <div className="flex flex-wrap items-center justify-between gap-3"><p>Practice: {practice.title}, {practice.answered} of {practice.total} answered</p><Button look="secondary" disabled={busy} onClick={() => void go(() => openPractice(bank))}>Continue practice</Button></div>}
        </section>
      )}
      <p className="mt-6 text-mute">Choose what to work on.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <a className={buttonClass()} href="#/bank">Question bank</a>
        <a className={buttonClass('secondary')} href="#/mocks">Mocks and papers</a>
      </div>
    </>
  );
}

/** The letters a question offers: four for most, five for some exams. */
const lettersOf = (q: Record<string, any>): string[] => q.optionKeys ?? ['A', 'B', 'C', 'D'];
export const optionsOf = (q: Record<string, any>) => lettersOf(q).map(key => ({ key, text: q.pack ? <MathText text={q.options[key]} /> : cleanText(q.options[key]) || 'Option unavailable' }));

export function Run({ s, apply, onLeave }: { s: Sitting; apply: (c: Command) => void; onLeave: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [now, setNow] = useState(Date.now);
  const { state } = s, i = state.current, q = s.questions[i], item = state.items[i], practice = s.kind === 'practice';
  const revealed = practice && item.tries > 0, last = i === s.questions.length - 1;
  const left = timeLeft(s, now);
  const pick = useCallback((letter: string) => { if (!revealed) apply({ type: 'answer', letter: letter as Letter }); }, [apply, revealed]);

  useEffect(() => {
    if (practice) return;
    const id = setInterval(() => { const t = Date.now(); setNow(t); if (timeLeft(s, t) === 0) apply({ type: 'resume' }); }, 500);
    return () => clearInterval(id);
  }, [practice, s, apply]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirming || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.matches('select, textarea, input:not([type=radio])')) return;
      const letter = e.key.toUpperCase();
      if (lettersOf(q).includes(letter)) pick(letter);
      else if (letter === 'M') apply({ type: 'mark' });
      else if (e.key === 'ArrowRight') apply({ type: 'move', to: i + 1 });
      else if (e.key === 'ArrowLeft') apply({ type: 'move', to: i - 1 });
      else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && el.matches('input[type=radio]')) {
        // Move between options without choosing one.
        const all = [...el.closest('fieldset')!.querySelectorAll('input')], n = all.indexOf(el as HTMLInputElement);
        all[(n + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirming, pick, apply, i, q]);

  const answered = state.items.filter(x => x.answer).length;
  return (
    <div className="lg:-mt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 tabIndex={-1} className="min-w-0 text-lg font-semibold">{s.title}</h1>
        <div className="flex items-center gap-3">
          {left !== null && <p role="timer" aria-label="Time left" className={`font-mono text-lg font-semibold tabular-nums ${left <= 300 ? 'text-wrong' : ''}`}>{clock(left)}</p>}
          <Button look="quiet" onClick={onLeave}>Save and leave</Button>
          <Button onClick={() => setConfirming(true)}>{practice ? 'Finish' : 'Submit'}</Button>
        </div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
        <QuestionCard number={i + 1} total={s.questions.length} source={s.test?.paper ? `Question ${q.paperPosition}` : `${q.exam}`} estimated={practice && q.answerStatus === 'best_estimated'} body={<Stem q={q} />}
          footer={<>
            <Button look="secondary" disabled={i === 0} onClick={() => apply({ type: 'move', to: i - 1 })}>Previous</Button>
            <Button look="secondary" aria-pressed={item.marked} onClick={() => apply({ type: 'mark' })}>{item.marked ? 'Unmark' : 'Mark for review'}</Button>
            {!practice && <Button look="quiet" disabled={!item.answer} onClick={() => apply({ type: 'clear' })}>Clear answer</Button>}
            <Button className="ml-auto" disabled={last} onClick={() => apply({ type: 'move', to: i + 1 })}>{practice ? 'Next' : 'Save and next'}</Button>
          </>}>
          {q.paperUnscored && <p className="mb-3 text-sm font-semibold text-flag">Unscored: the answer key for this question needs review.</p>}
          <OptionList options={optionsOf(q)} picked={item.answer} answer={revealed ? q.answer : undefined} onPick={pick} />
          {revealed && q.expl && <div className="mt-4 rounded-lg bg-page p-3 text-[14.5px] leading-6"><p className="font-semibold">Explanation</p><p className="whitespace-pre-line">{q.pack ? <MathText text={q.expl} /> : cleanText(q.expl)}</p>{q.pack && <p className="mt-1 text-[13px] text-mute">Provisional answer: not officially verified.</p>}</div>}
          {revealed && old.FlashcardEngine.canOpenQuestion(q) && <div className="mt-3"><CardsButton key={q.id} target={{ question: q.id }} /></div>}
        </QuestionCard>
        <div className="rounded-xl border border-line bg-white p-4 xl:max-h-[600px] xl:overflow-y-auto">
          <Palette items={state.items.map(x => ({ answered: !!x.answer, marked: x.marked }))} current={i} onGo={to => apply({ type: 'move', to })} />
        </div>
      </div>
      <Dialog open={confirming} title={practice ? 'Finish practice?' : 'Submit the test?'} onClose={() => setConfirming(false)}
        actions={<><Button look="secondary" onClick={() => setConfirming(false)}>Go back</Button><Button onClick={() => { setConfirming(false); apply({ type: 'submit' }); }}>{practice ? 'Finish now' : 'Submit now'}</Button></>}>
        You answered {answered} of {s.questions.length}. {s.questions.length - answered} left{state.items.some(x => x.marked) ? `, ${state.items.filter(x => x.marked).length} marked for review` : ''}.
      </Dialog>
    </div>
  );
}

function Result({ s, onClose }: { s: Sitting; onClose: () => void }) {
  const [i, setI] = useState(0);
  const q = s.questions[i], items = s.state.items;
  const t = tally(s.questions.map((x, n) => ({ picked: items[n].answer, correct: x.answer })), { positive: 1, negative: 0 });
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Practice finished</h1>
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {([['Correct', t.correct], ['Wrong', t.wrong], ['Not answered', t.skipped]] as const).map(([k, v]) => <div key={k}><dt className="text-[13px] text-mute">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <Button look="secondary" className="mt-4" onClick={onClose}>Back to Solve</Button>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Review</h2>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_250px]">
        <QuestionCard number={i + 1} total={s.questions.length} source={q.exam} estimated={q.answerStatus === 'best_estimated'} body={<Stem q={q} />}
          footer={<><Button look="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</Button><Button className="ml-auto" disabled={i === s.questions.length - 1} onClick={() => setI(i + 1)}>Next</Button></>}>
          <OptionList options={optionsOf(q)} picked={items[i].answer} answer={q.answer ?? ''} onPick={() => {}} />
          {q.expl && <div className="mt-4 rounded-lg bg-page p-3 text-[14.5px] leading-6"><p className="font-semibold">Explanation</p><p className="whitespace-pre-line">{q.pack ? <MathText text={q.expl} /> : cleanText(q.expl)}</p>{q.pack && <p className="mt-1 text-[13px] text-mute">Provisional answer: not officially verified.</p>}</div>}
          {old.FlashcardEngine.canOpenQuestion(q) && <div className="mt-3"><CardsButton key={q.id} target={{ question: q.id }} /></div>}
        </QuestionCard>
        <div className="rounded-xl border border-line bg-white p-4 xl:max-h-[600px] xl:overflow-y-auto"><Palette items={items.map(x => ({ answered: !!x.answer, marked: x.marked }))} current={i} onGo={setI} /></div>
      </div>
    </>
  );
}
