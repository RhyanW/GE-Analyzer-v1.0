import React, { ReactNode } from 'react';
import { NavLink, Link } from 'react-router-dom';
import ImmersiveOrientationNotice from './ImmersiveOrientationNotice';
import PriceAlertMonitor from './PriceAlertMonitor';
import AlertSidebar from './AlertSidebar';
import { HOME, TOOLS, itemIconUrl } from '../config/tools';

interface LayoutProps {
  children: ReactNode;
}

const NAV = [HOME, ...TOOLS];

const Brand = () => (
  <Link to="/" className="group flex items-center gap-3">
    <div className="relative grid h-10 w-10 place-items-center rounded-lg border border-osrs-gold/40 bg-gradient-to-b from-osrs-raised to-osrs-card shadow-stone transition-colors group-hover:border-osrs-gold/80">
      <img src={itemIconUrl(995)} alt="" className="h-7 w-7 object-contain [image-rendering:pixelated]" />
    </div>
    <div className="leading-none">
      <span className="block font-fantasy text-lg font-bold tracking-wide text-osrs-text">
        OSRS <span className="text-osrs-gold">Master Suite</span>
      </span>
      <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-500 sm:block">
        Market &amp; efficiency tools
      </span>
    </div>
  </Link>
);

const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col">
      <ImmersiveOrientationNotice />

      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-osrs-border bg-osrs-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 md:px-6">
          <Brand />

          {/* Desktop navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main">
            {NAV.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive
                    ? 'text-osrs-gold bg-osrs-gold/10'
                    : 'text-gray-400 hover:text-osrs-text hover:bg-white/5'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon size={16} strokeWidth={2.25} />
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-osrs-gold shadow-[0_0_8px_rgb(var(--c-gold)/0.8)]" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
        {/* Gold hairline under the header */}
        <div className="h-px w-full bg-gradient-to-r from-transparent via-osrs-gold/40 to-transparent" />
      </header>

      {/* Main Content (bottom padding clears the mobile tab bar) */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-28 md:px-6 md:py-10 md:pb-12">
        {children}
      </main>

      {/* Footer */}
      <footer className="hidden md:block border-t border-osrs-border/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-5 text-xs text-gray-500">
          <p>© {new Date().getFullYear()} OSRS Master Suite · Not affiliated with Jagex.</p>
          <p>Prices from the OSRS Wiki real-time API · Margins include 2% GE tax</p>
        </div>
      </footer>

      {/* Mobile tab bar */}
      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-50 border-t border-osrs-border bg-osrs-bg/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        aria-label="Main"
      >
        <div className="grid grid-cols-6">
          {NAV.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors ${isActive ? 'text-osrs-gold' : 'text-gray-500'}`
              }
            >
              <item.icon size={20} strokeWidth={2} />
              <span className="truncate max-w-full px-1">{item.label === 'Best in Slot' ? 'BiS' : item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <PriceAlertMonitor />
      <AlertSidebar />
    </div>
  );
};

export default Layout;
