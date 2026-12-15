/**
 * Transport contract for Tadabbur Academy's first-party Live Audio Room.
 *
 * The Academy UI and classroom state must not depend on Jitsi URLs or a
 * particular media vendor. A future self-hosted WebRTC SFU/signaling service
 * will implement this interface and be injected by the live-room workspace.
 *
 * This file intentionally contains no fake/local-only transport. Until a
 * server adapter is configured, the room must report "unavailable" rather
 * than imply that microphone audio is reaching other participants.
 */

export type LiveAudioConnectionState =
  | 'unconfigured'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export type LiveAudioParticipantRole = 'ustad' | 'student' | 'principal';

export interface LiveAudioParticipant {
  /** Server-issued opaque participant id; never a client-supplied display name. */
  participantId: string;
  userId: number;
  role: LiveAudioParticipantRole;
  displayName: string;
  isSpeaking: boolean;
  isMicrophoneEnabled: boolean;
}

export interface LiveAudioJoinRequest {
  /** Academy-scoped room/session id issued by the Academy API. */
  roomId: string;
  /** Short-lived, server-issued token bound to user, role, academy and room. */
  accessToken: string;
  userId: number;
  role: LiveAudioParticipantRole;
  displayName: string;
  microphoneInitiallyEnabled: boolean;
}

export interface LiveAudioEngineEvents {
  onConnectionState(state: LiveAudioConnectionState, message?: string): void;
  onParticipantsChanged(participants: LiveAudioParticipant[]): void;
  onParticipantJoined(participant: LiveAudioParticipant): void;
  onParticipantLeft(participantId: string): void;
  onError(error: Error): void;
}

export interface LiveAudioConnection {
  setMicrophoneEnabled(enabled: boolean): Promise<void>;
  /** Ustad moderation is enforced by the server, not merely by local UI state. */
  setParticipantMicrophoneEnabled(participantId: string, enabled: boolean): Promise<void>;
  disconnect(): Promise<void>;
}

export interface LiveAudioEngine {
  readonly id: string;
  readonly displayName: string;
  connect(
    request: LiveAudioJoinRequest,
    events: LiveAudioEngineEvents
  ): Promise<LiveAudioConnection>;
}

export interface LiveAudioEngineDescriptor {
  id: string;
  displayName: string;
  state: 'unconfigured' | 'ready';
  /** Server-side endpoint/configuration status; never expose private credentials. */
  endpointConfigured: boolean;
}

/**
 * Future adapter boundary: implement with our self-hosted WebRTC SFU and
 * signaling service. Do not implement a public Jitsi URL as this engine.
 */
