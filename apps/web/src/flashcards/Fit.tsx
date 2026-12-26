import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface Props { min: number; max: number; watch: unknown; children: ReactNode; onReadFull(): void }
/**
 * Picks the largest text size, between `min` and `max`, at which the rendered content fits its box.
 * Below `min` it never shrinks: it says so and offers the full text in a reading view.
 */
export function Fit({ min, max, watch, children, onReadFull }: Props) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const b = box.current!, c = inner.current!;
    const fits = (size: number) => { c.style.fontSize = size + 'px'; return c.scrollHeight <= b.clientHeight && c.scrollWidth <= b.clientWidth; };
    const run = () => {
      let low = min, high = max;
      if (!fits(min)) { setOver(true); return; }
      while (low < high) { const mid = Math.ceil((low + high) / 2); if (fits(mid)) low = mid; else high = mid - 1; }
      fits(low); setOver(false);
    };
    run();
    const watcher = new ResizeObserver(run);
    watcher.observe(b);
    let live = true;
    void document.fonts.ready.then(() => live && run());
    return () => { live = false; watcher.disconnect(); };
  }, [min, max, watch]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} data-fit={over ? 'over' : 'ok'} className={`relative flex min-h-0 flex-1 flex-col overflow-hidden ${over ? '[mask-image:linear-gradient(#000_70%,transparent)]' : 'justify-center'}`}>
        <div ref={inner} className="w-full break-words leading-[1.45]">{children}</div>
      </div>
      {over && <button type="button" onClick={onReadFull} className="mx-auto mt-1 min-h-10 shrink-0 rounded-lg border border-fc-sage bg-white px-4 text-sm font-semibold text-fc-forest">Too long to fit: read the full card</button>}
    </div>
  );
}
