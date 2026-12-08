import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { api } from '../api/client';
import type { RecoveryRecord } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { RecoveryUnionMark } from '../components/TraceMark';
import { StatusBadge } from '../components/StatusBadge';
import { FALLBACK_ITEM_SVG } from '../components/ItemCard';

export const SuccessfulRecoveryPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const [record, setRecord] = useState<RecoveryRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!caseId) return;
    api
      .getRecovery(caseId)
      .then(setRecord)
      .catch(() => setRecord(null))
      .finally(() => setLoading(false));
  }, [caseId]);

  const isTrulyCollected = record?.status === 'collected';

  return (
    <AppShell>
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-16 flex flex-col items-center justify-center text-center gap-7">
        {loading ? (
          <div className="h-64 w-full rounded-xl bg-stone/60 animate-pulse" />
        ) : !isTrulyCollected ? (
          <section className="bg-paper border border-stone-dark rounded-xl p-8 flex flex-col items-center gap-4">
            <h1 className="font-headline text-2xl font-bold text-ink">
              Handover not yet confirmed
            </h1>
            <p className="text-sm text-muted">
              Recovery completion is only unlocked once the authorized recovery code is verified and consumed.
            </p>
            <Link
              to={`/recovery/${caseId}`}
              className="px-6 py-2.5 rounded-full bg-ink text-ivory text-sm font-semibold"
            >
              Return to Recovery Pass
            </Link>
          </section>
        ) : (
          <>
            <RecoveryUnionMark size={96} />

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.25 }}
              className="flex flex-col items-center gap-2"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted">{record.case_code}</span>
                <span>·</span>
                <StatusBadge variant="recovery">Found &amp; Recovered</StatusBadge>
              </div>
              <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink mt-1">
                Back where it belongs.
              </h1>
              <p className="text-base sm:text-lg text-muted">Every clue brought us closer.</p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.4 }}
              className="w-full bg-paper border border-recovery/40 rounded-xl p-5 flex items-center gap-4 text-left"
            >
              <div className="w-24 h-20 rounded-md overflow-hidden bg-stone border border-stone-dark shrink-0">
                <img
                  src={record.item_image_url || FALLBACK_ITEM_SVG}
                  alt={record.item_title}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-lg font-bold text-ink">{record.item_title}</h2>
                <p className="text-xs text-muted">
                  Collected at {record.handover_location_name} ·{' '}
                  <span className="font-mono">
                    {record.collected_at
                      ? new Date(record.collected_at).toLocaleDateString()
                      : new Date().toLocaleDateString()}
                  </span>
                </p>
              </div>
            </motion.div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/cases"
                className="px-6 py-3 rounded-full bg-ink text-ivory hover:bg-recovery text-sm font-semibold transition-colors"
              >
                Back to My Cases
              </Link>
              <Link
                to="/"
                className="px-6 py-3 rounded-full bg-paper border border-stone-dark text-ink hover:border-ink text-sm font-semibold"
              >
                Return Home
              </Link>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
};
