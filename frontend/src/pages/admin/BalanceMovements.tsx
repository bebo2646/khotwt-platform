import React, { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  Search,
  FileDown,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  PlusCircle,
  X,
  User as UserIcon,
  ShieldCheck,
} from 'lucide-react'
import API from '../../services/api'
import { useModalStore } from '../../store/modalStore'
import { formatCurrencyEGP } from '../../utils/formatters'
import FinanceHubNav from '../../components/admin/FinanceHubNav'

interface MovementRow {
  id: string
  timestamp_cairo: string
  user_id: number | null
  user_name: string
  user_role: 'student' | 'teacher'
  user_role_label: string
  direction: '+' | '-'
  amount: number
  balance_before: number | null
  balance_after: number | null
  source_type: string
  source_label: string
  cash_status: 'cash' | 'non_cash' | 'test' | 'unclassified'
  cash_status_label: string
  category: string | null
  category_label: string | null
  admin_name: string | null
  description: string
  reason: string | null
  reference_label: string | null
}

interface SummaryData {
  total_count: number
  total_in: number
  total_out: number
  cash_volume: number
  non_cash_volume: number
  test_volume: number
  unclassified_volume?: number
  wallets_checked: number
  wallets_mismatched: number
  large_adjustment_threshold: number
}

interface UserStatementData {
  user: { id: number; name: string; email: string; role: string }
  balance_split: {
    total_balance: number
    real_cash_balance: number
    admin_credited_non_cash_balance: number
    unclassified_balance?: number
  }
  balance_check: {
    stored_balance: number
    computed_balance: number
    matches: boolean
    difference: number
  } | null
  movements: MovementRow[]
}

function cashBadgeCls(status: string): string {
  if (status === 'cash') return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
  if (status === 'test') return 'bg-rose-500/10 text-rose-400 border-rose-500/25'
  if (status === 'unclassified') return 'bg-slate-500/15 text-slate-300 border-slate-400/35'
  return 'bg-amber-500/10 text-amber-400 border-amber-500/25'
}

function sourceBadgeCls(source: string): string {
  switch (source) {
    case 'code_redemption':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
    case 'admin_credit':
    case 'admin_debit':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/25'
    case 'refund':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/25'
    case 'teacher_payout':
    case 'teacher_earning':
      return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/25'
    default:
      return 'bg-sky-500/10 text-sky-400 border-sky-500/25'
  }
}

export default function BalanceMovements() {
  const { showToast } = useModalStore()
  const [movements, setMovements] = useState<MovementRow[]>([])
  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [page, setPage] = useState(1)
  const [lastPage, setLastPage] = useState(1)
  const [loading, setLoading] = useState(true)

  // Filters
  const [role, setRole] = useState('')
  const [direction, setDirection] = useState('')
  const [sourceType, setSourceType] = useState('')
  const [cashStatus, setCashStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState('')

  // User statement drawer
  const [statement, setStatement] = useState<UserStatementData | null>(null)
  const [loadingStatement, setLoadingStatement] = useState(false)

  // Admin credit/debit modal (mandatory reason + category + large-amount confirm)
  const [showAdjustModal, setShowAdjustModal] = useState(false)
  const [adjStudentId, setAdjStudentId] = useState('')
  const [adjAction, setAdjAction] = useState<'increase' | 'decrease'>('increase')
  const [adjAmount, setAdjAmount] = useState('')
  const [adjCategory, setAdjCategory] = useState('gift')
  const [adjReason, setAdjReason] = useState('')
  const [adjReceipt, setAdjReceipt] = useState('')
  const [adjConfirmLarge, setAdjConfirmLarge] = useState(false)
  const [adjSaving, setAdjSaving] = useState(false)

  const buildParams = useCallback(() => {
    const p: Record<string, string | number> = { page, per_page: 25 }
    if (role) p.role = role
    if (direction) p.direction = direction
    if (sourceType) p.source_type = sourceType
    if (cashStatus) p.cash_status = cashStatus
    if (fromDate) p.from = fromDate
    if (toDate) p.to = toDate
    if (search.trim()) p.search = search.trim()
    return p
  }, [page, role, direction, sourceType, cashStatus, fromDate, toDate, search])

  const loadMovements = useCallback(async () => {
    setLoading(true)
    try {
      const res = await API.get('/admin/finance/balance-movements', { params: buildParams() })
      setMovements(res.data?.movements || [])
      setSummary(res.data?.summary || null)
      setLastPage(res.data?.pagination?.last_page || 1)
    } catch (err: any) {
      showToast(err.response?.data?.message || 'فشل تحميل سجل حركات الأرصدة.', 'error')
    } finally {
      setLoading(false)
    }
  }, [buildParams, showToast])

  useEffect(() => {
    loadMovements()
  }, [loadMovements])

  const handleOpenStatement = async (userId: number | null) => {
    if (!userId) return
    setLoadingStatement(true)
    try {
      const res = await API.get(`/admin/finance/users/${userId}/statement`)
      setStatement(res.data)
    } catch (err: any) {
      showToast(err.response?.data?.message || 'تعذر تحميل كشف حساب المستخدم.', 'error')
    } finally {
      setLoadingStatement(false)
    }
  }

  const handleExportCsv = async () => {
    try {
      const res = await API.get('/admin/finance/balance-movements/export', {
        params: buildParams(),
        responseType: 'blob',
      })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `khatwtak_balance_movements_${Date.now()}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch {
      showToast('تعذر تصدير ملف CSV حالياً.', 'error')
    }
  }

  const threshold = summary?.large_adjustment_threshold ?? 500
  const parsedAdjAmount = Number(adjAmount || 0)
  const requiresLargeConfirm = parsedAdjAmount >= threshold

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adjStudentId.trim()) {
      showToast('يرجى إدخال معرف الطالب (ID).', 'error')
      return
    }
    if (!Number.isFinite(parsedAdjAmount) || parsedAdjAmount <= 0) {
      showToast('يجب إدخال مبلغ موجب أكبر من صفر.', 'error')
      return
    }
    if (adjReason.trim().length < 3) {
      showToast('السبب إلزامي ولا يقل عن 3 أحرف.', 'error')
      return
    }
    if (requiresLargeConfirm && !adjConfirmLarge) {
      showToast(`يرجى تأكيد المبلغ الكبير (>= ${formatCurrencyEGP(threshold)}) قبل المتابعة.`, 'warning')
      return
    }

    setAdjSaving(true)
    try {
      await API.post(`/admin/students/${adjStudentId.trim()}/wallet/adjust`, {
        action: adjAction,
        amount: parsedAdjAmount,
        category: adjCategory,
        reason: adjReason.trim(),
        receipt_reference: adjReceipt.trim() || null,
      })
      showToast('تم تسجيل حركة الرصيد الإدارية بنجاح.', 'success')
      setShowAdjustModal(false)
      setAdjStudentId('')
      setAdjAmount('')
      setAdjReason('')
      setAdjReceipt('')
      setAdjConfirmLarge(false)
      loadMovements()
    } catch (err: any) {
      showToast(err.response?.data?.message || 'فشل تعديل رصيد المحفظة.', 'error')
    } finally {
      setAdjSaving(false)
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-right" dir="rtl">
      <FinanceHubNav />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
            <ArrowLeftRight className="w-7 h-7 text-brand-primary shrink-0" />
            <span>حركات الأرصدة وكشف المحافظ</span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            سجل شفاف غير قابل للتعديل يوضح مصدر كل جنيه: كود شحن، إضافة إدارية (مع اسم المسؤول والسبب)، شراء، استرجاع، أو صرف مستحقات
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowAdjustModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>تعديل رصيد طالب</span>
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>تصدير CSV</span>
          </button>
          <button
            onClick={loadMovements}
            className="p-2.5 bg-brand-card border border-[var(--border-color)] rounded-xl text-slate-400 hover:text-white cursor-pointer"
            aria-label="تحديث"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Tiles */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl">
            <span className="text-xs text-[var(--text-secondary)] font-bold block">حجم الحركات النقدية (أكواد / نقدي)</span>
            <div className="text-2xl font-black text-emerald-400 mt-1.5 tabular-money">{formatCurrencyEGP(summary.cash_volume)}</div>
          </div>
          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl">
            <span className="text-xs text-[var(--text-secondary)] font-bold block">حجم الرصيد الإداري (غير نقدي)</span>
            <div className="text-2xl font-black text-amber-400 mt-1.5 tabular-money">{formatCurrencyEGP(summary.non_cash_volume)}</div>
            {(summary.unclassified_volume ?? 0) > 0 && (
              <p className="text-[11px] text-slate-300 mt-1">
                غير مصنف (سجلات قديمة): <span className="font-bold tabular-money">{formatCurrencyEGP(summary.unclassified_volume ?? 0)}</span>
              </p>
            )}
          </div>
          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl">
            <span className="text-xs text-[var(--text-secondary)] font-bold block">حجم الحركات التجريبية</span>
            <div className="text-2xl font-black text-rose-400 mt-1.5 tabular-money">{formatCurrencyEGP(summary.test_volume)}</div>
          </div>
          <div className={`p-5 rounded-2xl border ${summary.wallets_mismatched === 0 ? 'bg-emerald-500/5 border-emerald-500/25' : 'bg-rose-500/5 border-rose-500/25'}`}>
            <span className="text-xs font-bold flex items-center gap-1.5">
              {summary.wallets_mismatched === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-400" />
              )}
              <span>فحص مطابقة المحافظ</span>
            </span>
            <div className={`text-lg font-black mt-1.5 ${summary.wallets_mismatched === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {summary.wallets_mismatched === 0 ? 'جميع المحافظ متطابقة' : `${summary.wallets_mismatched} محفظة بها فرق`}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">تم فحص {summary.wallets_checked} محفظة</p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-brand-card border border-[var(--border-color)] p-4 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 text-xs">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 right-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value) }}
            placeholder="بحث بالاسم، المسؤول، السبب، أو المرجع..."
            className="w-full bg-slate-900/50 border border-[var(--border-color)] rounded-xl pr-9 pl-3 py-2 text-xs"
          />
        </div>
        <select value={role} onChange={(e) => { setPage(1); setRole(e.target.value) }} className="bg-slate-900/50 border border-[var(--border-color)] rounded-xl px-3 py-2">
          <option value="">كل الأدوار</option>
          <option value="student">طلاب</option>
          <option value="teacher">معلمون</option>
        </select>
        <select value={sourceType} onChange={(e) => { setPage(1); setSourceType(e.target.value) }} className="bg-slate-900/50 border border-[var(--border-color)] rounded-xl px-3 py-2">
          <option value="">كل المصادر</option>
          <option value="code_redemption">كود شحن</option>
          <option value="admin_credit">إضافة إدارية</option>
          <option value="admin_debit">خصم إداري</option>
          <option value="course_purchase">شراء كورس</option>
          <option value="exam_purchase">شراء امتحان</option>
          <option value="refund">استرجاع</option>
          <option value="teacher_earning">نصيب مدرس</option>
          <option value="teacher_payout">دفعة للمدرس</option>
          <option value="subscription_payment">اشتراك مدرس</option>
        </select>
        <select value={cashStatus} onChange={(e) => { setPage(1); setCashStatus(e.target.value) }} className="bg-slate-900/50 border border-[var(--border-color)] rounded-xl px-3 py-2">
          <option value="">الحالة النقدية</option>
          <option value="cash">نقدي</option>
          <option value="non_cash">غير نقدي (إداري)</option>
          <option value="unclassified">غير مصنف (سجل قديم)</option>
          <option value="test">تجريبي</option>
        </select>
        <input type="date" value={fromDate} onChange={(e) => { setPage(1); setFromDate(e.target.value) }} className="bg-slate-900/50 border border-[var(--border-color)] rounded-xl px-3 py-2" aria-label="من تاريخ" />
        <input type="date" value={toDate} onChange={(e) => { setPage(1); setToDate(e.target.value) }} className="bg-slate-900/50 border border-[var(--border-color)] rounded-xl px-3 py-2" aria-label="إلى تاريخ" />
      </div>

      {/* Table */}
      <div className="bg-brand-card border border-[var(--border-color)] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="bg-slate-900/70 text-[var(--text-secondary)] border-b border-[var(--border-color)] sticky top-0">
              <tr>
                <th className="p-3.5 whitespace-nowrap">التوقيت (القاهرة)</th>
                <th className="p-3.5 whitespace-nowrap">المستخدم</th>
                <th className="p-3.5 whitespace-nowrap">المبلغ</th>
                <th className="p-3.5 whitespace-nowrap">قبل ← بعد</th>
                <th className="p-3.5 whitespace-nowrap">المصدر</th>
                <th className="p-3.5 whitespace-nowrap">الحالة النقدية</th>
                <th className="p-3.5 whitespace-nowrap">المسؤول / السبب والتفاصيل</th>
                <th className="p-3.5 whitespace-nowrap">المرجع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-[var(--text-secondary)]">جاري تحميل حركات الأرصدة...</td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-[var(--text-secondary)]">لا توجد حركات رصيد مطابقة للفلاتر الحالية.</td>
                </tr>
              ) : movements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-800/20">
                  <td className="p-3.5 font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">{m.timestamp_cairo}</td>
                  <td className="p-3.5 whitespace-nowrap">
                    <button
                      onClick={() => handleOpenStatement(m.user_id)}
                      className="font-bold text-brand-primary hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <UserIcon className="w-3.5 h-3.5" />
                      <span>{m.user_name}</span>
                    </button>
                    <span className="block text-[10px] text-[var(--text-secondary)]">{m.user_role_label}</span>
                  </td>
                  <td className={`p-3.5 font-black whitespace-nowrap tabular-money ${m.direction === '+' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.direction} {formatCurrencyEGP(m.amount)}
                  </td>
                  <td className="p-3.5 text-[11px] text-[var(--text-secondary)] whitespace-nowrap tabular-money">
                    {m.balance_before !== null && m.balance_after !== null
                      ? `${m.balance_before.toFixed(2)} ← ${m.balance_after.toFixed(2)}`
                      : '—'}
                  </td>
                  <td className="p-3.5 whitespace-nowrap">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${sourceBadgeCls(m.source_type)}`}>
                      {m.source_label}
                    </span>
                  </td>
                  <td className="p-3.5 whitespace-nowrap">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${cashBadgeCls(m.cash_status)}`}>
                      {m.cash_status_label}
                    </span>
                  </td>
                  <td className="p-3.5 max-w-xs">
                    <div className="font-semibold text-[var(--text-color)] truncate" title={m.reason || m.description}>
                      {m.reason || m.description}
                    </div>
                    {(m.admin_name || m.category_label) && (
                      <div className="text-[10px] text-amber-400 mt-0.5">
                        {m.admin_name ? `بواسطة: ${m.admin_name}` : ''}
                        {m.admin_name && m.category_label ? ' • ' : ''}
                        {m.category_label ? `التصنيف: ${m.category_label}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="p-3.5 text-[11px] font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {m.reference_label || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {lastPage > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-color)] text-xs">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] disabled:opacity-40 cursor-pointer"
            >
              السابق
            </button>
            <span>صفحة {page} من {lastPage}</span>
            <button
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              disabled={page >= lastPage}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] disabled:opacity-40 cursor-pointer"
            >
              التالي
            </button>
          </div>
        )}
      </div>

      {/* Per-User Statement Drawer */}
      {(statement || loadingStatement) && (
        <div className="fixed inset-0 z-[9999] flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-brand-card border-r border-[var(--border-color)] h-full overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
              <h3 className="text-base font-black flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-brand-primary" />
                <span>كشف حساب: {statement?.user?.name || '...'}</span>
              </h3>
              <button onClick={() => setStatement(null)} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {loadingStatement || !statement ? (
              <div className="py-12 text-center text-xs text-[var(--text-secondary)]">جاري تحميل كشف الحساب...</div>
            ) : (
              <>
                <div className={`grid gap-3 text-xs ${(statement.balance_split.unclassified_balance ?? 0) > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                  <div className="p-3.5 rounded-xl bg-slate-900/50 border border-[var(--border-color)]">
                    <span className="text-[10px] text-[var(--text-secondary)] block">إجمالي الرصيد</span>
                    <span className="text-base font-black tabular-money">{formatCurrencyEGP(statement.balance_split.total_balance)}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/25">
                    <span className="text-[10px] text-emerald-400 block">رصيد نقدي حقيقي</span>
                    <span className="text-base font-black text-emerald-400 tabular-money">{formatCurrencyEGP(statement.balance_split.real_cash_balance)}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/25">
                    <span className="text-[10px] text-amber-400 block">رصيد إداري (غير نقدي)</span>
                    <span className="text-base font-black text-amber-400 tabular-money">{formatCurrencyEGP(statement.balance_split.admin_credited_non_cash_balance)}</span>
                  </div>
                  {(statement.balance_split.unclassified_balance ?? 0) > 0 && (
                    <div className="p-3.5 rounded-xl bg-slate-500/10 border border-slate-400/35">
                      <span className="text-[10px] text-slate-300 block">غير مصنف (سجل قديم)</span>
                      <span className="text-base font-black text-slate-200 tabular-money">{formatCurrencyEGP(statement.balance_split.unclassified_balance ?? 0)}</span>
                    </div>
                  )}
                </div>
                {statement.balance_check && (
                  <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${statement.balance_check.matches ? 'bg-emerald-500/5 border-emerald-500/25 text-emerald-400' : 'bg-rose-500/5 border-rose-500/25 text-rose-400'}`}>
                    <span>فحص مطابقة الرصيد (مجموع الحركات = الرصيد المخزن)</span>
                    <span className="font-black">{statement.balance_check.matches ? 'متطابق ✓' : `فرق ${statement.balance_check.difference} ج.م`}</span>
                  </div>
                )}
                <div className="space-y-2">
                  {statement.movements.map((mv) => (
                    <div key={mv.id} className="p-3 rounded-xl bg-slate-900/40 border border-[var(--border-color)] text-xs flex justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold">{mv.reason || mv.description}</div>
                        <div className="flex flex-wrap gap-1.5 text-[10px]">
                          <span className={`px-2 py-0.5 rounded-full border ${sourceBadgeCls(mv.source_type)}`}>{mv.source_label}</span>
                          <span className={`px-2 py-0.5 rounded-full border ${cashBadgeCls(mv.cash_status)}`}>{mv.cash_status_label}</span>
                          <span className="text-[var(--text-secondary)]">{mv.timestamp_cairo}</span>
                        </div>
                      </div>
                      <div className={`font-black whitespace-nowrap tabular-money ${mv.direction === '+' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {mv.direction} {formatCurrencyEGP(mv.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Reason + Category Admin Wallet Adjustment Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md bg-brand-card border border-[var(--border-color)] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
              <h3 className="text-base font-black">تعديل رصيد محفظة طالب (إضافة / خصم)</h3>
              <button onClick={() => setShowAdjustModal(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitAdjustment} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">معرف الطالب (ID) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={adjStudentId}
                    onChange={(e) => setAdjStudentId(e.target.value)}
                    placeholder="مثال: 13"
                    className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">نوع العملية *</label>
                  <select
                    value={adjAction}
                    onChange={(e) => setAdjAction(e.target.value as 'increase' | 'decrease')}
                    className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                  >
                    <option value="increase">إضافة رصيد (+)</option>
                    <option value="decrease">خصم رصيد (−)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">المبلغ (ج.م) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={adjAmount}
                    onChange={(e) => { setAdjAmount(e.target.value); setAdjConfirmLarge(false) }}
                    className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">التصنيف (إلزامي) *</label>
                  <select
                    value={adjCategory}
                    onChange={(e) => setAdjCategory(e.target.value)}
                    className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                  >
                    <option value="gift">هدية (غير نقدي)</option>
                    <option value="compensation">تعويض (غير نقدي)</option>
                    <option value="cash_received">إيداع نقدي مستلم (نقدي)</option>
                    <option value="test">اختبار (تجريبي)</option>
                    <option value="correction">تصحيح (غير نقدي)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">السبب التفصيلي (إلزامي) *</label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="مثال: تعويض عن مشكلة تقنية أو إيداع نقدي عبر المكتب..."
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl p-3"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">رقم الإيصال / المرجع (اختياري)</label>
                <input
                  type="text"
                  value={adjReceipt}
                  onChange={(e) => setAdjReceipt(e.target.value)}
                  placeholder="مثال: REC-1042"
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                />
              </div>
              {requiresLargeConfirm && (
                <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adjConfirmLarge}
                    onChange={(e) => setAdjConfirmLarge(e.target.checked)}
                    className="mt-0.5 accent-amber-500"
                  />
                  <span>تأكيد إضافي: هذا المبلغ ({formatCurrencyEGP(parsedAdjAmount)}) يساوي أو يتجاوز الحد المعتمد ({formatCurrencyEGP(threshold)}). أؤكد صحة العملية.</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdjustModal(false)} className="px-4 py-2 rounded-xl border border-[var(--border-color)] cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={adjSaving} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer disabled:opacity-50">
                  {adjSaving ? 'جاري التنفيذ...' : 'تسجيل حركة الرصيد'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
