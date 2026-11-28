/**
 * Forces HTTP URLs to HTTPS to prevent Mixed Content warnings,
 * while preserving local development hosts (localhost / 127.0.0.1).
 */
export const ensureHttps = (url?: string): string => {
  if (!url) return ''
  if (url.includes('localhost:') || url.includes('127.0.0.1:')) {
    return url
  }
  return url.replace(/^http:\/\//i, "https://")
}

export default ensureHttps
