import { useId, type ReactNode } from 'react';

export interface Option { key: string; text: ReactNode }
interface Props {
  options: Option[];
  picked?: string;
  /** Set once the answer may be shown. Until then nothing hints at it. */
  answer?: string;
  onPick: (key: string) => void;
}

/** The choices as real radio buttons, so arrow keys, screen readers and touch all work. */
export function OptionList({ options, picked, answer, onPick }: Props) {
  const name = useId();
  return (
    <fieldset className="grid gap-2.5">
      <legend className="sr-only">Options</legend>
      {options.map(o => {
        const chosen = picked === o.key, right = answer === o.key, wrong = answer !== undefined && chosen && !right;
        const look = right ? 'border-right bg-right-soft' : wrong ? 'border-wrong bg-wrong-soft'
          : chosen ? 'border-brand bg-brand-soft' : 'border-line bg-white hover:border-brand-edge';
        const badge = right ? 'border-right bg-right text-white' : wrong ? 'border-wrong bg-wrong text-white'
          : chosen ? 'border-brand bg-brand text-white' : 'border-line text-mute';
        return (
          <label key={o.key} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-bright ${look}`}>
            <input type="radio" name={name} value={o.key} checked={chosen} onChange={() => onPick(o.key)} className="sr-only" />
            <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[13px] font-semibold ${badge}`}>{o.key}</span>
            <span className="min-w-0 break-words text-[15.5px] leading-6">
              <span className="sr-only">{o.key}. </span>{o.text}
              {right && <strong className="mt-0.5 block text-[13px] font-semibold text-right">Correct answer</strong>}
              {wrong && <strong className="mt-0.5 block text-[13px] font-semibold text-wrong">Your answer</strong>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
