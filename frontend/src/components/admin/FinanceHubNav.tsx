import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  ShieldCheck,
  Receipt,
  ArrowLeftRight,
  Ticket,
  Landmark,
  Layers,
  BarChart3,
} from 'lucide-react'

const MODULES = [
  { to: '/admin/dashboard', label: 'نظرة عامة', icon: LayoutDashboard },
  { to: '/admin/finance/subscriptions', label: 'اشتراكات المعلمين (SaaS)', icon: ShieldCheck },
  { to: '/admin/reports', label: 'مبيعات الكورسات', icon: Receipt },
  { to: '/admin/finance/balance-movements', label: 'حركات الأرصدة', icon: ArrowLeftRight },
  { to: '/admin/payouts', label: 'مستحقات المعلمين', icon: Landmark },
  { to: '/admin/codes', label: 'أكواد الشحن', icon: Ticket },
  { to: '/admin/subscription-plans', label: 'باقات المعلمين', icon: Layers },
  { to: '/admin/financial', label: 'التحليلات', icon: BarChart3 },
]

export default function FinanceHubNav() {
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="وحدات النظام المالي"
      dir="rtl"
      className="w-full max-w-full bg-brand-card border border-[var(--border-color)] rounded-2xl p-1.5 shadow-sm"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin">
        {MODULES.map((item) => {
          const Icon = item.icon
          const active = pathname === item.to || (item.to !== '/admin/dashboard' && pathname.startsWith(item.to))
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 focus:outline-none focus:ring-2 focus:ring-brand-primary/50 ${
                active
                  ? 'bg-brand-primary text-white shadow-sm shadow-brand-primary/25'
                  : 'text-[var(--text-secondary)] hover:bg-slate-800/40 hover:text-[var(--text-color)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
