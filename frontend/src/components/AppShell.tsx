import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, ChevronDown, Compass, FolderKanban, Handshake, Home, LogOut, Settings, ArrowLeftRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TraceMark } from './TraceMark';

interface AppShellProps {
  children: React.ReactNode;
  darkSurface?: boolean;
  hideFooterNav?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  darkSurface = false,
  hideFooterNav = false,
}) => {
  const { user, unreadCount, demoMode, aiMode, loginDemo, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [animateBrandOnce, setAnimateBrandOnce] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const key = 'trace_brand_intro_played';
    if (!sessionStorage.getItem(key)) {
      setAnimateBrandOnce(true);
      sessionStorage.setItem(key, '1');
    }
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const headerBg = darkSurface
    ? 'bg-obsidian/95 border-obsidian-line text-ivory'
    : 'bg-ivory/95 border-stone-dark text-ink';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? darkSurface
        ? 'px-3.5 py-1.5 rounded-full bg-paper text-ink font-label text-sm font-semibold'
        : 'px-3.5 py-1.5 rounded-full bg-ink text-ivory font-label text-sm font-semibold'
      : darkSurface
        ? 'px-3.5 py-1.5 rounded-full text-stone-dark hover:text-ivory font-label text-sm font-medium transition-colors duration-150'
        : 'px-3.5 py-1.5 rounded-full text-muted hover:text-ink font-label text-sm font-medium transition-colors duration-150';

  const mobileNavClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'flex flex-col items-center gap-0.5 text-signal'
      : darkSurface
        ? 'flex flex-col items-center gap-0.5 text-stone-dark'
        : 'flex flex-col items-center gap-0.5 text-muted';

  return (
    <div
      className={`min-h-screen flex flex-col pb-20 md:pb-0 ${
        darkSurface ? 'bg-obsidian text-ivory' : 'bg-ivory text-ink'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-ink focus:text-ivory focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <header className={`sticky top-0 z-40 backdrop-blur-sm border-b ${headerBg}`}>
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 group"
            aria-label="TRACE Home"
          >
            <TraceMark
              size={30}
              animate={animateBrandOnce}
              color={darkSurface ? '#F5F3ED' : '#111111'}
              accentColor="#FF5126"
            />
            <div className="flex items-baseline gap-2.5">
              <span className="font-headline text-lg font-bold tracking-tight">TRACE</span>
              <span
                className={`hidden lg:inline text-xs font-medium ${
                  darkSurface ? 'text-stone-dark/70' : 'text-muted'
                }`}
              >
                Everything leaves a trace.
              </span>
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/explore" className={navLinkClass}>
              Explore
            </NavLink>
            <NavLink to="/cases" className={navLinkClass}>
              My Cases
            </NavLink>
            <NavLink to="/recovery" className={navLinkClass}>
              Recovery
            </NavLink>
            <NavLink
              to="/notifications"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 ${navLinkClass({ isActive })}`
              }
            >
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-signal text-paper font-mono text-[11px] font-medium">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="relative flex items-center gap-2.5">
            {demoMode && (
              <Link
                to="/settings"
                className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                  darkSurface
                    ? 'border-obsidian-line bg-obsidian-elevated text-stone-dark'
                    : 'border-stone-dark bg-stone/60 text-ink-soft'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-signal" />
                Demo Mode
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border transition-colors duration-150 ${
                darkSurface
                  ? 'border-obsidian-line bg-obsidian-elevated hover:border-stone-dark/40'
                  : 'border-stone-dark bg-paper hover:border-ink'
              }`}
              aria-label={user ? `Account menu for ${user.full_name}` : 'Sign in'}
              aria-expanded={menuOpen}
            >
              <span className="w-7 h-7 rounded-full bg-ink text-ivory flex items-center justify-center font-label text-xs font-semibold">
                {user?.initials || 'TR'}
              </span>
              <span className="hidden sm:inline font-label text-sm font-medium">
                {user?.full_name || 'Sign In'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 top-12 w-68 bg-paper text-ink border border-ink/15 rounded-md p-2 flex flex-col gap-1 z-50 shadow-xl"
                >
                  {user ? (
                    <>
                      <div className="px-3 py-2 border-b border-stone">
                        <p className="font-headline text-sm font-semibold">{user.full_name}</p>
                        <p className="text-xs text-muted truncate">{user.email}</p>
                        <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full bg-ivory border border-stone-dark text-[11px] font-medium text-ink-soft">
                          {aiMode === 'gemini_live' ? 'Gemini Multimodal Live' : 'Local Deduction Mode'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/settings');
                        }}
                        className="text-left px-3 py-2 rounded hover:bg-ivory text-sm font-medium flex items-center gap-2.5"
                      >
                        <Settings className="w-4 h-4 text-muted" />
                        Account &amp; Demo Settings
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setMenuOpen(false);
                          await loginDemo(user.email.includes('finder') ? 'owner' : 'finder');
                          navigate('/cases');
                        }}
                        className="text-left px-3 py-2 rounded hover:bg-ivory text-sm font-medium text-signal flex items-center gap-2.5"
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                        {user.email.includes('finder')
                          ? 'Switch to Owner (Alex)'
                          : 'Switch to Finder (Maya)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          logout();
                          navigate('/auth');
                        }}
                        className="text-left px-3 py-2 rounded hover:bg-danger-soft text-sm font-medium text-danger flex items-center gap-2.5"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/auth');
                      }}
                      className="px-3 py-2 rounded bg-ink text-ivory text-sm font-semibold text-center"
                    >
                      Sign In / Create Account
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <motion.div
        id="main-content"
        tabIndex={-1}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="flex-1 flex flex-col focus:outline-none"
      >
        {children}
      </motion.div>

      {!hideFooterNav && (
        <nav
          aria-label="Mobile Primary"
          className={`flex md:hidden fixed bottom-0 inset-x-0 z-40 border-t px-2 py-2 justify-around ${
            darkSurface ? 'bg-obsidian border-obsidian-line' : 'bg-ivory/95 border-stone-dark backdrop-blur-sm'
          }`}
        >
          <NavLink to="/" end className={mobileNavClass}>
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-medium">Home</span>
          </NavLink>
          <NavLink to="/explore" className={mobileNavClass}>
            <Compass className="w-5 h-5" />
            <span className="text-[11px] font-medium">Explore</span>
          </NavLink>
          <NavLink to="/cases" className={mobileNavClass}>
            <FolderKanban className="w-5 h-5" />
            <span className="text-[11px] font-medium">My Cases</span>
          </NavLink>
          <NavLink to="/recovery" className={mobileNavClass}>
            <Handshake className="w-5 h-5" />
            <span className="text-[11px] font-medium">Recovery</span>
          </NavLink>
          <NavLink to="/notifications" className={mobileNavClass}>
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 w-4 h-4 rounded-full bg-signal text-paper text-[10px] font-mono flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium">Alerts</span>
          </NavLink>
        </nav>
      )}
    </div>
  );
};
