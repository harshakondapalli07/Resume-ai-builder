import { auth } from './firebase';
import type { UploadedResumeRecord } from '../types';

export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export interface CloudinaryUploadResponse {
  pdfUrl: string;
  publicId: string;
  format: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  resourceType: 'raw' | 'image';
  deliveryType: 'authenticated' | 'private' | 'upload';
  extractedText: string;
  extractionNote: string;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return file.type === 'application/pdf' || lower.endsWith('.pdf');
}

async function requireIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to manage resume PDFs.');
  }
  return user.getIdToken();
}

export type CloudinaryStatus = 'ready' | 'unconfigured' | 'unreachable' | 'auth_error';

export async function checkCloudinaryStatus(): Promise<CloudinaryStatus> {
  try {
    const token = await requireIdToken();
    const res = await fetch('/api/resumes/status', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) return 'auth_error';
    if (res.status === 404 || res.status >= 500) return 'unreachable';
    if (!res.ok) return 'unreachable';
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object' || !('configured' in data)) return 'unreachable';
    return data.configured ? 'ready' : 'unconfigured';
  } catch (err) {
    if (err instanceof Error && /sign in/i.test(err.message)) return 'auth_error';
    return 'unreachable';
  }
}

export async function uploadResumePdf(
  file: File,
  onProgress?: (percent: number) => void
): Promise<CloudinaryUploadResponse> {
  if (!file) {
    throw new Error('No file selected. Please choose a PDF resume.');
  }
  if (!isPdfFile(file)) {
    throw new Error('Invalid file type. Only PDF files are supported for secure storage.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('File exceeds the 10 MB maximum size limit.');
  }

  const token = await requireIdToken();

  return new Promise<CloudinaryUploadResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/resumes/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 95));
        onProgress(pct);
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during upload. Please check your connection and try again.'));
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data as unknown as CloudinaryUploadResponse);
      } else if (xhr.status === 404 && typeof data.error !== 'string') {
        reject(
          new Error(
            'The PDF upload server endpoint (/api/resumes/upload) was not found on this deployment. Open the app preview with the backend running or redeploy your server/API routes.'
          )
        );
      } else {
        const msg =
          typeof data.error === 'string'
            ? data.error
            : `Upload failed with status ${xhr.status}. Please try again.`;
        reject(new Error(msg));
      }
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

export async function fetchResumePdfBlob(
  record: Pick<UploadedResumeRecord, 'publicId' | 'fileName' | 'resourceType' | 'deliveryType'>,
  disposition: 'inline' | 'attachment' = 'inline'
): Promise<Blob> {
  if (!record.publicId) {
    throw new Error('No stored PDF is attached to this resume record.');
  }
  const token = await requireIdToken();
  const response = await fetch('/api/resumes/file', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      publicId: record.publicId,
      fileName: record.fileName,
      resourceType: record.resourceType ?? 'raw',
      deliveryType: record.deliveryType ?? 'authenticated',
      disposition,
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data?.error === 'string' ? data.error : 'Unable to retrieve the PDF file.'
    );
  }
  return response.blob();
}

export async function downloadResumePdf(
  record: Pick<UploadedResumeRecord, 'publicId' | 'fileName' | 'resourceType' | 'deliveryType'>
): Promise<void> {
  const blob = await fetchResumePdfBlob(record, 'attachment');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = record.fileName.toLowerCase().endsWith('.pdf')
    ? record.fileName
    : `${record.fileName}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function deleteResumePdfAsset(
  record: Pick<UploadedResumeRecord, 'publicId' | 'resourceType' | 'deliveryType'>
): Promise<void> {
  if (!record.publicId) return;
  const token = await requireIdToken();
  const response = await fetch('/api/resumes/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      publicId: record.publicId,
      resourceType: record.resourceType ?? 'raw',
      deliveryType: record.deliveryType ?? 'authenticated',
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data?.error === 'string' ? data.error : 'Unable to delete the PDF from cloud storage.'
    );
  }
}
