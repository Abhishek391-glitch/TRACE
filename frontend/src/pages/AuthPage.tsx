import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';

export const AuthPage: React.FC = () => {
  const { setUser, refreshNotifications, loginDemo } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(email, password, fullName);
      localStorage.setItem('trace_auth_token', res.token);
      setUser(res.user);
      await refreshNotifications();
      navigate('/cases');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (persona: 'owner' | 'finder' | 'staff') => {
    setLoading(true);
    setError(null);
    try {
      await loginDemo(persona);
      navigate('/cases');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login unavailable');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-md w-full mx-auto px-gutter-md py-section flex flex-col justify-center gap-gutter-lg">
        <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-on-surface">
              {mode === 'login' ? 'Sign in to TRACE' : 'Create your TRACE account'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Protect your reports, private verification details, and recovery codes.
            </p>
          </div>

          {error && (
            <div className="bg-error-container border border-error rounded p-gutter-sm text-on-error-container text-body-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            {mode === 'register' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-2.5 text-body-md text-on-surface"
                />
              </label>
            )}

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="rounded bg-surface-container-low border border-outline px-gutter-md py-2.5 text-body-md text-on-surface"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="rounded bg-surface-container-low border border-outline px-gutter-md py-2.5 text-body-md text-on-surface"
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            className="text-center font-label text-label-md text-secondary hover:underline"
          >
            {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>

          <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-on-surface-variant">
              Isolated Demonstration Workspace
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs">
              <button
                type="button"
                onClick={() => void handleDemo('owner')}
                className="px-gutter-sm py-2 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
              >
                Owner (Alex)
              </button>
              <button
                type="button"
                onClick={() => void handleDemo('finder')}
                className="px-gutter-sm py-2 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
              >
                Finder (Maya)
              </button>
              <button
                type="button"
                onClick={() => void handleDemo('staff')}
                className="px-gutter-sm py-2 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
              >
                Staff Desk
              </button>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
