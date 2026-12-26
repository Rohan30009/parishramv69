/**
 * The only file that talks to the account server. Sign-in is by a one-time code sent by email:
 * the app never sees or stores a password. The anon key is public by design; row rules protect the data.
 */
import type { KeyValue } from '../student/legacy-keys';
import type { Transport } from '../sync/engine';

export interface AccountConfig { url: string; anonKey: string }
export interface Session { userId: string; email: string; accessToken: string; refreshToken: string; expiresAt: number }
/** Not in the backup list on purpose: a backup file must never carry a sign-in. */
export const SESSION_KEY = 'sukapha_account_v1';

export const enabled = (c: Partial<AccountConfig> | null | undefined): c is AccountConfig => !!c?.url?.startsWith('https://') && !!c.anonKey;

export function account(config: AccountConfig, store: KeyValue, fetcher: typeof fetch = (...a) => fetch(...a)) {
  const base = config.url.replace(/\/+$/, '');
  async function call(path: string, body: unknown, token?: string) {
    const r = await fetcher(base + path, {
      method: 'POST', body: JSON.stringify(body),
      headers: { apikey: config.anonKey, authorization: `Bearer ${token ?? config.anonKey}`, 'content-type': 'application/json' },
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) throw Object.assign(new Error(data?.msg ?? data?.message ?? data?.error_description ?? `The account server said ${r.status}`), { status: r.status });
    return data;
  }
  const current = (): Session | null => { try { return JSON.parse(store.getItem(SESSION_KEY) ?? 'null'); } catch { return null; } };
  const keep = (d: any): Session => {
    const s = { userId: d.user.id, email: d.user.email, accessToken: d.access_token, refreshToken: d.refresh_token, expiresAt: Date.now() + d.expires_in * 1000 };
    store.setItem(SESSION_KEY, JSON.stringify(s));
    return s;
  };
  async function token() {
    let s = current();
    if (!s) throw new Error('Sign in first');
    if (s.expiresAt - Date.now() < 60_000) s = keep(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refreshToken }));
    return s.accessToken;
  }
  const rpc = async (name: string, args: unknown) => call('/rest/v1/rpc/' + name, args, await token());
  const transport: Transport = {
    push: async records => { await rpc('sync_push', { records }); },
    pull: (after, limit) => rpc('sync_pull', { after, max_rows: limit }),
  };
  return {
    current, transport,
    sendCode: (email: string) => call('/auth/v1/otp', { email, create_user: true }),
    verifyCode: async (email: string, code: string) => keep(await call('/auth/v1/verify', { type: 'email', email, token: code })),
    signOut: () => store.removeItem(SESSION_KEY),
    deleteSyncedData: () => rpc('delete_my_data', {}),
  };
}
