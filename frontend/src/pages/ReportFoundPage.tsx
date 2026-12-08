import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ObjectArtwork, type ObjectKind } from '../components/ObjectIllustrations';
import { ObjectScanner, type ScannedAttributes } from '../components/ObjectScanner';
import { CAMPUS_LANDMARKS, CampusMap } from '../components/CampusMap';

const CATEGORIES: Array<{ label: string; kind: ObjectKind }> = [
  { label: 'Electronics & Audio', kind: 'earbuds' },
  { label: 'Wallets & IDs', kind: 'wallet' },
  { label: 'Keys', kind: 'keys' },
  { label: 'Water Bottles & Accessories', kind: 'bottle' },
  { label: 'Bags & Backpacks', kind: 'backpack' },
  { label: 'Clothing', kind: 'jacket' },
];

export const ReportFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(2);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics & Audio');
  const [description, setDescription] = useState('');

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [hasResults, setHasResults] = useState(false);

  const [attrs, setAttrs] = useState<ScannedAttributes>({
    brand: '',
    colour: '',
    shape: '',
    material: '',
    distinguishing: '',
  });
  const [privateEvidence, setPrivateEvidence] = useState('');

  const [locationName, setLocationName] = useState(CAMPUS_LANDMARKS[0].name);
  const [campusZone, setCampusZone] = useState(CAMPUS_LANDMARKS[0].zone);
  const [lat, setLat] = useState(CAMPUS_LANDMARKS[0].lat);
  const [lng, setLng] = useState(CAMPUS_LANDMARKS[0].lng);
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [approxTime, setApproxTime] = useState('10:15 AM');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runPreviewAnalysis = async (fileOverride?: File) => {
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append('title', title || 'Found item');
      fd.append('category', category);
      fd.append('description', description || 'Found item photo uploaded');
      if (fileOverride || photoFile) {
        fd.append('image', (fileOverride || photoFile) as File);
      }
      const res = await api.analyzeDraft(fd);
      setAttrs((prev) => ({
        brand: res.brand !== 'unknown' ? res.brand : prev.brand,
        colour: res.colour !== 'unknown' ? res.colour : prev.colour,
        shape: res.shape !== 'unknown' ? res.shape : prev.shape,
        material: res.material !== 'unknown' ? res.material : prev.material,
        distinguishing: res.distinguishing_characteristics || prev.distinguishing,
        aiMode: res.ai_mode,
      }));
      if (res.category && res.category !== 'unknown') setCategory(res.category);
      if (!title.trim() && res.colour && res.category) {
        setTitle(`${res.colour !== 'unknown' ? res.colour + ' ' : ''}${res.category.split('&')[0].trim()}`);
      }
      setHasResults(true);
    } catch {
      // editable manually
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('Please enter an item name before submitting.');
      setStep(1);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('report_type', 'found');
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('description', description.trim() || `${attrs.colour} ${attrs.brand} ${title}`.trim());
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
      navigate(`/cases/${res.investigation_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit found report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-10 md:py-14 flex flex-col gap-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-dark pb-6">
          <div>
            <Link to="/" className="text-xs font-mono text-muted hover:text-ink">
              ← Back to Home
            </Link>
            <h1 className="font-headline text-3xl sm:text-5xl font-bold tracking-tight text-ink mt-2">
              What did you discover?
            </h1>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-headline text-4xl sm:text-5xl font-bold text-signal">
              0{step}
            </span>
            <span className="font-mono text-sm text-muted">/ 04</span>
          </div>
        </div>

        {error && (
          <div className="bg-danger-soft border border-danger rounded-md p-4 text-sm text-danger font-medium">
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.section
              key="f-step-1"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex flex-col gap-6"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => setCategory(c.label)}
                    className={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-colors ${
                      category === c.label
                        ? 'bg-paper border-signal text-ink'
                        : 'bg-paper/60 border-stone-dark text-muted hover:border-ink'
                    }`}
                  >
                    <ObjectArtwork kind={c.kind} className="w-12 h-12" />
                    <span className="text-xs font-semibold text-center leading-tight">{c.label}</span>
                  </button>
                ))}
              </div>

              <div className="bg-paper border border-stone-dark rounded-lg p-6 flex flex-col gap-4">
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-ink">Item name</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Matte Black Earbuds Case"
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-base text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-ink">Public description</span>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe outer appearance without revealing private internal proof..."
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-base text-ink"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between">
                <Link to="/" className="text-sm font-semibold text-muted hover:text-ink">
                  Cancel
                </Link>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm"
                >
                  <span>Photo Scanner</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section
              key="f-step-2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex flex-col gap-6"
            >
              <div className="bg-paper border border-stone-dark rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Item name</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Matte Black Earbuds Case"
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2 text-sm text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2 text-sm text-ink"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.label}>{c.label}</option>
                    ))}
                  </select>
                </label>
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
                optionalNote="Original sensitive photographs are stored privately."
              />

              <div className="bg-paper border border-stone-dark rounded-lg p-5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Lock className="w-4 h-4 text-signal" />
                  <span>Private Ownership Verification Detail (Hidden from Claimants)</span>
                </div>
                <p className="text-xs text-muted">
                  Add one private detail only the real owner would know (e.g., which earbud is inside, engraving, sticker under lid).
                </p>
                <input
                  type="text"
                  value={privateEvidence}
                  onChange={(e) => setPrivateEvidence(e.target.value)}
                  placeholder="e.g., Only the right earbud is inside; tiny scratch inside hinge"
                  className="rounded border border-stone-dark bg-ivory/60 px-3 py-2 text-sm text-ink"
                />
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Edit Category &amp; Title
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm"
                >
                  <span>Location &amp; Time</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section
              key="f-step-3"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex flex-col gap-6"
            >
              <div className="bg-paper border border-stone-dark rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-ink-soft">Location found</span>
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
                      <option key={lm.name}>{lm.name}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Date found</span>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="rounded border border-stone-dark bg-ivory/60 px-3 py-2.5 text-sm text-ink"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Time found</span>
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

              <div className="flex items-center justify-between">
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
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-ivory hover:bg-signal font-semibold text-sm"
                >
                  <span>Review &amp; Submit</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}

          {step === 4 && (
            <motion.section
              key="f-step-4"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex flex-col gap-6"
            >
              <div className="bg-paper border border-stone-dark rounded-lg p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <span className="font-mono text-xs text-muted">Found Item</span>
                  <h2 className="font-headline text-2xl font-bold text-ink mt-1">{title || 'Found Item'}</h2>
                  <p className="text-sm text-muted mt-1">
                    {[attrs.brand, attrs.colour, attrs.distinguishing].filter(Boolean).join(' · ') || category}
                  </p>
                </div>
                <div>
                  <span className="font-mono text-xs text-muted">Discovered At</span>
                  <p className="font-semibold text-ink mt-1">{locationName}</p>
                  <p className="font-mono text-xs text-muted mt-1">
                    {eventDate} · {approxTime}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between">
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
                  <span>{submitting ? 'Matching Against Lost Reports...' : 'Find the Owner'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </AppShell>
  );
};
