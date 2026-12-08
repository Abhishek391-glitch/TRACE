import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { RecoveryRecord } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { FALLBACK_ITEM_SVG } from '../components/ItemCard';

export const SuccessfulRecoveryPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const [record, setRecord] = useState<RecoveryRecord | null>(null);

  useEffect(() => {
    if (!caseId) return;
    api
      .getRecovery(caseId)
      .then(setRecord)
      .catch(() => setRecord(null));
  }, [caseId]);

  return (
    <AppShell>
      <main className="flex-1 max-w-2xl w-full mx-auto px-gutter-md py-section flex flex-col items-center justify-center text-center gap-gutter-lg">
        <div className="w-20 h-20 rounded-full bg-primary-container border border-primary text-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-display-lg-mobile" aria-hidden="true">
            task_alt
          </span>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-mono text-mono-md text-primary">
            Case {record?.case_code || 'TRC'} · Completed
          </span>
          <h1 className="font-headline text-headline-lg text-on-surface">Back where it belongs.</h1>
          <p className="font-body text-body-lg text-on-surface-variant">
            Your item has been successfully recovered.
          </p>
        </div>

        <div className="w-full bg-surface-container border border-outline rounded-lg p-gutter-lg flex items-center gap-gutter-md text-left">
          <div className="w-20 h-16 rounded overflow-hidden bg-surface-container-low border border-outline shrink-0">
            <img
              src={record?.item_image_url || FALLBACK_ITEM_SVG}
              alt={record?.item_title || 'Recovered item'}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_ITEM_SVG;
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-title text-title-md text-on-surface">
              {record?.item_title || 'Recovered Item'}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Collected at {record?.handover_location_name || 'Student Union Lost & Found Desk'} ·{' '}
              {record?.collected_at
                ? new Date(record.collected_at).toLocaleDateString()
                : new Date().toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-sm">
          <Link
            to="/cases"
            className="px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Back to My Cases
          </Link>
          <Link
            to="/"
            className="px-gutter-lg py-3 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
          >
            Return Home
          </Link>
        </div>
      </main>
    </AppShell>
  );
};
