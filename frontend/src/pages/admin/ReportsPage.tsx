import React from 'react'
import API from '../../services/api'
import { FileDown, RefreshCw, BarChart2, DollarSign, BookOpen, KeyRound, Gift, ShieldCheck, AlertTriangle } from 'lucide-react'
import { useModalStore } from '../../store/modalStore'
import { formatCurrencyEGP } from '../../utils/formatters'
import FinanceHubNav from '../../components/admin/FinanceHubNav'

interface SalesLog {
  id: number
  event_type?: string
  amount: number | string
  teacher_share?: number
  platform_share?: number
  commission_rate?: number
  description: string
  payment_method?: string
  funding_source?: string
  funding_label?: string
  is_non_cash?: boolean
  is_unclassified?: boolean
  is_void?: boolean
  is_test?: boolean
  void_reason?: string | null
  is_free?: boolean
  teacher_name?: string
  created_at: string
  wallet: {
    student: {
      name: string
    }
  }
}

interface MonthlySale {
  month: string
  total: number | string
}

interface TeacherRevenue {
  teacher_id?: number
  teacher_name: string
  total_revenue: number | string
  teacher_share?: number | string
  platform_share?: number | string
  pending_dues?: number | string
  completed_payouts?: number | string
  paid_sales_count?: number
  free_enrollments_count?: number
}

interface FundingSummary {
  total_paid_revenue: number
  cash_revenue: number
  non_cash_admin_credit_revenue: number
  unknown_funding_revenue: number
  unclassified_revenue?: number
  void_test_revenue?: number
  paid_sales_count: number
  free_enrollments_count: number
  cash_sales_count: number
  non_cash_sales_count: number
  mixed_sales_count: number
  unclassified_sales_count?: number
  void_test_count?: number
}

interface RefundLog {
  id: number
  student: { name: string } | null
  course: { title: string } | null
  package: { title: string } | null
  amount: string
  admin: { name: string } | null
  created_at: string
}

interface WalletAdjustmentLog {
  id: number
  admin_name: string
  action_type: string
  created_at: string
  ip_address: string | null
}

interface CodeUsage {
  id: number
  code: string
  redeemed_by?: { name: string } | null
  redeemedBy?: { name: string } | null
  course: { title: string } | null
  package: { title: string } | null
  redeemed_at: string
}

function fundingBadgeClass(source?: string): string {
  switch (source) {
    case 'cash_code':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
    case 'admin_credit':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/25'
    case 'mixed':
      return 'bg-sky-500/10 text-sky-400 border-sky-500/25'
    case 'void':
    case 'test':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/25'
    case 'unknown':
      return 'bg-slate-500/15 text-slate-300 border-slate-400/35'
    case 'free':
      return 'bg-slate-500/10 text-slate-400 border-slate-500/25'
    default:
      return 'bg-slate-500/10 text-slate-400 border-slate-500/25'
  }
}

export default function ReportsPage() {
  const [sales, setSales] = React.useState<SalesLog[]>([])
  const [freeEnrollments, setFreeEnrollments] = React.useState<SalesLog[]>([])
  const [monthlySales, setMonthlySales] = React.useState<MonthlySale[]>([])
  const [teacherRevenue, setTeacherRevenue] = React.useState<TeacherRevenue[]>([])
  const [refundLogs, setRefundLogs] = React.useState<RefundLog[]>([])
  const [walletAdjustments, setWalletAdjustments] = React.useState<WalletAdjustmentLog[]>([])
  const [codeUsages, setCodeUsages] = React.useState<CodeUsage[]>([])
  const [activeTab, setActiveTab] = React.useState<'sales' | 'free' | 'refunds' | 'adjustments' | 'codes'>('sales')
  const [range, setRange] = React.useState<string>('this_year')
  const [excludeNonCash, setExcludeNonCash] = React.useState<boolean>(false)
  const [totalRevenue, setTotalRevenue] = React.useState<number>(0)
  const [teacherShareTotal, setTeacherShareTotal] = React.useState<number>(0)
  const [platformShareTotal, setPlatformShareTotal] = React.useState<number>(0)
  const [subscriptionRevenueTotal, setSubscriptionRevenueTotal] = React.useState<number>(0)
  const [platformTotalIncome, setPlatformTotalIncome] = React.useState<number>(0)
  const [paidSalesCount, setPaidSalesCount] = React.useState<number>(0)
  const [fundingSummary, setFundingSummary] = React.useState<FundingSummary | null>(null)
  const [loading, setLoading] = React.useState(true)

  const fetchReports = React.useCallback(async (selectedRange = range, skipNonCash = excludeNonCash) => {
    setLoading(true)
    try {
      const res = await API.get('/admin/reports', {
        params: {
          range: selectedRange,
          exclude_non_cash: skipNonCash ? 1 : 0,
        },
      })
      const payload = res.data?.data ?? res.data ?? {}
      setSales(payload.sales || [])
      setFreeEnrollments(payload.free_enrollments || [])
      setMonthlySales(payload.monthly_sales || [])
      setTotalRevenue(Number(payload.total_revenue || 0))
      setTeacherShareTotal(Number(payload.teacher_share_total || 0))
      setPlatformShareTotal(Number(payload.platform_share_total || 0))
      setSubscriptionRevenueTotal(Number(payload.subscription_revenue_total || 0))
      setPlatformTotalIncome(Number(payload.platform_total_income ?? (Number(payload.platform_share_total || 0) + Number(payload.subscription_revenue_total || 0))))
      setPaidSalesCount(Number(payload.paid_sales_count ?? (payload.sales || []).length))
      setFundingSummary(payload.funding_summary || null)
      setTeacherRevenue(payload.teacher_revenue || [])
      setRefundLogs(payload.refund_logs || [])
      setWalletAdjustments(payload.wallet_adjustments || [])
      setCodeUsages(payload.code_usages || [])
    } catch (err) {
      console.error('[Reports Response Error]:', err)
      useModalStore.getState().showToast('فشل تحميل التقارير المالية والتحليلات.', 'error')
    } finally {
      setLoading(false)
    }
  }, [range, excludeNonCash])

  React.useEffect(() => {
    fetchReports(range, excludeNonCash)
  }, [range, excludeNonCash, fetchReports])

  const handleDownloadCSV = () => {
    if (sales.length === 0) return

    const headers = 'المعرف,القيمة المدفوعة,نصيب المعلم,نصيب المنصة,نسبة العمولة %,مصدر التمويل,المعلم,تفاصيل العملية,التاريخ,الطالب\n'
    const rows = sales.map((s) =>
      `${s.id},${Number(s.amount || 0).toFixed(2)},${Number(s.teacher_share || 0).toFixed(2)},${Number(s.platform_share || 0).toFixed(2)},${Number(s.commission_rate || 0).toFixed(2)},"${s.funding_label || ''}","${s.teacher_name || 'المنصة'}","${(s.description || '').replace(/"/g, '""')}",${new Date(s.created_at).toLocaleDateString('ar-EG')},"${s.wallet?.student?.name || ''}"\n`
    )

    const csvContent = '\uFEFF' + headers + rows.join('')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `elm_billing_report_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const handleMarkVoid = async (tx: SalesLog) => {
    const reason = window.prompt(`سبب تعليم السجل #${tx.id} كملغى / تجريبي (سيبقى للتدقيق ويُستبعد من الأرباح والمستحقات):`, 'حساب تجريبي / رصيد إداري غير نقدي')
    if (!reason || reason.trim().length < 3) return
    try {
      await API.post(`/admin/finance/ledger/${tx.id}/void`, {
        is_void: true,
        is_test: true,
        void_reason: reason.trim(),
      })
      useModalStore.getState().showToast('تم تعليم السجل كملغى/تجريبي بنجاح.', 'success')
      fetchReports(range, excludeNonCash)
    } catch (err: any) {
      useModalStore.getState().showToast(err.response?.data?.message || 'تعذر تحديث حالة السجل.', 'error')
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-10 space-y-8">
      <FinanceHubNav />

      {/* Title & Controls */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black">التقارير المالية والمبيعات</h1>
          <p className="text-sm text-slate-400 font-light mt-1">
            مصدر واحد موحّد (دفتر الأستاذ) يعرض إجمالي المبيعات ونصيب المعلمين وأرباح المنصة وتصنيف التمويل النقدي وغير النقدي
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="bg-brand-card border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-color)] focus:outline-none focus:border-brand-primary"
          >
            <option value="all">جميع الفترات</option>
            <option value="today">اليوم</option>
            <option value="last_7_days">آخر 7 أيام</option>
            <option value="last_30_days">آخر 30 يوماً</option>
            <option value="this_month">هذا الشهر</option>
            <option value="last_month">الشهر الماضي</option>
            <option value="this_year">هذه السنة</option>
          </select>
          <label className="flex items-center gap-2 bg-brand-card border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-color)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={excludeNonCash}
              onChange={(e) => setExcludeNonCash(e.target.checked)}
              className="accent-amber-500 rounded"
            />
            <span>استبعاد الرصيد الإداري غير النقدي</span>
          </label>
          <button
            onClick={() => fetchReports(range, excludeNonCash)}
            className="p-2.5 bg-brand-card hover:bg-slate-800 border border-[var(--border-color)] rounded-xl text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <RefreshCw className="h-4.5 w-4.5" />
          </button>
          <button
            onClick={handleDownloadCSV}
            disabled={sales.length === 0}
            className="px-4 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileDown className="h-4.5 w-4.5" /> <span>تصدير المبيعات لـ CSV</span>
          </button>
        </div>
      </div>

      {/* Unified Money Ledger Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-right" dir="rtl">
        <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1">
          <p className="text-xs text-[var(--text-muted)] font-bold">
            إجمالي المبيعات (GMV){excludeNonCash ? ' — نقدي فقط' : ''}
          </p>
          <p className="text-2xl font-black text-[var(--text-color)] tabular-money">{formatCurrencyEGP(totalRevenue)}</p>
          <p className="text-[11px] text-slate-400">يشمل نصيب المعلمين + عمولة المنصة ({paidSalesCount} فاتورة مدفوعة)</p>
        </div>

        <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1">
          <p className="text-xs text-[var(--text-muted)] font-bold">نصيب المعلمين (صافي المستحقات)</p>
          <p className="text-2xl font-black text-emerald-400 tabular-money">{formatCurrencyEGP(teacherShareTotal)}</p>
          <p className="text-[11px] text-slate-400">بعد خصم عمولات المنصة المطبقة وقت الشراء</p>
        </div>

        <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1">
          <p className="text-xs text-[var(--text-muted)] font-bold">نصيب المنصة من المبيعات (عمولات)</p>
          <p className="text-2xl font-black text-indigo-400 tabular-money">{formatCurrencyEGP(platformShareTotal)}</p>
          <p className="text-[11px] text-slate-400">عمولات الكورسات والامتحانات والمبيعات المباشرة للمنصة</p>
        </div>

        <div className="bg-indigo-500/5 border border-indigo-500/25 p-5 rounded-2xl space-y-1">
          <p className="text-xs text-indigo-300 font-bold">إجمالي إيرادات المنصة الفعلية</p>
          <p className="text-2xl font-black text-indigo-400 tabular-money">{formatCurrencyEGP(platformTotalIncome)}</p>
          <p className="text-[11px] text-slate-400">
            عمولات ({formatCurrencyEGP(platformShareTotal)}) + اشتراكات المعلمين ({formatCurrencyEGP(subscriptionRevenueTotal)})
          </p>
        </div>
      </div>

      {/* Cash vs Non-Cash Funding Breakdown Banner */}
      {fundingSummary && (
        <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl text-right space-y-3" dir="rtl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[var(--text-color)] flex items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
              <span>تفصيل مصادر تمويل المبيعات (نقدي بالأكواد مقابل رصيد إداري يدوي)</span>
            </h2>
            {fundingSummary.non_cash_admin_credit_revenue > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>يوجد {formatCurrencyEGP(fundingSummary.non_cash_admin_credit_revenue)} ممولة برصيد إداري يدوي (غير نقدي)</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex justify-between items-center">
              <div>
                <span className="text-emerald-400 font-bold block">مبيعات نقدية (أكواد شحن / شراء)</span>
                <span className="text-[10px] text-slate-400">{fundingSummary.cash_sales_count} عملية مدفوعة بكود</span>
              </div>
              <span className="text-base font-black text-emerald-400 tabular-money">{formatCurrencyEGP(fundingSummary.cash_revenue)}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 flex justify-between items-center">
              <div>
                <span className="text-amber-400 font-bold block">رصيد إداري يدوي (غير نقدي)</span>
                <span className="text-[10px] text-slate-400">{fundingSummary.non_cash_sales_count} عملية من تعديلات المحفظة</span>
              </div>
              <span className="text-base font-black text-amber-400 tabular-money">{formatCurrencyEGP(fundingSummary.non_cash_admin_credit_revenue)}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-800/40 border border-[var(--border-color)] flex justify-between items-center">
              <div>
                <span className="text-slate-300 font-bold block">تسجيلات مجانية (0 ج.م)</span>
                <span className="text-[10px] text-slate-400">مستبعدة من فواتير المبيعات ومتوسط الطلب</span>
              </div>
              <span className="text-base font-black text-slate-300">{fundingSummary.free_enrollments_count} تسجيل</span>
            </div>
          </div>
          {((fundingSummary.unclassified_revenue ?? fundingSummary.unknown_funding_revenue ?? 0) > 0 || (fundingSummary.void_test_revenue ?? 0) > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(fundingSummary.unclassified_revenue ?? fundingSummary.unknown_funding_revenue ?? 0) > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-500/10 border border-slate-400/35 flex justify-between items-center">
                  <div>
                    <span className="text-slate-200 font-bold block">غير مصنف (سجلات قديمة بانتظار التصنيف)</span>
                    <span className="text-[10px] text-slate-400">غير محتسب كنقدي تلقائياً ({fundingSummary.unclassified_sales_count ?? 0} عملية)</span>
                  </div>
                  <span className="text-base font-black text-slate-200 tabular-money">
                    {formatCurrencyEGP(fundingSummary.unclassified_revenue ?? fundingSummary.unknown_funding_revenue ?? 0)}
                  </span>
                </div>
              )}
              {(fundingSummary.void_test_revenue ?? 0) > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex justify-between items-center">
                  <div>
                    <span className="text-rose-400 font-bold block">سجلات ملغاة / تجريبية (مستبعدة من الأرباح)</span>
                    <span className="text-[10px] text-slate-400">تبقى ظاهرة للتدقيق فقط ({fundingSummary.void_test_count ?? 0} سجل)</span>
                  </div>
                  <span className="text-base font-black text-rose-400 tabular-money">
                    {formatCurrencyEGP(fundingSummary.void_test_revenue ?? 0)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-primary"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Main Log table col */}
          <div className="lg:col-span-2 space-y-6 text-right" dir="rtl">

            {/* Tabs Selector */}
            <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-3">
              <button
                onClick={() => setActiveTab('sales')}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'sales'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                💳 الفواتير المدفوعة ({sales.length})
              </button>
              <button
                onClick={() => setActiveTab('free')}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'free'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                🎁 تسجيلات مجانية ({freeEnrollments.length})
              </button>
              <button
                onClick={() => setActiveTab('refunds')}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'refunds'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                🔄 سجل الاسترجاع ({refundLogs.length})
              </button>
              <button
                onClick={() => setActiveTab('adjustments')}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'adjustments'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                ⚖️ تعديلات المحفظة ({walletAdjustments.length})
              </button>
              <button
                onClick={() => setActiveTab('codes')}
                className={`pb-2.5 px-4 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                  activeTab === 'codes'
                    ? 'border-brand-primary text-brand-primary'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                🔑 استخدام الأكواد ({codeUsages.length})
              </button>
            </div>

            {/* Paid Sales transactions list */}
            {activeTab === 'sales' && (
              <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
                <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-brand-primary" />
                  <span>سجل الفواتير المدفوعة (بدون التسجيلات المجانية 0 ج.م)</span>
                </h3>

                {sales.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 font-light text-xs">لا توجد فواتير مدفوعة مطابقة للفلاتر الحالية.</div>
                ) : (
                  <div className="divide-y divide-[var(--border-color)] max-h-[500px] overflow-y-auto pr-1">
                    {sales.map((tx) => (
                      <div key={tx.id} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 py-3.5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm">{tx.description}</span>
                            {tx.funding_label && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${fundingBadgeClass(tx.funding_source)}`}>
                                {tx.funding_label}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-light flex flex-wrap gap-2">
                            <span>المشتري: {tx.wallet?.student?.name || 'طالب غير محدد'}</span>
                            <span>•</span>
                            <span>المعلم: {tx.teacher_name || 'المنصة'}</span>
                            <span>•</span>
                            <span>{new Date(tx.created_at).toLocaleString('ar-EG')}</span>
                            {tx.void_reason && (
                              <>
                                <span>•</span>
                                <span className="text-rose-400 font-medium">سبب الإلغاء: {tx.void_reason}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-left sm:text-right shrink-0 space-y-0.5">
                          <div className="font-black text-xs sm:text-sm text-brand-primary tabular-money">
                            {formatCurrencyEGP(tx.amount)}
                          </div>
                          <div className="text-[10px] text-slate-400 flex flex-wrap sm:justify-end gap-2">
                            <span className="text-emerald-400">معلم: {Number(tx.teacher_share || 0).toFixed(2)}</span>
                            <span>|</span>
                            <span className="text-indigo-400">منصة: {Number(tx.platform_share || 0).toFixed(2)}</span>
                          </div>
                          {tx.funding_source !== 'void' && tx.funding_source !== 'test' && (
                            <button
                              type="button"
                              onClick={() => handleMarkVoid(tx)}
                              className="text-[10px] text-amber-400 hover:underline cursor-pointer"
                            >
                              تعليم كملغى/تجريبي
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Free Enrollments list (0 EGP separated from paid sales) */}
            {activeTab === 'free' && (
              <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
                <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                  <Gift className="h-5 w-5 text-slate-400" />
                  <span>التسجيلات المجانية (0 ج.م — مفصولة عن المبيعات)</span>
                </h3>

                {freeEnrollments.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 font-light text-xs">لا توجد تسجيلات مجانية مسجلة في دفتر الأستاذ لهذه الفترة.</div>
                ) : (
                  <div className="divide-y divide-[var(--border-color)] max-h-[450px] overflow-y-auto pr-1">
                    {freeEnrollments.map((tx) => (
                      <div key={tx.id} className="flex justify-between items-center py-3.5">
                        <div className="space-y-0.5">
                          <div className="font-bold text-xs sm:text-sm">{tx.description}</div>
                          <div className="text-[10px] text-slate-400 font-light flex flex-wrap gap-2">
                            <span>الطالب: {tx.wallet?.student?.name || 'طالب غير محدد'}</span>
                            <span>•</span>
                            <span>المعلم: {tx.teacher_name || 'المنصة'}</span>
                            <span>•</span>
                            <span>{new Date(tx.created_at).toLocaleString('ar-EG')}</span>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                          مجاني (0 ج.م)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Refunds list */}
            {activeTab === 'refunds' && (
              <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
                <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-brand-primary animate-spin-hover" />
                  <span>سجل الاسترجاع وعمليات إلغاء الاشتراك (Refund System)</span>
                </h3>

                {refundLogs.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 font-light text-xs">لا توجد أي عمليات استرداد مسجلة.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-[rgba(255,255,255,0.01)] border-b border-[var(--border-color)] text-slate-400 font-bold">
                          <th className="p-3">الطالب</th>
                          <th className="p-3">العنصر الملغى</th>
                          <th className="p-3 text-center">القيمة المستردة</th>
                          <th className="p-3 text-center">المسؤول</th>
                          <th className="p-3 text-center">التاريخ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-color)] text-slate-350">
                        {refundLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[rgba(255,255,255,0.005)] transition-colors">
                            <td className="p-3 font-semibold text-slate-200">{log.student?.name || 'طالب محذوف'}</td>
                            <td className="p-3">
                              {log.package ? (
                                <span className="text-amber-400 font-semibold">[باقة] {log.package.title}</span>
                              ) : log.course ? (
                                <span className="text-emerald-400 font-semibold">[كورس] {log.course.title}</span>
                              ) : (
                                <span className="text-slate-400">عنصر محذوف</span>
                              )}
                            </td>
                            <td className="p-3 text-center font-bold text-brand-primary">{log.amount} ج.م</td>
                            <td className="p-3 text-center text-slate-400 font-medium">{log.admin?.name || 'مسؤول'}</td>
                            <td className="p-3 text-center text-slate-450 font-light">{new Date(log.created_at).toLocaleString('ar-EG')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Wallet Adjustments list */}
            {activeTab === 'adjustments' && (
              <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
                <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                  <BarChart2 className="h-5 w-5 text-brand-primary" />
                  <span>سجل تعديلات المحفظة الإدارية (شحن / سحب)</span>
                </h3>

                {walletAdjustments.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 font-light text-xs">لا توجد عمليات تعديل يدوي للمحافظ مسجلة.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-[rgba(255,255,255,0.01)] border-b border-[var(--border-color)] text-slate-400 font-bold">
                          <th className="p-3">المسؤول</th>
                          <th className="p-3">الإجراء والتفاصيل</th>
                          <th className="p-3 text-center">التاريخ</th>
                          <th className="p-3 text-center">عنوان الـ IP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-color)] text-slate-350">
                        {walletAdjustments.map((log) => (
                          <tr key={log.id} className="hover:bg-[rgba(255,255,255,0.005)] transition-colors">
                            <td className="p-3 font-semibold text-slate-200">{log.admin_name}</td>
                            <td className="p-3 text-slate-300 font-medium">{log.action_type}</td>
                            <td className="p-3 text-center text-slate-400">{new Date(log.created_at).toLocaleString('ar-EG')}</td>
                            <td className="p-3 text-center text-slate-500 font-mono text-[10px]">{log.ip_address || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Code Usages list */}
            {activeTab === 'codes' && (
              <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
                <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-brand-primary" />
                  <span>سجل تفعيل الكوبونات وأكواد الشراء المستعملة</span>
                </h3>

                {codeUsages.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 font-light text-xs">لا يوجد أي أكواد مستعملة حالياً.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-[rgba(255,255,255,0.01)] border-b border-[var(--border-color)] text-slate-400 font-bold">
                          <th className="p-3">الكود المستعمل</th>
                          <th className="p-3">الطالب</th>
                          <th className="p-3">الارتباط والتفعيل</th>
                          <th className="p-3 text-center">تاريخ التفعيل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-color)] text-slate-350">
                        {codeUsages.map((log) => (
                          <tr key={log.id} className="hover:bg-[rgba(255,255,255,0.005)] transition-colors">
                            <td className="p-3 font-bold font-mono text-brand-primary select-all">{log.code}</td>
                            <td className="p-3 font-semibold text-slate-200">
                              {log.redeemedBy?.name || log.redeemed_by?.name || 'طالب محذوف'}
                            </td>
                            <td className="p-3">
                              {log.package ? (
                                <span className="text-amber-400 font-semibold">[باقة] {log.package.title}</span>
                              ) : log.course ? (
                                <span className="text-emerald-400 font-semibold">[كورس] {log.course.title}</span>
                              ) : (
                                <span className="text-slate-400">شحن رصيد المحفظة عام</span>
                              )}
                            </td>
                            <td className="p-3 text-center text-slate-400">{new Date(log.redeemed_at).toLocaleString('ar-EG')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Aggregates Sidebar */}
          <div className="lg:col-span-1 space-y-8 text-right" dir="rtl">

            {/* Monthly sales log summaries */}
            <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
              <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-brand-primary" />
                <span>المبيعات الشهرية:</span>
              </h3>

              {monthlySales.length === 0 ? (
                <div className="text-center py-6 text-slate-500 font-light text-xs">لا يوجد مبيعات بعد.</div>
              ) : (
                <div className="space-y-3">
                  {monthlySales.map((m) => (
                    <div key={m.month} className="flex justify-between items-center p-3.5 bg-[rgba(255,255,255,0.01)] border border-[var(--border-color)] rounded-xl text-xs">
                      <span className="font-semibold">{m.month}</span>
                      <span className="font-black text-brand-primary tabular-money">{Number(m.total).toFixed(2)} ج.م</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Teacher revenue split breakdown (Gross Sales vs Net Teacher Share vs Platform Commission vs Pending Dues) */}
            <div className="bg-brand-card border border-[var(--border-color)] p-6 rounded-3xl space-y-4 shadow-sm">
              <h3 className="font-bold text-base border-b border-[var(--border-color)] pb-3 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-brand-primary" />
                <span>مبيعات ومستحقات المعلمين:</span>
              </h3>

              {teacherRevenue.length === 0 ? (
                <div className="text-center py-6 text-slate-500 font-light text-xs">لا يوجد أرباح مسجلة للمعلمين بعد.</div>
              ) : (
                <div className="space-y-3">
                  {teacherRevenue.map((t) => (
                    <div
                      key={t.teacher_id ?? t.teacher_name}
                      className="p-3.5 bg-[rgba(255,255,255,0.01)] border border-[var(--border-color)] rounded-xl text-xs space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-[var(--text-color)]">{t.teacher_name}</span>
                        <span className="font-black text-emerald-400 tabular-money">
                          نصيبه: {Number(t.teacher_share ?? t.total_revenue).toFixed(2)} ج.م
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-400 pt-1.5 border-t border-[var(--border-color)]">
                        <div>
                          إجمالي المبيعات:{' '}
                          <span className="font-bold text-slate-200">{Number(t.total_revenue).toFixed(2)} ج.م</span>
                        </div>
                        <div>
                          عمولة المنصة:{' '}
                          <span className="font-bold text-indigo-400">{Number(t.platform_share ?? 0).toFixed(2)} ج.م</span>
                        </div>
                        {t.pending_dues !== undefined && (
                          <div className="col-span-2 text-amber-400 font-semibold">
                            المستحقات المعلقة (الإجمالية): {Number(t.pending_dues).toFixed(2)} ج.م
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}

    </div>
  )
}
