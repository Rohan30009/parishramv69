import type { ReactNode } from 'react';

interface Props { number: number; total: number; source: string; estimated?: boolean; text?: string;
  /** Laid-out question text, used instead of `text`. */
  body?: ReactNode; children: ReactNode; footer?: ReactNode }

export function QuestionCard({ number, total, source, estimated, text, body, children, footer }: Props) {
  return (
    <article aria-label={`Question ${number} of ${total}`} className="rounded-xl border border-line bg-white p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-mute">
        <span className="font-semibold text-ink">Question {number} <span className="font-normal text-mute">of {total}</span></span>
        <span>{source}</span>
        {estimated && <span className="rounded bg-flag-soft px-2 py-0.5 font-medium text-flag">Best estimated answer, not an official key</span>}
      </header>
      {body ?? <p className="mb-5 mt-4 max-w-[70ch] whitespace-pre-line break-words text-[17px] leading-7">{text}</p>}
      {children}
      {footer && <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">{footer}</footer>}
    </article>
  );
}
