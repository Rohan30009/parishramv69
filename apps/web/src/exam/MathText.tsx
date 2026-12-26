import { Fragment } from 'react';
import { parseMath, type Node } from '../../../../packages/domain/exam/math';

function render(nodes: Node[]) {
  return nodes.map((n, i) => {
    if (typeof n === 'string') return <Fragment key={i}>{n}</Fragment>;
    if ('sup' in n) return <sup key={i} className="text-[0.75em]">{render(n.sup)}</sup>;
    if ('sub' in n) return <sub key={i} className="text-[0.75em]">{render(n.sub)}</sub>;
    const det = n.kind === 'det';
    return (
      <span key={i} role="math" aria-label={`${det ? 'determinant' : 'matrix'}: ${n.matrix.map((r, k) => `row ${k + 1}, ${r.map(plain).join(', ')}`).join('; ')}`}
        className={`mx-1 my-1 inline-block max-w-full overflow-x-auto px-1.5 align-middle ${det ? 'border-x-2 border-current' : 'relative rounded-[6px] border-x-2 border-current'}`}>
        <span aria-hidden="true" className="inline-table text-center">
          {n.matrix.map((r, k) => <span key={k} className="table-row">{r.map((c, j) => <span key={j} className="table-cell whitespace-nowrap px-2 py-0.5">{render(c)}</span>)}</span>)}
        </span>
      </span>
    );
  });
}
const plain = (nodes: Node[]): string => nodes.map(n => (typeof n === 'string' ? n : 'sup' in n ? ` to the power ${plain(n.sup)}` : 'sub' in n ? ` sub ${plain(n.sub)}` : 'matrix')).join('');

/** Text from a paper, with powers, subscripts and matrices laid out. Line breaks are kept. */
export const MathText = ({ text, className = '' }: { text: string; className?: string }) =>
  <span className={`whitespace-pre-line break-words ${className}`}>{render(parseMath(text))}</span>;
