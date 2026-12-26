import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loading, Problem } from '@ui';
import { loadBank, type Bank } from './solver/bank';

/** Shows a screen once the question index is here, with a retry if it does not arrive. */
export function Loaded({ children }: { children: (bank: Bank) => ReactNode }) {
  const [bank, setBank] = useState<Bank>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); loadBank().then(setBank, () => setFailed(true)); }, []);
  useEffect(load, [load]);
  if (failed) return <Problem title="The questions did not load" onRetry={load}>Check your connection. Your saved progress is safe.</Problem>;
  return bank ? children(bank) : <Loading label="Loading questions" />;
}
