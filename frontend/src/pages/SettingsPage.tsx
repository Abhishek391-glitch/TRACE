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
      setStatusMsg('Account preferences updated.');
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
      <main className="flex-1 max-w-3xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Account &amp; Demonstration Settings</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Manage your profile, AI status, and isolated demonstration workspace.
          </p>
        </div>

        {statusMsg && (
          <div className="bg-primary-container border border-primary rounded-md p-gutter-md text-on-primary-container font-body text-body-md">
            {statusMsg}
          </div>
        )}

        <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Profile</h2>
            <StatusBadge variant={aiMode === 'gemini_live' ? 'primary' : 'warning'}>
              {aiMode === 'gemini_live' ? 'Gemini Multimodal Live' : 'Limited Local AI Mode (No API Key)'}
            </StatusBadge>
          </div>

          <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Display name</span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="rounded bg-surface-container-low border border-outline px-gutter-md py-2.5 text-body-md text-on-surface"
              />
            </label>

            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={staffOptIn}
                onChange={(e) => setStaffOptIn(e.target.checked)}
                className="rounded bg-surface-container-low border-outline text-primary"
              />
              <span className="font-body text-body-md text-on-surface">
                Participate as opted-in campus desk staff for reverse-search alerts
              </span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-fit px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
            >
              Save Changes
            </button>
          </form>
        </section>

        <section className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-on-surface">Isolated Demonstration Workspace</h2>
            {demoMode && <StatusBadge variant="secondary">Demo Active</StatusBadge>}
          </div>
          <p className="font-body text-body-md text-on-surface-variant">
            Switch personas to test the complete end-to-end investigation, information-gain clue deduction, double-blind verification, finder approval, and atomic handover code flow.
          </p>

          <div className="flex flex-wrap gap-gutter-sm">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await loginDemo('owner');
                navigate('/cases');
              }}
              className="px-gutter-md py-2 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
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
              className="px-gutter-md py-2 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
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
              className="px-gutter-md py-2 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
            >
              Switch to Campus Staff
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleResetDemo()}
              className="px-gutter-md py-2 rounded bg-secondary-container text-on-secondary-container font-label text-label-md"
            >
              Reset Demo Seed Data
            </button>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
