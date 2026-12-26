/** Quick Recall, Concept Recall and the saved collections in one place. */
import { useEffect, useMemo, useState } from 'react';
import { Button, buttonClass, Loading, Problem } from '@ui';
import { inCollection, mistakeQueue, setMembership, type Collection, type Tracker } from '../../../../packages/domain/revision';
import { survivingId } from '../../../../packages/domain/questions/aliases';
import { KEYS, readKey } from '../../../../packages/data/student/legacy-keys';
import { need, shared, type Bank, type Q } from '../solver/bank';
import { openInSolver, startPractice } from '../solver/sitting';
import { field, n, subjectNames } from '../labels';
import { subjects as allSubjects } from '../flashcards/cards';
import { Marked } from '../flashcards/Flashcard';
import { dueCards } from '../flashcards/data';
import { CardsButton } from '../flashcards/Overlay';

const store = () => shared.SukaphaStore;
const params = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
function readTracker(): Tracker { try { return readKey<Tracker>(store(), KEYS.tracker, {}); } catch { return {}; } }
const readProgress = (key: string): Record<string, any> => { try { return readKey<Record<string, any>>(store(), key, {}); } catch { return {}; } };

export function Revision({ bank }: { bank: Bank }) {
  const [tab, setTab] = useState(params().get('tab') ?? (params().get('module') ? 'notes' : 'queue'));
  const [tracker, setTracker] = useState(readTracker);
  const tabs = [['queue', 'Queue'], ['collections', 'Collections'], ['notes', 'Recall notes']];
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Revision</h1>
      <div role="group" aria-label="Revision section" className="mt-3 flex flex-wrap gap-2">
        {tabs.map(([id, label]) => <Button key={id} look={tab === id ? 'primary' : 'secondary'} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</Button>)}
      </div>
      {tab === 'queue' ? <Queue bank={bank} tracker={tracker} onNotes={() => setTab('notes')} />
        : tab === 'collections' ? <Collections bank={bank} tracker={tracker} onChange={setTracker} />
          : <Notes />}
    </>
  );
}

/** Starts a practice set from these questions. Duplicate records resolve to the one that is served. */
function Practise({ bank, ids, label, collection }: { bank: Bank; ids: string[]; label: string; collection: string }) {
  const [error, setError] = useState('');
  const usable = [...new Set(ids.map(survivingId))].filter(id => bank.itemById.get(id)?.eligible);
  return (
    <span>
      <Button disabled={!usable.length} onClick={() => startPractice(bank, usable, 20, label, collection).then(openInSolver, e => setError(e.message))}>Practise {usable.length > 20 ? '20 of ' : ''}{n(usable.length)}</Button>
      {error && <span role="alert" className="ml-2 text-sm text-wrong">{error}</span>}
    </span>
  );
}

function QuestionList({ bank, rows, action }: { bank: Bank; rows: { id: string; note: string }[]; action?(id: string): React.ReactNode }) {
  const [shown, setShown] = useState(10);
  const [questions, setQuestions] = useState<Map<string, Q>>();
  const [failed, setFailed] = useState(0), [attempt, setAttempt] = useState(0);
  const visible = rows.slice(0, shown), ids = visible.map(r => survivingId(r.id)).filter(id => bank.itemById.has(id));
  useEffect(() => {
    let live = true;
    setFailed(0);
    need(bank, ids).then(() => live && setQuestions(new Map(bank.byId)), () => live && setFailed(1));
    return () => { live = false; };
  }, [bank, ids.join(), attempt]);
  if (failed) return <Problem title="The questions did not load" onRetry={() => setAttempt(attempt + 1)}>Your lists are saved. Try again.</Problem>;
  if (!questions) return <Loading label="Loading questions" />;
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {visible.map(r => {
          const q = questions.get(survivingId(r.id));
          return (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-[280px]">
                <p className="line-clamp-2 text-[15px]">{q?.stem ?? 'This question is no longer in the bank.'}</p>
                <p className="mt-0.5 text-[13px] text-mute">{[q?.exam, q && subjectNames[bank.itemById.get(q.id)!.subjectId], r.note].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex gap-2">{q && <CardsButton target={{ question: q.id }}>Cards</CardsButton>}{action?.(r.id)}</div>
            </li>
          );
        })}
      </ul>
      {rows.length > shown && <Button look="secondary" className="mt-3" onClick={() => setShown(shown + 20)}>Show more ({n(rows.length - shown)} left)</Button>}
    </>
  );
}

function Queue({ bank, tracker, onNotes }: { bank: Bank; tracker: Tracker; onNotes(): void }) {
  const queue = useMemo(() => mistakeQueue(tracker, day), [tracker]);
  const due = dueCards().length;
  const modules = allSubjects().flatMap((s: any) => Object.entries(readProgress(s.storageKey))
    .filter(([, p]: [string, any]) => ['Needs recall', 'Reassessment due', 'Recall recommended'].includes(p?.status))
    .map(([id, p]: [string, any]) => ({ id, subject: s.name, wrong: p.wrongCount ?? 0 }))).sort((a, b) => b.wrong - a.wrong);
  return (
    <div className="mt-5 grid gap-8">
      {due > 0 && <p className="rounded-lg bg-brand-soft p-3">{n(due)} flashcards are due. <a className="font-semibold text-brand underline" href="#/flashcards?deck=due">Review them</a></p>}
      <section aria-labelledby="mistakes">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="mistakes" className="text-lg font-semibold">Questions you got wrong ({n(queue.length)})</h2>
          <Practise bank={bank} ids={queue.map(q => q.id)} label="Revision: mistakes" collection="revision-queue" />
        </div>
        <div className="mt-2">{queue.length ? <QuestionList bank={bank} rows={queue.map(q => ({ id: q.id, note: q.reason }))} /> : <p className="text-mute">No recorded mistakes. They appear here after you answer questions.</p>}</div>
      </section>
      {modules.length > 0 && (
        <section aria-labelledby="notes-due">
          <h2 id="notes-due" className="text-lg font-semibold">Recall notes to revisit ({n(modules.length)})</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {modules.slice(0, 8).map(m => <li key={m.id} className="flex items-center justify-between gap-3 py-2"><a className="font-medium text-brand underline" href={`#/revision?module=${m.id}`} onClick={onNotes}>{m.id}</a><span className="text-[13px] text-mute">{m.subject} · {m.wrong} wrong</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

const scopes = [['all', 'All questions'], ['no_assam', 'All except Assam-specific'], ['upsc', 'UPSC papers']];
function Collections({ bank, tracker, onChange }: { bank: Bank; tracker: Tracker; onChange(t: Tracker): void }) {
  const [which, setWhich] = useState<Collection>('revise');
  const [scope, setScope] = useState('all');
  const [error, setError] = useState('');
  const inScope = (id: string) => { const item = bank.itemById.get(survivingId(id)); return scope === 'all' || (!!item && (scope === 'upsc' ? item.family === 'upsc' : !item.regions.includes('assam'))); };
  const ids = (c: Collection) => inCollection(tracker, c).filter(inScope);
  function remove(id: string) {
    try {
      // Read again: another tab may have saved since this screen opened.
      const next = setMembership(readKey<any>(store(), KEYS.tracker, {}), id, which, false, new Date().toISOString());
      store().setItem(KEYS.tracker, JSON.stringify(next)); onChange(next);
    } catch { setError('That change could not be saved.'); }
  }
  const names: Record<Collection, string> = { revise: 'Revise', critical: 'Critical', wrong: 'Wrong' };
  return (
    <div className="mt-5">
      <label className="block max-w-xs text-[13px] text-mute">Questions from<select className={field} value={scope} onChange={e => setScope(e.target.value)}>{scopes.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <div role="group" aria-label="Collection" className="mt-3 flex flex-wrap items-center gap-2">
        {(['revise', 'critical', 'wrong'] as const).map(c => <Button key={c} look={which === c ? 'primary' : 'secondary'} aria-pressed={which === c} onClick={() => setWhich(c)}>{names[c]} ({n(ids(c).length)})</Button>)}
        <span className="ml-auto"><Practise bank={bank} ids={ids(which)} label={`Revision: ${names[which]}`} collection={which} /></span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-wrong">{error}</p>}
      <div className="mt-3">{ids(which).length ? <QuestionList key={which + scope} bank={bank} rows={ids(which).map(id => ({ id, note: '' }))} action={id => <Button look="quiet" onClick={() => remove(id)}>Remove</Button>} />
        : <p className="text-mute">Nothing in {names[which]} yet. {which === 'wrong' ? 'Wrong answers are added for you.' : 'Add questions from the question bank.'}</p>}</div>
    </div>
  );
}

interface Module { id: string; title: string; subjectId: string; body: Record<string, any> }
const isRead = (p: any) => !!p?.readingCompleted;

/** One reader for every recall module, reading and writing the same progress the old readers use. */
function Notes() {
  const subjects = allSubjects();
  const asked = params().get('module');
  const [subject, setSubject] = useState(() => subjects.find(s => asked?.startsWith((s as any).modulePrefix))?.id ?? subjects[0].id);
  const [modules, setModules] = useState<{ id: string; list?: Module[]; failed?: boolean }>({ id: '' });
  const [open, setOpen] = useState(asked ?? '');
  const [, setTick] = useState(0), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setModules({ id: subject });
    shared.SukaphaStore.fetchJSON(`../content/recall/${subject}.json`).then(list => live && setModules({ id: subject, list }), () => live && setModules({ id: subject, failed: true }));
    return () => { live = false; };
  }, [subject, attempt]);
  useEffect(() => {
    const change = () => { const m = params().get('module'); if (!m) return; setOpen(m); const s = subjects.find(s => m.startsWith((s as any).modulePrefix)); if (s) setSubject(s.id); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const key = subjects.find(s => s.id === subject)!.storageKey, progress = readProgress(key);
  const list = modules.id === subject ? modules.list : undefined;
  const module = list?.find(m => m.id === open);
  return (
    <div className="mt-5">
      <label className="block max-w-xs text-[13px] text-mute">Subject<select className={field} value={subject} onChange={e => { setSubject(e.target.value); setOpen(''); }}>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      {modules.failed ? <div className="mt-4"><Problem title="The notes did not load" onRetry={() => setAttempt(attempt + 1)}>Check your connection.</Problem></div>
        : !list ? <div className="mt-4"><Loading label="Loading notes" /></div>
          : module ? <Reader key={module.id} module={module} storageKey={key} onBack={() => setOpen('')} onRead={() => setTick(t => t + 1)} />
            : (
              <>
                <p className="mt-3 text-[13px] text-mute">{list.filter(m => isRead(progress[m.id])).length} of {list.length} read. Reading a note or answering its questions does not by itself show mastery.</p>
                <ul className="mt-2 divide-y divide-line border-y border-line">
                  {list.map(m => <li key={m.id}><button type="button" data-module={m.id} onClick={() => setOpen(m.id)} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:underline">
                    <span className="min-w-0">{m.title}</span><span className="shrink-0 text-[13px] text-mute">{isRead(progress[m.id]) ? 'Read' : ['Needs recall', 'Reassessment due', 'Recall recommended'].includes(progress[m.id]?.status) ? 'Needs recall' : 'Not read'}</span></button></li>)}
                </ul>
              </>
            )}
    </div>
  );
}

const Text = ({ children }: { children: string }) => <p className="whitespace-pre-line"><Marked text={String(children)} /></p>;
/** A few notes hold a half-converted record instead of a sentence. They are counted, not shown. */
const damaged = (t: unknown) => /\{'|'\}|Unresolved booklet item/.test(JSON.stringify(t));

function Reader({ module, storageKey, onBack, onRead }: { module: Module; storageKey: string; onBack(): void; onRead(): void }) {
  const [mode, setMode] = useState<'quick' | 'concept' | 'sources'>('quick');
  const [read, setRead] = useState(() => isRead(readProgress(storageKey)[module.id]));
  const [error, setError] = useState('');
  const levels = module.body.reading_levels ?? {}, c = levels.concept_revision ?? {}, sources = levels.source_reference?.sources ?? [];
  const traps: any[] = (c.traps ?? []).filter((t: unknown) => !damaged(t)), hidden = (c.traps ?? []).length - traps.length;
  function markRead() {
    try {
      const all = readKey<Record<string, any>>(store(), storageKey, {}), old = all[module.id] ?? { status: 'Not started', wrongCount: 0, rightCount: 0 };
      const polity = storageKey.includes('polity'), dated = /economy|geography/.test(storageKey) ? 'lastUpdated' : 'updatedAt';
      all[module.id] = { ...old, readingCompleted: true, status: polity || /economy|geography/.test(storageKey) ? (old.masteryDemonstrated ? 'Mastered' : 'Reading completed') : old.status === 'Not started' ? 'Read' : old.status, [dated]: new Date().toISOString() };
      store().setItem(storageKey, JSON.stringify(all)); setRead(true); onRead();
    } catch { setError('Your reading could not be saved.'); }
  }
  const h2 = 'mt-5 text-[15px] font-semibold';
  return (
    <article className="mt-4" aria-label={module.title}>
      <Button look="quiet" onClick={onBack}>All notes in this subject</Button>
      <h2 className="mt-1 text-xl font-bold">{module.title}</h2>
      <p className="text-[13px] text-mute">{module.body.parent_topic_title}</p>
      <div role="group" aria-label="Reading mode" className="mt-3 flex flex-wrap gap-2">
        {([['quick', 'Quick Recall'], ['concept', 'Concept Recall'], ['sources', 'Sources']] as const).map(([v, l]) => <Button key={v} look={mode === v ? 'primary' : 'secondary'} aria-pressed={mode === v} onClick={() => setMode(v)}>{l}</Button>)}
      </div>
      <div className="mt-4 max-w-[70ch] text-[15.5px] leading-7">
        {mode === 'quick' && <>
          <Text>{levels.quick_recall ?? 'No quick summary is written for this module.'}</Text>
          {(c.active_recall ?? []).length > 0 && <><h3 className={h2}>Check yourself</h3>{c.active_recall.map((a: any, i: number) => <details key={i} className="mt-2 rounded-lg border border-line bg-white p-3"><summary className="cursor-pointer font-medium"><Marked text={a.question} /></summary><div className="mt-1"><Text>{a.answer}</Text></div></details>)}</>}
        </>}
        {mode === 'concept' && <>
          {(c.sections ?? []).map((s: any, i: number) => <section key={i}><h3 className={h2}>{s.heading}</h3><Text>{s.text}</Text></section>)}
          {(c.comparison_tables ?? []).map((t: any, i: number) => <div key={i} className="mt-4 overflow-x-auto" tabIndex={0} role="group" aria-label={t.title ?? 'Comparison table'}>{t.title && <h3 className="font-semibold">{t.title}</h3>}
            <table className="mt-1 w-full text-[14px]"><thead><tr>{(t.headers ?? []).map((h: string) => <th key={h} className="border border-line bg-brand-soft px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{(t.rows ?? []).map((r: string[], j: number) => <tr key={j}>{r.map((x, k) => <td key={k} className="border border-line px-2 py-1 align-top"><Marked text={String(x)} /></td>)}</tr>)}</tbody></table></div>)}
          {/* Diagrams are part of the project's own content files. */}
          {(c.diagrams ?? []).map((d: any, i: number) => <figure key={i} className="mt-4"><figcaption className="font-semibold">{d.title}</figcaption><div className="max-w-full overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: d.svg ?? '' }} />{d.caption && <p className="text-[13px] text-mute">{d.caption}</p>}</figure>)}
          {(c.essential_facts ?? []).length > 0 && <><h3 className={h2}>Facts to remember</h3><ul className="list-disc pl-5">{c.essential_facts.map((f: string, i: number) => <li key={i}><Marked text={f} /></li>)}</ul></>}
          {traps.length > 0 && <><h3 className={h2}>Common traps</h3><ul className="grid gap-2">{traps.map((t: any, i: number) => <li key={i}><p><strong>Mistake:</strong> <Marked text={t.misconception ?? ''} /></p><p><strong>Correction:</strong> <Marked text={t.correction ?? ''} /></p></li>)}</ul></>}
          {hidden > 0 && <p className="mt-2 text-[13px] text-mute">{hidden} trap {hidden === 1 ? 'note is' : 'notes are'} not shown because the stored text is damaged.</p>}
        </>}
        {mode === 'sources' && (sources.length ? <ul className="grid gap-2">{sources.map((s: any, i: number) => <li key={i}><strong>{s.title}</strong> {s.reference} {/^https:\/\//.test(s.url ?? '') && <a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">Open source</a>}</li>)}</ul> : <p>No sources are listed for this module.</p>)}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-wrong">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-4">
        <Button disabled={read} onClick={markRead}>{read ? 'Marked as read' : 'Mark as read'}</Button>
        <a className={buttonClass('secondary')} href={`#/flashcards?module=${module.id}`}>Study its flashcards</a>
        <CardsButton target={{ module: module.id }} />
      </div>
    </article>
  );
}
