import React, { useRef } from 'react';

interface PhotoUploaderProps {
  previewUrl: string | null;
  onFileSelected: (file: File, previewUrl: string) => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export const PhotoUploader: React.FC<PhotoUploaderProps> = ({
  previewUrl,
  onFileSelected,
  title = 'Upload a reference photo (optional)',
  subtitle = 'Even an older photo of your item helps.',
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    onFileSelected(file, url);
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="hidden"
      />
      {previewUrl ? (
        <div className="flex flex-col gap-gutter-sm">
          <div className="aspect-[4/3] rounded-md overflow-hidden border border-primary bg-surface-container-low">
            <img src={previewUrl} alt="Uploaded item preview" className="w-full h-full object-cover" />
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-surface-container-low border border-outline text-on-surface hover:bg-surface-container-high font-label text-label-md"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              photo_camera
            </span>
            <span>Retake / Replace Photo</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed border-outline hover:border-primary rounded-md ${
            compact ? 'p-gutter-md' : 'p-gutter-lg'
          } bg-surface-container-low flex flex-col items-center text-center gap-gutter-sm transition-colors duration-state-change`}
        >
          <span className="material-symbols-outlined text-headline-lg text-secondary" aria-hidden="true">
            add_a_photo
          </span>
          <p className="font-title text-title-md text-on-surface">{title}</p>
          <p className="font-body text-body-sm text-on-surface-variant">{subtitle}</p>
        </button>
      )}
    </div>
  );
};
