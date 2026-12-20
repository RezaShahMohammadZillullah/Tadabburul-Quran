import type { EditionId } from './institution';

const ENTERPRISE_HOSTNAME = 'academy.vartexengg.com';

/**
 * Decide which edition a build/page is. Pure function so it can be unit-tested.
 * Behaviour for Standard and Enterprise is identical to the previous inline check in App.tsx:
 *   enterprise  = build mode 'enterprise' OR hostname academy.vartexengg.com
 * New: build mode 'coaching' always wins (a coaching build never becomes a madrasa).
 */
export function resolveEdition(mode: string | undefined, hostname: string | undefined): EditionId {
  if (mode === 'coaching') return 'coaching';
  if (mode === 'enterprise') return 'enterprise';
  if ((hostname || '').toLowerCase() === ENTERPRISE_HOSTNAME) return 'enterprise';
  return 'standard';
}
