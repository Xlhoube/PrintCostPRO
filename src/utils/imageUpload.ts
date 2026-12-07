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
            const webp = canvas.toDataURL('image/webp', 0.85);
            if (webp.startsWith('data:image/webp') && webp.length < out.length) {
              out = webp;
            }
          }
          if (out.length > MAX_DATA_URL_LENGTH) {
            // Paint white background for JPEG fallback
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
