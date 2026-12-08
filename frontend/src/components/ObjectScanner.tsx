import React, { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Upload, CheckCircle2 } from 'lucide-react';

export interface ScannedAttributes {
  brand: string;
  colour: string;
  shape: string;
  material: string;
  distinguishing: string;
  aiMode?: 'gemini_live' | 'limited_local';
}

interface ObjectScannerProps {
  previewUrl: string | null;
  analyzing: boolean;
  hasResults: boolean;
  attributes: ScannedAttributes;
  onChange: (next: Partial<ScannedAttributes>) => void;
  onFileSelected: (file: File, previewUrl: string) => void;
  onManualExtract?: () => void;
  optionalNote?: string;
}

export const ObjectScanner: React.FC<ObjectScannerProps> = ({
  previewUrl,
  analyzing,
  hasResults,
  attributes,
  onChange,
  onFileSelected,
  onManualExtract,
  optionalNote,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    onFileSelected(file, URL.createObjectURL(file));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onFileSelected(file, URL.createObjectURL(file));
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      {/* Left: Prominent Photograph + Live Scanning Stage */}
      <div className="md:col-span-5 flex flex-col gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="hidden"
        />

        {previewUrl ? (
          <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-obsidian border border-ink">
            <img
              src={previewUrl}
              alt="Uploaded item under analysis"
              className="w-full h-full object-cover"
            />

            {/* Corner tracking markers */}
            <div className="absolute inset-3 pointer-events-none" aria-hidden="true">
              <span className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-signal" />
              <span className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-signal" />
              <span className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-signal" />
              <span className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-signal" />
            </div>

            {/* Restrained scanning line ONLY while backend request is active */}
            <AnimatePresence>
              {analyzing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-obsidian/35 pointer-events-none"
                >
                  <motion.div
                    className="absolute inset-x-0 h-[2px] bg-signal shadow-[0_0_12px_#FF5126]"
                    animate={{ top: ['10%', '88%', '10%'] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <div className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded bg-obsidian/90 border border-obsidian-line flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-signal animate-pulse" />
                    <span className="font-mono text-[11px] text-ivory">
                      Extracting observable attributes...
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {!analyzing && hasResults && (
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-paper/95 border border-stone-dark flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-recovery" />
                <span className="font-mono text-[11px] text-ink">
                  {attributes.aiMode === 'gemini_live' ? 'Multimodal scan complete' : 'Local attribute scan complete'}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className="aspect-[4/3] rounded-lg border-2 border-dashed border-stone-dark hover:border-signal bg-stone/40 p-6 flex flex-col items-center justify-center text-center gap-3 cursor-pointer transition-colors"
          >
            <div className="w-12 h-12 rounded-full bg-paper border border-stone-dark flex items-center justify-center">
              <Camera className="w-5 h-5 text-signal" />
            </div>
            <div>
              <p className="font-headline text-base font-semibold text-ink">
                Drop a photo or open camera
              </p>
              <p className="text-xs text-muted mt-1">
                {optionalNote || 'Private original photos are never exposed publicly.'}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-paper border border-stone-dark hover:border-ink text-xs font-semibold text-ink"
          >
            <Upload className="w-3.5 h-3.5" />
            {previewUrl ? 'Replace Photo' : 'Choose Image'}
          </button>
          {!previewUrl && onManualExtract && (
            <button
              type="button"
              onClick={onManualExtract}
              disabled={analyzing}
              className="px-3 py-2 rounded-full bg-stone/70 hover:bg-stone text-xs font-semibold text-ink"
            >
              {analyzing ? 'Scanning...' : 'Scan Text'}
            </button>
          )}
        </div>
      </div>

      {/* Right: Structured Observed Attributes beside Photo (no fabricated bounding boxes) */}
      <div className="md:col-span-7 bg-paper border border-stone-dark rounded-lg p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-stone pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-signal">
              Unique Item Details
            </span>
            <h3 className="font-headline text-lg font-semibold text-ink">
              {analyzing ? 'Analyzing observable traits...' : 'Confirm or correct what we noticed'}
            </h3>
          </div>
          <span className="text-xs text-muted">Editable</span>
        </div>

        <motion.div
          initial={false}
          animate={{ opacity: analyzing ? 0.55 : 1 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {[
            { key: 'brand', label: 'Brand', placeholder: 'e.g., SoundCore / unknown' },
            { key: 'colour', label: 'Primary Colour', placeholder: 'e.g., Matte Black' },
            { key: 'shape', label: 'Shape', placeholder: 'e.g., Compact rounded-square' },
            { key: 'material', label: 'Material', placeholder: 'e.g., Matte plastic' },
          ].map((field, idx) => (
            <motion.label
              key={field.key}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05, duration: 0.25 }}
              className="flex flex-col gap-1"
            >
              <span className="text-xs font-semibold text-ink-soft">{field.label}</span>
              <input
                type="text"
                value={attributes[field.key as keyof ScannedAttributes] || ''}
                onChange={(e) => onChange({ [field.key]: e.target.value })}
                placeholder={field.placeholder}
                className="rounded border border-stone-dark bg-ivory/60 px-3 py-2 text-sm text-ink focus:border-signal focus:outline-none"
              />
            </motion.label>
          ))}
        </motion.div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-ink-soft">
            Distinguishing characteristics (scratches, dents, stickers, accessories)
          </span>
          <input
            type="text"
            value={attributes.distinguishing}
            onChange={(e) => onChange({ distinguishing: e.target.value })}
            placeholder="Leave blank if none observed"
            className="rounded border border-stone-dark bg-ivory/60 px-3 py-2 text-sm text-ink focus:border-signal focus:outline-none"
          />
        </label>
      </div>
    </div>
  );
};
