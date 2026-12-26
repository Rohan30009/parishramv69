/** A very small schema builder: one definition gives both the TypeScript type and the check run on read. */
export interface Schema<T> { check(value: unknown, path: string, errors: string[]): void; optional?: true; readonly type?: T }
export type Infer<S> = S extends Schema<infer T> ? T : never;

type Shape = Record<string, Schema<unknown>>;
type OptionalKeys<S extends Shape> = { [K in keyof S]: S[K] extends { optional: true } ? K : never }[keyof S];
type Flat<T> = { [K in keyof T]: T[K] };
export type ObjectOf<S extends Shape> = Flat<
  { [K in Exclude<keyof S, OptionalKeys<S>>]: Infer<S[K]> } & { [K in OptionalKeys<S>]?: Infer<S[K]> }>;

const rule = <T>(test: (v: unknown) => boolean, expected: string): Schema<T> => ({
  check(v, path, errors) { if (!test(v)) errors.push(`${path}: expected ${expected}`); },
});
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const text = rule<string>(v => typeof v === 'string', 'text');
export const name = rule<string>(v => typeof v === 'string' && v.trim().length > 0, 'non-empty text');
export const num = rule<number>(v => typeof v === 'number' && Number.isFinite(v), 'a number');
export const count = rule<number>(v => Number.isInteger(v) && (v as number) >= 0, 'a whole number, 0 or more');
export const positive = rule<number>(v => typeof v === 'number' && Number.isFinite(v) && v > 0, 'a number above 0');
export const bool = rule<boolean>(v => typeof v === 'boolean', 'true or false');
export const anything = rule<unknown>(v => v !== undefined, 'a value');
export const isoDate = rule<string>(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v), 'a date');
export const isoDateTime = rule<string>(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/.test(v), 'a UTC time');

export const lit = <const V extends readonly (string | number | boolean | null)[]>(...values: V): Schema<V[number]> =>
  rule(v => values.includes(v as V[number]), `one of ${values.join(', ')}`);
export const opt = <T>(s: Schema<T>): Schema<T> & { optional: true } => ({ check: s.check, optional: true });
export const nullable = <T>(s: Schema<T>): Schema<T | null> => ({ check(v, p, e) { if (v !== null) s.check(v, p, e); } });
export const list = <T>(s: Schema<T>, min = 0): Schema<T[]> => ({
  check(v, p, e) {
    if (!Array.isArray(v) || v.length < min) e.push(`${p}: expected a list${min ? ` of at least ${min}` : ''}`);
    else v.forEach((x, i) => s.check(x, `${p}[${i}]`, e));
  },
});
export const map = <T>(s: Schema<T>): Schema<Record<string, T>> => ({
  check(v, p, e) { if (!isRecord(v)) e.push(`${p}: expected an object`); else for (const [k, x] of Object.entries(v)) s.check(x, `${p}.${k}`, e); },
});
/** Unknown properties are errors, so nothing slips through unnamed. */
export const obj = <S extends Shape>(shape: S): Schema<ObjectOf<S>> => ({
  check(v, p, e) {
    if (!isRecord(v)) { e.push(`${p}: expected an object`); return; }
    for (const [k, s] of Object.entries(shape)) {
      if (v[k] === undefined) { if (!s.optional) e.push(`${p}.${k}: missing`); }
      else s.check(v[k], `${p}.${k}`, e);
    }
    for (const k of Object.keys(v)) if (!Object.hasOwn(shape, k) && v[k] !== undefined) e.push(`${p}.${k}: not part of this record`);
  },
});
export const oneOf = <S extends Schema<unknown>[]>(...options: S): Schema<Infer<S[number]>> => ({
  check(v, p, e) {
    const tries = options.map(o => { const found: string[] = []; o.check(v, p, found); return found; });
    if (tries.every(t => t.length)) e.push(...tries.reduce((a, b) => (b.length < a.length ? b : a)));
  },
});

export function problems<T>(schema: Schema<T>, value: unknown, label = 'record'): string[] {
  const errors: string[] = [];
  schema.check(value, label, errors);
  return errors;
}
export function read<T>(schema: Schema<T>, value: unknown, label = 'record'): T {
  const errors = problems(schema, value, label);
  if (errors.length) throw new Error(`Invalid ${label}: ${errors.slice(0, 5).join('; ')}${errors.length > 5 ? ` (and ${errors.length - 5} more)` : ''}`);
  return value as T;
}
