# First-Party Academy Live Audio — Self-Hosted Deployment Plan

## Current verified state
- The Academy UI is separate from Jitsi.
- src/services/liveAudio/AudioEngine.ts defines a vendor-neutral connection contract only.
- There is no production SFU, signaling service, LiveKit adapter, token endpoint, or participant media transport yet.
- Hifz attendance currently records authenticated room presence (join/heartbeat/leave); it does not prove that microphone audio was transmitted or heard.
- Do not enable or label the room as connected until a real server adapter is configured and an end-to-end media test passes.

## Proposed default: self-hosted LiveKit SFU
LiveKit is a self-hostable WebRTC SFU. It can run under the institution's control and does not require using Jitsi. It is a proposed implementation choice, not yet deployed or approved.

### Why a separate VM/VPS is required
The Academy application is hosted on cPanel shared hosting. A production SFU needs a stable public IP, a trusted TLS certificate, persistent server processes, direct WebRTC UDP/TCP ports, and firewall control. LiveKit's documented defaults include:
- TCP 7880 for API/WebSocket signaling (normally behind a TLS reverse proxy/load balancer).
- TCP 7881 for WebRTC fallback.
- UDP 50000–60000 for WebRTC media, or an explicitly configured UDP mux port.
- Optional TURN/UDP 3478 and TURN/TLS 5349 (or 443 when no load balancer is used).
- A public DNS name and trusted SSL certificate.

Those direct UDP media ports cannot be handled by an ordinary HTTP reverse proxy. Therefore, do not attempt to run the SFU inside the current cPanel document root. Use a separate VM/VPS with firewall and DNS control. The PHP Academy API can remain on cPanel.

## Proposed architecture

1. **Academy frontend (existing app):** use the LiveKit browser client adapter to connect to the configured secure WebSocket endpoint. Publish audio only; no camera/video track.
2. **Academy PHP API (existing cPanel app):** authenticate the current Student/Ustad/Principal session, validate tenant, active room and assigned Ustad, then issue a short-lived room token.
3. **LiveKit SFU (separate institution-controlled VM):** route audio between authenticated room participants.
4. **Server-side moderation:** Ustad/Principal controls are enforced through server participant permissions, not local UI state.
5. **Attendance reconciliation:** use authenticated server-side participant join/leave events or signed webhooks as the authoritative media connection record. Keep the current room-presence heartbeat as a separate fallback/audit signal until the media events are verified.

## Security rules
- Store the LiveKit API key and secret only on the server/private configuration; never place the secret in React, browser bundles, GitHub, or a public cPanel folder.
- The browser receives only a short-lived signed participant token.
- Use opaque participant identities and tenant-scoped opaque room names. Do not put real names, phone numbers, email addresses or Student IDs into LiveKit identity/room-name fields.
- The backend must derive the user ID, role, Academy ID and display name from the authenticated session/database; never trust client-supplied identity.
- Student tokens must be restricted to the current Academy room and to the permissions currently granted by the Ustad. Ustad/Principal moderation must be server-authorized.
- Use short token lifetimes and remove participants server-side when access is revoked. Self-hosted LiveKit does not provide the same token revocation behavior as LiveKit Cloud; short TTLs and server-side participant removal are important.
- Do not issue a token if the room is not live, the Student is inactive/unassigned, the Ustad is not active, or the tenant does not match.

## Configuration values (placeholders only)
The future server integration will need these values stored outside the public web root:
- TADABBUR_LIVE_AUDIO_URL — for example, a secure WebSocket endpoint such as wss://audio.example.org.
- TADABBUR_LIVE_AUDIO_API_KEY — server-side key.
- TADABBUR_LIVE_AUDIO_API_SECRET — server-side secret.
- Optional TURN configuration and a private webhook signing secret.

Do not put real values in this repository. The owner must provision DNS, TLS and firewall access on the separate VM and enter the secrets privately.

## Implementation sequence after server approval
1. Provision the VM, public DNS, TLS and firewall; verify WebSocket plus UDP/TCP reachability.
2. Deploy and harden LiveKit; configure a health endpoint and monitoring.
3. Add a PHP token endpoint that uses the authenticated Academy session and issues room-scoped, role-scoped, short-lived tokens.
4. Add the LiveKit browser SDK and implement the existing LiveAudioEngine contract.
5. Implement server-side participant moderation and single-speaker turn control.
6. Add signed server webhook verification and reconcile actual media join/leave with hifz_live_attendance.
7. Test Student/Ustad/Principal flows across two separate Academies, reconnects, mobile networks, denied microphone permissions, and stale sessions.
8. Only then change the UI from “server not configured” to “connected”.

## Explicit non-actions
- No cPanel credentials or hosting session are needed by ChatGPT.
- No VPS has been purchased or provisioned.
- No Jitsi replacement or Jitsi configuration change is included.
- No audio server is claimed to be operational until the full end-to-end tests pass.

## Official references
- LiveKit self-hosted deployment: https://docs.livekit.io/transport/self-hosting/deployment/
- LiveKit ports and firewall: https://docs.livekit.io/transport/self-hosting/ports-firewall/
- LiveKit VM deployment: https://docs.livekit.io/transport/self-hosting/vm/
- LiveKit token grants and permissions: https://docs.livekit.io/frontends/reference/tokens-grants/
- LiveKit authentication/token generation: https://docs.livekit.io/frontends/build/authentication/
