import { buildCoachingConfig, type InstitutionConfig } from './institution';

/** Per-institute values come from build-time env (one deployment per institute). */
export function getCoachingConfig(): InstitutionConfig {
  const env = import.meta.env;
  return buildCoachingConfig({
    nameBn: env.VITE_INSTITUTION_NAME_BN,
    nameEn: env.VITE_INSTITUTION_NAME_EN,
    taglineBn: env.VITE_INSTITUTION_TAGLINE_BN,
    taglineEn: env.VITE_INSTITUTION_TAGLINE_EN,
    brandColor: env.VITE_BRAND_COLOR,
    defaultLanguage: env.VITE_DEFAULT_LANGUAGE,
  });
}

/** True only in `vite build --mode coaching`. Standard/Enterprise builds never see coaching behaviour. */
export const IS_COACHING = ((import.meta as unknown as { env?: { MODE?: string } }).env?.MODE ?? '') === 'coaching';
