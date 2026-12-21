# Standard Qaida Integration

This change ports the standalone Qaida learning experience into the Standard Tadabbur app.

## Included
- Noorani, Nadia, and Adult 20-day curricula and lesson data.
- Lesson reader, progress/bookmarks, exam studio, matching game, microphone practice, and tracing pad.
- Desktop and mobile navigation, app routing, and Bangla/English voice-command navigation.
- Quran cross-navigation from lesson references.

## Storage
Qaida progress uses the origin-local key `tadabbur_qaida_progress_v1`. Standard and Academy are hosted on separate origins, so their browser local storage remains separate.

## Audio
The Qaida audio helper checks `/qaida-audio/{tileId}.mp3` first, then uses the configured CDN/Quran word-by-word fallbacks, and finally Arabic speech synthesis when available. The original 147 local MP3 assets have not yet been included in this Standard source branch; therefore offline playback of those local clips is not yet guaranteed. Network playback fallback is available for supported tiles.

## Safety boundary
This is a Standard source branch change only. It does not change Academy tenant routing, Academy API/database code, student records, or the production `main` branch. No cPanel deployment is performed by this change.
