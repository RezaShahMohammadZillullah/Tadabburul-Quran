import { LanguageCode } from '../types/app';

export type ShareCardOutcome =
  | { kind: 'shared-native'; notice?: undefined }
  | { kind: 'cancelled'; notice?: undefined }
  | { kind: 'native-share-sheet-opened'; notice: string; inIframe: false }
  | { kind: 'clipboard-copied'; notice: string; inIframe: false }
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

function errorName(error: unknown): string {
  if (error && typeof error === 'object' && 'name' in error) {
    return String((error as { name?: unknown }).name || '');
  }
  return '';
}

function downloadPng(blob: Blob, fileName: string, lang: LanguageCode, inIframe: boolean): ShareCardOutcome {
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
          ? 'কার্ড ইমেজ (.png) ডাউনলোড হয়েছে। এখন WhatsApp/Messenger-এ Attach বা Gallery থেকে ছবিটি নির্বাচন করে পাঠান।'
          : 'The PNG card was downloaded. Attach it from Gallery/Files in WhatsApp or Messenger.',
      };
    } catch {
      // Return a clear failure below.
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

/**
 * Shares the already-rendered PNG. The browser share call is deliberately
 * made synchronously before the first await so the originating tap remains
 * a valid user activation. Cancellation never triggers a download.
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

  const file = typeof File !== 'undefined'
    ? new File([blob], fileName, { type: 'image/png' })
    : null;

  // Web Share must be invoked directly in the click task—never after an await.
  if (
    !inIframe &&
    file &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    let canShareFile = false;
    try {
      canShareFile = navigator.canShare({ files: [file] });
    } catch {
      canShareFile = false;
    }

    if (canShareFile) {
      try {
        const sharePromise = navigator.share({ files: [file], title });
        await sharePromise;
        return { kind: 'shared-native' };
      } catch (error) {
        const name = errorName(error);
        if (name === 'AbortError') return { kind: 'cancelled' };
        if (name === 'NotAllowedError') {
          return downloadPng(blob, fileName, lang, inIframe);
        }
        // Other browser share failures may still use the Android native bridge.
      }
    }
  }

  // Firefox desktop does not currently expose the file-share sheet in many
  // environments. Copy the PNG to the system clipboard as a practical fallback,
  // so the user can paste it directly into WhatsApp Web or Messenger.
  const isFirefoxDesktop =
    typeof navigator !== 'undefined' &&
    /Firefox\//i.test(navigator.userAgent) &&
    !/Android/i.test(navigator.userAgent);

  if (
    isFirefoxDesktop &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const clipboardPromise = navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob }),
      ]);
      await clipboardPromise;
      return {
        kind: 'clipboard-copied',
        inIframe: false,
        notice: lang === 'bn'
          ? 'কার্ডের PNG ছবি Clipboard-এ কপি হয়েছে। WhatsApp Web বা Messenger-এর চ্যাটে গিয়ে Ctrl + V চাপুন, তারপর পাঠান।'
          : 'The PNG card was copied to the clipboard. Open a WhatsApp Web or Messenger chat, press Ctrl + V, then send.',
      };
    } catch {
      // Clipboard access can be denied by browser permissions; continue to
      // the Android bridge or the reliable download fallback.
    }
  }

  // Android WebView bridge is a separate share attempt, used only when the
  // browser file-share route was unavailable or failed for another reason.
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
      // Fall through to the actual PNG download.
    }
  }

  return downloadPng(blob, fileName, lang, inIframe);
}
