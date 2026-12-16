import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ShieldCheck, Coins, Layers } from 'lucide-react'

const ITEMS = [
  { to: '/teacher/subscription', label: 'اشتراكي (الباقة والفواتير)', icon: ShieldCheck },
  { to: '/teacher/revenue', label: 'أرباحي (المبيعات والمستحقات)', icon: Coins },
  { to: '/teacher/plans', label: 'الباقات ونظام المحاسبة', icon: Layers },
]

export default function TeacherFinanceTabs() {
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="أقسام الإدارة المالية للمعلم"
      dir="rtl"
      className="w-full max-w-full bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-1.5 shadow-sm"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {ITEMS.map((item) => {
          const Icon = item.icon
          const active = pathname === item.to || pathname.startsWith(item.to + '/')
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap transition-all shrink-0 ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--card-inner-bg)] hover:text-[var(--text-color)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
