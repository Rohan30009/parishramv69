import { useState } from 'react';
import { Button, Dialog, Loading, OptionList, Palette, Problem, QuestionCard } from '@ui';

// Invented questions, used only to look at the parts. They are not in the question bank.
const samples = [
  { text: 'Sample question.\nConsider the following statements:\n1. This is the first statement.\n2. This is the second statement.\n\nWhich of the statements given above is/are correct?', answer: 'C', options: ['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2'] },
  { text: 'A second sample, with one long option to check how lines wrap.', answer: 'A', options: ['A short option', 'An option that runs on for quite some time, so that it has to wrap onto a second line on a phone and still line up with its letter', 'Another short option', 'None of the above'] },
  { text: 'A third sample.', answer: 'D', options: ['First', 'Second', 'Third', 'Fourth'] },
];

export default function Parts() {
  const [at, setAt] = useState(0), [picks, setPicks] = useState<Record<number, string>>({});
  const [marked, setMarked] = useState<Record<number, boolean>>({}), [shown, setShown] = useState(false), [asking, setAsking] = useState(false);
  const q = samples[at], done = Object.keys(picks).length;
  return (
    <>
      <h1 tabIndex={-1} className="mb-6 text-2xl font-bold tracking-tight">Design parts</h1>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
        <QuestionCard number={at + 1} total={samples.length} source="Sample" estimated={at === 1} text={q.text} footer={
          <>
            <Button look="secondary" onClick={() => setMarked({ ...marked, [at]: !marked[at] })}>{marked[at] ? 'Remove mark' : 'Mark for review'}</Button>
            <Button look="quiet" disabled={!picks[at] || shown} onClick={() => { const { [at]: _, ...rest } = picks; setPicks(rest); }}>Clear answer</Button>
            <Button className="ml-auto" onClick={() => (at < samples.length - 1 ? setAt(at + 1) : setAsking(true))}>{at < samples.length - 1 ? 'Save and next' : 'Submit'}</Button>
          </>
        }>
          <OptionList key={at} options={q.options.map((text, i) => ({ key: 'ABCD'[i], text }))} picked={picks[at]} answer={shown ? q.answer : undefined} onPick={k => { if (!shown) setPicks({ ...picks, [at]: k }); }} />
        </QuestionCard>
        <Palette items={samples.map((_, i) => ({ answered: !!picks[i], marked: !!marked[i] }))} current={at} onGo={setAt} />
      </div>
      <div className="mt-8 grid gap-5"><Loading label="Loading example" /><Problem title="Example problem" onRetry={() => {}}>What happened, and what to do about it.</Problem></div>
      <Dialog open={asking} title="Submit this test?" onClose={() => setAsking(false)} actions={
        <><Button look="secondary" onClick={() => setAsking(false)}>Keep working</Button><Button onClick={() => { setShown(true); setAsking(false); }}>Submit</Button></>
      }>You have answered {done} of {samples.length} questions.</Dialog>
    </>
  );
}
