import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { InvestigationDetail } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { StatusBadge } from '../components/StatusBadge';

export const OngoingSearchPage: React.FC = () => {
  const { caseId = '' } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState<InvestigationDetail | null>(null);
  const [staffOptIn, setStaffOptIn] = useState(false);
  const [extraDetails, setExtraDetails] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const inv = await api.getInvestigation(caseId);
      setData(inv);
      setStaffOptIn(Boolean(inv.report.staff_assistance_requested));
    } catch {
      setData(null);
    }
  };

  useEffect(() => {
    void load();
  }, [caseId]);

  const handleToggleStaff = async (checked: boolean) => {
    setStaffOptIn(checked);
    if (!data) return;
    try {
      const updated = await api.updateInvestigationPreferences(data.id, {
        staff_assistance_requested: checked,
      });
      setData(updated);
    } catch {
      // revert on error
    }
  };

  const handleAddDetails = async () => {
    if (!data || !extraDetails.trim()) return;
    setSaving(true);
    try {
      const updated = await api.updateInvestigationPreferences(data.id, {
        additional_details: extraDetails.trim(),
      });
      setData(updated);
      setExtraDetails('');
      setShowAddForm(false);
      if (updated.candidates.length > 0) {
        navigate(`/cases/${updated.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateArrival = async () => {
    setSaving(true);
    try {
      const res = await api.triggerDemoNoMatchArrival();
      navigate(`/cases/${res.resumed_investigation_id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
          <Link to="/cases" className="hover:text-on-surface">
            My Cases
          </Link>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            chevron_right
          </span>
          <span className="text-on-surface font-mono text-mono-md">{data?.case_code || '...'}</span>
        </nav>

        <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex items-start gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-secondary-container text-secondary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                radar
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <StatusBadge variant="secondary">Ongoing Search · Active</StatusBadge>
              <h1 className="font-headline text-headline-lg text-on-surface">
                We&apos;re still looking for your item.
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant">
                We&apos;re still looking for your item. We&apos;ll continue checking new reports.
              </p>
            </div>
          </div>

          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <span className="font-label text-label-md text-on-surface-variant">Reported item</span>
              <p className="font-title text-title-md text-on-surface">
                {data?.report.title} ({data?.case_code})
              </p>
            </div>
            <div>
              <span className="font-label text-label-md text-on-surface-variant">Last investigation update</span>
              <p className="font-body text-body-md text-on-surface">
                {data?.activity[data.activity.length - 1]?.summary ||
                  'Monitoring incoming found item reports automatically.'}
              </p>
            </div>
          </div>

          <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Helpful details you could add</h2>
            <ul className="flex flex-col gap-1 text-body-md text-on-surface-variant">
              {(data?.helpful_details_suggestions || [
                'Brand label or size tag details',
                'Any pins, patches, stickers, or items left inside',
                'A wider time window or alternate campus buildings visited',
              ]).map((s, i) => (
                <li key={i}>• {s}</li>
              ))}
            </ul>
          </div>

          {showAddForm && (
            <div className="bg-surface-container-low border border-primary rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Add more identifying details</span>
                <textarea
                  rows={3}
                  value={extraDetails}
                  onChange={(e) => setExtraDetails(e.target.value)}
                  placeholder="e.g., Size M Levi's tag, silver geometric pin on left collar..."
                  className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                />
              </label>
              <div className="flex justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-gutter-md py-2 text-on-surface-variant font-label text-label-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving || !extraDetails.trim()}
                  onClick={() => void handleAddDetails()}
                  className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
                >
                  {saving ? 'Updating...' : 'Save & Re-Check Matches'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={staffOptIn}
                onChange={(e) => void handleToggleStaff(e.target.checked)}
                className="rounded bg-surface-container-low border-outline text-primary focus:ring-primary"
              />
              <span className="font-body text-body-sm text-on-surface-variant">
                Request participating campus staff assistance
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {data?.report.is_demo && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSimulateArrival()}
                  className="px-gutter-md py-3 rounded bg-secondary-container text-on-secondary-container font-label text-label-md"
                >
                  Simulate Matching Found Report
                </button>
              )}
              <Link
                to={`/cases/${caseId}`}
                className="px-gutter-md py-3 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
              >
                View Investigation
              </Link>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg"
              >
                Add More Details
              </button>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
