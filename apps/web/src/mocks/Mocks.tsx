import { ExamCards } from '../exam/Cards';
import { useMemo, useState } from 'react';
import { Button, Dialog, Problem } from '@ui';
import { generate, scoredPool, type Level } from '../../../../packages/domain/assessment/generate';
import type { Bank } from '../solver/bank';
import { openInSolver, resumeTest, savedTest, setTopics, startMock, startPaper, type Sitting } from '../solver/sitting';
import { field, keyNames, n } from '../labels';
import { readStudent } from '../student-data';

const levels: [Level, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
const marks = (x: number) => String(Number(x.toFixed(2)));

export function Mocks({ bank }: { bank: Bank }) {
  setTopics(bank.topics);
  const [format, setFormat] = useState(bank.blueprints[0].id);
  const [source, setSource] = useState(bank.blueprints[0].defaultPolicyId);
  const [level, setLevel] = useState<Level>('medium');
  const [seed] = useState(() => String(Date.now()));
  const [seen] = useState(() => new Set(Object.keys(readStudent().lastAttempted)));
  const [replace, setReplace] = useState<(() => void) | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const test = savedTest();

  const blueprint = bank.blueprints.find(b => b.id === format)!, policy = bank.policies.find(p => p.id === source)!;
  const mock = useMemo(() => generate(blueprint, policy, bank.items, level, seed, seen), [bank, blueprint, policy, level, seed, seen]);
  const sizes = useMemo(() => Object.fromEntries(bank.policies.map(p => [p.id, scoredPool(blueprint, p, bank.items).length])), [bank, blueprint]);

  const go = async (make: () => Promise<Sitting>) => {
    setBusy(true); setError('');
    try { openInSolver(await make()); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setBusy(false); }
  };
  // Starting a test replaces the unfinished one, so ask first.
  const startNew = (make: () => Promise<Sitting>) => (savedTest() ? setReplace(() => () => void go(make)) : void go(make));

  const levelName = levels.find(l => l[0] === level)![1];
  const label = `${blueprint.name} mock · ${policy.name} · ${levelName}`;
  const problems = mock.shortfalls.map(s => {
    if (s.rule === 'questions') return `Only ${n(s.found)} of ${n(s.wanted)} questions are available.`;
    if (s.rule.startsWith('quota:') && s.rule !== 'quota:others') return `${n(s.wanted)} Assam questions are wanted, but this source has ${n(s.found)}. Other questions take their place.`;
    if (s.rule === 'quota:others') return `${n(s.wanted)} questions from outside Assam are wanted, but this source has ${n(s.found)}. More Assam questions take their place.`;
    return `${n(s.wanted)} ${s.rule.split(':')[1]} questions are wanted, but only ${n(s.found)} could be used. Other levels take their place.`;
  });
  const group = (legend: string, value: string, set: (v: string) => void, options: [string, string][]) => (
    <fieldset>
      <legend className="mb-2 text-[15px] font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, t]) => (
          <label key={v} className={`flex min-h-11 cursor-pointer items-center rounded-lg border px-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-bright ${value === v ? 'border-brand bg-brand font-medium text-white' : 'border-line bg-white'}`}>
            <input type="radio" className="sr-only" name={legend} value={v} checked={value === v} onChange={() => set(v)} />{t}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Mocks and papers</h1>
      {error && <div className="mt-4"><Problem title="Please check this">{error}</Problem></div>}
      {test && (
        <section aria-label="Unfinished" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-soft p-4">
          <p>{test.title || 'Mock test'}: {Object.keys(test.answers).length} of {test.questionIds.length} answered</p>
          <Button disabled={busy} onClick={() => void go(() => resumeTest(bank))}>Resume test</Button>
        </section>
      )}

      <section aria-labelledby="new-mock" className="mt-7 grid gap-5">
        <h2 id="new-mock" className="text-lg font-semibold">New mock</h2>
        {group('Format', format, v => { setFormat(v); setSource(bank.blueprints.find(b => b.id === v)!.defaultPolicyId); }, bank.blueprints.map(b => [b.id, b.name]))}
        <label className="grid max-w-md gap-2 text-[15px] font-semibold">Source
          <select className={`${field} font-normal`} value={source} onChange={e => setSource(e.target.value)}>
            {bank.policies.map(p => <option key={p.id} value={p.id}>{p.name} ({n(sizes[p.id])})</option>)}
          </select>
        </label>
        {group('Level', level, v => setLevel(v as Level), levels)}

        <div data-testid="preview" className="rounded-xl border border-line bg-white p-4 sm:p-5">
          <p className="font-semibold">{blueprint.totalQuestions} questions, {blueprint.durationSec / 3600} hours, +{marks(blueprint.positiveMarks)} and −{marks(blueprint.negativeMarks)}</p>
          {!blueprint.rulesVerified && <p className="mt-1 text-[14px] text-mute">These rules have not been checked against the official notification.</p>}
          {!mock.complete ? (
            <p role="alert" className="mt-2 font-medium text-wrong">This mock cannot start. {mock.poolSize ? `“${policy.name}” has only ${n(mock.poolSize)} questions that can be scored, and ${blueprint.totalQuestions} are needed.` : `The bank has no questions that can be scored for “${policy.name}” yet.`}</p>
          ) : (
            <>
              {problems.length > 0 && <ul aria-label="What this source cannot supply" className="mt-2 list-disc pl-5 text-flag">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
              <p className="mt-2 text-[14px] text-mute">Difficulty is your own label for {mock.labelled} of these questions and an estimate for the rest.</p>
            </>
          )}
          <Button className="mt-4" disabled={busy || !mock.complete} onClick={() => startNew(() => startMock(bank, mock, label))}>Start mock</Button>
        </div>
      </section>

      <section aria-labelledby="papers" className="mt-9">
        <h2 id="papers" className="text-lg font-semibold">Original previous-year papers</h2>
        <p className="text-[14px] text-mute">The questions, their order and the options as printed.</p>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {bank.papers.map(p => {
            const d = bank.paperDetails.get(p.paperId)!;
            const name = `${p.authority} ${p.exam} ${p.year}${p.session ? ', ' + p.session : ''}${p.series ? ', series ' + p.series : ''}`;
            return (
              <li key={p.paperId} data-paper={p.paperId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium">{name}</p>
                  <p className="text-[13px] text-mute">{d.totalQuestions} questions{d.durationSec ? `, ${Math.round(d.durationSec / 60)} minutes` : ''} · {keyNames[d.keyStatus]}{p.status === 'pilot' ? ' · Pilot' : ''}</p>
                </div>
                <Button look="secondary" disabled={busy} aria-label={`Start paper: ${name}`} onClick={() => startNew(() => startPaper(bank, p.paperId))}>Start</Button>
              </li>
            );
          })}
        </ul>
      </section>
      <ExamCards packs={bank.packs} />
      <Dialog open={!!replace} title="Start a new test?" onClose={() => setReplace(null)}
        actions={<><Button look="secondary" onClick={() => setReplace(null)}>Keep my test</Button><Button onClick={() => { const run = replace; setReplace(null); run?.(); }}>Delete it and start</Button></>}>
        You have an unfinished test. Starting a new one deletes its answers.
      </Dialog>
    </>
  );
}
