/** The words, tables and pictures of a pack question or its shared material. */
import type { Block } from '../../../../packages/domain/exam/types';
import { MathText } from './MathText';

export const picture = (packId: string, file: string) => `../content/packs/${packId}/img/${file}`;

export function Blocks({ blocks, packId }: { blocks: Block[]; packId: string }) {
  return (
    <div className="grid gap-3">
      {blocks.map((b, i) =>
        b.type === 'text' ? <p key={i}><MathText text={b.text} /></p>
          : b.type === 'image' ? <img key={i} className="max-w-full rounded border border-line" src={picture(packId, b.file)} alt={`${b.alt}. The figures are also given in the text or table beside it.`} />
            : (
              <div key={i} className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Table: ${b.head.join(', ')}`}>
                <table className="border-collapse text-[14px] leading-5">
                  <thead><tr>{b.head.map((h, k) => <th key={k} scope="col" className="border border-line bg-brand-soft px-2.5 py-1.5 text-left font-semibold">{h}</th>)}</tr></thead>
                  <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className="border border-line px-2.5 py-1.5"><MathText text={c} /></td>)}</tr>)}</tbody>
                </table>
              </div>
            ))}
    </div>
  );
}

/** A question's own words, without its shared material. */
export const QuestionText = ({ stem, blocks, packId }: { stem: string; blocks?: Block[]; packId: string }) =>
  blocks ? <Blocks blocks={blocks} packId={packId} /> : <p><MathText text={stem} /></p>;
