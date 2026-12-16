import React from 'react'
import { useLocation } from 'react-router-dom'

export default function WhatsAppButton() {
  const location = useLocation()
  const pathname = location.pathname.toLowerCase()
  const [inputFocused, setInputFocused] = React.useState(false)

  const isAuthRoute =
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/teacher/register'

  React.useEffect(() => {
    if (!isAuthRoute) {
      setInputFocused(false)
      return
    }
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        setInputFocused(true)
      }
    }
    const handleFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement | null
        const stillFocused = Boolean(active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName))
        setInputFocused(stillFocused)
      }, 100)
    }
    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('focusout', handleFocusOut)
    return () => {
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('focusout', handleFocusOut)
    }
  }, [isAuthRoute])

  // Hide the floating WhatsApp button ONLY on exam player routes or on auth forms while typing:
  const isExamPlayerRoute =
    pathname.includes('/player') ||
    (/^\/monthly-exams\/[^/]+$/i.test(pathname) && !pathname.endsWith('/results')) ||
    (/^\/student\/exams\/[^/]+$/i.test(pathname) && !pathname.endsWith('/result') && !pathname.endsWith('/results')) ||
    (/^\/exams\/[^/]+$/i.test(pathname) && !pathname.endsWith('/results') && !pathname.endsWith('/result'))

  if (isExamPlayerRoute || (isAuthRoute && inputFocused)) {
    return null
  }

  const phoneNumber = '201009469745'
  const message = 'مرحباً، أريد الاستفسار عن الأكواد والاشتراكات.'
  const encodedMessage = encodeURIComponent(message)
  const whatsappUrl = `https://wa.me/${phoneNumber}?text=${encodedMessage}`

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="التواصل عبر واتساب للدعم الفني وشراء الأكواد"
      className="fixed z-[999] flex items-center gap-2 p-3 sm:px-3.5 sm:py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-full shadow-[0_10px_30px_rgba(16,185,129,0.35)] hover:shadow-[0_12px_35px_rgba(16,185,129,0.55)] transition-all duration-300 hover:scale-105 active:scale-95 border border-emerald-400/20 group cursor-pointer pointer-events-auto"
      style={{
        bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
        insetInlineEnd: 'calc(1rem + env(safe-area-inset-left, 0px))',
      }}
    >
      <div className="absolute inset-0 rounded-full bg-emerald-500/10 group-hover:animate-ping -z-10" />
      
      <svg
        className="w-5 h-5 sm:w-6 sm:h-6 transition-transform duration-300 group-hover:rotate-12"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.458 5.704 1.459h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
      </svg>
      
      <span className="max-w-0 overflow-hidden group-hover:max-w-xs group-hover:ms-2 transition-all duration-500 ease-out whitespace-nowrap text-xs font-bold tracking-wide select-none">
        الدعم الفني وشراء الأكواد
      </span>
    </a>
  )
}
