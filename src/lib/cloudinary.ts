/**
 * Cloudinary Free Unsigned Upload Helper (Zero-Cost Media Storage)
 * - Default Cloud Name: p8motygd
 * - Default Unsigned Upload Preset: audiobook_unsigned
 * - Images (book covers & page illustrations): https://api.cloudinary.com/v1_1/p8motygd/image/upload
 * - Audio (.mp3 / .wav from DeeVox, Gemini TTS, or Edge Neural): https://api.cloudinary.com/v1_1/p8motygd/video/upload
 *
 * Uses ONLY public unsigned upload config (cloudName + uploadPreset).
 * Never requires or stores any secret Cloudinary API key or API secret.
 */

export const CLOUD_NAME = 'p8motygd';
export const UPLOAD_PRESET = 'audiobook_unsigned';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

export interface CloudinaryImageUploadResult {
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
}

export interface CloudinaryAudioUploadResult {
  secureUrl: string;
  publicId: string;
  duration: number;
  bytes: number;
  format: string;
}

const CLOUDINARY_STORAGE_KEY = 'puthighor_cloudinary_config_v1';
const CLOUD_NAME_RE = /^[a-zA-Z0-9_-]{2,64}$/;
const UPLOAD_PRESET_RE = /^[a-zA-Z0-9_-]{2,128}$/;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB

export function getEnvCloudinaryConfig(): CloudinaryConfig {
  return {
    cloudName: (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? '').trim(),
    uploadPreset: (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? '').trim(),
  };
}

export function getStoredCloudinaryConfig(): CloudinaryConfig {
  try {
    const raw = localStorage.getItem(CLOUDINARY_STORAGE_KEY);
    if (!raw) return { cloudName: '', uploadPreset: '' };
    const parsed = JSON.parse(raw) as Partial<CloudinaryConfig>;
    return {
      cloudName:
        typeof parsed.cloudName === 'string' ? parsed.cloudName.trim() : '',
      uploadPreset:
        typeof parsed.uploadPreset === 'string'
          ? parsed.uploadPreset.trim()
          : '',
    };
  } catch {
    return { cloudName: '', uploadPreset: '' };
  }
}

export function saveStoredCloudinaryConfig(config: CloudinaryConfig): void {
  const cleaned: CloudinaryConfig = {
    cloudName: config.cloudName.trim(),
    uploadPreset: config.uploadPreset.trim(),
  };
  try {
    localStorage.setItem(CLOUDINARY_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredCloudinaryConfig(): void {
  try {
    localStorage.removeItem(CLOUDINARY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getActiveCloudinaryConfig(): CloudinaryConfig & {
  source: 'env' | 'local' | 'default';
  isConfigured: boolean;
} {
  const localCfg = getStoredCloudinaryConfig();
  if (localCfg.cloudName && localCfg.uploadPreset) {
    return { ...localCfg, source: 'local', isConfigured: true };
  }
  const envCfg = getEnvCloudinaryConfig();
  if (envCfg.cloudName && envCfg.uploadPreset) {
    return { ...envCfg, source: 'env', isConfigured: true };
  }
  return {
    cloudName: CLOUD_NAME,
    uploadPreset: UPLOAD_PRESET,
    source: 'default',
    isConfigured: true,
  };
}

function validateCloudinaryConfig(cfg: CloudinaryConfig): CloudinaryConfig {
  const cloudName = cfg.cloudName.trim();
  const uploadPreset = cfg.uploadPreset.trim();
  if (!cloudName || !uploadPreset) {
    throw new Error(
      'Cloudinary কনফিগার করা নেই। Cloud Name এবং Unsigned Upload Preset দিন।'
    );
  }
  if (!CLOUD_NAME_RE.test(cloudName)) {
    throw new Error(
      'Cloudinary Cloud Name সঠিক নয় (শুধু ইংরেজি অক্ষর, সংখ্যা, _ বা - ব্যবহার করুন)।'
    );
  }
  if (!UPLOAD_PRESET_RE.test(uploadPreset)) {
    throw new Error(
      'Cloudinary Upload Preset সঠিক নয় (শুধু ইংরেজি অক্ষর, সংখ্যা, _ বা - ব্যবহার করুন)।'
    );
  }
  return { cloudName, uploadPreset };
}

function uploadFormDataWithProgress<T>(
  endpoint: string,
  formData: FormData,
  onProgress?: (pct: number) => void
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'Cloudinary সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ যাচাই করুন।'
        )
      );
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as Record<
          string,
          unknown
        >;
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve(parsed as T);
        } else {
          const errObj = parsed.error as { message?: string } | undefined;
          reject(
            new Error(
              errObj?.message ||
                `Cloudinary আপলোড ব্যর্থ হয়েছে (HTTP ${xhr.status})`
            )
          );
        }
      } catch {
        reject(
          new Error(`Cloudinary অপ্রত্যাশিত উত্তর দিয়েছে (HTTP ${xhr.status})`)
        );
      }
    };

    xhr.send(formData);
  });
}

/**
 * Upload a book cover or page illustration to Cloudinary (`/image/upload`).
 */
export async function uploadImageToCloudinary(
  file: File | Blob,
  options?: {
    folder?: string;
    fileName?: string;
    configOverride?: CloudinaryConfig;
    onProgress?: (pct: number) => void;
  }
): Promise<CloudinaryImageUploadResult> {
  const cfg = validateCloudinaryConfig(
    options?.configOverride ?? getActiveCloudinaryConfig()
  );

  if (file.size <= 0) {
    throw new Error('খালি ইমেজ ফাইল আপলোড করা যাবে না।');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('ইমেজ ফাইলটি ১০ MB-এর চেয়ে ছোট হতে হবে।');
  }
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error(
      'দয়া করে একটি বৈধ ইমেজ ফাইল (JPG, PNG, WebP) নির্বাচন করুন।'
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;
  const formData = new FormData();
  if (options?.fileName) {
    formData.append('file', file, options.fileName);
  } else {
    formData.append('file', file);
  }
  formData.append('upload_preset', cfg.uploadPreset);
  if (options?.folder) {
    formData.append('folder', options.folder);
  }

  const raw = await uploadFormDataWithProgress<{
    secure_url?: string;
    public_id?: string;
    width?: number;
    height?: number;
    bytes?: number;
    format?: string;
  }>(endpoint, formData, options?.onProgress);

  if (!raw.secure_url || !raw.secure_url.startsWith('https://')) {
    throw new Error('Cloudinary থেকে বৈধ HTTPS ইমেজ লিংক পাওয়া যায়নি।');
  }

  return {
    secureUrl: raw.secure_url,
    publicId: raw.public_id ?? '',
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    bytes: Number(raw.bytes) || file.size,
    format: raw.format ?? 'webp',
  };
}

/**
 * Upload a Porbo audio file (.mp3 / .wav) to Cloudinary (`/video/upload`).
 * Returns permanent `secureUrl` and exact `duration` in seconds.
 */
export async function uploadAudioToCloudinary(
  file: File | Blob,
  options?: {
    folder?: string;
    fileName?: string;
    configOverride?: CloudinaryConfig;
    onProgress?: (pct: number) => void;
  }
): Promise<CloudinaryAudioUploadResult> {
  const cfg = validateCloudinaryConfig(
    options?.configOverride ?? getActiveCloudinaryConfig()
  );

  if (file.size <= 0) {
    throw new Error('খালি অডিও ফাইল আপলোড করা যাবে না।');
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new Error('অডিও ফাইলটি ৫০ MB-এর চেয়ে ছোট হতে হবে।');
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/video/upload`;
  const formData = new FormData();
  const safeName =
    options?.fileName ||
    (file instanceof File ? file.name : 'porbo-narration.mp3');
  formData.append('file', file, safeName);
  formData.append('upload_preset', cfg.uploadPreset);
  if (options?.folder) {
    formData.append('folder', options.folder);
  }

  const raw = await uploadFormDataWithProgress<{
    secure_url?: string;
    public_id?: string;
    duration?: number;
    bytes?: number;
    format?: string;
  }>(endpoint, formData, options?.onProgress);

  if (!raw.secure_url || !raw.secure_url.startsWith('https://')) {
    throw new Error('Cloudinary থেকে বৈধ HTTPS অডিও লিংক পাওয়া যায়নি।');
  }

  return {
    secureUrl: raw.secure_url,
    publicId: raw.public_id ?? '',
    duration:
      typeof raw.duration === 'number' && Number.isFinite(raw.duration)
        ? raw.duration
        : 0,
    bytes: Number(raw.bytes) || file.size,
    format: raw.format ?? 'mp3',
  };
}

/**
 * Tests an unsigned Cloudinary Cloud Name + Upload Preset by uploading a tiny 1x1 PNG pixel.
 */
export async function testCloudinaryConnection(
  config: CloudinaryConfig
): Promise<CloudinaryImageUploadResult> {
  const validated = validateCloudinaryConfig(config);
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
    0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
    0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  const tinyBlob = new Blob([pngBytes], { type: 'image/png' });
  return uploadImageToCloudinary(tinyBlob, {
    folder: 'puthighor/connection-test',
    fileName: 'ping.png',
    configOverride: validated,
  });
}
