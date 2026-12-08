import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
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
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, reportType, category, location, dateRange]);

  return (
    <AppShell>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <div className="flex flex-col gap-2 border-b border-stone-dark pb-6">
          <span className="font-mono text-xs uppercase tracking-widest text-muted">
            Public Object Gallery
          </span>
          <h1 className="font-headline text-4xl sm:text-5xl font-bold tracking-tight text-ink">
            Explore items.
          </h1>
          <p className="text-base text-muted max-w-xl">
            Browse publicly cleared reports across campus. Private identifying details remain hidden from public view.
          </p>
        </div>

        {/* Large Natural-Language Search */}
        <div className="relative flex items-center">
          <Search className="w-5 h-5 text-muted absolute left-4 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search reported items"
            placeholder="Describe what you're looking for (e.g., matte black earbuds, blue bottle, denim jacket)..."
            className="w-full rounded-full bg-paper border border-stone-dark pl-12 pr-6 py-4 text-base text-ink placeholder:text-muted focus:border-signal focus:outline-none"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Item type filter">
            {(
              [
                ['all', 'All Items'],
                ['lost', 'Lost'],
                ['found', 'Found'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setReportType(val)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                  reportType === val
                    ? 'bg-ink text-ivory'
                    : 'bg-paper border border-stone-dark text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-full bg-paper border border-stone-dark px-4 py-2 text-sm text-ink"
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
              className="rounded-full bg-paper border border-stone-dark px-4 py-2 text-sm text-ink"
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
              className="rounded-full bg-paper border border-stone-dark px-4 py-2 text-sm text-ink"
            >
              <option value="7d">Last 7 days</option>
              <option value="1d">Today</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted" aria-live="polite">
          <span>{loading ? 'Searching registry...' : `Showing ${items.length} of ${total} item(s)`}</span>
        </div>

        {loading && items.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="h-72 rounded-md bg-stone/60 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-paper border border-stone-dark rounded-lg p-12 text-center">
            <p className="font-headline text-xl font-semibold text-ink">No matching items found</p>
            <p className="text-sm text-muted mt-1">
              Try clearing a filter or broadening your description.
            </p>
          </div>
        ) : (
          <>
            <motion.div
              layout
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch"
            >
              {items.map((item) => (
                <motion.div key={item.id} layout transition={{ duration: 0.25 }}>
                  <ItemCard item={item} />
                </motion.div>
              ))}
            </motion.div>

            {items.length < total && (
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  onClick={() => void fetchItems(offset + limit, true)}
                  disabled={loading}
                  className="px-6 py-2.5 rounded-full bg-paper border border-ink text-ink hover:bg-ink hover:text-ivory text-sm font-semibold transition-colors"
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
