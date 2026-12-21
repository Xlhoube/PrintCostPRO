const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const MAX_DIMENSION = 400;
const MAX_DATA_URL_LENGTH = 150 * 1024; // ~150 KB cap for safe localStorage persistence

export type LogoUploadResult =
  | { ok: true; dataUrl: string }
  | { ok: false; error: 'invalid_format' | 'read_failed' };

export async function compressLogoFile(file: File): Promise<LogoUploadResult> {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_RASTER_MIME_TYPES.has(mime)) {
    return { ok: false, error: 'invalid_format' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: 'read_failed' });
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        resolve({ ok: false, error: 'read_failed' });
        return;
      }

      const img = new Image();
      img.onerror = () => resolve({ ok: false, error: 'read_failed' });
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width <= 0 || height <= 0) {
            resolve({ ok: false, error: 'read_failed' });
            return;
          }

          const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: false, error: 'read_failed' });
            return;
          }

          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          let out = canvas.toDataURL('image/png');
          if (out.length > MAX_DATA_URL_LENGTH) {
            // Paint white background for JPEG fallback (guarantees full jsPDF + print compatibility)
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            out = canvas.toDataURL('image/jpeg', 0.82);
          }

          resolve({ ok: true, dataUrl: out });
        } catch {
          resolve({ ok: false, error: 'read_failed' });
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function dataUrlToFile(dataUrl: string, baseName = 'company-logo'): File | null {
  const match = /^data:(image\/(png|jpeg));base64,([A-Za-z0-9+/=]+)$/i.exec((dataUrl || '').trim());
  if (!match) return null;
  try {
    const mime = match[1].toLowerCase();
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const binary = atob(match[3]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], `${baseName}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}
