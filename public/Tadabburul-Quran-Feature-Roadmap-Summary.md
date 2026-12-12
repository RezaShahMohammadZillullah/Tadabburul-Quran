# Tadabburul Quran (তাদাব্বুরুল কুরআন) — Feature, Fix & Strategic Roadmap Summary

**Platform:** Web PWA / Desktop / Android & Windows Distribution  
**Live Production URL:** `https://tadabbur.vartexengg.com`  
**Organization:** Vartex Engineering (`https://vartexengg.com`)

---

## 1. Existing Core Features (✅ Live & Preserved)

1. **Precision Prayer Times & Astronomy Dashboard (`PrayerDashboard.tsx`)**
   - Offline astronomical calculations via `adhan` supporting Hanafi & Standard Shafi'i/Maliki/Hanbali juristic schools and 7 global calculation conventions (Karachi / Bangladesh, MWL, Makkah, Egypt, ISNA, Singapore, Tehran).
   - Live milestone timeline showing Sehri End (configurable Imsak margin), Fajr, Sunrise, Ishraq, Zawal, Dhuhr, Asr, Maghrib, and Isha with live countdown.
   - GPS auto-detection, curated city selector, one-tap `.ics` yearly prayer calendar export, and local/push prayer alerts.
2. **Qibla Compass (`QiblaCompass.tsx`)**
   - Preserved completely untouched: true Kaaba great-circle bearing, distance in km, cardinal guidance, and existing compass dial UI/UX.
3. **Comprehensive Quran Reader (`QuranReader.tsx`)**
   - Full 114 Surahs (6,236 Ayahs) with both **Uthmani** and **IndoPak** Arabic scripts.
   - Word-by-word synced audio highlighting, Bangla & English translations, multiple Tafsir sources (Ibn Kathir, Fathul Majid, etc.), inline Tajweed color-coding, tap-any-word audio + pronunciation/meaning popup, and cross-device reading progress.
   - Full-text Arabic + phonetic + Bangla/English topic search (`build_search_index.ts`) & bookmarked Ayahs.
   - Custom typography sliders, screen Wake Lock, and styled PNG/link Ayah share cards (`ayahCard.ts`, `SharedAyahCardModal.tsx`).
4. **Hifzul Quran Memorizer (`HifzulQuranView.tsx`)**
   - Custom Ayah-range Loop Player (arbitrary repeat count, speed `0.75x–2x`, offline full-Surah audio caching, word-by-word highlight).
   - 7-day streak strip, daily Ayah goal tracker, Needs Review queue (`< 8/10`), and full **30-Juz & 114-Surah (6,236 Ayahs)** interactive progress report.
5. **Duas, 99 Names & Daily Azkar (`DuaView.tsx`)**
   - **40 Rabbana Duas**: sequential & custom-range audio, drag/reorder sequence, bilingual script/meaning toggles, share posters.
   - **99 Names of Allah (Asmaul Husna)**: custom ordering, Arabic + Bangla MP3 + English voice, expanded view, and share poster generator.
   - **Daily Azkar (32 Morning/Evening & Quranic Duas)**: synced Arabic audio & Bangla/English meaning audio (`public_html/web-app/azkar-audio/bn/*.mp3`), speed control, custom sequence, and share posters.
6. **Offline PWA & Distribution (`SettingsView.tsx`)**
   - IndexedDB full Quran text/Tafsir/audio pack downloader, Web App Manifest, Service Worker, privacy policy page, PDF guide, and one-click distribution packs.

---

## 2. Bugs Fixed & Quality Upgrades (✅ Completed in This Release)

1. **Terminology & Cultural Consistency Cleanup**
   - Removed all unintended occurrences of `"শরীফ"` / `"শরিফ"` across UI translations, Quick Sunnah labels (`৪ কুল`), Qibla Compass captions, Quran search text, and Haramain reciter bios (`মসজিদুল হারাম (মক্কা)`), while preserving intentional student demo names (`শরিফুজ্জামান`).
2. **Prayer Tab Quick Sunnah Shortcuts Alignment**
   - Standardized the Quick Sunnah Shortcuts strip to the exact 5 daily Sunnahs in sequence:
     1. **Surah Al-Kahf** (`18:1`)
     2. **Ayatul Kursi** (`2:255`)
     3. **Last 2 Ayahs of Al-Baqarah** (`2:285`)
     4. **Surah Al-Mulk** (`67:1`)
     5. **4 Quls** (Al-Ikhlas `112:1`, Al-Falaq `113:1`, An-Nas `114:1`, Al-Kafirun `109:1`)
3. **cPanel Live Azkar Audio Compatibility & Safe Packaging**
   - Synchronized `DailyAzkarCard.tsx` audio queries to `?v=27` to match cPanel `public_html/web-app/azkar-audio/bn/*.mp3`.
   - Excluded `azkar-audio/bn/` from `tadabburul-quran-app-pack.zip` so extracting the Standard cPanel pack over `public_html/web-app/` **never touches or overwrites** existing live audio files on cPanel.
4. **Cleaner Share Cards & Larger Poster Readability**
   - Removed `"৪০ রাব্বানা দোয়া"` heading clutter from 40 Rabbana share posters while preserving contextual titles on Daily Azkar cards.
   - Removed `"A1"` and `"A1 পোস্টার প্রিভিউ"` labels from 99 Names share cards and filenames (`আল্লাহ তাআলার ৯৯টি গুণবাচক নাম`), boosted Bangla/English poster font defaults, expanded font-size sliders (`pronSize` up to `28px`, `meaningSize` up to `26px`), and added dynamic font scaling for shorter Ayahs.
5. **3-Layer Automated Hijri Calendar Synchronization (`astronomy.ts`)**
   - Resolved off-by-one Hijri date drift in Bangladesh/South Asia via: (1) regional offline `-1` baseline for zones like `Asia/Dhaka`, (2) cached daily online sync via `api.aladhan.com/v1/gToH`, and (3) optional `-2..+2` manual adjustment in Settings.
6. **Word-by-Word Seek Synchronization Hardening (`QuranReader.tsx`)**
   - Added strict seek guards (`seeking` lock, stale-position clear on jump, `920ms` drift recovery verification, and `70ms` inter-word gap bridging) so highlighted Quran words never desynchronize from audio seeks.
7. **Offline Hifz Speech Recognition Safe Fallback (`HifzulQuranView.tsx`)**
   - Added `isLikelyArabicTranscript()` filtering so offline/English browser voice transcripts never penalize a valid Arabic recitation.
   - Added automatic offline fallback to **Local Microphone Self-Check Recording** (`MediaRecorder` Blob capture + side-by-side playback against Qari reference audio + honest stage-aware self-grading).

---

## 3. Newly Implemented Features (✅ Completed in This Release)

1. **Optional Draggable Floating Voice Command Assistant (`VoiceAccessibilityBar.tsx`)**
   - Disabled by default (`Settings` toggle `On / Off`, plus quick close `×`), freely draggable anywhere on screen with persisted viewport coordinates.
   - Bilingual Bangla & English voice navigation across all tabs, Dua sub-sections (`৪০ রাব্বানা`, `৯৯ নাম`, `ডেইলি আজকার`), serial ranges (`২ থেকে ৬ শোনাও`), language playback modes (`শুধু আরবি`, `আরবি এবং বাংলা অর্থ`, `আরবি এবং ইংরেজি অর্থ`), and Hifz recall controls (`২০ পার্সেন্ট লুকাও`).
2. **3-Stage `8 + 2` Hifz Evaluation System (`arabicMatch.ts` + `server.ts`)**
   - **Stage 1 — Easy (`সহজ`):** Evaluates memorization recall (`0–8`) with forgiving phonetic tolerance; grants full `+2` bonus (`10/10`) when recall reaches completion threshold.
   - **Stage 2 — Medium (`মাঝারি`):** Balanced fuzzy matching + lenient Tajweed/Madd/Ghunnah evaluation (`0–8` + `0–2`).
   - **Stage 3 — Pro (`প্রফেশনাল`):** Strict exact consonant matching (zero substitution tolerance) + disciplined Madd, Ghunnah, Qalqalah, and Makhraj grading (`0–8` + `0–2`) backed by `/api/hifz-tajweed` (`gemini-4-hydrogen`) when running in Enterprise/Server mode, or deterministic cadence verification in offline/static mode.
3. **Progressive Cloze Word Hiding (`0%` · `20%` · `50%` · `100%`)**
   - Deterministic progressive masking tailored for adult & child memorizers with optional **1st-Letter Hint** and **Tap-to-Peek** reveal per blanked word.
4. **Dual Distribution Packaging (`Standard cPanel` + `Enterprise Local Installer`)**
   - **Standard Edition (`tadabburul-quran-app-pack.zip`):** Drop-in cPanel static PWA update without changing existing UI/UX or overwriting `azkar-audio/bn/*.mp3`.
   - **Enterprise / Hifz Academy Demo Edition (`tadabburul-quran-enterprise-academy-local.zip` / `tadabbur-hifz-demo-installer.zip`):** Offline-ready local laptop installer with 1-click Windows & cross-platform launchers (`INSTALL-AND-RUN-WINDOWS.bat`, `START-HIFZ-DEMO.bat`, `START-WINDOWS.bat`, `CREATE-DESKTOP-SHORTCUT.bat`, `START-MAC-LINUX.sh`), zero-dependency local server (`server-start.mjs`), and the complete 4-panel **Tadabbur Hifz Connect** system (`Student` with `20% / 50% / 100%` Off Sabak Exam + 4-sec peek + audio recorder, `Ustad` with tap-to-mark red/yellow words & live audio classroom, `Principal` with 5-batch Silent Hidden Observer & Google Drive toggle + CSV export, and `Vartex Admin` with storage scaling calculator).

---

## 4. Implementation Status vs Future Roadmap (✅ Completed vs 📋 Planned)

### Completed (✅ Implemented & Ready Now)
- ✅ Full Standard Edition bug-fix suite (Terminology cleanup, 5 Quick Sunnahs, Share card scaling & clean headers, 3-layer Hijri sync, Waqf word-by-word audio sync, Azkar `?v=27` compatibility)
- ✅ Optional Draggable Floating Voice Assistant + Dua Sub-sections & Serial Range Commands
- ✅ Progressive `0% / 20% / 50% / 100%` Word Hiding + Tap-to-Peek + 1st-Letter Hint (available in both standalone Hifz & Enterprise Academy Student Panel)
- ✅ 3-Stage `8 + 2` Hifz Scoring (`Easy / Medium / Pro`) + Offline Voice Recording Fallback
- ✅ Restored 4-Panel Enterprise Hifz Academy (`Student`, `Ustad`, `Principal`, `Vartex Admin`) + 1-Click Windows Demo Installer ZIP + Full GitHub Source Backup ZIP

### Planned / Not Yet Built (📋 Strategic Future Roadmap)
- 📋 **FSRS Spaced Repetition Revision Queue** — Personalized adaptive review schedule (`1d -> 3d -> 7d -> 21d`) prioritized per learner recall accuracy.
- 📋 **Verse-Join Transition Drills (আয়াত-জয়েন অনুশীলন)** — Dedicated practice mode pairing the last 2–3 words of an Ayah with the opening 2–3 words of the next Ayah to prevent Salah transition slips.
- 📋 **Listen-First Shadowing Guided Mode** — Structured 3–5x Qari listening lock before blind recitation unlock.
- 📋 **Cloud Enterprise SaaS & Multi-Tenant Madrasah Backend** — Real user accounts, Ustaz/Student/Parent portals (Firestore or PostgreSQL), cloud recitation audio review queues, and weekly parent progress reports.
- 📋 **Native Mobile Store Packaging & Offline On-Device Arabic ASR** — Capacitor `.aab` / `.apk` (Google Play) and `.ipa` (App Store) builds with native `SCHEDULE_EXACT_ALARM` prayer notifications and embedded on-device Whisper/Vosk Arabic model.

---

## 5. Safe cPanel Update & Rollback Procedure

1. In cPanel File Manager inside `public_html/web-app/`, create a backup ZIP of existing `index.html`, `sw.js`, and `assets/`.
2. Upload `tadabburul-quran-app-pack.zip` to `public_html/web-app/` and extract it directly in place. Existing `public_html/web-app/azkar-audio/bn/*.mp3` files are **not included** in this ZIP and remain completely safe.
3. To roll back anytime, delete the new `assets/` folder and re-extract your pre-update backup ZIP.
