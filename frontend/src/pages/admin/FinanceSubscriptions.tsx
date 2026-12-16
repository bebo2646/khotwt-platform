import React, { useCallback, useEffect, useState } from 'react'
import {
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Users,
  TrendingUp,
  FileText,
  X,
} from 'lucide-react'
import API from '../../services/api'
import { useModalStore } from '../../store/modalStore'
import { formatCurrencyEGP } from '../../utils/formatters'
import FinanceHubNav from '../../components/admin/FinanceHubNav'

interface SubSummary {
  mrr: number
  lifetime_revenue: number
  cash_revenue: number
  unclassified_revenue?: number
  non_cash_or_test_revenue: number
  this_month_revenue: number
  prev_month_revenue: number
  growth_percentage: number | null
  active_teachers: number
  expired_teachers: number
  pending_invoices_count: number
  pending_invoices_amount: number
  overdue_invoices_count: number
  overdue_invoices_amount: number
}

interface SubInvoiceRow {
  id: number
  teacher_id: number
  teacher_name: string
  plan_name: string
  billing_type: string
  period: string
  period_start: string | null
  period_end: string | null
  kind: string
  cycle: string
  active_students: number
  overage_students: number
  base_amount: number
  overage_amount: number
  total_amount: number
  paid_amount: number
  due_amount: number
  status: string
  raw_status: string
  payment_method: string
  is_non_cash: boolean
  is_test: boolean
  is_unclassified?: boolean
  classification_status?: string
  classification_label?: string
  receipt_reference: string | null
  confirmed_by_name: string | null
  paid_at: string | null
  notes: string | null
  rejected_reason: string | null
  created_at: string | null
}

interface SubPaymentRow {
  id: number
  teacher_id: number | null
  teacher_name: string
  plan_name: string
  billing_type: string
  amount: number
  payment_status: string
  payment_method: string
  is_non_cash: boolean
  is_test: boolean
  is_unclassified?: boolean
  classification_status?: string
  classification_label?: string
  receipt_reference: string | null
  admin_name: string | null
  notes: string | null
  payment_date: string | null
}

function statusBadge(status: string) {
  switch (status) {
    case 'Paid':
      return { label: 'مدفوعة', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' }
    case 'Pending':
      return { label: 'قيد المراجعة', cls: 'bg-amber-500/10 text-amber-400 border-amber-500/25' }
    case 'Overdue':
      return { label: 'متأخرة', cls: 'bg-rose-500/10 text-rose-400 border-rose-500/25' }
    case 'Cancelled':
      return { label: 'مرفوضة / ملغاة', cls: 'bg-slate-500/10 text-slate-400 border-slate-500/25' }
    default:
      return { label: status, cls: 'bg-slate-500/10 text-slate-400 border-slate-500/25' }
  }
}

export default function FinanceSubscriptions() {
  const { showToast } = useModalStore()
  const [summary, setSummary] = useState<SubSummary | null>(null)
  const [invoices, setInvoices] = useState<SubInvoiceRow[]>([])
  const [payments, setPayments] = useState<SubPaymentRow[]>([])
  const [activeTab, setActiveTab] = useState<'invoices' | 'payments'>('invoices')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)

  // Confirm / Reject modal state
  const [confirmTarget, setConfirmTarget] = useState<SubInvoiceRow | null>(null)
  const [confirmMethod, setConfirmMethod] = useState<string>('vodafone_cash')
  const [confirmIsNonCash, setConfirmIsNonCash] = useState(false)
  const [confirmIsTest, setConfirmIsTest] = useState(false)
  const [confirmReceipt, setConfirmReceipt] = useState('')
  const [confirmNotes, setConfirmNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [rejectTarget, setRejectTarget] = useState<SubInvoiceRow | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await API.get('/admin/subscriptions/invoices')
      setSummary(res.data?.summary || null)
      setInvoices(res.data?.invoices || [])
      setPayments(res.data?.payments || [])
    } catch (err: any) {
      showToast(err.response?.data?.message || 'فشل تحميل بيانات اشتراكات المعلمين.', 'error')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleConfirmInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!confirmTarget) return
    setSubmitting(true)
    try {
      const res = await API.post(`/admin/subscriptions/invoices/${confirmTarget.id}/confirm`, {
        payment_method: confirmMethod,
        is_non_cash: confirmIsNonCash || confirmMethod === 'admin_activation',
        is_test: confirmIsTest,
        receipt_reference: confirmReceipt.trim() || null,
        notes: confirmNotes.trim() || null,
      })
      showToast(res.data?.message || 'تم تأكيد سداد الفاتورة بنجاح.', 'success')
      setConfirmTarget(null)
      setConfirmReceipt('')
      setConfirmNotes('')
      loadData()
    } catch (err: any) {
      showToast(err.response?.data?.message || 'تعذر تأكيد الفاتورة.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRejectInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTarget || rejectReason.trim().length < 3) {
      showToast('يرجى إدخال سبب الرفض (3 أحرف على الأقل).', 'error')
      return
    }
    setSubmitting(true)
    try {
      const res = await API.post(`/admin/subscriptions/invoices/${rejectTarget.id}/reject`, {
        reason: rejectReason.trim(),
      })
      showToast(res.data?.message || 'تم رفض الفاتورة بنجاح.', 'success')
      setRejectTarget(null)
      setRejectReason('')
      loadData()
    } catch (err: any) {
      showToast(err.response?.data?.message || 'تعذر رفض الفاتورة.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredInvoices = statusFilter === 'all'
    ? invoices
    : invoices.filter((i) => i.status === statusFilter)

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 text-right" dir="rtl">
      <FinanceHubNav />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-indigo-400 shrink-0" />
            <span>محاسبة اشتراكات المعلمين</span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            دفتر منفصل لرسوم باقات المعلمين والفواتير المعلقة والتجديدات (مستقل تماماً عن مبيعات الكورسات)
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-card border border-[var(--border-color)] hover:border-brand-primary rounded-xl text-xs font-bold cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* KPI Tiles */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-brand-card border border-[var(--border-color)] animate-pulse" />
          ))}
        </div>
      ) : summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-bold">
              <span>الإيراد الشهري المتكرر (MRR)</span>
              <TrendingUp className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-2xl font-black text-indigo-400 tabular-money">{formatCurrencyEGP(summary.mrr)}</div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              إجمالي الاشتراكات المسجلة: {formatCurrencyEGP(summary.lifetime_revenue)}
            </p>
          </div>

          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-bold">
              <span>إيراد الشهر الحالي مقابل السابق</span>
              <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                {summary.growth_percentage === null ? '—' : `${summary.growth_percentage >= 0 ? '+' : ''}${summary.growth_percentage}%`}
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-400 tabular-money">{formatCurrencyEGP(summary.this_month_revenue)}</div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              الشهر السابق: {formatCurrencyEGP(summary.prev_month_revenue)}
            </p>
          </div>

          <div className="bg-brand-card border border-[var(--border-color)] p-5 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-bold">
              <span>حالة اشتراكات المعلمين</span>
              <Users className="w-4 h-4 text-sky-400" />
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-black text-emerald-400">{summary.active_teachers}</span>
              <span className="text-xs text-[var(--text-secondary)]">نشط</span>
              <span className="text-lg font-black text-rose-400">{summary.expired_teachers}</span>
              <span className="text-xs text-[var(--text-secondary)]">منتهي</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              نقدي: {formatCurrencyEGP(summary.cash_revenue)} • إداري/تجريبي: {formatCurrencyEGP(summary.non_cash_or_test_revenue)}
              {(summary.unclassified_revenue ?? 0) > 0 && ` • غير مصنف: ${formatCurrencyEGP(summary.unclassified_revenue ?? 0)}`}
            </p>
          </div>

          <div className="bg-amber-500/5 border border-amber-500/25 p-5 rounded-2xl space-y-1.5">
            <div className="flex items-center justify-between text-xs text-amber-400 font-bold">
              <span>فواتير معلقة / متأخرة</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-2xl font-black text-amber-400 tabular-money">{formatCurrencyEGP(summary.pending_invoices_amount)}</div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {summary.pending_invoices_count} فاتورة بانتظار التأكيد ({summary.overdue_invoices_count} متأخرة)
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] pb-3">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeTab === 'invoices' ? 'bg-brand-primary text-white' : 'bg-brand-card text-[var(--text-secondary)]'
            }`}
          >
            فواتير الاشتراكات ({invoices.length})
          </button>
          <button
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              activeTab === 'payments' ? 'bg-brand-primary text-white' : 'bg-brand-card text-[var(--text-secondary)]'
            }`}
          >
            سجل مدفوعات الاشتراكات ({payments.length})
          </button>
        </div>

        {activeTab === 'invoices' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-brand-card border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-color)]"
          >
            <option value="all">كل الحالات</option>
            <option value="Pending">قيد المراجعة</option>
            <option value="Overdue">متأخرة</option>
            <option value="Paid">مدفوعة</option>
            <option value="Cancelled">مرفوضة / ملغاة</option>
          </select>
        )}
      </div>

      {/* Invoices Table */}
      {activeTab === 'invoices' ? (
        <div className="bg-brand-card border border-[var(--border-color)] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-slate-900/60 text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <tr>
                  <th className="p-3.5 whitespace-nowrap">#</th>
                  <th className="p-3.5 whitespace-nowrap">المعلم</th>
                  <th className="p-3.5 whitespace-nowrap">الباقة والفترة</th>
                  <th className="p-3.5 whitespace-nowrap">الأساسي + الإضافي</th>
                  <th className="p-3.5 whitespace-nowrap">المستحق</th>
                  <th className="p-3.5 whitespace-nowrap">الحالة</th>
                  <th className="p-3.5 whitespace-nowrap">التأكيد / الطريقة</th>
                  <th className="p-3.5 text-center whitespace-nowrap admin-table-sticky-actions border-r border-[var(--border-color)]">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-[var(--text-secondary)]">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      لا توجد فواتير اشتراكات مطابقة حالياً.
                    </td>
                  </tr>
                ) : filteredInvoices.map((inv) => {
                  const badge = statusBadge(inv.status)
                  return (
                    <tr key={inv.id} className="hover:bg-slate-800/20">
                      <td className="p-3.5 font-mono text-slate-400">#{inv.id}</td>
                      <td className="p-3.5 font-bold">{inv.teacher_name}</td>
                      <td className="p-3.5">
                        <div className="font-bold">{inv.plan_name} ({inv.cycle === 'annual' ? 'سنوي' : 'شهري'})</div>
                        <div className="text-[10px] text-[var(--text-secondary)]">{inv.period_start} → {inv.period_end}</div>
                      </td>
                      <td className="p-3.5 tabular-money">
                        <div>{formatCurrencyEGP(inv.base_amount)}</div>
                        {inv.overage_amount > 0 && (
                          <div className="text-[10px] text-amber-400">+ {formatCurrencyEGP(inv.overage_amount)} ({inv.overage_students} طالب إضافي)</div>
                        )}
                      </td>
                      <td className="p-3.5 font-black tabular-money">{formatCurrencyEGP(inv.total_amount)}</td>
                      <td className="p-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {(inv.is_non_cash || inv.is_test) && (
                          <span className="inline-flex mr-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25">
                            {inv.is_test ? 'تجريبي' : 'إداري (غير نقدي)'}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-[11px] text-[var(--text-secondary)]">
                        {inv.confirmed_by_name ? `${inv.confirmed_by_name} (${inv.payment_method})` : '—'}
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap admin-table-sticky-actions border-r border-[var(--border-color)]">
                        {inv.raw_status === 'Pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setConfirmTarget(inv)
                                setConfirmMethod('vodafone_cash')
                                setConfirmIsNonCash(false)
                                setConfirmIsTest(false)
                                setConfirmReceipt('')
                                setConfirmNotes(inv.notes || '')
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تأكيد السداد</span>
                            </button>
                            <button
                              onClick={() => {
                                setRejectTarget(inv)
                                setRejectReason('')
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-400 hover:text-white border border-rose-500/30 text-[11px] font-bold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>رفض</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-[var(--text-secondary)]">مكتمل</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Payments Table */
        <div className="bg-brand-card border border-[var(--border-color)] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-slate-900/60 text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <tr>
                  <th className="p-3.5 whitespace-nowrap">#</th>
                  <th className="p-3.5 whitespace-nowrap">المعلم</th>
                  <th className="p-3.5 whitespace-nowrap">الباقة</th>
                  <th className="p-3.5 whitespace-nowrap">المبلغ</th>
                  <th className="p-3.5 whitespace-nowrap">التصنيف النقدي</th>
                  <th className="p-3.5 whitespace-nowrap">المسؤول المؤكد</th>
                  <th className="p-3.5 whitespace-nowrap">التاريخ</th>
                  <th className="p-3.5 whitespace-nowrap">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-[var(--text-secondary)]">لا توجد مدفوعات اشتراكات مسجلة.</td>
                  </tr>
                ) : payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/20">
                    <td className="p-3.5 font-mono text-slate-400">#{p.id}</td>
                    <td className="p-3.5 font-bold">{p.teacher_name}</td>
                    <td className="p-3.5">{p.plan_name}</td>
                    <td className="p-3.5 font-black text-indigo-400 tabular-money">{formatCurrencyEGP(p.amount)}</td>
                    <td className="p-3.5">
                      {p.is_test || p.classification_status === 'test' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/25">تجريبي</span>
                      ) : p.is_non_cash || p.classification_status === 'non_cash' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25">تفعيل إداري (غير نقدي)</span>
                      ) : p.is_unclassified || p.classification_status === 'unclassified' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-300 border border-slate-400/35">غير مصنف (سجل قديم)</span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">نقدي مؤكد</span>
                      )}
                    </td>
                    <td className="p-3.5 text-[var(--text-secondary)]">{p.admin_name || '—'}</td>
                    <td className="p-3.5 text-[var(--text-secondary)] whitespace-nowrap">
                      {p.payment_date ? new Date(p.payment_date).toLocaleString('ar-EG') : '—'}
                    </td>
                    <td className="p-3.5 text-[var(--text-secondary)] max-w-xs truncate" title={p.notes || ''}>{p.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirm Invoice Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md bg-brand-card border border-[var(--border-color)] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
              <h3 className="text-base font-black">تأكيد سداد فاتورة اشتراك #{confirmTarget.id}</h3>
              <button onClick={() => setConfirmTarget(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs flex justify-between items-center">
              <span>{confirmTarget.teacher_name} — {confirmTarget.plan_name}</span>
              <span className="font-black text-indigo-400">{formatCurrencyEGP(confirmTarget.total_amount)}</span>
            </div>
            <form onSubmit={handleConfirmInvoice} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">وسيلة الدفع *</label>
                <select
                  value={confirmMethod}
                  onChange={(e) => {
                    setConfirmMethod(e.target.value)
                    if (e.target.value === 'admin_activation') setConfirmIsNonCash(true)
                  }}
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                >
                  <option value="vodafone_cash">فودافون كاش / محفظة إلكترونية</option>
                  <option value="bank_transfer">تحويل بنكي / إنستا باي</option>
                  <option value="cash">نقدي مباشر</option>
                  <option value="code">كود تفعيل</option>
                  <option value="admin_activation">تفعيل إداري بدون تحصيل نقدي</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">رقم الإيصال / المرجع (اختياري)</label>
                <input
                  type="text"
                  value={confirmReceipt}
                  onChange={(e) => setConfirmReceipt(e.target.value)}
                  placeholder="مثال: VF-2026-9918"
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl px-3 py-2.5"
                />
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={confirmIsNonCash} onChange={(e) => setConfirmIsNonCash(e.target.checked)} className="accent-amber-500" />
                  <span>غير نقدي (تفعيل إداري)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={confirmIsTest} onChange={(e) => setConfirmIsTest(e.target.checked)} className="accent-rose-500" />
                  <span>حساب / عملية تجريبية</span>
                </label>
              </div>
              <div>
                <label className="block font-bold mb-1">ملاحظات التأكيد</label>
                <textarea
                  rows={2}
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl p-3"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setConfirmTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--border-color)] cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50">
                  {submitting ? 'جاري التأكيد...' : 'تأكيد السداد وتفعيل الاشتراك'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Invoice Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md bg-brand-card border border-[var(--border-color)] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
              <h3 className="text-base font-black text-rose-400">رفض فاتورة اشتراك #{rejectTarget.id}</h3>
              <button onClick={() => setRejectTarget(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRejectInvoice} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">سبب الرفض *</label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="اذكر سبب رفض الفاتورة بوضوح..."
                  className="w-full bg-slate-900/60 border border-[var(--border-color)] rounded-xl p-3"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--border-color)] cursor-pointer">
                  إلغاء
                </button>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50">
                  {submitting ? 'جاري الرفض...' : 'تأكيد الرفض'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
