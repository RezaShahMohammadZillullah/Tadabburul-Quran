import { LanguageCode } from '../types/app';

export type ShareCardOutcome =
  | { kind: 'shared-native'; notice?: undefined }
  | { kind: 'cancelled'; notice?: undefined }
  | { kind: 'native-share-sheet-opened'; notice: string; inIframe: false }
  | { kind: 'downloaded'; notice: string; inIframe: boolean }
  | { kind: 'unavailable'; notice: string; inIframe: boolean };

declare global {
  interface Window {
    AndroidCardShare?: {
      sharePng: (base64Png: string, fileName: string) => string;
    };
  }
}

function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Unable to read card image'));
    reader.readAsDataURL(blob);
  });
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('Invalid PNG data URL');
  return dataUrl.slice(comma + 1);
}

/**
 * Shares the actual rendered PNG. Android WebView uses a native ACTION_SEND
 * bridge; supported browsers use Web Share file sharing. If neither can hand
 * off the image, download the PNG instead of pretending it was copied/shared.
 */
export async function shareCardPngWithFallback(params: {
  blob: Blob | null;
  fileName: string;
  title: string;
  text: string;
  shareUrl?: string;
  lang: LanguageCode;
}): Promise<ShareCardOutcome> {
  const { blob, fileName, title, lang } = params;
  const inIframe = isRunningInIframe();

  if (!blob || blob.size === 0) {
    return {
      kind: 'unavailable',
      inIframe,
      notice: lang === 'bn'
        ? 'কার্ডের ছবি তৈরি হয়নি। আবার চেষ্টা করুন।'
        : 'The card image could not be generated. Please try again.',
    };
  }

  // 1. Android APK/WebView: pass the real PNG to the native Android chooser.
  if (typeof window !== 'undefined' && window.AndroidCardShare) {
    try {
      const base64 = await blobToBase64(blob);
      const result = window.AndroidCardShare.sharePng(base64, fileName);
      if (result === 'opening') {
        return {
          kind: 'native-share-sheet-opened',
          inIframe: false,
          notice: lang === 'bn'
            ? 'Android শেয়ার মেনু খোলা হয়েছে। WhatsApp বা Messenger-এ ছবিটি সংযুক্ত আছে কি না দেখে তারপর পাঠান।'
            : 'Android share sheet opened. Check that the image is attached in WhatsApp or Messenger before sending.',
        };
      }
    } catch {
      // Fall through to browser file sharing or a real PNG download.
    }
  }

  const file = typeof File !== 'undefined'
    ? new File([blob], fileName, { type: 'image/png' })
    : null;

  // 2. Browser/PWA: only use Web Share when the actual image file is supported.
  if (file && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    let canShareFile = true;
    if (typeof navigator.canShare === 'function') {
      try {
        canShareFile = navigator.canShare({ files: [file] });
      } catch {
        canShareFile = false;
      }
    }

    if (canShareFile) {
      try {
        await navigator.share({ files: [file], title });
        return { kind: 'shared-native' };
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return { kind: 'cancelled' };
        }
        // Do not fall back to text/link sharing: the requested image was not shared.
      }
    }
  }

  // 3. Honest fallback: save the actual PNG so the user can attach it manually.
  if (typeof document !== 'undefined') {
    try {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return {
        kind: 'downloaded',
        inIframe,
        notice: lang === 'bn'
          ? 'কার্ডের PNG ছবি ডাউনলোড হয়েছে। এখন WhatsApp/Messenger-এ Attach বা Gallery থেকে ছবিটি নির্বাচন করে পাঠান।'
          : 'The PNG card was downloaded. Attach it from Gallery/Files in WhatsApp or Messenger.',
      };
    } catch {
      // Report a clear failure below.
    }
  }

  return {
    kind: 'unavailable',
    inIframe,
    notice: lang === 'bn'
      ? 'এই পরিবেশে ছবিটি শেয়ার বা ডাউনলোড করা যায়নি।'
      : 'This environment could not share or download the image.',
  };
}
