import { useEffect } from 'react'
import {
  BRAND_FULL_AR,
  DEFAULT_OG_IMAGE,
  SITE_URL,
  toAbsoluteUrl,
} from '../config/site'

interface SEOProps {
  title: string
  description?: string
  keywords?: string
  ogImage?: string
  ogType?: string
  canonicalUrl?: string
  schema?: Record<string, any>
  noindex?: boolean
  robots?: string
  themeColor?: string
}

export default function SEO({
  title,
  description,
  keywords,
  ogImage,
  ogType = 'website',
  canonicalUrl,
  schema,
  noindex = false,
  robots,
  themeColor = '#6D5DFC',
}: SEOProps) {
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('lang', 'ar')
      document.documentElement.setAttribute('dir', 'rtl')
    }

    // 1. Title
    const brandSuffix = ` | ${BRAND_FULL_AR}`
    const fullTitle = title.includes('خطوتك') ? title : `${title}${brandSuffix}`
    document.title = fullTitle

    // Helper to set/create meta tags
    const setMetaTag = (name: string, content: string, isProperty = false) => {
      const selector = isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`
      let element = document.head.querySelector(selector)
      if (element) {
        element.setAttribute('content', content)
      } else {
        element = document.createElement('meta')
        element.setAttribute(isProperty ? 'property' : 'name', name)
        element.setAttribute('content', content)
        document.head.appendChild(element)
      }
    }

    // Helper to set canonical link
    const setCanonicalLink = (url: string) => {
      let element = document.head.querySelector('link[rel="canonical"]')
      if (element) {
        element.setAttribute('href', url)
      } else {
        element = document.createElement('link')
        element.setAttribute('rel', 'canonical')
        element.setAttribute('href', url)
        document.head.appendChild(element)
      }
    }

    // 2. Description (fallback never copies homepage verbatim if page omits it)
    const finalDesc =
      description ||
      'منصة خطوتك التعليمية في مصر: كورسات مسجلة عالية الجودة، اختبارات دورية بتصحيح فوري، ونخبة من المعلمين لطلاب الإعدادية والثانوية.'
    setMetaTag('description', finalDesc)
    setMetaTag('og:description', finalDesc, true)
    setMetaTag('twitter:description', finalDesc)

    // 3. Keywords (only when explicitly supplied)
    if (keywords) {
      setMetaTag('keywords', keywords)
    }

    // 4. Open Graph & Twitter Title / Locale / Site Name
    setMetaTag('og:title', fullTitle, true)
    setMetaTag('twitter:title', fullTitle)
    setMetaTag('og:locale', 'ar_EG', true)
    setMetaTag('og:site_name', BRAND_FULL_AR, true)

    // 5. Image (always absolute URL)
    const absoluteImgUrl = ogImage ? toAbsoluteUrl(ogImage) : DEFAULT_OG_IMAGE
    setMetaTag('og:image', absoluteImgUrl, true)
    setMetaTag('twitter:image', absoluteImgUrl)

    // 6. Type
    setMetaTag('og:type', ogType, true)

    // 7. Canonical & OG URL (always derived from SITE_URL single source of truth)
    const currentPath =
      typeof window !== 'undefined' ? window.location.pathname : '/'
    const normalizedPath = currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '')
    const finalUrl = canonicalUrl
      ? toAbsoluteUrl(canonicalUrl)
      : normalizedPath === '/'
        ? `${SITE_URL}/`
        : `${SITE_URL}${normalizedPath}`
    setMetaTag('og:url', finalUrl, true)
    setCanonicalLink(finalUrl)

    // 8. Robots Indexing Control
    const robotsValue = robots || (noindex ? 'noindex, nofollow' : 'index, follow')
    setMetaTag('robots', robotsValue)

    // 9. Viewport & Theme Color
    setMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
    setMetaTag('theme-color', themeColor)

    // 10. Twitter Card
    setMetaTag('twitter:card', 'summary_large_image')

    // 11. Schema.org JSON-LD structured data
    let script = document.head.querySelector('script[data-schema="seo"]') as HTMLScriptElement | null
    if (schema) {
      if (!script) {
        script = document.createElement('script')
        script.setAttribute('type', 'application/ld+json')
        script.setAttribute('data-schema', 'seo')
        document.head.appendChild(script)
      }
      script.textContent = JSON.stringify(schema)
    } else if (script) {
      script.remove()
    }

    return () => {
      const existingScript = document.head.querySelector('script[data-schema="seo"]')
      if (existingScript) {
        existingScript.remove()
      }
    }
  }, [title, description, keywords, ogImage, ogType, canonicalUrl, schema, noindex, robots, themeColor])

  return null
}
