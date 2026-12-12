import { ParsedVoiceCommand } from './utils/voiceCommandParser';

export const VOICE_COMMAND_EVENT = 'tadabbur:voice-command';

let pendingDuaCommand: ParsedVoiceCommand | null = null;
let pendingHifzCommand: ParsedVoiceCommand | null = null;

export function dispatchVoiceCommand(cmd: ParsedVoiceCommand): void {
  if (typeof window === 'undefined') return;

  // Store pending sub-commands briefly so newly mounted Dua/Hifz subviews consume them seamlessly
  if (
    cmd.duaSection ||
    cmd.audioMode ||
    cmd.rangeStart !== undefined ||
    cmd.action !== undefined
  ) {
    pendingDuaCommand = { ...cmd };
    window.setTimeout(() => {
      if (pendingDuaCommand === cmd) pendingDuaCommand = null;
    }, 3000);
  }

  if (cmd.hifzHidePercent !== undefined || cmd.hifzDifficulty !== undefined) {
    pendingHifzCommand = { ...cmd };
    window.setTimeout(() => {
      if (pendingHifzCommand === cmd) pendingHifzCommand = null;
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

export function consumePendingHifzCommand(): ParsedVoiceCommand | null {
  if (!pendingHifzCommand) return null;
  const cmd = pendingHifzCommand;
  pendingHifzCommand = null;
  return cmd;
}
