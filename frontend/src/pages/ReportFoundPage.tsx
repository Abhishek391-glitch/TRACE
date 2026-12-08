import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ProgressStepper } from '../components/ProgressStepper';
import { PhotoUploader } from '../components/PhotoUploader';
import { CAMPUS_LANDMARKS, CampusMap } from '../components/CampusMap';

const FOUND_STEPS = [
  { number: 1, label: 'Item Details' },
  { number: 2, label: 'Photos & Features' },
  { number: 3, label: 'Location & Time' },
  { number: 4, label: 'Review & Submit' },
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

  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [shape, setShape] = useState('');
  const [material, setMaterial] = useState('');
  const [distinguishing, setDistinguishing] = useState('');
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
      if (res.brand && res.brand !== 'unknown') setBrand(res.brand);
      if (res.colour && res.colour !== 'unknown') setColour(res.colour);
      if (res.shape && res.shape !== 'unknown') setShape(res.shape);
      if (res.material && res.material !== 'unknown') setMaterial(res.material);
      if (res.category && res.category !== 'unknown') setCategory(res.category);
      if (res.distinguishing_characteristics) {
        setDistinguishing(res.distinguishing_characteristics);
      }
      if (!title.trim() && res.colour && res.category) {
        setTitle(`${res.colour !== 'unknown' ? res.colour + ' ' : ''}${res.category.split('&')[0].trim()}`);
      }
    } catch {
      // editable manually
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('Please give the found item a short name.');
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
      fd.append('description', description.trim() || `${colour} ${brand} ${title}`.trim());
      fd.append('brand', brand.trim() || 'unknown');
      fd.append('colour', colour.trim() || 'unknown');
      fd.append('shape', shape.trim() || 'unknown');
      fd.append('material', material.trim() || 'unknown');
      fd.append('distinguishing_characteristics', distinguishing.trim());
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
      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm">
          <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
            <Link to="/" className="hover:text-on-surface">
              Home
            </Link>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              chevron_right
            </span>
            <span className="text-on-surface">Report Found Item</span>
          </nav>
          <h1 className="font-headline text-headline-lg text-on-surface">Report a Found Item</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Share a photo and a few details so we can match this item to its owner.
          </p>
        </div>

        <ProgressStepper steps={FOUND_STEPS} currentStep={step} />

        {error && (
          <div className="bg-error-container border border-error rounded-md p-gutter-md text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {step === 1 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 1 of 4 · Item Details</span>
              <h2 className="font-headline text-headline-md text-on-surface">What did you find?</h2>
            </div>

            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Item name</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Matte Black Earbuds Case"
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                >
                  <option>Electronics &amp; Audio</option>
                  <option>Wallets &amp; IDs</option>
                  <option>Keys</option>
                  <option>Bags &amp; Backpacks</option>
                  <option>Water Bottles &amp; Accessories</option>
                  <option>Clothing</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Public description</span>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe visible appearance without revealing secret internal proof..."
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                />
              </label>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <Link to="/" className="px-gutter-md py-3 text-on-surface-variant hover:text-on-surface font-label text-label-lg">
                Cancel
              </Link>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                <span>Continue to Photos &amp; Features</span>
                <span className="material-symbols-outlined text-title-md">arrow_forward</span>
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 2 of 4 · Photos &amp; Identifying Features</span>
              <h2 className="font-headline text-headline-md text-on-surface">Upload a clear photograph</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Our AI reads visual clues from your photo to help find the owner. Sensitive details are never shown publicly.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
              <div className="md:col-span-5 flex flex-col gap-gutter-sm">
                <PhotoUploader
                  previewUrl={photoPreview}
                  title="Take or upload item photo"
                  subtitle="Camera-friendly upload. Original sensitive photos are stored privately."
                  onFileSelected={(file, preview) => {
                    setPhotoFile(file);
                    setPhotoPreview(preview);
                    void runPreviewAnalysis(file);
                  }}
                />
                {!photoFile && (
                  <button
                    type="button"
                    onClick={() => void runPreviewAnalysis()}
                    className="w-full px-gutter-md py-2 rounded bg-surface-container-low border border-outline text-secondary hover:bg-surface-container-high font-label text-label-md"
                  >
                    Extract from description instead
                  </button>
                )}
              </div>

              <div className="md:col-span-7 bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-gutter-xs text-primary">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span className="font-label text-label-lg">
                      {analyzing ? 'Analyzing photo & details...' : 'AI-suggested details'}
                    </span>
                  </div>
                  <span className="font-body text-body-sm text-on-surface-variant">Editable</span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Review what our AI noticed. You can correct any observation if it looks off.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Item name</span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Black Earbuds Case"
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Category</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    >
                      <option>Electronics &amp; Audio</option>
                      <option>Wallets &amp; IDs</option>
                      <option>Keys</option>
                      <option>Bags &amp; Backpacks</option>
                      <option>Water Bottles &amp; Accessories</option>
                      <option>Clothing</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Brand</span>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="SoundCore / unknown"
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Colour</span>
                    <input
                      type="text"
                      value={colour}
                      onChange={(e) => setColour(e.target.value)}
                      placeholder="Matte Black"
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Shape</span>
                    <input
                      type="text"
                      value={shape}
                      onChange={(e) => setShape(e.target.value)}
                      placeholder="Compact oval-square"
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Material</span>
                    <input
                      type="text"
                      value={material}
                      onChange={(e) => setMaterial(e.target.value)}
                      placeholder="Matte plastic"
                      className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Distinguishing characteristics (scratches, dents, stickers, accessories)
                  </span>
                  <input
                    type="text"
                    value={distinguishing}
                    onChange={(e) => setDistinguishing(e.target.value)}
                    placeholder="e.g., Light scuff mark on top right corner of lid"
                    className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                  />
                </label>
              </div>
            </div>

            <details className="bg-surface-container-low border border-outline rounded-md p-gutter-md" open>
              <summary className="font-label text-label-lg text-on-surface cursor-pointer flex items-center justify-between">
                <span>Private verification details (kept hidden from claimants)</span>
                <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                  expand_more
                </span>
              </summary>
              <div className="pt-gutter-sm flex flex-col gap-gutter-sm">
                <p className="font-body text-body-sm text-on-surface-variant">
                  These details are kept private and help us verify ownership (e.g., contents inside case, engraving, last 3 of serial).
                </p>
                <input
                  type="text"
                  value={privateEvidence}
                  onChange={(e) => setPrivateEvidence(e.target.value)}
                  placeholder="e.g., Only the right earbud is inside the case; tiny scratch inside hinge"
                  className="w-full rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                />
              </div>
            </details>

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg"
              >
                <span>Location &amp; Time</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 3 of 4 · Location &amp; Time</span>
              <h2 className="font-headline text-headline-md text-on-surface">Where and when did you find it?</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Location found</span>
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
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                >
                  {CAMPUS_LANDMARKS.map((lm) => (
                    <option key={lm.name} value={lm.name}>
                      {lm.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Date found</span>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Time found</span>
                <input
                  type="text"
                  value={approxTime}
                  onChange={(e) => setApproxTime(e.target.value)}
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                />
              </label>
            </div>

            <CampusMap
              lat={lat}
              lng={lng}
              label={locationName}
              interactive
              onSelectCoordinates={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
              }}
            />

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-md">arrow_back</span>
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                <span>Review &amp; Submit</span>
                <span className="material-symbols-outlined text-title-md">arrow_forward</span>
              </button>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 4 of 4 · Review &amp; Submit</span>
              <h2 className="font-headline text-headline-md text-on-surface">Confirm found item report</h2>
            </div>

            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <span className="font-label text-label-md text-on-surface-variant">Found Item</span>
                <p className="font-title text-title-md text-on-surface">{title || 'Found Item'}</p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {[brand, colour, distinguishing].filter(Boolean).join(' · ') || category}
                </p>
              </div>
              <div>
                <span className="font-label text-label-md text-on-surface-variant">Found At</span>
                <p className="font-title text-title-md text-on-surface">
                  {locationName} · {eventDate} ({approxTime})
                </p>
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-md">arrow_back</span>
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg disabled:opacity-60"
              >
                <span>{submitting ? 'Searching for Owner...' : 'Find the Owner'}</span>
                <span className="material-symbols-outlined text-title-md">arrow_forward</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </AppShell>
  );
};
