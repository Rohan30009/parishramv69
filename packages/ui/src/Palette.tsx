export interface PaletteItem { answered: boolean; marked: boolean }
interface Props { items: PaletteItem[]; current: number; onGo: (index: number) => void }

/** Question numbers with their state. Colour is never the only sign: marked questions also carry a dot. */
export function Palette({ items, current, onGo }: Props) {
  const answered = items.filter(i => i.answered).length, marked = items.filter(i => i.marked).length;
  return (
    <nav aria-label="Questions">
      <p className="mb-3 text-[13px] text-mute">{answered} answered, {items.length - answered} left{marked ? `, ${marked} marked` : ''}</p>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5">
        {items.map((item, i) => (
          <li key={i}>
            <button type="button" onClick={() => onGo(i)} aria-current={i === current ? 'step' : undefined}
              aria-label={`Question ${i + 1}, ${item.answered ? 'answered' : 'not answered'}${item.marked ? ', marked for review' : ''}`}
              className={`relative grid h-11 w-full place-items-center rounded-md border text-sm font-medium tabular-nums transition-colors ${item.answered ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand-edge'} ${i === current ? 'ring-2 ring-brand-bright ring-offset-2' : ''}`}>
              {i + 1}
              {item.marked && <span aria-hidden="true" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-white bg-[#d99a1c]" />}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
