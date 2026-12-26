import type { ReactNode } from 'react';
import { Button } from './Button';

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-3 text-[15px] text-mute">
      <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-brand-bright" />{label}
    </p>
  );
}

/** Says what went wrong and offers a way forward. */
export function Problem({ title, children, onRetry }: { title: string; children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-line border-l-4 border-l-wrong bg-white p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-1 max-w-[65ch] text-[15px] leading-relaxed text-mute">{children}</div>
      {onRetry && <Button look="secondary" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}
