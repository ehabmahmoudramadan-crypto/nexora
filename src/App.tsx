import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Rail, TopBar, CommandPalette, useRoute, ROUTES } from './shell';
import { ToastHost } from './ui/primitives';
import SignIn from './pages/SignIn';
import Overview from './pages/Overview';
import Tenants from './pages/Tenants';
import Team from './pages/Team';
import Subscription from './pages/Subscription';
import Analytics from './pages/Analytics';
import Audit from './pages/Audit';
import Architecture from './pages/Architecture';

export default function App() {
  const { session, toast, dismissToast, perm } = useStore();
  const [route, nav] = useRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!session) {
    return (
      <>
        <SignIn />
        <ToastHost toast={toast} onDismiss={dismissToast} />
      </>
    );
  }

  const def = ROUTES.find((r) => r.key === route) ?? ROUTES[0];
  const blocked = def.perm ? !perm(def.perm) : false;

  const page = () => {
    switch (route) {
      case 'tenants': return <Tenants nav={nav} />;
      case 'team': return <Team nav={nav} />;
      case 'subscription': return <Subscription />;
      case 'analytics': return <Analytics />;
      case 'audit': return <Audit />;
      case 'architecture': return <Architecture />;
      default: return <Overview nav={nav} />;
    }
  };

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <Rail route={route} nav={nav} />
      <div className="app__main">
        <TopBar nav={nav} onPalette={() => setPaletteOpen(true)} />
        <main className="app__body" id="main">
          {blocked ? (
            <div className="page">
              <div className="empty empty--wide">
                <h3 className="empty__title">This section is not in your role</h3>
                <p className="empty__body">
                  {def.label} needs a permission your account does not carry, so the rail hides it and the route
                  refuses to render. Switch account from the top right to see what changes.
                </p>
              </div>
            </div>
          ) : page()}
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} />
      <ToastHost toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
