import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock, Search } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ObjectArtwork, type ObjectKind } from '../components/ObjectIllustrations';
import { ObjectScanner, type ScannedAttributes } from '../components/ObjectScanner';
import { CAMPUS_LANDMARKS, CampusMap } from '../components/CampusMap';
import { TraceMark } from '../components/TraceMark';

const CATEGORIES: Array<{ label: string; kind: ObjectKind }> = [
  { label: 'Electronics & Audio', kind: 'earbuds' },
  { label: 'Wallets & IDs', kind: 'wallet' },
  { label: 'Keys', kind: 'keys' },
  { label: 'Water Bottles & Accessories', kind: 'bottle' },
  { label: 'Bags & Backpacks', kind: 'backpack' },
  { label: 'Clothing', kind: 'jacket' },
];

export const ReportLostPage: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics & Audio');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [attrs, setAttrs] = useState<ScannedAttributes>({
    brand: '',
    colour: '',
    shape: '',
    material: '',
    distinguishing: '',
  });
  const [analyzing, setAnalyzing] = useState(false);
  const [hasResults, setHasResults] = useState(false);

  const [locationName, setLocationName] = useState(CAMPUS_LANDMARKS[0].name);
  const [campusZone, setCampusZone] = useState(CAMPUS_LANDMARKS[0].zone);
  const [lat, setLat] = useState(CAMPUS_LANDMARKS[0].lat);
  const [lng, setLng] = useState(CAMPUS_LANDMARKS[0].lng);
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [approxTime, setApproxTime] = useState('Around 9:45 AM');
  const [privateEvidence, setPrivateEvidence] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCase, setCreatedCase] = useState<{ investigation_id: string; case_code: string } | null>(null);

  const runPreviewAnalysis = async (fileOverride?: File) => {
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('category', category);
      fd.append('description', description);
      if (fileOverride || photoFile) {
        fd.append('image', (fileOverride || photoFile) as File);
      }
      const res = await api.analyzeDraft(fd);
      setAttrs((prev) => ({
        brand: prev.brand || (res.brand !== 'unknown' ? res.brand : ''),
        colour: prev.colour || (res.colour !== 'unknown' ? res.colour : ''),
        shape: prev.shape || (res.shape !== 'unknown' ? res.shape : ''),
        material: prev.material || (res.material !== 'unknown' ? res.material : ''),
        distinguishing: prev.distinguishing || res.distinguishing_characteristics || '',
        aiMode: res.ai_mode,
      }));
      setHasResults(true);
    } catch {
      // editable manually
    } finally {
      setAnalyzing(false);
    }
  };

  const handleContinueStep2 = async () => {
    if (!title.trim() || !description.trim()) {
      setError('Please enter an item name and short description before continuing.');
      return;
    }
    setError(null);
    setStep(2);
    await runPreviewAnalysis();
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('report_type', 'lost');
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      fd.append('brand', attrs.brand.trim() || 'unknown');
      fd.append('colour', attrs.colour.trim() || 'unknown');
      fd.append('shape', attrs.shape.trim() || 'unknown');
      fd.append('material', attrs.material.trim() || 'unknown');
      fd.append('distinguishing_characteristics', attrs.distinguishing.trim());
      fd.append('location_name', locationName.trim());
      fd.append('campus_zone', campusZone);
      fd.append('latitude', String(lat));
      fd.append('longitude', String(lng));
      fd.append('event_date', eventDate);
      fd.append('approximate_time_label', approxTime.trim());
      if (privateEvidence.trim()) {
        fd.append('private_evidence', privateEvidence.trim());
      }
      if (photoFile) {
        fd.append('image', photoFile);
      }
      const res = await api.createReport(fd);
      setCreatedCase({ investigation_id: res.investigation_id, case_code: res.case_code });
      setStep(5);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit lost report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        {/* Editorial Step Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-dark pb-6">
          <div>
            <Link to="/" className="text-xs font-mono text-muted hover:text-ink">
              ← Back to Home
            </Link>
            <h1 className="font-headline text-3xl sm:text-5xl font-bold tracking-tight text-ink mt-2">
              {step === 5 ? 'Trace initiated.' : 'What are we looking for?'}
            </h1>
          </div>
          {step <= 4 && (
            <div className="flex items-baseline gap-2">
              <span className="font-headline text-4xl sm:text-5xl font-bold text-signal">
                0{step}
              </span>
              <span className="font-mono text-sm text-muted">/ 04</span>
            </div>
          )}
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger rounded-md p-4 text-sm text-danger font-medium">
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.section
              key="step-1"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-7"
            >
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-muted">
                  Step 01 · Choose Object Category
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-3">
                  {CATEGORIES.map((c) => {
                    const selected = category === c.label;
                    return (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => setCategory(c.label)}
                        className={`p-3 rounded-lg border text-left flex flex-col items-center gap-2 transition-colors ${
                          selected
                            ? 'bg-paper border-signal text-ink'
                            : 'bg-paper/60 border-stone-dark text-muted hover:border-ink hover:text-ink'
                        }`}
                      >
                        <ObjectArtwork kind={c.kind} className="w-12 h-12" />
                        <span className="text-xs font-semibold text-center leading-tight">
                          {c.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-paper border border-stone-dark rounded-lg p-6 flex flex-col gap-5">
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-ink">Item name</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Black Wireless Earbuds Case"
                    className="rounded border border-stone-dark bg-ivory/60 px-4 py-3 text-base text-ink focus:border-signal focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold text-ink">
                    Describe what disappeared (photos are optional)
                  </span>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Colour, brand, scuffs, stickers, or where you remember last having it..."
                    className="rounded border border-stone-dark bg-ivory/60 px-4 py-3 text-base text-ink focus:border-signal focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link to="/" className="text-sm font-semibold text-muted hover:text-ink">
                  Cancel
                </Link>
                <button
                  type="button"
                  onClick={() => void handleContinueStep2()}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm transition-colors"
                >
                  <span>Continue to Scanner &amp; Features</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="step-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-6"
            >
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-muted">
                  Step 02 · Interactive Object Scanner (Photo Optional)
                </span>
                <p className="text-sm text-muted mt-1">
                  If you have a reference photo, drop it below. Otherwise, review what we extracted from your description.
                </p>
              </div>

              <ObjectScanner
                previewUrl={photoPreview}
                analyzing={analyzing}
                hasResults={hasResults}
                attributes={attrs}
                onChange={(patch) => setAttrs((prev) => ({ ...prev, ...patch }))}
                onFileSelected={(file, preview) => {
                  setPhotoFile(file);
                  setPhotoPreview(preview);
                  void runPreviewAnalysis(file);
                }}
                onManualExtract={() => void runPreviewAnalysis()}
                optionalNote="Photo optional for lost items — even an older photo helps."
              />

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm transition-colors"
                >
                  <span>Location &amp; Time</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="step-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-6"
            >
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-muted">
                  Step 03 · Last Known Location &amp; Time
                </span>
                <p className="text-sm text-muted mt-1">
                  Select a campus landmark or click the map to refine coordinates.
                </p>
              </div>

              <div className="bg-paper border border-stone-dark rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-ink-soft">Campus landmark</span>
                  <select
                    value={locationName}
                    onChange={(e) => {
                      const lm = CAMPUS_LANDMARKS.find((l) => l.name === e.target.value);
                      setLocationName(e.target.value);
                      if (lm) {
                        setCampusZone(lm.zone);
                        setLat(lm.lat);
                        setLng(lm.lng);
                      }
                    }}
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                  >
                    {CAMPUS_LANDMARKS.map((lm) => (
                      <option key={lm.name} value={lm.name}>
                        {lm.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Date</span>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Approximate time</span>
                  <input
                    type="text"
                    value={approxTime}
                    onChange={(e) => setApproxTime(e.target.value)}
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                  />
                </label>
              </div>

              <CampusMap
                lat={lat}
                lng={lng}
                label={locationName}
                interactive
                onSelectCoordinates={(nLat, nLng) => {
                  setLat(nLat);
                  setLng(nLng);
                }}
              />

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm transition-colors"
                >
                  <span>Review &amp; Submit</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 4 && (
            <motion.section
              key="step-4"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-6"
            >
              <div className="bg-paper border border-stone-dark rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <span className="font-mono text-xs text-muted">Missing Item</span>
                  <h2 className="font-headline text-2xl font-bold text-ink mt-1">{title}</h2>
                  <p className="text-sm text-muted mt-1">
                    {[attrs.brand, attrs.colour, attrs.distinguishing].filter(Boolean).join(' · ') || category}
                  </p>
                </div>
                <div>
                  <span className="font-mono text-xs text-muted">Last Seen</span>
                  <p className="font-semibold text-ink mt-1">{locationName}</p>
                  <p className="font-mono text-xs text-muted mt-1">
                    {eventDate} · {approxTime}
                  </p>
                </div>
              </div>

              <div className="bg-paper border border-stone-dark rounded-lg p-6 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-ink font-semibold text-sm">
                  <Lock className="w-4 h-4 text-signal" />
                  <span>Private Ownership Evidence (Optional)</span>
                </div>
                <p className="text-xs text-muted">
                  Stored securely in your private vault and never shown publicly. Never enter passwords or device PINs.
                </p>
                <input
                  type="text"
                  value={privateEvidence}
                  onChange={(e) => setPrivateEvidence(e.target.value)}
                  placeholder="e.g., Only the right earbud was inside; tiny mark inside hinge..."
                  className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-signal text-paper font-semibold text-sm hover:opacity-90 disabled:opacity-60"
                >
                  <Search className="w-4 h-4" />
                  <span>{submitting ? 'Launching Investigation...' : 'Start Investigation'}</span>
                </button>
              </div>
            </motion.section>
          )}

          {step === 5 && createdCase && (
            <motion.section
              key="step-5"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="bg-paper border border-ink/15 rounded-xl p-10 flex flex-col items-center text-center gap-5"
            >
              <TraceMark size={64} animate color="#111111" accentColor="#FF5126" />
              <span className="font-mono text-xs text-signal">{createdCase.case_code}</span>
              <h2 className="font-headline text-3xl font-bold text-ink">
                Your investigation is active.
              </h2>
              <p className="text-base text-muted max-w-md">
                TRACE has analyzed your report, built Item DNA, and compared it against discovered items.
              </p>
              <Link
                to={`/cases/${createdCase.investigation_id}`}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm transition-colors"
              >
                <span>Open Living Investigation</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
};
