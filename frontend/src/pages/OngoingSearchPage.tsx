import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Radar } from 'lucide-react';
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

  useEffect(() => {
    api
      .getInvestigation(caseId)
      .then((inv) => {
        setData(inv);
        setStaffOptIn(Boolean(inv.report.staff_assistance_requested));
      })
      .catch(() => setData(null));
  }, [caseId]);

  const handleToggleStaff = async (checked: boolean) => {
    setStaffOptIn(checked);
    if (!data) return;
    const updated = await api.updateInvestigationPreferences(data.id, {
      staff_assistance_requested: checked,
    });
    setData(updated);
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
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-muted flex items-center gap-2">
          <Link to="/cases" className="hover:text-ink">
            My Cases
          </Link>
          <span>/</span>
          <span className="text-ink">{data?.case_code || '...'}</span>
        </nav>

        <section className="bg-paper border border-stone-dark rounded-xl p-6 md:p-8 flex flex-col gap-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-full bg-signal-soft border border-signal/30 text-signal flex items-center justify-center shrink-0">
              <Radar className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1.5">
              <StatusBadge variant="signal">Ongoing Reverse Search</StatusBadge>
              <h1 className="font-headline text-3xl font-bold text-ink">
                We&apos;re still looking for your item.
              </h1>
              <p className="text-base text-muted">
                We&apos;ll continue checking new reports automatically and notify you the moment a match arrives.
              </p>
            </div>
          </div>

          <div className="bg-ivory border border-stone-dark rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="font-mono text-xs text-muted">Reported item</span>
              <p className="font-headline text-lg font-bold text-ink mt-0.5">
                {data?.report.title} ({data?.case_code})
              </p>
            </div>
            <div>
              <span className="font-mono text-xs text-muted">Latest activity</span>
              <p className="text-sm text-ink-soft mt-0.5">
                {data?.activity[data.activity.length - 1]?.summary ||
                  'Waiting for compatible incoming found reports.'}
              </p>
            </div>
          </div>

          <div className="bg-ivory border border-stone-dark rounded-lg p-5 flex flex-col gap-2">
            <h2 className="font-headline text-base font-bold text-ink">Helpful details you could add</h2>
            <ul className="flex flex-col gap-1 text-sm text-muted">
              {(data?.helpful_details_suggestions || [
                'Brand label or size tag details',
                'Pins, patches, stickers, or items left inside',
                'A wider time window or alternate campus buildings visited',
              ]).map((s, i) => (
                <li key={i}>• {s}</li>
              ))}
            </ul>
          </div>

          {showAddForm && (
            <div className="bg-ivory border-2 border-signal rounded-lg p-5 flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink">Add more identifying details</span>
                <textarea
                  rows={3}
                  value={extraDetails}
                  onChange={(e) => setExtraDetails(e.target.value)}
                  placeholder="e.g., Size M denim jacket with small silver geometric pin..."
                  className="rounded border border-stone-dark bg-paper px-3 py-2 text-sm text-ink"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving || !extraDetails.trim()}
                  onClick={() => void handleAddDetails()}
                  className="px-5 py-2 rounded-full bg-signal text-paper text-xs font-semibold"
                >
                  {saving ? 'Updating...' : 'Save & Re-Check Matches'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stone">
            <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={staffOptIn}
                onChange={(e) => void handleToggleStaff(e.target.checked)}
                className="rounded border-stone-dark text-signal focus:ring-signal"
              />
              <span>Request participating campus staff assistance</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {data?.report.is_demo && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSimulateArrival()}
                  className="px-4 py-2.5 rounded-full bg-signal-soft text-signal border border-signal/30 text-xs font-semibold"
                >
                  Simulate Matching Found Report
                </button>
              )}
              <Link
                to={`/cases/${caseId}`}
                className="px-4 py-2.5 rounded-full bg-paper border border-stone-dark text-ink text-sm font-semibold"
              >
                View Investigation
              </Link>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="px-5 py-2.5 rounded-full bg-ink text-ivory hover:bg-signal text-sm font-semibold transition-colors"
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
