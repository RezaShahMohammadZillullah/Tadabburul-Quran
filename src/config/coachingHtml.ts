import type { InstitutionConfig } from './institution';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Coaching builds must not ship the Tadabburul Quran SEO/branding head
 * (title, description, keywords, canonical, Open Graph, Twitter, JSON-LD).
 * Pure function used by the Vite plugin (build time) and unit-tested.
 */
export function transformCoachingHtml(html: string, cfg: InstitutionConfig): string {
  const title = `${cfg.name.bn} | ${cfg.name.en}`;
  const description = `${cfg.tagline.bn} — ${cfg.tagline.en}`;

  let out = html;
  // Quran-specific SEO tags (tags may span several lines).
  out = out.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '');
  out = out.replace(
    /<meta\s[^>]*?(?:name|property)="(?:description|keywords|author|og:[^"]*|twitter:[^"]*)"[^>]*?\/>\s*/gi,
    '',
  );
  out = out.replace(/<link\s+rel="(?:canonical|alternate)"[^>]*?\/>\s*/gi, '');
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  out = out.replace(
    /<meta name="theme-color" content="[^"]*"\s*\/>/i,
    `<meta name="theme-color" content="${esc(cfg.brandColor)}" />`,
  );
  out = out.replace(
    /<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/>/i,
    `<meta name="apple-mobile-web-app-title" content="${esc(cfg.name.en)}" />`,
  );
  out = out.replace(/<html\s+lang="[^"]*"\s+prefix="[^"]*">/i, `<html lang="${cfg.defaultLanguage}">`);
  // The no-JavaScript fallback is Quran marketing copy; replace it with the institute's own.
  out = out.replace(
    /<noscript>[\s\S]*?<\/noscript>/i,
    `<noscript>
      <main style="max-width:760px;margin:40px auto;padding:20px;font-family:sans-serif;line-height:1.7">
        <h1>${esc(cfg.name.bn)} · ${esc(cfg.name.en)}</h1>
        <p>${esc(cfg.tagline.bn)}</p>
        <p>${esc(cfg.tagline.en)}</p>
        <p>অনুগ্রহ করে JavaScript চালু করুন। / Please enable JavaScript to use this app.</p>
      </main>
    </noscript>`,
  );
  // Fresh, generic description right after the title.
  out = out.replace(
    /(<\/title>)/i,
    `$1\n    <meta name="description" content="${esc(description)}" />`,
  );
  return out;
}
