export const DEFAULT_SITE_URL = 'https://gamonspace.my.id';

export function normalizeSiteUrl(value) {
  const siteUrl = String(value || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//i.test(siteUrl)) return '';
  try {
    const url = new URL(siteUrl);
    if (url.hostname.toLowerCase().endsWith('.vercel.app')) return DEFAULT_SITE_URL;
    return siteUrl;
  } catch {
    return '';
  }
}

export function getSiteUrl(value = process.env.SITE_URL) {
  return normalizeSiteUrl(value) || DEFAULT_SITE_URL;
}
