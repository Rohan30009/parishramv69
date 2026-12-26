import { useEffect, useRef, useState } from 'react';
import { Button } from '@ui';
import { AddCards, type Target } from './AddCards';

/** "Add flashcards" over the current screen, so the student's place in a test or practice is kept. */
export function CardsButton({ target, children = 'Add flashcards' }: { target: Target; children?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  return (
    <>
      <Button look="secondary" onClick={() => setOpen(true)}>{children}</Button>
      {open && (
        <dialog ref={ref} aria-label="Add flashcards" onClose={() => setOpen(false)} onKeyDown={e => e.stopPropagation()}
          className="h-[100dvh] max-h-none w-screen max-w-none overflow-y-auto bg-white p-0 text-ink">
          <AddCards target={target} onClose={() => setOpen(false)} />
        </dialog>
      )}
    </>
  );
}
