import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { ReportSummary } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { ItemCard } from '../components/ItemCard';

export const ExploreItemsPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [reportType, setReportType] = useState<'all' | 'lost' | 'found'>('all');
  const [category, setCategory] = useState('all');
  const [location, setLocation] = useState('all');
  const [dateRange, setDateRange] = useState('30d');
  const [items, setItems] = useState<ReportSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const limit = 8;

  const fetchItems = async (nextOffset: number, append: boolean) => {
    setLoading(true);
    try {
      const res = await api.exploreItems({
        q: query.trim() || undefined,
        report_type: reportType,
        category,
        location,
        date_range: dateRange,
        limit,
        offset: nextOffset,
        include_demo: true,
      });
      setItems((prev) => (append ? [...prev, ...res.items] : res.items));
      setTotal(res.total);
      setOffset(nextOffset);
    } catch {
      if (!append) setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchItems(0, false);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, reportType, category, location, dateRange]);

  return (
    <AppShell>
      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Explore Lost &amp; Found Items</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Browse reported items or describe what you&apos;re looking for.
          </p>
        </div>

        {/* Natural Language Search Bar */}
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-on-surface-variant absolute left-4 text-headline-sm pointer-events-none"
          >
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search reported items"
            placeholder="Search for a black wallet, blue water bottle, keys..."
            className="w-full rounded-md bg-surface-container-low border border-outline pl-12 pr-gutter-lg py-4 text-body-lg text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
        </div>

        {/* Organized Filters */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Item type filter">
            {(
              [
                ['all', 'All Items'],
                ['lost', 'Lost Items'],
                ['found', 'Found Items'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setReportType(val)}
                className={
                  reportType === val
                    ? 'px-gutter-md py-2 rounded bg-primary-container text-on-primary-container font-label text-label-lg'
                    : 'px-gutter-md py-2 rounded bg-surface-container border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg'
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter by Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded bg-surface-container border border-outline px-gutter-md py-2 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="all">Category: All</option>
              <option value="Electronics & Audio">Electronics &amp; Audio</option>
              <option value="Wallets & IDs">Wallets &amp; IDs</option>
              <option value="Keys">Keys</option>
              <option value="Water Bottles & Accessories">Drinkware</option>
              <option value="Bags & Backpacks">Bags &amp; Backpacks</option>
              <option value="Clothing">Clothing</option>
            </select>

            <select
              aria-label="Filter by Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="rounded bg-surface-container border border-outline px-gutter-md py-2 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="all">Location: All Campus</option>
              <option value="Campus Cafeteria">Campus Cafeteria</option>
              <option value="Main Library">Main Library</option>
              <option value="Student Union">Student Union</option>
              <option value="North Quad">North Quad</option>
              <option value="Science Hall">Science Hall</option>
              <option value="Arts Building">Arts Building</option>
            </select>

            <select
              aria-label="Filter by Date"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="rounded bg-surface-container border border-outline px-gutter-md py-2 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="7d">Date: Last 7 days</option>
              <option value="1d">Today</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
        </div>

        {/* Responsive Grid: 2 cols mobile, 4 cols desktop */}
        {loading && items.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md md:gap-gutter-lg">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="h-72 rounded-md bg-surface-container border border-outline animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-surface-container-low border border-outline rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-headline-lg text-on-surface-variant">search_off</span>
            <p className="font-title text-title-md text-on-surface">No matching items found</p>
            <p className="font-body text-body-md text-on-surface-variant">
              Try clearing a filter or searching with broader item terms.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md md:gap-gutter-lg items-stretch">
              {items.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>

            {items.length < total && (
              <div className="flex justify-center pt-gutter-md">
                <button
                  type="button"
                  onClick={() => void fetchItems(offset + limit, true)}
                  disabled={loading}
                  className="px-gutter-lg py-2.5 rounded bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-lg"
                >
                  {loading ? 'Loading...' : `Load More (${items.length} of ${total})`}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
};
