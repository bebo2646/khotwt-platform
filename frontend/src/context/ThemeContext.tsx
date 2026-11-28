import React, { createContext, useContext } from 'react'
import { useThemeStore } from '../store/themeStore'

export interface ColorTokens {
  background: string
  card: string
  primary: string
  secondary: string
  text: string
  textSecondary: string
  border: string
  success: string
  danger: string
  warning: string
}

export const themeColors: Record<'dark' | 'light', ColorTokens> = {
  dark: {
    background: '#0b0d1a',
    card: '#141832',
    primary: '#6D5DFC',
    secondary: '#4a2ee0',
    text: '#eef0ff',
    textSecondary: '#c6c9ea',
    border: 'rgba(255, 255, 255, 0.08)',
    success: '#10B981',
    danger: '#EF4444',
    warning: '#F59E0B'
  },
  light: {
    background: '#f5f6fc',
    card: '#ffffff',
    primary: '#5945e8',
    secondary: '#4a2ee0',
    text: '#17182b',
    textSecondary: '#454967',
    border: 'rgba(30, 35, 80, 0.10)',
    success: '#059669',
    danger: '#dc2626',
    warning: '#d97706'
  }
}

interface ThemeContextType {
  theme: 'dark' | 'light'
  colors: ColorTokens
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme, toggleTheme } = useThemeStore()
  const colors = themeColors[theme]

  return (
    <ThemeContext.Provider value={{ theme, colors, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeContext)
  if (!context) {
    const { theme, toggleTheme } = useThemeStore.getState()
    return { theme, colors: themeColors[theme], toggleTheme }
  }
  return context
}
