import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { AppShell } from '../components/AppShell';
import { ProgressStepper } from '../components/ProgressStepper';
import { PhotoUploader } from '../components/PhotoUploader';
import { CAMPUS_LANDMARKS, CampusMap } from '../components/CampusMap';

const LOST_STEPS = [
  { number: 1, label: 'Item Details' },
  { number: 2, label: 'Photos & Features' },
  { number: 3, label: 'Location & Time' },
  { number: 4, label: 'Review & Submit' },
];

export const ReportLostPage: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics & Audio');
  const [description, setDescription] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [distinguishing, setDistinguishing] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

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
      if (!brand && res.brand && res.brand !== 'unknown') setBrand(res.brand);
      if (!colour && res.colour && res.colour !== 'unknown') setColour(res.colour);
      if (!distinguishing && res.distinguishing_characteristics) {
        setDistinguishing(res.distinguishing_characteristics);
      }
      if (res.category && res.category !== 'unknown') setCategory(res.category);
    } catch {
      // user can still fill manually
    } finally {
      setAnalyzing(false);
    }
  };

  const handleContinueToStep2 = async () => {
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
      fd.append('brand', brand.trim() || 'unknown');
      fd.append('colour', colour.trim() || 'unknown');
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
      <main className="flex-1 max-w-4xl w-full mx-auto px-gutter-md md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-sm">
          <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
            <Link to="/" className="hover:text-on-surface">
              Home
            </Link>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              chevron_right
            </span>
            <span className="text-on-surface">Report Lost Item</span>
          </nav>
          <h1 className="font-headline text-headline-lg text-on-surface">Report a Lost Item</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Follow four quick steps so our AI detective can search for matching items.
          </p>
        </div>

        {step <= 4 && <ProgressStepper steps={LOST_STEPS} currentStep={step} />}

        {error && (
          <div className="bg-error-container border border-error rounded-md p-gutter-md text-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {step === 1 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 1 of 4</span>
              <h2 className="font-headline text-headline-md text-on-surface">What did you lose?</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Describe your item in everyday language. Photos are optional.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-on-surface">Item name</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Black Wireless Earbuds Case"
                  className="w-full rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-sm">
                <span className="font-label text-label-md text-on-surface">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                >
                  <option>Electronics &amp; Audio</option>
                  <option>Wallets &amp; IDs</option>
                  <option>Keys</option>
                  <option>Bags &amp; Backpacks</option>
                  <option>Water Bottles &amp; Accessories</option>
                  <option>Clothing</option>
                </select>
              </label>

              <div className="flex flex-col gap-gutter-sm">
                <label htmlFor="lost-desc" className="font-label text-label-md text-on-surface">
                  Description
                </label>
                <textarea
                  id="lost-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe colour, brand, shape, stickers, scratches, or where you last saw it..."
                  className="w-full rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  Tip: Mention size, material, or anything attached to it.
                </span>
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <Link
                to="/"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Cancel</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleContinueToStep2()}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary hover:opacity-90 font-label text-label-lg"
              >
                <span>Continue to Photos &amp; Features</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 2 of 4</span>
              <h2 className="font-headline text-headline-md text-on-surface">Photos and identifying features</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Adding a photo is optional for lost items, but helps us narrow down matches faster.
              </p>
            </div>

            <PhotoUploader
              previewUrl={photoPreview}
              onFileSelected={(file, preview) => {
                setPhotoFile(file);
                setPhotoPreview(preview);
                void runPreviewAnalysis(file);
              }}
            />

            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-gutter-xs text-primary">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span className="font-label text-label-lg">
                    {analyzing ? 'Extracting details...' : 'AI-suggested details'}
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant">Editable</span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                You can edit or correct any AI observation below. Leave blank if unknown.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Brand</span>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g., SoundCore, Hydro Flask (optional)"
                    className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Primary colour</span>
                  <input
                    type="text"
                    value={colour}
                    onChange={(e) => setColour(e.target.value)}
                    placeholder="e.g., Matte Black"
                    className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Distinguishing characteristics</span>
                <input
                  type="text"
                  value={distinguishing}
                  onChange={(e) => setDistinguishing(e.target.value)}
                  placeholder="Scratches, stickers, dents, accessories..."
                  className="rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                />
              </label>
            </div>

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
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                <span>Continue to Location &amp; Time</span>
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
              <span className="font-mono text-mono-md text-primary">Step 3 of 4</span>
              <h2 className="font-headline text-headline-md text-on-surface">Where and when did you last see it?</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Approximate locations and times help us prioritize nearby found items. Click the map to refine the pin.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Quick landmark</span>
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
                <span className="font-label text-label-md text-on-surface">Campus zone</span>
                <select
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value)}
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                >
                  <option>Central Campus &amp; Dining</option>
                  <option>North Academic Quad</option>
                  <option>Library &amp; Student Union</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Date</span>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="rounded bg-surface-container-low border border-outline px-gutter-md py-3 text-body-md text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Approximate time</span>
                <input
                  type="text"
                  value={approxTime}
                  onChange={(e) => setApproxTime(e.target.value)}
                  placeholder="e.g., Between 9:30 AM and 10:00 AM"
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
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                <span>Continue to Review</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="bg-surface-container border border-outline rounded-lg p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-md text-primary">Step 4 of 4</span>
              <h2 className="font-headline text-headline-md text-on-surface">Review and submit your report</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Confirm these details before we start searching for matches.
              </p>
            </div>

            <div className="bg-surface-container-low border border-outline rounded-md p-gutter-md grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div>
                <span className="font-label text-label-md text-on-surface-variant">Item</span>
                <p className="font-title text-title-md text-on-surface">{title}</p>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {[brand, colour, distinguishing].filter(Boolean).join(' · ') || category}
                </p>
              </div>
              <div>
                <span className="font-label text-label-md text-on-surface-variant">Last seen</span>
                <p className="font-title text-title-md text-on-surface">
                  {locationName} · {eventDate} ({approxTime})
                </p>
              </div>
            </div>

            <details className="bg-surface-container-low border border-outline rounded-md p-gutter-md" open>
              <summary className="font-label text-label-lg text-on-surface cursor-pointer flex items-center justify-between">
                <span>Private ownership details (optional)</span>
                <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                  expand_more
                </span>
              </summary>
              <div className="pt-gutter-md flex flex-col gap-gutter-sm">
                <p className="font-body text-body-sm text-on-surface-variant">
                  These details are kept private and help us verify ownership. Never enter passwords or PINs.
                </p>
                <input
                  type="text"
                  value={privateEvidence}
                  onChange={(e) => setPrivateEvidence(e.target.value)}
                  placeholder="e.g., Inside hinge mark, missing left earbud, engraved initials..."
                  className="w-full rounded bg-surface border border-outline px-gutter-md py-2 text-body-md text-on-surface"
                />
              </div>
            </details>

            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-3 rounded text-on-surface-variant hover:text-on-surface font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg disabled:opacity-60"
              >
                <span>{submitting ? 'Starting Investigation...' : 'Start Investigation'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  search
                </span>
              </button>
            </div>
          </section>
        )}

        {step === 5 && createdCase && (
          <section className="bg-surface-container border border-primary rounded-lg p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
            <div className="w-14 h-14 rounded-full bg-primary-container text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                check_circle
              </span>
            </div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Your report has been submitted. TRACE is now searching for matches.
            </h2>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              Case <span className="font-mono text-mono-md text-on-surface">{createdCase.case_code}</span> is active.
              You will be notified as soon as we find potential matches.
            </p>
            <Link
              to={`/cases/${createdCase.investigation_id}`}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-3 rounded bg-primary text-on-primary font-label text-label-lg"
            >
              <span>View Investigation</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </section>
        )}
      </main>
    </AppShell>
  );
};
