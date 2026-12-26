import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props { open: boolean; title: string; children: ReactNode; actions: ReactNode; onClose: () => void }

/** Uses the browser's own dialog: it holds keyboard focus, closes on Escape and returns focus afterwards. */
export function Dialog({ open, title, children, actions, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose}
      className="w-[min(92vw,440px)] rounded-xl p-0 text-ink shadow-xl backdrop:bg-ink/50">
      <div className="p-6">
        <h2 id={id} className="text-lg font-semibold">{title}</h2>
        <div className="mt-2 text-[15px] leading-relaxed text-mute">{children}</div>
        <div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div>
      </div>
    </dialog>
  );
}
