export function Bookmark({ on, label, onToggle, small }: { on: boolean; label: string; onToggle(): void; small?: boolean }) {
  return (
    <button type="button" aria-pressed={on} aria-label={`Bookmark: ${label}`} title={on ? 'Bookmarked' : 'Bookmark'} onClick={onToggle}
      className={`flex shrink-0 items-center justify-center rounded-lg text-fc-forest hover:bg-fc-mist ${small ? 'h-9 w-9' : 'h-11 w-11'}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className={small ? 'h-5 w-5' : 'h-7 w-7'} fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M6 3.5h12v17l-6-4.2-6 4.2z" /></svg>
    </button>
  );
}
