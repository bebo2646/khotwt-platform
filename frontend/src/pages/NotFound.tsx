import React from 'react'
import { Link } from 'react-router-dom'
import SEO from '../components/SEO'
import { AlertTriangle, Home } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-4 space-y-6" dir="rtl">
      <SEO
        title="الصفحة غير متوفرة - 404"
        description="عذراً، الصفحة التي تبحث عنها غير متوفرة حالياً."
        noindex={true}
      />
      <div className="p-4 bg-rose-500/10 text-rose-500 rounded-full">
        <AlertTriangle className="h-14 w-14" />
      </div>
      <h1 className="text-3xl sm:text-4xl font-black text-[var(--text-color)]">الصفحة غير متوفرة</h1>
      <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
        عذراً، الصفحة التي تحاول الوصول إليها غير متوفرة أو تم نقلها. يمكنك العودة إلى الصفحة الرئيسية للمنصة.
      </p>
      <Link
        to="/"
        className="px-6 py-3 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl font-bold text-sm transition-all flex items-center gap-2 shadow-lg"
      >
        <Home className="h-4 w-4" />
        <span>العودة للرئيسية</span>
      </Link>
    </div>
  )
}
