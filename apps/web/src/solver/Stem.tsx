import { cleanText, notesFor, parseStem, type Entry, type Parsed } from '../../../../packages/domain/questions/format';
import type { Q } from './bank';
import { Blocks, QuestionText } from '../exam/Content';

const Rows = ({ items }: { items: Entry[] }) => (
  <ul className="grid gap-1.5">
    {items.map((x, i) => <li key={i} className="flex gap-2"><span className="shrink-0 font-semibold">{x.label}</span><span className="min-w-0 whitespace-pre-line break-words">{x.text}</span></li>)}
  </ul>
);
const Line = ({ children }: { children?: string }) => (children ? <p className="whitespace-pre-line break-words">{children}</p> : null);

function Body({ p }: { p: Parsed }) {
  if (p.type === 'matching') return (
    <>
      <Line>{p.intro}</Line>
      <div role="group" aria-label="Matching lists" className="grid gap-3 sm:grid-cols-2">
        {p.columns!.map((c, i) => <div key={i} className="rounded-lg border border-line p-3"><p className="mb-1.5 text-sm font-semibold">{p.headers![i]}</p><Rows items={c} /></div>)}
      </div>
      <Line>{p.tail}</Line>
    </>
  );
  if (p.items) return <><Line>{p.intro}</Line><Rows items={p.items} /><Line>{p.tail}</Line></>;
  return <Line>{p.text || 'Question text unavailable.'}</Line>;
}

const safe = (path: unknown) => (typeof path === 'string' && /^assets\/papers\/[\w/-]+\.(png|jpg)$/.test(path) ? '../' + path : null);

export function Stem({ q }: { q: Q }) {
  if (q.pack) return (
    <div data-stem className="mb-4 mt-3 grid max-w-[75ch] gap-3 text-[16.5px] leading-7">
      {q.stimulus && <div className="rounded-lg border border-line bg-page p-3 text-[15.5px] leading-7"><p className="mb-1.5 text-[13px] font-semibold text-mute">Shared information</p><Blocks blocks={q.stimulus} packId={q.pack} /></div>}
      <QuestionText stem={q.stem} blocks={q.blocks} packId={q.pack} />
    </div>
  );
  const { quarantined, reason, notes } = notesFor(q);
  const figure = safe(q.figure), page = safe(q.paperSourceImage);
  return (
    <div data-stem className="mb-4 mt-3 grid max-w-[75ch] gap-2.5 text-[16.5px] leading-7">
      {quarantined ? (
        <>
          <p role="status" className="rounded-lg bg-flag-soft p-3 text-sm text-flag"><strong>Transcription review required.</strong> {reason}</p>
          <details><summary className="cursor-pointer text-sm font-medium">View original text (unverified)</summary><Line>{cleanText(q.stem)}</Line></details>
        </>
      ) : <Body p={parseStem(q.stem)} />}
      {figure && <img className="max-w-full" src={figure} alt="Source diagram" />}
      {notes.map(n => <p key={n} className="text-[13px] text-mute">{n}</p>)}
      {page && <details open={q.paperUnscored}><summary className="cursor-pointer text-sm font-medium text-brand-bright">View original booklet page</summary><img className="mt-2 w-full rounded border border-line" loading="lazy" src={page} alt={`Original booklet page containing question ${q.paperPosition}`} /></details>}
    </div>
  );
}
