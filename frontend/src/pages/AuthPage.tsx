import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';
import { TraceMark } from '../components/TraceMark';
import {
  firebaseRegisterEmail,
  firebaseSignInEmail,
  firebaseSignInGoogle,
  isFirebaseConfigured,
} from '../lib/firebase';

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
      if (isFirebaseConfigured) {
        const idToken =
          mode === 'login'
            ? await firebaseSignInEmail(email, password)
            : await firebaseRegisterEmail(email, password, fullName);
        localStorage.setItem('trace_auth_token', idToken);
        const me = await api.getMe();
        setUser(me);
      } else {
        const res =
          mode === 'login'
            ? await api.login(email, password)
            : await api.register(email, password, fullName);
        localStorage.setItem('trace_auth_token', res.token);
        setUser(res.user);
      }
      await refreshNotifications();
      navigate('/cases');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const idToken = await firebaseSignInGoogle();
      localStorage.setItem('trace_auth_token', idToken);
      const me = await api.getMe();
      setUser(me);
      await refreshNotifications();
      navigate('/cases');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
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
      <main className="flex-1 max-w-md w-full mx-auto px-4 py-14 flex flex-col justify-center">
        <section className="bg-paper border border-stone-dark rounded-xl p-8 flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <TraceMark size={32} color="#111111" accentColor="#FF5126" />
            <div>
              <h1 className="font-headline text-2xl font-bold text-ink">
                {mode === 'login' ? 'Sign in to TRACE' : 'Create TRACE account'}
              </h1>
              <p className="text-xs text-muted">Protected evidence &amp; recovery sessions.</p>
            </div>
          </div>

          {error && (
            <div className="bg-danger-soft border border-danger rounded p-3 text-xs text-danger font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {mode === 'register' && (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Full name</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                />
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {isFirebaseConfigured && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-2.5 rounded-full bg-ivory border border-stone-dark hover:border-ink font-semibold text-xs text-ink transition-colors disabled:opacity-60"
            >
              Continue with Google (Firebase Auth)
            </button>
          )}

          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            className="text-center text-xs font-semibold text-signal hover:underline"
          >
            {mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
          </button>

          <div className="pt-4 border-t border-stone flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Isolated Demonstration Workspace
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleDemo('owner')}
                className="px-2 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
              >
                Owner (Alex)
              </button>
              <button
                type="button"
                onClick={() => void handleDemo('finder')}
                className="px-2 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
              >
                Finder (Maya)
              </button>
              <button
                type="button"
                onClick={() => void handleDemo('staff')}
                className="px-2 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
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
