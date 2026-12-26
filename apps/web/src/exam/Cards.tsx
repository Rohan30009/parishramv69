/** Every pack paper, with where the student has got to. */
import { buttonClass } from '@ui';
import { readActive, readAttempts } from '../../../../packages/data/student/exam-store';
import { showMarks } from '../../../../packages/domain/exam/score';
import { totals, type Pack } from '../../../../packages/domain/exam/types';
import { shared } from '../solver/store';

function saved() {
  try { return { active: readActive(shared.SukaphaStore), attempts: readAttempts(shared.SukaphaStore) }; }
  catch { return { active: {}, attempts: [] }; }
}

export function ExamCards({ packs }: { packs: Pack[] }) {
  const { active, attempts } = saved() as ReturnType<typeof saved> & { active: Record<string, unknown> };
  return (
    <>
      {packs.map(pack => (
        <section key={pack.id} aria-labelledby={`pack-${pack.id}`} className="mt-9">
          <h2 id={`pack-${pack.id}`} className="text-lg font-semibold">{pack.authority}: {[pack.exam, pack.stage, pack.subject].filter(Boolean).join(' · ')}</h2>
          <p className="text-[14px] text-mute">{pack.verification}</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {pack.papers.map(p => {
              const all = totals(pack), mine = attempts.filter(a => a.paperId === p.id), last = mine[0], open = !!active[p.id];
              const href = `#/exam/${pack.id}/${p.id}`;
              return (
                <li key={p.id} data-pack-paper={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="font-medium">{p.title}</p>
                    <p className="text-[13px] text-mute">{all.questions} questions, {all.marks} marks, {all.minutes} minutes, {pack.marking.label}</p>
                    <p className="text-[13px] text-mute">{open ? 'In progress: the clock is running' : last ? `Attempted ${mine.length === 1 ? 'once' : `${mine.length} times`}; last score ${showMarks(last.summary.score)} of ${showMarks(last.summary.max)}` : 'Not attempted'}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {last && !open && <a className={buttonClass('quiet')} href={`${href}?attempt=${encodeURIComponent(last.id)}`} aria-label={`View results: ${p.title}`}>View Results</a>}
                    <a className={buttonClass('secondary')} href={href} aria-label={`${open ? 'Resume' : last ? 'Reattempt' : 'Start mock test'}: ${p.title}`}>{open ? 'Resume' : last ? 'Reattempt' : 'Start Mock Test'}</a>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
