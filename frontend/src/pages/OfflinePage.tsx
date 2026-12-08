import React from 'react';
import { Link } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { AppShell } from '../components/AppShell';

export const OfflinePage: React.FC = () => {
  return (
    <AppShell>
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-20 flex flex-col items-center justify-center text-center gap-6">
        <div className="w-16 h-16 rounded-full bg-amber-soft border border-amber/30 text-amber flex items-center justify-center">
          <WifiOff className="w-7 h-7" />
        </div>
        <h1 className="font-headline text-3xl font-bold text-ink">You&apos;re currently offline.</h1>
        <p className="text-base text-muted leading-relaxed">
          For your security, TRACE does not store private verification evidence or recovery codes in offline browser caches. Reconnect to view live case updates.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal text-sm font-semibold"
          >
            Try Reconnecting
          </button>
          <Link
            to="/"
            className="px-6 py-3 rounded-full bg-paper border border-stone-dark text-ink text-sm font-semibold"
          >
            Home
          </Link>
        </div>
      </main>
    </AppShell>
  );
};
