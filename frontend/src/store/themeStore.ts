import { create } from 'zustand'

interface ThemeState {
  theme: 'dark' | 'light'
  toggleTheme: () => void
  setTheme: (theme: 'dark' | 'light') => void
  initTheme: () => void
}

const STORAGE_KEY = 'elm_theme'

// Safe localStorage access helper
const safeStorage = {
  get: (): 'dark' | 'light' | null => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null
      const val = window.localStorage.getItem(STORAGE_KEY)
      return val === 'light' || val === 'dark' ? val : null
    } catch {
      return null
    }
  },
  set: (val: 'dark' | 'light') => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, val)
      }
    } catch {
      // Storage unavailable or quota exceeded; fails gracefully in memory
    }
  }
}

// Update mobile browser status bar / navigation bar theme-color
const updateMetaThemeColor = (theme: 'dark' | 'light') => {
  if (typeof document === 'undefined') return
  try {
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'theme-color'
      document.head.appendChild(meta)
    }
    meta.content = theme === 'light' ? '#f5f6fc' : '#0b0d1a'
  } catch {
    // Ignore error in headless/restricted environments
  }
}

// Suppress CSS transitions temporarily while switching themes to prevent
// mobile CPU/GPU thrashing across hundreds of DOM nodes at once.
const applyThemeToDOM = (nextTheme: 'dark' | 'light') => {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  // Add transition disabling class
  root.classList.add('disable-theme-transitions')

  if (nextTheme === 'light') {
    root.classList.add('light-theme')
  } else {
    root.classList.remove('light-theme')
  }

  updateMetaThemeColor(nextTheme)

  // Force reflow tick to commit class change without transition calculation
  void root.offsetHeight

  // Re-enable transitions on next animation frame
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove('disable-theme-transitions')
    })
  })
}

let isInitialized = false
let mediaQueryListenerAttached = false

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: 'dark', // Default fallback

  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark'
    safeStorage.set(nextTheme)
    applyThemeToDOM(nextTheme)
    set({ theme: nextTheme })
  },

  setTheme: (newTheme: 'dark' | 'light') => {
    if (get().theme === newTheme) return
    safeStorage.set(newTheme)
    applyThemeToDOM(newTheme)
    set({ theme: newTheme })
  },

  initTheme: () => {
    if (typeof window === 'undefined') return

    const savedTheme = safeStorage.get()
    const mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null
    const prefersLight = mediaQuery ? mediaQuery.matches : false

    // Single source of truth resolution: saved preference > OS preference > default dark
    const resolvedTheme: 'dark' | 'light' = savedTheme ? savedTheme : (prefersLight ? 'light' : 'dark')

    // Apply directly to DOM
    applyThemeToDOM(resolvedTheme)
    set({ theme: resolvedTheme })

    // Attach system preference listener once if no manual preference has been stored
    if (mediaQuery && !mediaQueryListenerAttached) {
      mediaQueryListenerAttached = true
      const handleSystemThemeChange = (e: MediaQueryListEvent) => {
        // Only react to OS changes if the user hasn't explicitly saved a preference
        if (!safeStorage.get()) {
          const sysTheme = e.matches ? 'light' : 'dark'
          applyThemeToDOM(sysTheme)
          set({ theme: sysTheme })
        }
      }

      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleSystemThemeChange)
      } else if (typeof mediaQuery.addListener === 'function') {
        // Legacy iOS Safari support
        mediaQuery.addListener(handleSystemThemeChange)
      }
    }

    isInitialized = true
  }
}))
