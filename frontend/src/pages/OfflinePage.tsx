import React from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';

export const OfflinePage: React.FC = () => {
  return (
    <AppShell>
      <main className="flex-1 max-w-xl w-full mx-auto px-gutter-md py-section flex flex-col items-center justify-center text-center gap-gutter-lg">
        <div className="w-16 h-16 rounded-full bg-warning-container border border-warning text-warning flex items-center justify-center">
          <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
            wifi_off
          </span>
        </div>
        <h1 className="font-headline text-headline-lg text-on-surface">You&apos;re currently offline.</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          For your privacy, TRACE does not cache sensitive verification evidence or recovery codes on your device while offline. Reconnect to view live case updates.
        </p>
        <div className="flex gap-gutter-md">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Try Reconnecting
          </button>
          <Link
            to="/"
            className="px-gutter-lg py-3 rounded bg-surface-container border border-outline text-on-surface font-label text-label-lg"
          >
            Home
          </Link>
        </div>
      </main>
    </AppShell>
  );
};
