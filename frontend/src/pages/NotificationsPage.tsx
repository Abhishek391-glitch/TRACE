import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Check, Search } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem } from '../types/trace';
import { AppShell } from '../components/AppShell';

export const NotificationsPage: React.FC = () => {
  const { refreshNotifications } = useAuth();
  const [actionRequired, setActionRequired] = useState<NotificationItem[]>([]);
  const [updates, setUpdates] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      setActionRequired(res.action_required);
      setUpdates(res.updates);
      await refreshNotifications();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markRead = async (id: string) => {
    await api.markNotificationRead(id);
    await load();
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-10">
        <div className="border-b border-stone-dark pb-6">
          <span className="font-mono text-xs uppercase tracking-widest text-muted">
            Investigation Alerts
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink mt-1">
            Notifications.
          </h1>
          <p className="text-base text-muted mt-1">
            Stay updated on new matches, clue requests, and recovery approvals.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-stone/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <section aria-labelledby="notif-action" className="flex flex-col gap-4">
              <h2 id="notif-action" className="font-headline text-xl font-bold text-signal">
                Action Required
              </h2>
              {actionRequired.length === 0 ? (
                <div className="bg-paper border border-stone-dark rounded-xl p-6 text-sm text-muted">
                  No actions required right now.
                </div>
              ) : (
                actionRequired.map((n) => (
                  <article
                    key={n.id}
                    className={`bg-paper border ${
                      n.is_read ? 'border-stone-dark' : 'border-signal'
                    } rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                  >
                    <div className="flex items-start gap-4">
                      <span className="w-10 h-10 rounded-full bg-signal-soft text-signal flex items-center justify-center shrink-0">
                        <BellRing className="w-5 h-5" />
                      </span>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-headline text-base font-bold text-ink">{n.title}</h3>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-signal" title="Unread" />}
                        </div>
                        <p className="text-sm text-muted">{n.message}</p>
                        <span className="font-mono text-xs text-muted">
                          {n.case_code ? `${n.case_code} · ` : ''}
                          {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark read
                        </button>
                      )}
                      {n.action_route && (
                        <Link
                          to={n.action_route}
                          onClick={() => {
                            if (!n.is_read) void api.markNotificationRead(n.id);
                          }}
                          className="px-4 py-2.5 rounded-full bg-ink text-ivory hover:bg-signal text-xs font-semibold transition-colors"
                        >
                          {n.action_label || 'Open Case'}
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>

            <section aria-labelledby="notif-updates" className="flex flex-col gap-4">
              <h2 id="notif-updates" className="font-headline text-xl font-bold text-ink">
                Updates
              </h2>
              {updates.length === 0 ? (
                <div className="bg-paper border border-stone-dark rounded-xl p-6 text-sm text-muted">
                  No updates yet.
                </div>
              ) : (
                updates.map((n) => (
                  <article
                    key={n.id}
                    className="bg-paper border border-stone-dark rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4">
                      <span className="w-10 h-10 rounded-full bg-stone text-ink flex items-center justify-center shrink-0">
                        <Search className="w-4 h-4" />
                      </span>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-headline text-base font-bold text-ink">{n.title}</h3>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-recovery" title="Unread" />}
                        </div>
                        <p className="text-sm text-muted">{n.message}</p>
                        <span className="font-mono text-xs text-muted">
                          {n.case_code ? `${n.case_code} · ` : ''}
                          {new Date(n.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="px-3 py-2 text-xs font-semibold text-muted hover:text-ink"
                        >
                          Mark read
                        </button>
                      )}
                      {n.action_route && (
                        <Link
                          to={n.action_route}
                          onClick={() => {
                            if (!n.is_read) void api.markNotificationRead(n.id);
                          }}
                          className="px-4 py-2 rounded-full border border-stone-dark text-xs font-semibold text-ink hover:border-ink"
                        >
                          {n.action_label || 'View'}
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
};
