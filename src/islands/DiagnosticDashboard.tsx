/** Additive read-only diagnostic attempt viewer. The legacy runner remains authoritative. */
import { useMemo, useState } from 'react';
import { useParishramState } from '../hooks/useParishramState';
import {
  createDiagnosticViewModel,
  type DiagnosticTestKey,
} from '../../engine/diagnostic-view-model';

const panel: React.CSSProperties = {
  border: '1px solid #286d5b', borderRadius: 12, background: '#172725',
  color: '#fff', padding: 16,
};
const muted: React.CSSProperties = { color: '#c8ded6', fontSize: 13 };
const buttonStyle: React.CSSProperties = {
  background: '#263b37', color: '#fff', border: '1px solid #528879',
  borderRadius: 6, padding: '7px 12px', cursor: 'pointer',
};
const testNames: Record<DiagnosticTestKey, string> = { adre: 'ADRE', apsc: 'APSC' };

export default function DiagnosticDashboard() {
  // Subscribe to the existing read-only state snapshot without writing to it.
  const snapshot = useParishramState();
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<DiagnosticTestKey>('adre');
  const model = useMemo(() => createDiagnosticViewModel(), [snapshot, refresh]);
  const overview = model.attempts[selected];
  const latest = model.latestTest;
  return <section aria-label="React Diagnostic Dashboard comparison" style={panel}>
    <h2 style={{ fontSize: 19, margin: '0 0 8px' }}>React Diagnostic Dashboard (comparison only)</h2>
    <p style={muted}>Completed-attempt viewer only. Start or resume tests, submit answers and access scored reports through the existing diagnostic interface.</p>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      <label style={muted}>Diagnostic{' '}
        <select value={selected} onChange={event => setSelected(event.target.value as DiagnosticTestKey)}
          style={buttonStyle}>
          <option value="adre">ADRE</option>
          <option value="apsc">APSC</option>
        </select>
      </label>
      <button type="button" style={buttonStyle} onClick={() => setRefresh(n => n + 1)}>Refresh saved attempts</button>
    </div>
    {latest && <p style={muted}>Most recently completed: {testNames[latest]}</p>}
    {!overview.attempt ? <p role="status" style={{ color: '#ffcfb3' }}>No valid saved {testNames[selected]} attempt was found. No score or intervention plan can be inferred.</p> : <>
      <h3 style={{ marginBottom: 8 }}>{testNames[selected]} completed attempt</h3>
      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 12 }}>
        <div><dt style={muted}>Attempt ID</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{overview.attempt.attempt_id}</dd></div>
        <div><dt style={muted}>Completed</dt><dd style={{ margin: 0 }}>{overview.attempt.completed_at}</dd></div>
        <div><dt style={muted}>Answered</dt><dd style={{ margin: 0 }}>{overview.answeredCount}</dd></div>
        <div><dt style={muted}>Recorded responses</dt><dd style={{ margin: 0 }}>{overview.responseCount}</dd></div>
        <div><dt style={muted}>Flagged for review</dt><dd style={{ margin: 0 }}>{overview.flaggedCount}</dd></div>
        <div><dt style={muted}>Attempt duration</dt><dd style={{ margin: 0 }}>{overview.attempt.time_used_sec} seconds</dd></div>
        <div><dt style={muted}>Sum of question timings</dt><dd style={{ margin: 0 }}>{overview.totalRecordedSeconds} seconds</dd></div>
      </dl>
      <p style={muted}>Scores, accuracy and academic prescriptions are intentionally not recalculated here. The legacy engine requires its original answer key and assessment context.</p>
    </>}
    <h3 style={{ marginBottom: 8 }}>Academic intervention plan</h3>
    <p style={muted}>No validated diagnostic profile or legacy planner output is supplied to this read-only island. Consult the existing diagnostic report for its evidence-based 14-day plan. This panel does not generate assignments.</p>
  </section>;
}
