import { useEffect, useState } from 'react';
import { downloadResumePdf, fetchResumePdfBlob, formatFileSize } from '../lib/cloudinary';
import type { UploadedResumeRecord } from '../types';

interface PdfPreviewModalProps {
  resume: UploadedResumeRecord | null;
  onClose: () => void;
}

export function PdfPreviewModal({ resume, onClose }: PdfPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!resume) return;
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchResumePdfBlob(resume, 'inline')
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load PDF preview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [resume]);

  useEffect(() => {
    if (!resume) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resume, onClose]);

  if (!resume) return null;

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadResumePdf(resume);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-md sm:p-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
    >
      <div
        className="fixed inset-0 bg-on-surface/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-4xl h-[85vh] bg-surface-card border border-outline rounded-lg shadow-2xl flex flex-col overflow-hidden">
        <div className="px-lg py-md border-b border-outline flex items-center justify-between gap-md">
          <div className="min-w-0 flex items-center gap-sm">
            <span className="w-9 h-9 rounded-md bg-primary-soft text-on-primary-soft flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                picture_as_pdf
              </span>
            </span>
            <div className="min-w-0">
              <h2
                id="pdf-preview-title"
                className="font-headline text-headline-sm text-on-surface truncate"
              >
                {resume.fileName}
              </h2>
              <p className="font-body text-body-sm text-on-surface-secondary truncate">
                {formatFileSize(resume.fileSize)}
                {resume.uploadedAtLabel ? ` • Uploaded ${resume.uploadedAtLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-xs shrink-0">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1 px-md py-xs rounded-md bg-primary text-on-primary hover:bg-primary-hover text-label-md cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span>{downloading ? 'Downloading...' : 'Download'}</span>
            </button>
            <button
              type="button"
              aria-label="Close PDF preview"
              onClick={onClose}
              className="w-9 h-9 rounded-md border border-outline flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        <div className="flex-1 bg-surface flex items-center justify-center overflow-hidden">
          {loading && (
            <div className="flex flex-col items-center gap-sm text-on-surface-secondary text-body-sm">
              <span className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
              <span>Loading encrypted PDF preview...</span>
            </div>
          )}

          {!loading && error && (
            <div className="max-w-md p-xl text-center flex flex-col items-center gap-md">
              <span className="w-11 h-11 rounded-full bg-error-soft text-on-error-soft flex items-center justify-center">
                <span className="material-symbols-outlined" aria-hidden="true">
                  error
                </span>
              </span>
              <p className="text-body-md text-on-surface">{error}</p>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="px-lg py-xs rounded-md border border-outline bg-surface-card text-label-md text-on-surface hover:bg-surface-subtle cursor-pointer"
              >
                Try Downloading Instead
              </button>
            </div>
          )}

          {!loading && !error && blobUrl && (
            <iframe
              src={blobUrl}
              title={resume.fileName}
              className="w-full h-full border-0 bg-surface-card"
            />
          )}
        </div>
      </div>
    </div>
  );
}
