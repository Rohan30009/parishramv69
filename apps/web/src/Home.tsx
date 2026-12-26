import { useCallback, useEffect, useState } from 'react';
import { buttonClass, Loading, Problem } from '@ui';
import { hrefOf, screens, type Screen } from './screens';
import { loadConfig } from './account/client';
import { loadStartablePapers, readProgress, type PaperEntry, type Progress } from './student';

const screen = (path: string) => screens.find(s => s.path === path) as Screen;
const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const timeLeft = (s: number) => (s <= 0 ? 'Time is up; open it to see your score' : s < 3600 ? `${Math.ceil(s / 60)} min left` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min left`);

/** Reads progress again when the student comes back from an old page. */
function useProgress(): Progress {
  const [progress, setProgress] = useState(readProgress);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) setProgress(readProgress()); };
    const events = ['pageshow', 'focus', 'storage'];
    events.forEach(e => window.addEventListener(e, refresh));
    document.addEventListener('visibilitychange', refresh);
    return () => { events.forEach(e => window.removeEventListener(e, refresh)); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return progress;
}

export function Home() {
  const p = useProgress();
  const [accounts, setAccounts] = useState(false);
  useEffect(() => { void loadConfig().then(c => setAccounts(!!c)); }, []);
  const started = p.answeredQuestions > 0 || p.finishedTests > 0 || p.cards > 0;
  return (
    <>
      <h1 tabIndex={-1} className="text-[26px] font-bold leading-tight tracking-tight sm:text-3xl">{started ? 'Pick up where you left off' : 'Start with a few questions'}</h1>
      {accounts && <p className="mt-2"><a href="#/account" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">Account and sync across devices</a></p>}

      {p.unfinished && (
        <section aria-label="Unfinished test" className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-brand p-5 text-white sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">{p.unfinished.title}</h2>
            <p className="mt-1 text-[15px] text-[#cfe3dd]">{p.unfinished.answered} of {p.unfinished.total} answered. {timeLeft(p.unfinished.secondsLeft)}.</p>
          </div>
          <a href={hrefOf(screen('/mocks'))} className="inline-flex min-h-11 items-center rounded-lg bg-white px-5 text-[15px] font-semibold text-brand hover:bg-brand-soft focus-visible:outline-white">Open the test</a>
        </section>
      )}

      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-9">
          {(['Practise', 'Review', 'Learn'] as const).map(group => (
            <section key={group} aria-labelledby={`g-${group}`}>
              <h2 id={`g-${group}`} className="text-lg font-semibold">{group}</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {screens.filter(s => s.group === group && !s.hidden).map(s => (
                  <li key={s.path}>
                    <a href={hrefOf(s)} className="group flex items-center justify-between gap-4 py-3.5 pr-1">
                      <span>
                        <span className="block font-medium group-hover:underline group-hover:underline-offset-4">{s.label}</span>
                        <span className="block text-[14px] text-mute">{s.path === '/flashcards' && p.cardsDue ? `${count(p.cardsDue, 'card is', 'cards are')} due today` : s.note}</span>
                      </span>
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-mute transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="grid content-start gap-9">
          <section aria-labelledby="so-far">
            <h2 id="so-far" className="text-lg font-semibold">So far</h2>
            {started ? (
              <dl className="mt-3 grid gap-3">
                {[[p.answeredQuestions, 'Different questions answered'], [p.finishedTests, 'Tests finished'], [p.cards, 'Flashcards in your deck']].map(([n, label]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-[15px] text-mute">{label}</dt><dd className="text-xl font-semibold tabular-nums">{n.toLocaleString('en-IN')}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="mt-2 text-[15px] leading-relaxed text-mute">Your answers, tests and flashcards will be counted here. They are saved in this browser only.</p>}
          </section>
          <Papers />
        </aside>
      </div>
    </>
  );
}

function Papers() {
  const [state, setState] = useState<{ papers?: PaperEntry[]; failed?: boolean }>({});
  const load = useCallback(() => { setState({}); loadStartablePapers().then(papers => setState({ papers }), () => setState({ failed: true })); }, []);
  useEffect(load, [load]);
  const byExam = new Map<string, number[]>();
  for (const p of state.papers ?? []) { const k = `${p.authority} ${p.exam}`; byExam.set(k, [...(byExam.get(k) ?? []), p.year]); }
  return (
    <section aria-labelledby="papers">
      <h2 id="papers" className="mb-3 text-lg font-semibold">Previous-year papers</h2>
      {state.failed ? <Problem title="The list of papers did not load" onRetry={load}>Check your connection. Everything else still works.</Problem>
        : !state.papers ? <Loading label="Loading papers" /> : (
          <>
            <ul className="grid gap-2 text-[15px]">
              {[...byExam].map(([exam, years]) => <li key={exam}><span className="font-medium">{exam}</span> <span className="text-mute">{years.sort().join(', ')}</span></li>)}
            </ul>
            <a href={hrefOf(screen('/mocks'))} className={`${buttonClass('secondary')} mt-4 w-full`}>Choose a paper</a>
          </>
        )}
    </section>
  );
}
