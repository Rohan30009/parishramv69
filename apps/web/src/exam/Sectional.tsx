/** The sectional computer-based test screen: header, one question, palette and a fixed bar of actions. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Dialog, Loading, Problem } from '@ui';
import { clock } from '../../../../packages/domain/assessment/history';
import { Conflict, EXAM_KEYS, saveActive, type Active } from '../../../../packages/data/student/exam-store';
import { act, advance, responsesOf, sectionSecondsLeft, statusOf, totalSecondsLeft, waiting, type Command, type Sectional, type Status } from '../../../../packages/domain/exam/sectional';
import { shared } from '../solver/store';
import { useBare } from './bare';
import { Blocks, QuestionText } from './Content';
import { finish } from './finish';
import type { RunnerProps } from './Focused';
import { MathText } from './MathText';

const words: Record<Status, string> = { notVisited: 'Not visited', unanswered: 'Not answered', answered: 'Answered', marked: 'Marked', answeredMarked: 'Answered and marked' };
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function SectionalRunner({ loaded: { pack, paper, content }, saved, onDone, onReload }: RunnerProps) {
  useBare();
  const record = useRef(saved), live = useRef((saved as Extract<Active, { kind: 'sectional' }>).state), written = useRef(0);
  const [state, setState] = useState<Sectional>(live.current);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [palette, setPalette] = useState(() => window.innerWidth >= 900);
  const pane = useRef<HTMLDivElement>(null);

  const keep = useCallback((next: Sectional) => {
    live.current = next;
    setState(next);
    try {
      record.current = saveActive(shared.SukaphaStore, { ...record.current, kind: 'sectional', state: next } as Active);
      written.current = Date.now();
      setError('');
    } catch (e) {
      if (e instanceof Conflict) onReload();
      else setError('Could not save. Browser storage may be full. Keep this page open; your answers are still here.');
    }
  }, [onReload]);
  const apply = useCallback((command: Command) => keep(act(live.current, command, Date.now())), [keep]);

  // The clock. A section ending is saved at once; otherwise the time seen is saved now and then.
  useEffect(() => {
    const tick = () => {
      const t = Date.now(), before = live.current, next = advance(before, t);
      setNow(t);
      if (next.section !== before.section || next.submittedAt !== before.submittedAt) { setConfirming(false); keep(next); }
      else if (!before.submittedAt && t - written.current > 5000) keep(next);
    };
    tick();
    const id = setInterval(tick, 250);
    const other = (e: StorageEvent) => { if (e.key === EXAM_KEYS.active || e.key === EXAM_KEYS.attempts) onReload(); };
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('storage', other);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); window.removeEventListener('storage', other); };
  }, [keep, onReload]);

  const complete = useCallback(() => {
    const s = live.current;
    finish(pack, content.questions, { paperId: paper.id, startedAt: s.startedAt, submittedAt: s.submittedAt!, reason: s.reason!, responses: responsesOf(s) })
      .then(onDone, () => setError('Your answers are saved, but the result could not be worked out. Check your connection and try again.'));
  }, [pack, paper, content, onDone]);
  useEffect(() => { if (state.submittedAt) complete(); }, [state.submittedAt, complete]);

  const i = state.current, q = content.questions[i], item = state.items[i], plan = state.sections[state.section], section = pack.sections[state.section];
  const stimulus = q.stimulusId ? content.stimuli.get(q.stimulusId) : undefined;
  useEffect(() => { if (pane.current) pane.current.scrollTop = 0; }, [i]);

  if (state.submittedAt) return <div className="p-6">{error ? <Problem title="Please check this" onRetry={() => { setError(''); complete(); }}>{error}</Problem> : <Loading label="Submitting your answers" />}</div>;

  const left = sectionSecondsLeft(state, now), total = totalSecondsLeft(state, now), paused = waiting(state);
  const mine = state.items.slice(plan.first, plan.first + plan.count), tally = (s: Status) => mine.filter(x => statusOf(x) === s).length;
  const lastOfSection = i === plan.first + plan.count - 1, finalSection = state.section === pack.sections.length - 1;
  const dirty = state.selected !== item.saved;

  return (
    <div data-cbt className="flex h-[100dvh] flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 bg-bar px-3 py-2 text-white sm:px-4">
        <p className="font-semibold">Sukapha’s Parishram</p>
        <h1 tabIndex={-1} className="order-last w-full min-w-0 text-[14px] sm:order-none sm:w-auto sm:flex-1 sm:truncate sm:text-[15px]">{paper.title}</h1>
        <p role="timer" aria-label="Section time left" className="text-[13px]">Section <span className={`font-mono text-lg font-semibold tabular-nums ${left <= 120 ? 'rounded bg-white px-1 text-wrong' : ''}`}>{clock(left)}</span></p>
        <p role="timer" aria-label="Total time left" className="text-[13px]">Total <span className="font-mono text-base tabular-nums">{clock(total)}</span></p>
        {document.fullscreenEnabled && <button type="button" className="min-h-11 rounded border border-white/40 px-3 text-[13px]" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>Full screen</button>}
      </header>
      <ul aria-label="Sections" className="flex shrink-0 flex-wrap gap-1 border-b border-line bg-page px-3 py-1.5 text-[13px]">
        {pack.sections.map((s, n) => (
          <li key={s.id} aria-current={n === state.section ? 'step' : undefined} className={`whitespace-nowrap rounded px-3 py-1 ${n === state.section ? 'bg-brand font-semibold text-white' : 'text-mute'}`}>
            {s.name}{n < state.section ? ' · locked' : n > state.section ? ' · not open' : ''}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="shrink-0 bg-wrong-soft px-4 py-2 text-sm text-wrong">{error}</p>}

      {paused ? (
        <div className="grid flex-1 place-content-center justify-items-center gap-2 p-6 text-center">
          <h2 className="text-xl font-semibold">{section.name} is submitted and locked</h2>
          <p className="text-mute">{pack.sections[state.section + 1].name} opens at {time(plan.endsAt)}, as scheduled.</p>
          <p className="font-mono text-3xl tabular-nums">{clock(left)}</p>
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1">
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-1.5 text-sm">
              <p><strong>Question {q.number}</strong> <span className="text-mute">· {i - plan.first + 1} of {plan.count} in {section.name}</span></p>
              <p className="text-mute">{pack.marking.label}</p>
              <button type="button" aria-expanded={palette} className="min-h-11 rounded border border-line px-3 text-[13px]" onClick={() => setPalette(!palette)}>{palette ? 'Hide' : 'Show'} palette</button>
            </div>
            <div className={`min-h-0 flex-1 ${stimulus ? 'overflow-y-auto md:grid md:grid-cols-2 md:overflow-hidden' : 'flex flex-col'}`}>
              {stimulus && (
                <div key={stimulus.id} role="region" aria-label="Shared information" tabIndex={0} className="border-b border-line p-4 text-[15px] leading-7 md:overflow-y-auto md:border-b-0 md:border-r">
                  <Blocks blocks={stimulus.blocks} packId={pack.id} />
                </div>
              )}
              <div ref={pane} role="region" aria-label="Question and options" tabIndex={0} className="min-h-0 flex-1 p-4 text-[16px] leading-7 md:overflow-y-auto">
                <div className="max-w-[80ch]"><QuestionText stem={q.stem} blocks={q.blocks} packId={pack.id} /></div>
                <fieldset className="mt-3 grid max-w-[80ch] gap-2">
                  <legend className="sr-only">Options for question {q.number}</legend>
                  {q.options.map(o => (
                    <label key={o.key} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-bright ${state.selected === o.key ? 'border-brand bg-brand-soft' : 'border-line'}`}>
                      <input type="radio" name={`q-${q.id}`} className="mt-1.5 h-4 w-4 shrink-0 accent-brand" checked={state.selected === o.key} onChange={() => apply({ type: 'select', letter: o.key })} />
                      <span className="min-w-0"><span className="font-semibold">({o.key.toLowerCase()}) </span><MathText text={o.text} /></span>
                    </label>
                  ))}
                </fieldset>
                <p role="status" className="mt-2 min-h-6 text-[13px] text-flag">
                  {dirty && state.selected ? 'Not saved yet. Use Save & Next or Mark for Review & Next.' : lastOfSection ? 'This is the last question of the section.' : ''}
                </p>
              </div>
            </div>
          </main>
          {palette && (
            <aside aria-label="Question palette" className="absolute inset-y-0 right-0 z-10 flex w-[276px] flex-col border-l border-line bg-page shadow-lg md:static md:shadow-none">
              <ul className="grid grid-cols-2 gap-x-2 gap-y-1 p-3 text-[12px]">
                {(Object.keys(words) as Status[]).map(s => <li key={s} className={`flex items-center gap-1.5 ${s === 'answeredMarked' ? 'col-span-2' : ''}`}><span className={`cbt-key cbt-${s}`}>{tally(s)}</span>{words[s]}</li>)}
              </ul>
              <ol className="grid min-h-0 flex-1 grid-cols-5 content-start gap-1.5 overflow-y-auto border-t border-line p-3">
                {mine.map((x, k) => {
                  const at = plan.first + k, s = statusOf(x);
                  return <li key={at}><button type="button" className={`cbt-cell cbt-${s} ${at === i ? 'ring-2 ring-offset-1 ring-brand-bright' : ''}`} aria-current={at === i ? 'step' : undefined} aria-label={`Question ${content.questions[at].number}, ${words[s].toLowerCase()}`} onClick={() => { apply({ type: 'go', to: at }); if (window.innerWidth < 768) setPalette(false); }}>{content.questions[at].number}</button></li>;
                })}
              </ol>
            </aside>
          )}
        </div>
      )}
      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-page px-3 py-2">
        <Button look="secondary" disabled={paused} onClick={() => apply({ type: 'mark' })}>Mark for Review &amp; Next</Button>
        <Button look="secondary" disabled={paused || (!state.selected && !item.saved)} onClick={() => apply({ type: 'clear' })}>Clear Response</Button>
        <Button className="ml-auto" disabled={paused} onClick={() => apply({ type: 'save' })}>Save &amp; Next</Button>
        <Button look="secondary" disabled={paused} onClick={() => setConfirming(true)}>Submit Section</Button>
      </footer>
      <Dialog open={confirming} title={finalSection ? 'Submit the last section and end the test?' : `Submit ${section.name}?`} onClose={() => setConfirming(false)}
        actions={<><Button look="secondary" onClick={() => setConfirming(false)}>Go back</Button><Button onClick={() => { setConfirming(false); apply({ type: 'submitSection' }); }}>{finalSection ? 'Submit the test' : 'Submit section'}</Button></>}>
        <p>Saved: {tally('answered') + tally('answeredMarked')} of {plan.count}. Not answered: {plan.count - tally('answered') - tally('answeredMarked')}. Marked: {tally('marked') + tally('answeredMarked')}.</p>
        {dirty && state.selected && <p className="mt-2 font-medium text-flag">The option you picked on question {q.number} is not saved.</p>}
        <p className="mt-2">This section locks for good.{finalSection ? '' : ` The next section still opens at ${time(plan.endsAt)}; the ${clock(left)} left here is not carried over.`}</p>
      </Dialog>
    </div>
  );
}
