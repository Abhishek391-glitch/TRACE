import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { ReportSummary } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { ItemCard } from '../components/ItemCard';

export const HomePage: React.FC = () => {
  const [recentFound, setRecentFound] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .exploreItems({ report_type: 'found', limit: 4, include_demo: true })
      .then((res) => {
        if (active) setRecentFound(res.items.slice(0, 4));
      })
      .catch(() => {
        if (active) setRecentFound([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell showTagline>
      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pt-gutter-xl pb-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-md">
                <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
                  Lost something? We&apos;ll help you find it.
                </h1>
                <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
                  An intelligent Lost &amp; Found platform that searches for your missing belongings and helps return them safely.
                </p>
              </div>

              {/* Two Primary Action Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm">
                <Link
                  to="/report-lost"
                  className="bg-primary text-on-primary rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:opacity-95 transition-opacity duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <div className="w-11 h-11 rounded bg-surface-container-low text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                      search
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-sm text-on-primary">I Lost Something</h2>
                    <p className="font-body text-body-md text-on-primary">
                      Report a missing item and let our AI search for it.
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-xs font-label text-label-lg text-on-primary">
                    <span>Start Lost Report</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </div>
                </Link>

                <Link
                  to="/report-found"
                  className="bg-surface-container border border-outline rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <div className="w-11 h-11 rounded bg-surface-container-low border border-outline text-secondary flex items-center justify-center">
                    <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                      inventory_2
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-sm text-on-surface">I Found Something</h2>
                    <p className="font-body text-body-md text-on-surface-variant">
                      Report a found item and help return it to its owner.
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-xs font-label text-label-lg text-primary">
                    <span>Report Found Item</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </div>
                </Link>
              </div>
            </div>

            {/* Right Visual: Missing Object Connected to Matching Object */}
            <div className="lg:col-span-5">
              <div className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="aspect-[4/3] w-full rounded overflow-hidden bg-surface border border-outline-variant">
                  <img
                    src="/assets/smart-match-trail.png"
                    alt="Smart Match Trail connecting a missing item report to a matching found item"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span className="font-label text-label-lg text-on-surface">Smart Match Trail</span>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant">Clue-guided verification</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How TRACE works */}
        <section className="bg-surface-container-low border-y border-outline py-section">
          <div className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-lg text-on-surface">How TRACE works</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Four simple steps from report to safe return.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              {[
                {
                  step: 'Step 1',
                  title: 'Report',
                  desc: 'Tell us what you lost or found.',
                  icon: 'edit_note',
                  box: 'bg-primary-container text-on-primary-container',
                },
                {
                  step: 'Step 2',
                  title: 'AI Searches',
                  desc: 'We automatically search for possible matches.',
                  icon: 'manage_search',
                  box: 'bg-secondary-container text-on-secondary-container',
                },
                {
                  step: 'Step 3',
                  title: 'Verify',
                  desc: 'Answer a few private ownership questions.',
                  icon: 'verified_user',
                  box: 'bg-warning-container text-on-warning-container',
                },
                {
                  step: 'Step 4',
                  title: 'Recover',
                  desc: 'Safely collect your item.',
                  icon: 'handshake',
                  box: 'bg-primary-container text-on-primary-container',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="bg-surface-container border border-outline rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className={`w-10 h-10 rounded flex items-center justify-center ${item.box}`}>
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {item.icon}
                      </span>
                    </span>
                    <span className="font-mono text-mono-md text-on-surface-variant">{item.step}</span>
                  </div>
                  <h3 className="font-title text-title-lg text-on-surface">{item.title}</h3>
                  <p className="font-body text-body-md text-on-surface-variant">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Recently Found Items */}
        <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl py-section flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-end justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-lg text-on-surface">Recently Found Items</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Publicly approved photos of items turned in across campus.
              </p>
            </div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded bg-surface-container border border-outline text-primary hover:bg-surface-container-high font-label text-label-lg transition-colors duration-state-change"
            >
              <span>View All Items</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-72 rounded-md bg-surface-container border border-outline animate-pulse"
                />
              ))}
            </div>
          ) : recentFound.length === 0 ? (
            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-lg text-on-surface-variant font-body text-body-md">
              No found items have been reported yet. Use Report Found Item to add the first one.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
              {recentFound.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>

        {/* What makes TRACE intelligent */}
        <section className="max-w-7xl mx-auto px-gutter-md md:px-gutter-xl pb-section">
          <div className="bg-surface-container-low border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md text-on-surface">What makes TRACE intelligent</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Thoughtful detective work behind a simple experience.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-primary text-title-lg mt-0.5" aria-hidden="true">
                  compare
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-on-surface">Finds similar items</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Compares photos, colors, and locations automatically.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-secondary text-title-lg mt-0.5" aria-hidden="true">
                  help
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-on-surface">Asks useful questions</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Requests one specific clue to narrow down lookalikes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-warning text-title-lg mt-0.5" aria-hidden="true">
                  rule
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-on-surface">Checks for incorrect matches</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Spots details that don&apos;t match before you waste a trip.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-gutter-sm">
                <span className="material-symbols-outlined text-primary text-title-lg mt-0.5" aria-hidden="true">
                  lock
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-on-surface">Protects private ownership info</h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Keeps personal identifying marks hidden from public view.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
};
