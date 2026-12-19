# Tadabburul Quran — Master Source Archive

This branch is a controlled source-consolidation workspace. It is not the production branch and must not be deployed directly.

## Current development baseline
- Repository: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran
- Working source: `master-source-archive`, based on `fix/mdo-hs-navigation-i18n-audio-room` commit `534cf1cb41d5e268ebd2878db01ee60eebe7c4b5`.
- Academy baseline: `Academy` branch, commit `b4baefa9a4d6fdcd242d880e37fa3c576665d535`.
- Standard source candidates: `main` branch, commit `e5cdd8e6e875173bfcf1c1524710c10111e57db5`.
- Qaida module patch: `qaida` branch, commit `51bd6e4df5717b1142767456301ac2c3c3fe91ae`.

## Source inventory findings
- Academy branch contains the complete tracked React/TypeScript application, PHP API, Academy role panels, audio-room integration, documentation, scripts, tests, and public assets.
- Standard branch contains a small current root source tree plus multiple versioned source/deployment ZIPs. The exact archive matching the live Standard site has not yet been verified against cPanel.
- Qaida is currently tracked as a separate patch/deployment archive on the `qaida` branch; it has not been merged blindly into Academy because that could overwrite newer work.
- Current development changes for Madrasa navigation, bilingual labels, and dedicated audio-room integration are in the development baseline branch and remain unverified by a production build.

## Excluded private operational data
No private cPanel config, API secrets, SQLite database, student/guardian records, or live audio recordings are included. These must stay in the protected server storage and must never be committed into this repository.

## Next verification required
1. Compare the Standard source candidates with the live Standard document root.
2. Inspect and integrate the Qaida patch into the common source without losing Academy changes.
3. Run typecheck/build and test the full role/navigation/audio flows.
4. Produce a versioned master ZIP and a separate cPanel deployment ZIP only after those checks pass.

## Archive generation
The GitHub Actions workflow `.github/workflows/build-master-source-archive.yml` assembles the working source sets and uploads a ZIP artifact when the workflow runs successfully.
