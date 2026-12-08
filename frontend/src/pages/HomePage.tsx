import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import Lenis from 'lenis';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { api } from '../api/client';
import type { ReportSummary } from '../types/trace';
import { AppShell } from '../components/AppShell';
import { ObjectConstellation } from '../components/ObjectConstellation';
import { ScrollStorySection } from '../components/ScrollStorySection';
import { ItemCard } from '../components/ItemCard';

const HERO_WORDS = [
  { text: 'Lost.', accent: false },
  { text: 'Traced.', accent: false },
  { text: 'Found.', accent: true },
];

export const HomePage: React.FC = () => {
  const [recentFound, setRecentFound] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .exploreItems({ report_type: 'found', limit: 4, include_demo: true })
      .then((res) => setRecentFound(res.items.slice(0, 4)))
      .catch(() => setRecentFound([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const lenis = new Lenis({ duration: 1.05, smoothWheel: true });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <AppShell>
      <main className="flex-1">
        {/* 1. Asymmetric Full-Height Editorial Hero */}
        <section className="max-w-7xl mx-auto px-4 md:px-8 pt-10 pb-16 md:pt-16 md:pb-24 min-h-[calc(100vh-4rem)] flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Editorial Composition */}
            <div className="lg:col-span-6 flex flex-col gap-7">
              <div className="inline-flex items-center gap-2 w-fit px-3 py-1 rounded-full bg-stone/70 border border-stone-dark text-xs font-medium text-ink-soft">
                <span className="w-2 h-2 rounded-full bg-signal" />
                Autonomous Lost &amp; Found Detective
              </div>

              <h1 className="font-headline text-6xl sm:text-7xl xl:text-[5.25rem] font-bold leading-[0.95] tracking-tight text-ink">
                {HERO_WORDS.map((word, idx) => (
                  <span key={word.text} className="block overflow-hidden pb-1">
                    <motion.span
                      className={`block ${word.accent ? 'text-signal' : 'text-ink'}`}
                      initial={{ y: '105%', opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{
                        duration: 0.65,
                        delay: idx * 0.12,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      {word.text}
                    </motion.span>
                  </span>
                ))}
              </h1>

              <div className="flex flex-col gap-1.5 max-w-md">
                <p className="text-lg sm:text-xl font-semibold text-ink">
                  An intelligent detective for the things you lose.
                </p>
                <p className="text-base text-muted">
                  Report an item. Follow the clues. Get it back.
                </p>
              </div>

              {/* Two Prominent Actions Above the Fold */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/report-lost"
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-ink text-ivory hover:bg-signal hover:text-paper font-label text-sm sm:text-base font-semibold transition-colors duration-200 active:scale-[0.98]"
                >
                  <span>I Lost Something</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  to="/report-found"
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-paper text-ink border border-ink hover:bg-stone font-label text-sm sm:text-base font-semibold transition-colors duration-200 active:scale-[0.98]"
                >
                  <span>I Found Something</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Right Interactive Object Constellation */}
            <div className="lg:col-span-6">
              <ObjectConstellation />
            </div>
          </div>
        </section>

        {/* 2. Scroll-Driven Storytelling ("From lost to found.") */}
        <ScrollStorySection />

        {/* 3. Editorial Recently Found Gallery */}
        <section className="max-w-7xl mx-auto px-4 md:px-8 py-20 md:py-24 flex flex-col gap-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-dark pb-6">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-muted">
                Public Object Registry
              </span>
              <h2 className="font-headline text-3xl sm:text-4xl font-bold text-ink mt-1">
                Recently discovered across campus.
              </h2>
            </div>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 font-label text-sm font-semibold text-ink hover:text-signal transition-colors"
            >
              <span>Browse Full Gallery</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-72 rounded-md bg-stone/60 animate-pulse" />
              ))}
            </div>
          ) : recentFound.length === 0 ? (
            <p className="text-muted text-base">
              No found items reported yet. Be the first to log a discovery.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {recentFound.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
};
