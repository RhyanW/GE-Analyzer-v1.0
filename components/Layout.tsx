import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { ChevronDown, X } from 'lucide-react';
import ImmersiveOrientationNotice from './ImmersiveOrientationNotice';
import PriceAlertMonitor from './PriceAlertMonitor';
import AlertSidebar from './AlertSidebar';
import DataStatus from './DataStatus';
import PlayerBadge from './PlayerBadge';
import ErrorBoundary from './ErrorBoundary';
import { HOME, SECTIONS, ToolSection, itemIconUrl, toolForPath, toolsInSection } from '../config/tools';

interface LayoutProps {
  children: ReactNode;
}

const Brand = () => (
  <Link to="/" className="group flex items-center gap-3">
    <div className="relative grid h-9 w-9 shrink-0 place-items-center sm:h-10 sm:w-10 rounded-lg border border-osrs-gold/40 bg-gradient-to-b from-osrs-raised to-osrs-card shadow-stone transition-colors group-hover:border-osrs-gold/80">
      <img src={itemIconUrl(995)} alt="" className="h-7 w-7 object-contain [image-rendering:pixelated]" />
    </div>
    <div className="leading-none">
      <span className="block whitespace-nowrap font-fantasy text-base font-bold tracking-wide text-osrs-text sm:text-lg">
        OSRS <span className="text-osrs-gold">Master Suite</span>
      </span>
      <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-500 sm:block">
        Market &amp; efficiency tools
      </span>
    </div>
  </Link>
);

/** One tool in a menu: artwork, name and a one-line description. */
const ToolLink: React.FC<{ path: string; onNavigate: () => void; compact?: boolean }> = ({ path, onNavigate, compact }) => {
  const tool = toolForPath(path)!;
  return (
    <NavLink
      to={tool.path}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-lg p-2.5 transition-colors ${isActive ? 'bg-osrs-gold/10' : 'hover:bg-white/5'}`
      }
    >
      {({ isActive }) => (
        <>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-osrs-border bg-osrs-bg/60">
            <img src={itemIconUrl(tool.itemId!)} alt="" className="h-7 w-7 object-contain [image-rendering:pixelated]" />
          </span>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${isActive ? 'text-osrs-gold' : 'text-osrs-text group-hover:text-osrs-gold'}`}>{tool.title}</span>
            {!compact && <span className="block truncate text-xs text-gray-500">{tool.description}</span>}
          </span>
        </>
      )}
    </NavLink>
  );
};

const SectionMenu: React.FC<{ section: (typeof SECTIONS)[number]; open: boolean; onToggle: () => void; onClose: () => void }> = ({
  section, open, onToggle, onClose,
}) => {
  const location = useLocation();
  const tools = toolsInSection(section.id);
  const active = tools.some(t => location.pathname === t.path);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active || open ? 'text-osrs-gold bg-osrs-gold/10' : 'text-gray-400 hover:text-osrs-text hover:bg-white/5'}`}
      >
        <section.icon size={16} strokeWidth={2.25} />
        {section.label}
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        {active && <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-osrs-gold shadow-[0_0_8px_rgb(var(--c-gold)/0.8)]" />}
      </button>
      {open && (
        <div className="panel trim-gold absolute right-0 top-full z-50 mt-3 w-[380px] p-2 shadow-2xl animate-fade-in-up">
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">{section.description}</p>
          {tools.map(t => <ToolLink key={t.path} path={t.path} onNavigate={onClose} />)}
        </div>
      )}
    </div>
  );
};

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();
  const [openMenu, setOpenMenu] = useState<ToolSection | null>(null);
  const [sheet, setSheet] = useState<ToolSection | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Close menus on navigation, outside click and Escape
  useEffect(() => { setOpenMenu(null); setSheet(null); }, [location.pathname]);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenMenu(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpenMenu(null); setSheet(null); } };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, []);

  const activeSection = toolForPath(location.pathname)?.section;
  const sheetSection = SECTIONS.find(s => s.id === sheet);

  return (
    <div className="min-h-screen flex flex-col">
      <ImmersiveOrientationNotice />

      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-osrs-border bg-osrs-bg/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 md:gap-6 md:px-6">
          <Brand />

          <div className="flex items-center gap-2">
          {/* Desktop navigation */}
          <nav ref={navRef} className="hidden md:flex items-center gap-1" aria-label="Main">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-osrs-gold bg-osrs-gold/10' : 'text-gray-400 hover:text-osrs-text hover:bg-white/5'}`
              }
            >
              <HOME.icon size={16} strokeWidth={2.25} /> Home
            </NavLink>
            {SECTIONS.map(section => (
              <SectionMenu
                key={section.id}
                section={section}
                open={openMenu === section.id}
                onToggle={() => setOpenMenu(openMenu === section.id ? null : section.id)}
                onClose={() => setOpenMenu(null)}
              />
            ))}
          </nav>
            <span className="mx-1 hidden h-6 w-px bg-osrs-border md:block" aria-hidden />
            <DataStatus />
            <PlayerBadge />
          </div>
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
          <p>
            Prices from the OSRS Wiki real-time API · Player data from Wise Old Man ·{' '}
            <Link to="/data" className="text-gray-400 hover:text-osrs-gold">Back up your data</Link>
          </p>
        </div>
      </footer>

      {/* Mobile section sheet */}
      {sheetSection && (
        <div className="md:hidden fixed inset-0 z-[55]">
          <div className="absolute inset-0 bg-black/50 animate-fade-in" onClick={() => setSheet(null)} />
          <div className="panel trim-gold absolute inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] mx-2 rounded-2xl p-2 shadow-2xl animate-fade-in-up">
            <div className="flex items-center justify-between px-2.5 pb-1 pt-1.5">
              <p className="section-title">{sheetSection.label}</p>
              <button onClick={() => setSheet(null)} className="rounded-lg p-1.5 text-gray-400 hover:text-osrs-text" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            {toolsInSection(sheetSection.id).map(t => <ToolLink key={t.path} path={t.path} onNavigate={() => setSheet(null)} compact />)}
          </div>
        </div>
      )}

      {/* Mobile tab bar */}
      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-[56] border-t border-osrs-border bg-osrs-bg/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        aria-label="Main"
      >
        <div className="grid h-16 grid-cols-4">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${isActive && !sheet ? 'text-osrs-gold' : 'text-gray-500'}`
            }
          >
            <HOME.icon size={20} strokeWidth={2} /> Home
          </NavLink>
          {SECTIONS.map(section => {
            const on = sheet === section.id || (!sheet && activeSection === section.id);
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setSheet(sheet === section.id ? null : section.id)}
                aria-expanded={sheet === section.id}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${on ? 'text-osrs-gold' : 'text-gray-500'}`}
              >
                <section.icon size={20} strokeWidth={2} /> {section.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Kept apart so a fault in Market Watch can't take the page down with it */}
      <ErrorBoundary silent>
        <PriceAlertMonitor />
        <AlertSidebar />
      </ErrorBoundary>
    </div>
  );
};

export default Layout;
