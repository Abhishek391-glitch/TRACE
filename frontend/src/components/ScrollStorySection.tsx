import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Lock, MapPin } from 'lucide-react';
import { ObjectArtwork } from './ObjectIllustrations';
import { TraceMark } from './TraceMark';

gsap.registerPlugin(ScrollTrigger);

interface Chapter {
  num: string;
  tag: string;
  headline: string;
  body: string;
}

const CHAPTERS: Chapter[] = [
  {
    num: '01',
    tag: 'CHAPTER 01 — REPORT',
    headline: 'Tell us what disappeared.',
    body: 'Describe your item in everyday words—even without a photo. TRACE pins the last-known location and builds a structured Item DNA profile without inventing missing details.',
  },
  {
    num: '02',
    tag: 'CHAPTER 02 — INVESTIGATE',
    headline: 'We connect the clues.',
    body: 'Our detective compares visuals, semantics, time, and campus zones across incoming reports—and asks the single question with the highest mathematical information gain.',
  },
  {
    num: '03',
    tag: 'CHAPTER 03 — VERIFY',
    headline: "Similar doesn't mean yours.",
    body: 'Lookalikes with conflicting details fall away. A double-blind private ownership check confirms hidden details without ever exposing secret answers.',
  },
  {
    num: '04',
    tag: 'CHAPTER 04 — RECOVER',
    headline: 'Back where it belongs.',
    body: 'Once the finder approves release, TRACE issues a single-use recovery code and guides both people to a safe staffed handover point.',
  },
];

export const ScrollStorySection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeChapter, setActiveChapter] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !containerRef.current) return;

    const ctx = gsap.context(() => {
      stepRefs.current.forEach((el, idx) => {
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: 'top center',
          end: 'bottom center',
          onEnter: () => setActiveChapter(idx),
          onEnterBack: () => setActiveChapter(idx),
        });
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={containerRef}
      aria-labelledby="story-title"
      className="bg-obsidian text-ivory border-y border-obsidian-line py-20 md:py-28"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-obsidian-line">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-signal">
              The Living Investigation
            </span>
            <h2
              id="story-title"
              className="font-headline text-3xl sm:text-5xl font-bold tracking-tight mt-2"
            >
              From lost to found.
            </h2>
          </div>

          {/* Accessible manual / keyboard chapter switcher */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Story chapters">
            {CHAPTERS.map((ch, idx) => (
              <button
                key={ch.num}
                type="button"
                role="tab"
                aria-selected={activeChapter === idx}
                onClick={() => {
                  setActiveChapter(idx);
                  stepRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className={`px-3 py-1.5 rounded-full font-mono text-xs transition-colors ${
                  activeChapter === idx
                    ? 'bg-signal text-paper'
                    : 'bg-obsidian-elevated text-stone-dark/70 border border-obsidian-line hover:text-ivory'
                }`}
              >
                {ch.num}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 pt-12 items-start">
          {/* Left scrolling chapters */}
          <div className="lg:col-span-5 flex flex-col gap-12 lg:gap-24 lg:py-8">
            {CHAPTERS.map((ch, idx) => {
              const isCurrent = activeChapter === idx;
              return (
                <div
                  key={ch.num}
                  ref={(el) => {
                    stepRefs.current[idx] = el;
                  }}
                  onClick={() => setActiveChapter(idx)}
                  className={`cursor-pointer border-l-2 pl-6 py-2 transition-all duration-300 ${
                    isCurrent
                      ? 'border-signal opacity-100'
                      : 'border-obsidian-line opacity-55 hover:opacity-85'
                  }`}
                >
                  <span className="font-mono text-xs tracking-wider text-signal">{ch.tag}</span>
                  <h3 className="font-headline text-2xl sm:text-3xl font-bold mt-2 text-ivory">
                    {ch.headline}
                  </h3>
                  <p className="text-base text-stone-dark/80 mt-3 leading-relaxed">{ch.body}</p>
                </div>
              );
            })}
          </div>

          {/* Right Sticky Visual Stage */}
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <div className="relative h-[380px] sm:h-[460px] rounded-xl bg-obsidian-elevated border border-obsidian-line overflow-hidden flex items-center justify-center p-6">
              {/* Chapter indicator */}
              <div className="absolute top-4 left-5 flex items-center gap-2">
                <span className="font-mono text-xs text-signal">
                  {CHAPTERS[activeChapter].num} / 04
                </span>
                <span className="text-xs text-stone-dark/70">
                  {CHAPTERS[activeChapter].headline}
                </span>
              </div>

              {/* Dynamic Scene SVG Trails */}
              <svg viewBox="0 0 400 280" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                {activeChapter === 1 && (
                  <>
                    <line x1="200" y1="140" x2="92" y2="76" stroke="#FF5126" strokeWidth="2" className="trace-dash-animate" />
                    <line x1="200" y1="140" x2="310" y2="76" stroke="#666666" strokeWidth="1.5" strokeDasharray="5 5" />
                    <line x1="200" y1="140" x2="305" y2="216" stroke="#C92A2A" strokeWidth="1.5" strokeDasharray="4 4" />
                  </>
                )}
                {activeChapter === 2 && (
                  <>
                    <line x1="200" y1="140" x2="92" y2="76" stroke="#FF5126" strokeWidth="2.5" />
                    <line x1="200" y1="140" x2="310" y2="76" stroke="#292C34" strokeWidth="1" />
                    <line x1="200" y1="140" x2="305" y2="216" stroke="#292C34" strokeWidth="1" />
                  </>
                )}
                {activeChapter === 3 && (
                  <>
                    <path d="M 60 190 C 120 190, 150 140, 200 140" stroke="#25865A" strokeWidth="2.5" fill="none" />
                    <path d="M 340 90 C 280 90, 250 140, 200 140" stroke="#25865A" strokeWidth="2.5" fill="none" />
                  </>
                )}
              </svg>

              {/* Chapter 1: Central Object + Pin */}
              {activeChapter === 0 && (
                <div className="relative z-10 flex flex-col items-center gap-4 text-center">
                  <div className="p-5 rounded-2xl bg-paper border-2 border-signal shadow-lg">
                    <ObjectArtwork kind="earbuds" className="w-24 h-24" />
                  </div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-obsidian border border-obsidian-line text-xs">
                    <MapPin className="w-3.5 h-3.5 text-signal" />
                    <span>Campus Cafeteria · Matte Black · No Photo</span>
                  </div>
                </div>
              )}

              {/* Chapter 2: Competing Candidates */}
              {activeChapter === 1 && (
                <div className="relative w-full h-full flex items-center justify-center">
                  <div className="z-10 p-4 rounded-2xl bg-paper border-2 border-signal">
                    <ObjectArtwork kind="earbuds" className="w-16 h-16" />
                  </div>
                  <div className="absolute top-12 left-8 sm:left-14 p-3 rounded-xl bg-paper border border-signal">
                    <ObjectArtwork kind="earbuds" className="w-12 h-12" />
                    <span className="block text-[10px] font-mono text-ink text-center mt-1">92%</span>
                  </div>
                  <div className="absolute top-12 right-8 sm:right-14 p-3 rounded-xl bg-paper/90 border border-stone-dark">
                    <ObjectArtwork kind="earbuds" className="w-12 h-12" />
                    <span className="block text-[10px] font-mono text-ink text-center mt-1">76%</span>
                  </div>
                  <div className="absolute bottom-10 right-10 sm:right-16 p-3 rounded-xl bg-paper/80 border border-danger">
                    <ObjectArtwork kind="earbuds" className="w-12 h-12" />
                    <span className="block text-[10px] font-mono text-danger text-center mt-1">Conflict</span>
                  </div>
                </div>
              )}

              {/* Chapter 3: Deprioritized Lookalikes + Private Seal */}
              {activeChapter === 2 && (
                <div className="relative w-full h-full flex items-center justify-center gap-6">
                  <div className="p-3 rounded-xl bg-paper/20 border border-obsidian-line opacity-30 scale-90">
                    <ObjectArtwork kind="earbuds" className="w-12 h-12" />
                  </div>
                  <div className="z-10 p-5 rounded-2xl bg-paper border-2 border-signal flex flex-col items-center gap-2">
                    <ObjectArtwork kind="earbuds" className="w-20 h-20" />
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ivory text-ink text-xs font-semibold">
                      <Lock className="w-3 h-3 text-signal" />
                      Private Check
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-paper/20 border border-obsidian-line opacity-25 scale-90">
                    <ObjectArtwork kind="earbuds" className="w-12 h-12" />
                  </div>
                </div>
              )}

              {/* Chapter 4: Recovery Union */}
              {activeChapter === 3 && (
                <div className="relative z-10 flex flex-col items-center gap-4 text-center">
                  <div className="p-5 rounded-full bg-paper border-2 border-recovery">
                    <TraceMark size={56} animate color="#111111" accentColor="#25865A" />
                  </div>
                  <span className="px-3.5 py-1 rounded-full bg-recovery text-paper text-xs font-semibold">
                    Verified &amp; Handed Over · TRC-2048
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
