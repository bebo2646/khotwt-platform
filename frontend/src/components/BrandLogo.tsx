import React from 'react'

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { img: string; text: string }> = {
  sm: {
    img: 'h-8 w-8',
    text: 'text-lg',
  },
  md: {
    img: 'h-9 w-9 sm:h-[38px] sm:w-[38px]',
    text: 'text-[19px] sm:text-[22px]',
  },
  lg: {
    img: 'h-9 w-9',
    text: 'text-xl',
  },
}

/**
 * Shared brand logo component used across Navbar (desktop & mobile drawer) and Footer.
 * Keeps "خطوتك" as a single unsplit Arabic word with normal letter-spacing and word-spacing
 * so cursive glyphs always render connected without any gap.
 */
export default function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const styles = SIZE_CLASSES[size]

  return (
    <span
      className={`inline-flex items-center gap-2.5 sm:gap-3 shrink-0 ${className}`}
      dir="rtl"
    >
      <img
        src="/logo.png"
        alt="شعار خطوتك"
        className={`${styles.img} object-contain shrink-0 drop-shadow-[0_0_8px_rgba(109,93,252,0.3)]`}
      />
      <span
        className={`${styles.text} font-black tracking-normal select-none leading-none inline-flex items-center gap-1.5 whitespace-nowrap`}
        style={{ letterSpacing: 'normal', wordSpacing: 'normal' }}
      >
        <span className="text-[var(--text-secondary)]">منصة</span>
        <span
          className="text-transparent bg-clip-text bg-gradient-to-l from-[#a99bff] to-[var(--primary-color)]"
          style={{ letterSpacing: 'normal', wordSpacing: 'normal' }}
        >
          خطوتك
        </span>
      </span>
    </span>
  )
}
