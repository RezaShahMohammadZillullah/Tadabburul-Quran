import { ParsedVoiceCommand } from './utils/voiceCommandParser';

export const VOICE_COMMAND_EVENT = 'tadabbur:voice-command';

let pendingDuaCommand: ParsedVoiceCommand | null = null;
let pendingQuranCommand: ParsedVoiceCommand | null = null;
let pendingHifzCommand: ParsedVoiceCommand | null = null;

export function dispatchVoiceCommand(cmd: ParsedVoiceCommand): void {
  if (typeof window === 'undefined') return;

  // Route pending commands to the feature that owns them; never leak Quran playback
  // commands into a later-mounted Dua card.
  if (cmd.tab === 'dua' || cmd.duaSection) {
    pendingDuaCommand = { ...cmd };
    const queued = pendingDuaCommand;
    window.setTimeout(() => {
      if (pendingDuaCommand === queued) pendingDuaCommand = null;
    }, 3000);
  }

  if (
    cmd.tab === 'quran' &&
    (cmd.audioMode || cmd.rangeStart !== undefined || cmd.action !== undefined)
  ) {
    pendingQuranCommand = { ...cmd };
    const queued = pendingQuranCommand;
    window.setTimeout(() => {
      if (pendingQuranCommand === queued) pendingQuranCommand = null;
    }, 3000);
  }

  if (cmd.hifzHidePercent !== undefined || cmd.hifzDifficulty !== undefined) {
    pendingHifzCommand = { ...cmd };
    const queued = pendingHifzCommand;
    window.setTimeout(() => {
      if (pendingHifzCommand === queued) pendingHifzCommand = null;
    }, 3000);
  }

  window.dispatchEvent(new CustomEvent<ParsedVoiceCommand>(VOICE_COMMAND_EVENT, { detail: cmd }));
}

export function subscribeVoiceCommand(
  handler: (cmd: ParsedVoiceCommand) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (evt: Event) => {
    const custom = evt as CustomEvent<ParsedVoiceCommand>;
    if (custom?.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(VOICE_COMMAND_EVENT, listener);
  return () => window.removeEventListener(VOICE_COMMAND_EVENT, listener);
}

export function peekPendingDuaSection(): 'rabbana' | 'asma' | 'azkar' | undefined {
  return pendingDuaCommand?.duaSection;
}

export function consumePendingDuaCommand(
  section?: 'rabbana' | 'asma' | 'azkar'
): ParsedVoiceCommand | null {
  if (!pendingDuaCommand) return null;
  if (pendingDuaCommand.duaSection && section && pendingDuaCommand.duaSection !== section) {
    return null;
  }
  const cmd = pendingDuaCommand;
  pendingDuaCommand = null;
  return cmd;
}

export function consumePendingQuranCommand(): ParsedVoiceCommand | null {
  if (!pendingQuranCommand) return null;
  const cmd = pendingQuranCommand;
  pendingQuranCommand = null;
  return cmd;
}

export function consumePendingHifzCommand(): ParsedVoiceCommand | null {
  if (!pendingHifzCommand) return null;
  const cmd = pendingHifzCommand;
  pendingHifzCommand = null;
  return cmd;
}
