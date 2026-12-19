# Qaida module restoration

The Academy development branch includes the restored Qaida learning experience.

- Main view: `src/components/QaidaView.tsx`
- Lesson data: `src/data/qaidaData.ts`
- Audio helper: `src/utils/qaidaAudio.ts`
- Local audio assets: `public/qaida-audio/`
- Navigation destination: `qaida`

Qaida navigation is available from the desktop and mobile navigation bars, and voice navigation recognizes Bangla and English Qaida commands. The module can return to a selected Quran location through the existing Quran reader route.

This restoration is scoped to the Academy development branch. Production `main`, Academy API, tenant database, student records, and private audio storage are not modified.
