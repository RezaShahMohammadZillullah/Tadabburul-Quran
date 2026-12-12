import { LanguageCode } from '../types/app';

export type ShareCardOutcome =
  | { kind: 'shared-native'; notice?: undefined }
  | { kind: 'cancelled'; notice?: undefined }
  | { kind: 'image-copied'; notice: string; inIframe: boolean }
  | { kind: 'text-copied'; notice: string; inIframe: boolean }
  | { kind: 'downloaded'; notice: string; inIframe: boolean };

function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Triggers native Web Share (OS share sheet: WhatsApp, Messenger, Facebook, X, etc.)
 * with the rendered PNG card image File synchronously when `blob` is pre-rendered,
 * so browser transient user activation never expires.
 */
export async function shareCardPngWithFallback(params: {
  blob: Blob | null;
  fileName: string;
  title: string;
  text: string;
  shareUrl?: string;
  lang: LanguageCode;
}): Promise<ShareCardOutcome> {
  const { blob, fileName, title, text, shareUrl, lang } = params;
  const inIframe = isRunningInIframe();

  const file =
    blob && typeof File !== 'undefined'
      ? new File([blob], fileName, { type: 'image/png' })
      : null;

  // 1. Native Share Sheet with actual PNG File (matches OS share sheet UX)
  if (file && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    let canAttemptFileShare = true;
    if (typeof navigator.canShare === 'function') {
      try {
        canAttemptFileShare = navigator.canShare({ files: [file] });
      } catch {
        canAttemptFileShare = true;
      }
    }

    if (canAttemptFileShare) {
      try {
        await navigator.share({
          files: [file],
          title,
        });
        return { kind: 'shared-native' };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { kind: 'cancelled' };
        }
        // NotAllowedError inside sandboxed iframe or unsupported file-share: try text+url or image clipboard below
      }
    }
  }

  // 2. Native Share Sheet (title/text/url) if device Web Share supports apps without files
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(
        shareUrl ? { title, text, url: shareUrl } : { title, text }
      );
      return { kind: 'shared-native' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { kind: 'cancelled' };
      }
    }
  }

  // 3. Copy actual PNG image to clipboard (never silently replace an image card with plain text)
  if (
    blob &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return {
        kind: 'image-copied',
        inIframe,
        notice: inIframe
          ? lang === 'bn'
            ? 'প্রিভিউ ফ্রেমে থাকায় ডিভাইসের শেয়ার মেনু ব্লক ছিল — কার্ডের ছবি (PNG) কপি হয়েছে ✓ (নিচের "নতুন ট্যাবে খুলে শেয়ার করুন" চাপলে WhatsApp/Facebook/Messenger-এর পূর্ণ লিস্ট আসবে, অথবা সরাসরি Ctrl+V করে ছবি পাঠান)'
            : 'Preview frame blocks the OS share menu — Card PNG image copied ✓ (Open in a new tab below for native WhatsApp/Messenger/X share sheet, or Paste Ctrl+V directly)'
          : lang === 'bn'
            ? 'এই ব্রাউজারে সরাসরি শেয়ার মেনু সাপোর্ট নেই — কার্ডের ছবি (PNG) কপি হয়েছে ✓। WhatsApp/Messenger-এ গিয়ে সরাসরি Paste (Ctrl+V) করুন অথবা নিচের অ্যাপ বাটন ব্যবহার করুন।'
            : 'Native OS share sheet is unavailable in this browser — Card PNG image copied ✓. Paste (Ctrl+V) in WhatsApp/Messenger or use the app buttons below.',
      };
    } catch {
      // fall through to PNG download
    }
  }

  // 4. Download PNG fallback if clipboard image write is blocked
  if (blob && typeof document !== 'undefined') {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      return {
        kind: 'downloaded',
        inIframe,
        notice: inIframe
          ? lang === 'bn'
            ? 'প্রিভিউ ফ্রেমে সরাসরি শেয়ার মেনু ব্লক থাকায় কার্ড ইমেজ (.png) ডাউনলোড হয়েছে ✓ — নতুন ট্যাবে অ্যাপ খুললে সব শেয়ার অ্যাপের লিস্ট পাবেন।'
            : 'OS share sheet is blocked inside preview iframe — Card PNG downloaded ✓. Open in a new tab for the full native share menu.'
          : lang === 'bn'
            ? 'কার্ড ইমেজ (.png) ডাউনলোড হয়েছে ✓ — ছবি হিসেবে শেয়ার করুন।'
            : 'Card image (.png) downloaded ✓.',
      };
    } catch {
      // ignore
    }
  }

  // 5. Last resort: plain text clipboard
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore
  }
  return {
    kind: 'text-copied',
    inIframe,
    notice:
      lang === 'bn'
        ? 'টেক্সট কপি হয়েছে ✓'
        : 'Copied text ✓',
  };
}
