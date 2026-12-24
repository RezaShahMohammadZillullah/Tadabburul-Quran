export interface NativePrayerAudioPayload {
  events: Array<{ id: string; prayer: string; waqt: number; dateKey: string }>;
  candidates: Array<{
    id: number;
    segments: Array<{ ch: number; v: number; wFrom?: number; wTo?: number }>;
  }>;
}

declare global {
  interface Window {
    AndroidPrayerAudio?: {
      requestAudioPermissions: () => string;
      notificationPermissionStatus: () => string;
      requestNotificationPermission: () => string;
      showNotification: (title: string, body: string, tag: string, targetUrl: string) => boolean;
      testFajrSequence: (candidatesJson: string) => string;
      testAdhanOnly: () => string;
      syncSchedule: (payload: string) => void;
      cancelSchedule: () => void;
    };
  }
}

export function isNativePrayerAudioAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.AndroidPrayerAudio;
}
export function requestNativePrayerAudioPermissions(): string {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try { return window.AndroidPrayerAudio!.requestAudioPermissions(); }
  catch { return 'error'; }
}
export function syncNativePrayerSchedule(payload: NativePrayerAudioPayload): void {
  if (!isNativePrayerAudioAvailable()) return;
  try { window.AndroidPrayerAudio!.syncSchedule(JSON.stringify(payload)); } catch { /* WebView teardown */ }
}
export function cancelNativePrayerSchedule(): void {
  if (!isNativePrayerAudioAvailable()) return;
  try { window.AndroidPrayerAudio!.cancelSchedule(); } catch { /* WebView teardown */ }
}

export type NativeNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNativeNotificationPermission(): NativeNotificationPermission {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try {
    return window.AndroidPrayerAudio!.notificationPermissionStatus() === 'granted'
      ? 'granted'
      : 'default';
  } catch {
    return 'unsupported';
  }
}

export async function requestNativeNotificationPermission(): Promise<NativeNotificationPermission> {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  if (getNativeNotificationPermission() === 'granted') return 'granted';
  try {
    window.AndroidPrayerAudio!.requestNotificationPermission();
    // Android displays its permission dialog asynchronously. Re-check the OS
    // permission after the Activity returns instead of re-prompting on every feature.
    for (let attempt = 0; attempt < 24; attempt += 1) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
      const status = getNativeNotificationPermission();
      if (status === 'granted') return 'granted';
    }
    return getNativeNotificationPermission();
  } catch {
    return 'unsupported';
  }
}

export function showNativeNotification(title: string, body: string, tag: string, targetUrl: string): boolean {
  if (!isNativePrayerAudioAvailable() || getNativeNotificationPermission() !== 'granted') return false;
  try {
    return window.AndroidPrayerAudio!.showNotification(title, body, tag, targetUrl);
  } catch {
    return false;
  }
}

export function testNativeFajrSequence(candidates: NativePrayerAudioPayload['candidates']): string {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try {
    return window.AndroidPrayerAudio!.testFajrSequence(JSON.stringify(candidates));
  } catch {
    return 'error';
  }
}

export function testNativeAdhanOnly(): string {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try {
    return window.AndroidPrayerAudio!.testAdhanOnly();
  } catch {
    return 'error';
  }
}
