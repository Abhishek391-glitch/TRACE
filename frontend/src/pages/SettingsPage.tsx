import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';

export const SettingsPage: React.FC = () => {
  const { user, setUser, aiMode, demoMode, loginDemo, refreshNotifications } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [staffOptIn, setStaffOptIn] = useState(Boolean(user?.campus_staff_opted_in));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await api.updateMe({
        full_name: fullName.trim() || undefined,
        campus_staff_opted_in: staffOptIn,
      });
      setUser(updated);
      setStatusMsg('Account preferences saved.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await api.resetDemoWorkspace();
      await refreshNotifications();
      setStatusMsg(`Demo workspace reset (${res.seeded_reports} realistic reports seeded).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Demo reset failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <div className="border-b border-stone-dark pb-6">
          <span className="font-mono text-xs uppercase tracking-widest text-muted">
            Preferences &amp; Sandbox
          </span>
          <h1 className="font-headline text-4xl font-bold text-ink mt-1">
            Account &amp; Demo Workspace.
          </h1>
        </div>

        {statusMsg && (
          <div className="bg-recovery-soft border border-recovery/40 rounded-lg p-4 text-sm text-recovery font-medium">
            {statusMsg}
          </div>
        )}

        <section className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink">Profile</h2>
            <StatusBadge variant={aiMode === 'gemini_live' ? 'recovery' : 'amber'}>
              {aiMode === 'gemini_live' ? 'Gemini Multimodal Live' : 'Limited Local AI Mode'}
            </StatusBadge>
          </div>

          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">Display name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
              />
            </label>

            <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={staffOptIn}
                onChange={(e) => setStaffOptIn(e.target.checked)}
                className="rounded border-stone-dark text-signal"
              />
              <span>Participate as opted-in campus desk staff for reverse-search alerts</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-fit px-6 py-2.5 rounded-full bg-ink text-ivory hover:bg-signal text-sm font-semibold transition-colors"
            >
              Save Changes
            </button>
          </form>
        </section>

        <section className="bg-paper border border-stone-dark rounded-xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-xl font-bold text-ink">
              Isolated Demonstration Workspace
            </h2>
            {demoMode && <StatusBadge variant="signal">Demo Active</StatusBadge>}
          </div>
          <p className="text-sm text-muted leading-relaxed">
            Switch between Owner, Finder, and Staff roles to experience the full autonomous investigation, Information-Gain clue deduction, double-blind ownership verification, finder approval, and atomic handover code flow.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await loginDemo('owner');
                navigate('/cases');
              }}
              className="px-4 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
            >
              Switch to Owner (Alex Rivera)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await loginDemo('finder');
                navigate('/recovery');
              }}
              className="px-4 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
            >
              Switch to Finder (Maya Chen)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await loginDemo('staff');
                navigate('/recovery');
              }}
              className="px-4 py-2 rounded-full bg-ivory border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
            >
              Switch to Campus Staff
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleResetDemo()}
              className="px-4 py-2 rounded-full bg-signal text-paper text-xs font-semibold"
            >
              Reset Demo Seed Data
            </button>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
