import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button, Dialog, Loading } from '@ui';
import type { AccountConfig } from '../../../../packages/data/remote/supabase';
import { readState, turnOff, turnOn, type SyncState } from '../../../../packages/data/sync/engine';
import { alone, client, env, loadConfig, syncNow } from './client';

const field = 'mt-1 block min-h-11 w-full max-w-sm rounded-lg border border-line bg-white px-3 text-base';
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function Account() {
  const [config, setConfig] = useState<AccountConfig | null | undefined>();
  useEffect(() => { void loadConfig().then(setConfig); }, []);
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">Account and sync</h1>
      {config === undefined ? <Loading label="Checking accounts" />
        : config === null ? <p className="mt-3 max-w-prose text-mute">Accounts are not switched on for this copy of the site. Everything works without one, and your progress stays in this browser.</p>
          : <Signed config={config} />}
    </>
  );
}

function Signed({ config }: { config: AccountConfig }) {
  const [a] = useState(() => client(config));
  const [who, setWho] = useState(a.current);
  const [state, setState] = useState<SyncState | null | undefined>();
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [erase, setErase] = useState(false);
  const refresh = useCallback(async () => setState((await readState((await env()).db)) ?? null), []);
  useEffect(() => { void refresh().catch(() => setMessage('This browser will not open its database, so sync cannot be used here.')); }, [refresh]);

  async function run(job: () => Promise<unknown>, done = '') {
    setBusy(true); setMessage('');
    try { await job(); setMessage(done); }
    catch (e) { setMessage(!navigator.onLine || e instanceof TypeError ? 'The account server could not be reached. Your work is saved in this browser and will be sent later.' : (e as Error).message); }
    finally { setBusy(false); setWho(a.current()); await refresh().catch(() => undefined); }
  }
  const submit = (job: () => Promise<unknown>) => (e: FormEvent) => { e.preventDefault(); void run(job); };
  const enable = (upload: boolean) => run(async () => {
    await alone(async () => turnOn(await env(), who!.userId, upload));
    await syncNow(config);
  }, 'Sync is on.');

  return (
    <div className="mt-4 max-w-prose">
      <p role="status" className="min-h-6 font-medium">{busy ? 'Working…' : message}</p>
      {!who && !sentTo && (
        <form onSubmit={submit(async () => { await a.sendCode(email.trim()); setSentTo(email.trim()); })} className="mt-2">
          <p className="text-mute">Sign in to keep your progress on more than one device. We email you a one-time code; there is no password. You can carry on without an account.</p>
          <label className="mt-4 block font-medium">Email address<input className={field} type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <Button type="submit" className="mt-3" disabled={busy}>Email me a code</Button>
        </form>
      )}
      {!who && sentTo && (
        <form onSubmit={submit(async () => { await a.verifyCode(sentTo, code.trim()); setSentTo(''); setCode(''); })} className="mt-2">
          <label className="block font-medium">Code sent to {sentTo}<input className={field} inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value)} /></label>
          <div className="mt-3 flex gap-3"><Button type="submit" disabled={busy}>Sign in</Button><Button look="quiet" onClick={() => setSentTo('')}>Use a different address</Button></div>
        </form>
      )}
      {who && state !== undefined && (
        <div className="mt-2">
          <p>Signed in as <strong>{who.email}</strong>.</p>
          {state?.user !== who.userId ? (
            <section className="mt-4 rounded-xl border border-line bg-white p-5">
              <h2 className="text-lg font-semibold">Should the progress already in this browser go to your account?</h2>
              <p className="mt-2 text-mute">If someone else has studied in this browser, choose to keep it here. Either way, nothing is removed from this browser.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={() => void enable(true)} disabled={busy}>Upload it and sync</Button>
                <Button look="secondary" onClick={() => void enable(false)} disabled={busy}>Keep it here, sync only new work</Button>
              </div>
            </section>
          ) : (
            <>
              <p className="mt-2 text-mute">{state.lastSyncedAt ? `Last synced ${when(state.lastSyncedAt)}.` : 'Not synced yet.'} {state.outbox.length ? `${state.outbox.length} changes are waiting to be sent.` : ''}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={() => void run(() => syncNow(config), 'Up to date.')} disabled={busy}>Sync now</Button>
                <Button look="secondary" onClick={() => void run(async () => alone(async () => turnOff((await env()).db)), 'Sync is off. This browser keeps all your progress.')} disabled={busy}>Turn sync off</Button>
              </div>
              {state.replaced.length > 0 && (
                <details className="mt-6">
                  <summary className="min-h-11 cursor-pointer py-2 font-medium">Earlier note versions replaced by a newer one ({state.replaced.length})</summary>
                  <ul className="mt-2 divide-y divide-line">{state.replaced.map((r, i) => <li key={i} className="whitespace-pre-wrap py-3"><span className="block text-sm text-mute">{r.key === 'quick' ? 'Quick note' : `Note on ${r.key}`}</span>{r.text}</li>)}</ul>
                </details>
              )}
            </>
          )}
          <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-4">
            <Button look="quiet" onClick={() => { a.signOut(); setWho(null); setMessage('Signed out. This browser keeps all your progress.'); }}>Sign out</Button>
            <Button look="quiet" onClick={() => setErase(true)}>Delete the copy in my account</Button>
          </div>
          <Dialog open={erase} title="Delete your synced progress?" onClose={() => setErase(false)} actions={<>
            <Button look="secondary" onClick={() => setErase(false)}>Cancel</Button>
            <Button onClick={() => { setErase(false); void run(async () => { await alone(async () => turnOff((await env()).db)); await a.deleteSyncedData(); }, 'The copy in your account is deleted and sync is off.'); }}>Delete it</Button>
          </>}>This removes the progress held by the account server and cannot be undone. This browser keeps its copy.</Dialog>
        </div>
      )}
    </div>
  );
}
