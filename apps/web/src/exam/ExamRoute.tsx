/** #/exam/<pack>/<paper>: instructions, the test itself, then the result and review. */
import { useCallback, useEffect, useState } from 'react';
import { buttonClass, Loading, Problem } from '@ui';
import { readActive, readAttempts, type Active } from '../../../../packages/data/student/exam-store';
import type { Pack, Paper } from '../../../../packages/domain/exam/types';
import { shared } from '../solver/store';
import { findPaper, loadContent, type Content } from './packs';
import { Instructions } from './Instructions';
import { FocusedRunner } from './Focused';
import { SectionalRunner } from './Sectional';
import { Results } from './Results';
import { begin } from './begin';

export interface Loaded { pack: Pack; paper: Paper; content: Content }

export default function ExamRoute({ address }: { address: string }) {
  const [path, query] = address.split('?'), [, , packId, paperId] = path.split('/');
  const wanted = new URLSearchParams(query).get('attempt');
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState('');
  const [active, setActive] = useState<Active>();
  const [error, setError] = useState('');

  const readSaved = useCallback(() => {
    try { setActive(readActive(shared.SukaphaStore)[paperId]); }
    catch { setError('Your saved test could not be read. It has not been changed.'); }
  }, [paperId]);
  const load = useCallback(() => {
    setFailed('');
    findPaper(packId, paperId)
      .then(async ({ pack, paper }) => { setLoaded({ pack, paper, content: await loadContent(pack.id, paper.id) }); readSaved(); })
      .catch(e => setFailed(e instanceof Error && e.message.startsWith('This paper') ? e.message : 'Check your connection. Your saved progress is safe.'));
  }, [packId, paperId, readSaved]);
  useEffect(load, [load]);

  if (failed) return <Problem title="This test did not load" onRetry={load}>{failed}</Problem>;
  if (!loaded || loaded.paper.id !== paperId) return <Loading label="Loading the paper" />;
  const done = (id: string) => { setActive(undefined); window.location.hash = `#/exam/${packId}/${paperId}?attempt=${encodeURIComponent(id)}`; };

  const attempt = wanted ? readAttempts(shared.SukaphaStore).find(a => a.id === wanted && a.paperId === paperId) : undefined;
  if (wanted) {
    return attempt ? <Results loaded={loaded} attempt={attempt} query={query} />
      : <><Problem title="That result is not saved here">It may have been cleared from this browser.</Problem><a className={`${buttonClass('secondary')} mt-4`} href={`#/exam/${packId}/${paperId}`}>Go to the paper</a></>;
  }
  if (active) {
    const Runner = active.kind === 'sectional' ? SectionalRunner : FocusedRunner;
    return <Runner key={active.startedAt} loaded={loaded} saved={active} onDone={done} onReload={readSaved} />;
  }
  return (
    <>
      {error && <div className="mb-4"><Problem title="Please check this">{error}</Problem></div>}
      <Instructions loaded={loaded} onStart={() => {
        try { setActive(begin(loaded)); setError(''); }
        catch { readSaved(); setError('The test could not be started. Browser storage may be full or blocked. Free some space and try again.'); }
      }} />
    </>
  );
}
