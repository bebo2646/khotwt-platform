/**
 * Single source of truth for Khatwtak site identity, canonical URLs, and SEO metadata.
 * Override VITE_SITE_URL in production env when switching to a custom domain.
 */

const rawSiteUrl = (import.meta.env.VITE_SITE_URL || 'https://manst-khatwtak.vercel.app').trim()

export const SITE_URL = rawSiteUrl.replace(/\/+$/, '')

export const BRAND_NAME_AR = 'خطوتك'
export const BRAND_FULL_AR = 'منصة خطوتك'
export const BRAND_NAME_EN = 'Khatwtak'
export const BRAND_ALTERNATE_NAMES = ['منصة خطوتك', 'Khatwtak', 'Khotwtak']

export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.jpg`
export const ORGANIZATION_LOGO_URL = `${SITE_URL}/icons/icon-512x512.png`

export const SOCIAL_PROFILES: string[] = [
  'https://www.facebook.com/profile.php?id=61591376162499',
]

export function toAbsoluteUrl(pathOrUrl?: string | null): string {
  if (!pathOrUrl) return SITE_URL
  const trimmed = pathOrUrl.trim()
  if (!trimmed) return SITE_URL
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://')
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return `${SITE_URL}${normalizedPath}`
}
