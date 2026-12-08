import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      await load();
    } catch {
      // ignore
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Notifications</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Stay updated on new matches, questions, and recovery approvals.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col gap-gutter-md">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 rounded-md bg-surface-container border border-outline animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <section aria-labelledby="notif-action" className="flex flex-col gap-gutter-md">
              <h2 id="notif-action" className="font-headline text-headline-sm text-warning">
                Action Required
              </h2>
              {actionRequired.length === 0 ? (
                <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md text-body-md text-on-surface-variant">
                  No urgent actions required right now.
                </div>
              ) : (
                actionRequired.map((n) => (
                  <article
                    key={n.id}
                    className={`bg-surface-container border ${
                      n.is_read ? 'border-outline' : 'border-warning'
                    } rounded-md p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md`}
                  >
                    <div className="flex items-start gap-gutter-md">
                      <span className="w-10 h-10 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          help
                        </span>
                      </span>
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-2">
                          <h3 className="font-title text-title-md text-on-surface">{n.title}</h3>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-warning" title="Unread" />}
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant">{n.message}</p>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {n.case_code ? `${n.case_code} · ` : ''}
                          {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="px-gutter-sm py-2 rounded text-body-sm text-on-surface-variant hover:text-on-surface"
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
                          className="px-gutter-md py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
                        >
                          {n.action_label || 'Open Case'}
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>

            <section aria-labelledby="notif-updates" className="flex flex-col gap-gutter-md">
              <h2 id="notif-updates" className="font-headline text-headline-sm text-on-surface">
                Updates
              </h2>
              {updates.length === 0 ? (
                <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md text-body-md text-on-surface-variant">
                  No updates yet.
                </div>
              ) : (
                updates.map((n) => (
                  <article
                    key={n.id}
                    className="bg-surface-container-low border border-outline rounded-md p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex items-start gap-gutter-md">
                      <span className="w-10 h-10 rounded bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          manage_search
                        </span>
                      </span>
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-2">
                          <h3 className="font-title text-title-md text-on-surface">{n.title}</h3>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-secondary" title="Unread" />}
                        </div>
                        <p className="font-body text-body-md text-on-surface-variant">{n.message}</p>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {n.case_code ? `${n.case_code} · ` : ''}
                          {new Date(n.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="px-gutter-sm py-2 rounded text-body-sm text-on-surface-variant hover:text-on-surface"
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
                          className="px-gutter-md py-2 rounded text-primary hover:underline font-label text-label-lg"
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
