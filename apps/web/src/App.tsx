import { Component, lazy, Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { buttonClass, Loading, Problem } from '@ui';
import { Home } from './Home';
import { Solver } from './solver/Solver';
import { Loaded } from './Loaded';
import { QuestionBank } from './bank/QuestionBank';
import { Mocks } from './mocks/Mocks';
import { Results } from './results/Results';
import { Flashcards } from './flashcards/Flashcards';
import { Revision } from './revision/Revision';
import { Dashboard } from './dashboard/Dashboard';
import { hrefOf, oldAddress, screens, type Screen } from './screens';
import { useIsBare } from './exam/bare';
import { keepInSync, loadConfig } from './account/client';

const Account = lazy(() => import('./account/Account'));
const ExamRoute = lazy(() => import('./exam/ExamRoute'));

// Design parts, for development only. The published app does not contain this page.
const Parts = import.meta.env.DEV ? lazy(() => import('./parts/Parts')) : null;

/** New screens are added here as they are built, in step with `owner` in screens.ts. */
const render: Record<string, () => ReactNode> = {
  '/solve': () => <Solver />,
  '/bank': () => <Loaded>{bank => <QuestionBank bank={bank} />}</Loaded>,
  '/mocks': () => <Loaded>{bank => <Mocks bank={bank} />}</Loaded>,
  '/results': () => <Loaded>{bank => <Results bank={bank} />}</Loaded>,
  '/flashcards': () => <Flashcards />,
  '/revision': () => <Loaded>{bank => <Revision bank={bank} />}</Loaded>,
  '/performance': () => <Loaded>{bank => <Dashboard bank={bank} />}</Loaded>,
};

const subscribe = (fn: () => void) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); };
const currentAddress = () => window.location.hash.replace(/^#/, '');
/** Flashcards opened inside an old page show no menus of their own. */
const framed = window.parent !== window;

export function App() {
  const address = useSyncExternalStore(subscribe, currentAddress);
  const path = address.split('?')[0].replace(/\/+$/, '') || '/';
  // Studying and adding cards use the whole screen.
  const focus = path === '/flashcards' && /[?&](study|add|addModule)=/.test(address);
  const main = useRef<HTMLElement>(null), first = useRef(true);
  const screen = screens.find(s => s.path === path);
  const exam = path.startsWith('/exam/');
  const bare = useIsBare();
  const accountPage = path === '/account';
  const title = path === '/' ? 'Home' : exam ? 'Mock test' : accountPage ? 'Account and sync' : screen?.label ?? 'Page not found';

  // Accounts are optional; with none configured this does nothing.
  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    void loadConfig().then(c => { if (c && !gone) stop = keepInSync(c); });
    return () => { gone = true; stop?.(); };
  }, []);

  useEffect(() => {
    document.title = `${title} · Sukapha Studies`;
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.querySelector('h1')?.focus();
  }, [path, title]);

  const content = (
    <Guard key={path}>
      {exam ? <Suspense fallback={<Loading label="Loading the test" />}><ExamRoute address={address} /></Suspense> : accountPage ? <Suspense fallback={<Loading label="Loading" />}><Account /></Suspense> : path === '/' ? <Home /> : path === '/parts' && Parts ? <Suspense fallback={<Loading label="Loading parts" />}><Parts /></Suspense>
        : !screen ? <NotFound /> : screen.owner === 'new' && render[path] ? render[path]() : <OpenOld screen={screen} />}
    </Guard>
  );
  if (focus || framed) return (
    <div className="flex h-[100dvh] flex-col bg-fc-ivory">
      {!framed && (
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 bg-fc-forest px-3 text-white sm:h-[56px] sm:px-6">
          <a href="#/" className="min-w-0 truncate font-semibold tracking-tight focus-visible:outline-white">Sukapha Studies <span aria-hidden="true">|</span> Parishram</a>
          <nav aria-label="Main" className="flex shrink-0 gap-1 text-sm">
            {[['Home', '#/'], ['Revision', '#/revision'], ['Practice', '#/bank'], ['Notes', '#/revision?tab=notes']].map(([label, href]) =>
              <a key={label} href={href} aria-current={label === 'Revision' ? 'true' : undefined} className={`rounded-lg px-2 py-1.5 sm:px-4 ${label === 'Revision' ? 'bg-fc-mist font-semibold text-fc-forest' : 'hover:bg-white/10'} ${label === 'Home' || label === 'Notes' ? 'hidden sm:block' : ''}`}>{label}</a>)}
          </nav>
        </header>
      )}
      <main ref={main} id="main" tabIndex={-1} className={`min-h-0 flex-1 overflow-y-auto outline-none ${focus ? '' : 'p-4'}`}>{content}</main>
    </div>
  );

  return (
    <div className={bare ? '' : 'min-h-screen pb-20 lg:pb-0'}>
      {!bare && <a href="#main" onClick={e => { e.preventDefault(); main.current?.focus(); }} className="sr-only z-50 rounded bg-white px-4 py-3 font-medium text-brand focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>}
      {!bare && <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-bar px-4 text-white lg:h-[60px] lg:px-6">
        <a href="#/" className="flex min-h-11 items-center text-lg font-semibold tracking-tight focus-visible:outline-white">Sukapha Studies</a>
        <span className="hidden text-sm text-[#a9c2bc] sm:block">APSC &amp; UPSC · Prelims and Mains</span>
      </header>}
      <div className={bare ? '' : 'lg:flex'}>
        {!bare && <nav aria-label="Main" className="sticky top-[60px] hidden h-[calc(100vh-60px)] w-52 shrink-0 overflow-y-auto border-r border-line bg-white px-3 py-5 lg:block">
          <NavLink href="#/" on={path === '/'}>Home</NavLink>
          {(['Practise', 'Review', 'Learn'] as const).map(g => (
            <div key={g} className="mt-5">
              <p className="px-3 pb-1 text-[13px] text-mute">{g}</p>
              {screens.filter(s => s.group === g && !s.hidden).map(s => <NavLink key={s.path} href={hrefOf(s)} on={path === s.path}>{s.label}</NavLink>)}
            </div>
          ))}
        </nav>}
        <main ref={main} id="main" tabIndex={-1} className={bare ? 'outline-none' : 'mx-auto w-full min-w-0 max-w-[1080px] px-4 py-8 outline-none sm:px-6 lg:px-10 lg:py-10'}>
          {content}
        </main>
      </div>
      {!bare && <nav aria-label="Main, phone" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <PhoneLink href="#/" on={path === '/'}>Home</PhoneLink>
        {screens.filter(s => s.phone).map(s => <PhoneLink key={s.path} href={hrefOf(s)} on={path === s.path}>{s.label}</PhoneLink>)}
      </nav>}
    </div>
  );
}

function NavLink({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return <a href={href} aria-current={on ? 'page' : undefined} className={`flex min-h-10 items-center rounded-md px-3 text-sm ${on ? 'bg-brand font-medium text-white' : 'hover:bg-brand-soft'}`}>{children}</a>;
}

function PhoneLink({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return <a href={href} aria-current={on ? 'page' : undefined} className={`flex min-h-14 items-center justify-center px-1 text-center text-[13px] leading-tight ${on ? 'font-semibold text-brand shadow-[inset_0_3px_0] shadow-brand-bright' : 'text-mute'}`}>{children}</a>;
}

/** An address such as #/mocks keeps working before and after that screen is rebuilt. */
function OpenOld({ screen }: { screen: Screen }) {
  useEffect(() => { window.location.replace(oldAddress(screen)); }, [screen]);
  return <Loading label={`Opening ${screen.label}`} />;
}

function NotFound() {
  return (
    <>
      <h1 tabIndex={-1} className="text-2xl font-bold tracking-tight">This page does not exist</h1>
      <p className="mt-2 text-mute">The address may be mistyped or out of date.</p>
      <a href="#/" className={`${buttonClass()} mt-5`}>Go to Home</a>
    </>
  );
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Problem title="This screen stopped working" onRetry={() => this.setState({ failed: false })}>Your saved progress has not been changed. Try again, or <a className="font-medium text-brand-bright underline" href="../index.html">use the main site</a>.</Problem>;
  }
}
