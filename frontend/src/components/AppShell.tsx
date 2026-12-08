import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface AppShellProps {
  children: React.ReactNode;
  showTagline?: boolean;
  hideFooterNav?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  showTagline = false,
  hideFooterNav = false,
}) => {
  const { user, unreadCount, demoMode, aiMode, loginDemo, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'px-gutter-md py-2 rounded bg-primary-container text-on-primary-container font-label text-label-lg'
      : 'px-gutter-md py-2 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change';

  const mobileNavClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'flex flex-col items-center gap-1 text-primary'
      : 'flex flex-col items-center gap-1 text-on-surface-variant';

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body pb-20 md:pb-0">
      <header className="sticky top-0 z-30 bg-surface border-b border-outline">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-lg">
          <Link
            to="/"
            className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded"
          >
            <div className="w-8 h-8 rounded bg-primary-container border border-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">
                travel_explore
              </span>
            </div>
            <div className="flex items-baseline gap-gutter-sm">
              <span className="font-headline text-headline-sm text-on-surface">TRACE</span>
              {showTagline && (
                <span className="hidden sm:inline font-body text-body-sm text-on-surface-variant">
                  Every Clue Matters.
                </span>
              )}
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-xs">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/explore" className={navLinkClass}>
              Explore Items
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
                `inline-flex items-center gap-gutter-xs ${navLinkClass({ isActive })}`
              }
            >
              <span>Notifications</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-warning text-on-warning font-label text-label-md">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="relative flex items-center gap-gutter-sm">
            {demoMode && (
              <Link
                to="/settings"
                className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm hover:opacity-90"
                title="Isolated demonstration workspace active"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                Demo Workspace
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="inline-flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded bg-surface-container-low border border-outline hover:bg-surface-container transition-colors duration-state-change"
              aria-label={user ? `Account menu for ${user.full_name}` : 'Sign in'}
              aria-expanded={menuOpen}
            >
              <span className="w-7 h-7 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-md">
                {user?.initials || 'TR'}
              </span>
              <span className="hidden lg:inline font-label text-label-lg text-on-surface">
                {user?.full_name || 'Sign In'}
              </span>
              <span className="material-symbols-outlined text-on-surface-variant text-title-md" aria-hidden="true">
                expand_more
              </span>
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-12 w-64 bg-surface-container border border-outline rounded-md p-gutter-sm flex flex-col gap-1 z-50">
                {user ? (
                  <>
                    <div className="px-gutter-sm py-2 border-b border-outline-variant">
                      <p className="font-title text-title-md text-on-surface">{user.full_name}</p>
                      <p className="font-body text-body-sm text-on-surface-variant truncate">{user.email}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-surface-container-low border border-outline font-label text-label-sm text-primary">
                        {aiMode === 'gemini_live' ? 'Gemini AI Active' : 'Local Deduction Mode'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/settings');
                      }}
                      className="text-left px-gutter-sm py-2 rounded hover:bg-surface-container-high font-body text-body-md text-on-surface flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-title-md text-on-surface-variant">settings</span>
                      Account & Demo Settings
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setMenuOpen(false);
                        await loginDemo(user.email.includes('finder') ? 'owner' : 'finder');
                        navigate('/cases');
                      }}
                      className="text-left px-gutter-sm py-2 rounded hover:bg-surface-container-high font-body text-body-md text-secondary flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-title-md">swap_horiz</span>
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
                      className="text-left px-gutter-sm py-2 rounded hover:bg-surface-container-high font-body text-body-md text-error flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-title-md">logout</span>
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
                    className="text-left px-gutter-sm py-2 rounded bg-primary text-on-primary font-label text-label-lg text-center"
                  >
                    Sign In / Create Account
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {children}

      {!hideFooterNav && (
        <nav
          aria-label="Mobile Primary"
          className="flex md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-low border-t border-outline px-gutter-sm py-2 justify-around"
        >
          <NavLink to="/" end className={mobileNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-title-lg"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  home
                </span>
                <span className="font-label text-label-md">Home</span>
              </>
            )}
          </NavLink>
          <NavLink to="/explore" className={mobileNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-title-lg"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  explore
                </span>
                <span className="font-label text-label-md">Explore</span>
              </>
            )}
          </NavLink>
          <NavLink to="/cases" className={mobileNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-title-lg"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  folder_open
                </span>
                <span className="font-label text-label-md">My Cases</span>
              </>
            )}
          </NavLink>
          <NavLink to="/recovery" className={mobileNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-title-lg"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  handshake
                </span>
                <span className="font-label text-label-md">Recovery</span>
              </>
            )}
          </NavLink>
          <NavLink to="/notifications" className={mobileNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-title-lg relative"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  notifications
                </span>
                <span className="font-label text-label-md">Alerts</span>
              </>
            )}
          </NavLink>
        </nav>
      )}
    </div>
  );
};
