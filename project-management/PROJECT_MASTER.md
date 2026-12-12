# Tadabburul Quran — Project Master

## Project identity
- Repository: https://github.com/RezaShahMohammadZillullah/Tadabburul-Quran
- Active development branch: `Academy`
- Stable branch: `main`
- Production site: https://tadabbur.vartexengg.com

## Source of truth
The latest committed contents of the `Academy` branch are the source of truth for active development. Do not use an old ZIP or an earlier chat response as the current codebase.

## Branch policy
- `main` is the stable branch. Do not commit directly to it during routine development.
- All active work goes to `Academy`.
- Do not merge `Academy` into `main` without the project owner's approval.
- Multiple AI agents must not edit the same branch simultaneously. Work sequentially and hand over using these documents.

## Rules for every AI agent
1. Read all five files in `project-management/` before editing.
2. Inspect the latest `Academy` commit and relevant source files before making changes.
3. Make only the requested changes; preserve existing working features and architecture.
4. Never invent file contents, test results, commit SHAs, or deployment status.
5. Never commit passwords, API keys, tokens, or other secrets.
6. Do not change production/cPanel files or settings; the owner handles deployment.
7. Run relevant checks and report exactly what ran and whether it passed.
8. Update task and handover records before finishing.
9. Commit/push only when the connected tool succeeds. If it fails, provide a precise patch and clearly state it was not pushed.

## Definition of done
A task is complete only when its code is committed to `Academy`, checks are accurately reported, and the handover/status documents identify the commit and remaining work. Drafted changes are not complete.
