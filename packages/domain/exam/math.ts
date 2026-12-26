/**
 * Reads the plain mathematical notation used in the source papers: x^2, a_(n+1), [[a, b], [c, d]] and
 * determinants written |[a, b], [c, d]|. Anything that does not match exactly is left as written.
 */
export type Node = string | { sup: Node[] } | { sub: Node[] } | { matrix: Node[][][]; kind: 'matrix' | 'det' };

const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
/** The index of the bracket that closes the one at `at`, or -1. */
function closing(s: string, at: number): number {
  const open = s[at], close = pairs[open];
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    if (s[i] === open) depth++;
    else if (s[i] === close && --depth === 0) return i;
  }
  return -1;
}
function split(s: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if ('([{'.includes(s[i])) depth++;
    else if (')]}'.includes(s[i])) depth--;
    else if (s[i] === ',' && depth === 0) { out.push(s.slice(from, i).trim()); from = i + 1; }
  }
  out.push(s.slice(from).trim());
  return out;
}
/** "[a, b], [c, d]" as rows of cells, or null if it is anything else. */
function rows(s: string): string[][] | null {
  const parts = split(s);
  if (parts.length < 2 || !parts.every(p => p.startsWith('[') && closing(p, 0) === p.length - 1)) return null;
  const out = parts.map(p => split(p.slice(1, -1)));
  return out.every(r => r.length === out[0].length && r.every(Boolean)) ? out : null;
}

export function parseMath(s: string): Node[] {
  const out: Node[] = [];
  let text = '';
  const flush = () => { if (text) { out.push(text); text = ''; } };
  const matrix = (cells: string[][], kind: 'matrix' | 'det') => { flush(); out.push({ kind, matrix: cells.map(r => r.map(parseMath)) }); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '[' && s[i + 1] === '[') {
      const end = closing(s, i), cells = end > 0 ? rows(s.slice(i + 1, end)) : null;
      if (cells) { matrix(cells, 'matrix'); i = end; continue; }
    }
    if (c === '|' && s[i + 1] === '[') {
      const end = s.indexOf(']|', i + 1), cells = end > 0 ? rows(s.slice(i + 1, end + 1)) : null;
      if (cells) { matrix(cells, 'det'); i = end + 1; continue; }
    }
    if ((c === '^' || c === '_') && i > 0) {
      let body = '', end = i;
      if (s[i + 1] === '(') {
        const close = closing(s, i + 1);
        if (close > 0) { body = s.slice(i + 2, close); end = close; }
      } else {
        const m = /^[−-]?(\d+|[A-Za-z]{1,2}(?![A-Za-z])|[A-Za-zα-ω])/.exec(s.slice(i + 1));
        if (m) { body = m[0]; end = i + m[0].length; }
      }
      if (body) {
        flush();
        out.push(c === '^' ? { sup: parseMath(body) } : { sub: parseMath(body) });
        i = end;
        continue;
      }
    }
    text += c;
  }
  flush();
  return out;
}
