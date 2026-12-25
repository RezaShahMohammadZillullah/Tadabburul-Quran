export interface NativePrayerAudioPayload {
  events: Array<{ id: string; prayer: string; waqt: number }>;
  candidates: Array<{
    id: number;
    segments: Array<{ ch: number; v: number; wFrom?: number; wTo?: number }>;
  }>;
}

declare global {
  interface Window {
    AndroidPrayerAudio?: {
      requestAudioPermissions: () => string;
      getNotificationPermissionStatus: () => string;
      requestNotificationPermission: () => string;
      syncSchedule: (payload: string) => void;
      cancelSchedule: () => void;
      sendTestNotification: () => string;
      testFajrSequence: (candidates: string) => string;
    };
  }
}

export function isNativePrayerAudioAvailable(): boolean {
  return typeof window !== 'undefined' && !!window.AndroidPrayerAudio;
}
export function getNativeNotificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try {
    const state = window.AndroidPrayerAudio!.getNotificationPermissionStatus();
    return state === 'granted' || state === 'denied' || state === 'default' ? state : 'default';
  } catch { return 'default'; }
}

export function requestNativeNotificationPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try {
    const state = window.AndroidPrayerAudio!.requestNotificationPermission();
    if (state === 'ready') return 'granted';
    if (state === 'notifications_disabled') return 'denied';
    return 'default';
  } catch { return 'default'; }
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

export function sendNativePrayerTestNotification(): string {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try { return window.AndroidPrayerAudio!.sendTestNotification(); }
  catch { return 'error'; }
}

export function testNativeFajrSequence(candidates: NativePrayerAudioPayload['candidates']): string {
  if (!isNativePrayerAudioAvailable()) return 'unsupported';
  try { return window.AndroidPrayerAudio!.testFajrSequence(JSON.stringify(candidates)); }
  catch { return 'error'; }
}
