import React, { useCallback, useEffect, useState } from 'react'
import {
  Check,
  X,
  UserCheck,
  Phone,
  Mail,
  BookOpen,
  Calendar,
  MessageSquare,
  AlertCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Clock,
  XCircle,
  History,
} from 'lucide-react'
import API from '../../services/api'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { postApprovalPath } from '../../utils/teacherRouting'

interface TeacherRequestItem {
  id: number
  name: string
  email: string
  phone: string
  subject: string | null
  teaching_mode?: string | null
  bio?: string | null
  approval_status: 'pending' | 'approved' | 'rejected' | 'disabled'
  rejection_reason?: string | null
  approved_at?: string | null
  rejected_at?: string | null
  created_at: string
}

interface AuditLogItem {
  id: number
  teacher_id: number
  teacher_name: string
  teacher_email: string
  admin_id: number
  admin_name: string
  admin_email: string
  action: 'approved' | 'rejected'
  reason?: string | null
  acted_at: string
}

const TEACHING_MODE_LABELS: Record<string, string> = {
  online: 'أونلاين',
  center: 'سنتر',
  both: 'أونلاين وسنتر',
}

export default function TeacherRequests() {
  const { showToast } = useModalStore()
  const { submitting, run: runAction } = useSubmitGuard({ keyPrefix: 'teacher_req_action' })

  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected' | 'audit'>('pending')
  const [requests, setRequests] = useState<TeacherRequestItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)

  // Rejection modal
  const [rejectTarget, setRejectTarget] = useState<TeacherRequestItem | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const loadData = useCallback(async (statusKey: 'pending' | 'approved' | 'rejected' | 'audit') => {
    setLoading(true)
    setError(null)
    try {
      const apiStatus = statusKey === 'audit' ? 'pending' : statusKey
      const res = await API.get(`/admin/teacher-requests?status=${apiStatus}`)
      setRequests(Array.isArray(res.data?.requests) ? res.data.requests : [])
      setAuditLogs(Array.isArray(res.data?.audit_logs) ? res.data.audit_logs : [])
      const count = Number(res.data?.pending_count ?? 0)
      setPendingCount(count)
      window.dispatchEvent(new CustomEvent('elm_teacher_requests_updated', { detail: count }))
    } catch (err: any) {
      console.error('Failed to load teacher requests:', err)
      setError(err.response?.data?.message || 'فشل تحميل طلبات المدرسين. يرجى المحاولة مرة أخرى.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData(tab)
  }, [tab, loadData])

  const handleApprove = async (item: TeacherRequestItem) => {
    setActiveId(item.id)
    await runAction(async (idempotencyKey) => {
      try {
        const res = await API.post(
          `/admin/teacher-requests/${item.id}/approve`,
          {},
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )
        const nextRoute = postApprovalPath(res.data?.teacher || { role: 'teacher' })
        showToast(
          res.data?.message || `تمت الموافقة على حساب ${item.name} بنجاح (الوجهة التالية: ${nextRoute}).`,
          'success'
        )
        await loadData(tab)
      } catch (err: any) {
        console.error('Approve teacher failed:', err)
        showToast(err.response?.data?.message || 'تعذر الموافقة على الطلب.', 'error')
      } finally {
        setActiveId(null)
      }
    })
  }

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTarget) return
    const cleanReason = rejectReason.trim()
    if (cleanReason.length < 3) {
      showToast('يرجى كتابة سبب واضح للرفض (3 أحرف على الأقل).', 'warning')
      return
    }

    setActiveId(rejectTarget.id)
    await runAction(async (idempotencyKey) => {
      try {
        const res = await API.post(
          `/admin/teacher-requests/${rejectTarget.id}/reject`,
          { reason: cleanReason },
          { headers: { 'Idempotency-Key': idempotencyKey } }
        )
        showToast(res.data?.message || 'تم رفض الطلب وتسجيل السبب.', 'success')
        setRejectTarget(null)
        setRejectReason('')
        await loadData(tab)
      } catch (err: any) {
        console.error('Reject teacher failed:', err)
        showToast(err.response?.data?.message || 'تعذر رفض الطلب.', 'error')
      } finally {
        setActiveId(null)
      }
    })
  }

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 text-right font-sans space-y-6" dir="rtl">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-color)] flex items-center gap-3">
            <UserCheck className="w-7 h-7 text-[var(--primary-color)] shrink-0" />
            <span>طلبات المدرسين</span>
            {pendingCount > 0 && (
              <span
                className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black tabular-money"
                dir="ltr"
              >
                {pendingCount}
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            مراجعة طلبات انضمام المعلمين الجدد للموافقة عليها أو رفضها مع تسجيل كامل في سجل المراجعة.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(tab)}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-color)] cursor-pointer transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: 'pending' as const, label: 'قيد المراجعة', count: pendingCount, icon: Clock },
          { key: 'approved' as const, label: 'تمت الموافقة', icon: ShieldCheck },
          { key: 'rejected' as const, label: 'المرفوضون', icon: XCircle },
          { key: 'audit' as const, label: 'سجل المراجعة', icon: History },
        ].map((t) => {
          const Icon = t.icon
          const active = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 rounded-xl text-xs font-black border transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--primary-color)] text-white border-transparent shadow-md'
                  : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-color)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span
                  dir="ltr"
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    active ? 'bg-white/20 text-white' : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Main Content Card */}
      <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 sm:p-6 shadow-xl">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--primary-color)]" />
            <span className="text-xs font-bold">جاري تحميل البيانات...</span>
          </div>
        ) : error ? (
          <div className="py-14 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="text-sm font-bold text-[var(--text-color)]">{error}</p>
            <button
              type="button"
              onClick={() => loadData(tab)}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : tab === 'audit' ? (
          auditLogs.length === 0 ? (
            <div className="py-14 text-center space-y-2 text-[var(--text-muted)]">
              <History className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-sm font-bold">لا توجد عمليات مسجلة في سجل المراجعة حتى الآن.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto rounded-2xl border border-[var(--border-color)]">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-color)] bg-[var(--card-inner-bg)] text-xs font-black text-[var(--text-secondary)]">
                      <th className="p-4">الإجراء</th>
                      <th className="p-4">المعلم</th>
                      <th className="p-4">بواسطة المشرف</th>
                      <th className="p-4">السبب / التفاصيل</th>
                      <th className="p-4">التاريخ والوقت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-color)] text-xs">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[var(--card-inner-bg)]/40">
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                              log.action === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            }`}
                          >
                            {log.action === 'approved' ? 'موافقة' : 'رفض'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="font-black text-[var(--text-color)]">{log.teacher_name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                            {log.teacher_email}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="font-bold text-[var(--text-color)]">{log.admin_name}</div>
                          <div className="text-[11px] text-[var(--text-muted)]" dir="ltr">
                            {log.admin_email}
                          </div>
                        </td>
                        <td className="p-4 text-[var(--text-secondary)] max-w-xs break-words">
                          {log.reason || '—'}
                        </td>
                        <td className="p-4 text-[var(--text-muted)] whitespace-nowrap">
                          {formatDate(log.acted_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="lg:hidden space-y-3">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-[var(--text-color)]">{log.teacher_name}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                          log.action === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {log.action === 'approved' ? 'موافقة' : 'رفض'}
                      </span>
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      بواسطة: <span className="font-bold text-[var(--text-color)]">{log.admin_name}</span>
                    </div>
                    {log.reason && (
                      <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300">
                        السبب: {log.reason}
                      </div>
                    )}
                    <div className="text-[11px] text-[var(--text-muted)]">{formatDate(log.acted_at)}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : requests.length === 0 ? (
          <div className="py-16 text-center space-y-2 text-[var(--text-muted)]">
            <UserCheck className="w-12 h-12 mx-auto opacity-35" />
            <p className="text-sm font-bold text-[var(--text-secondary)]">
              {tab === 'pending'
                ? 'لا توجد طلبات معلمين قيد المراجعة حالياً.'
                : tab === 'approved'
                  ? 'لا توجد طلبات معلمين مقبولة حالياً.'
                  : 'لا توجد طلبات معلمين مرفوضة حالياً.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((item) => {
              const isBusy = submitting && activeId === item.id
              return (
                <div
                  key={item.id}
                  className="p-5 rounded-2xl bg-[var(--card-inner-bg)]/60 border border-[var(--border-color)] hover:border-[var(--primary-color)]/40 transition-all flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5"
                >
                  <div className="space-y-3 flex-1 min-w-0 w-full">
                    {/* Name + Status */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-black text-[var(--text-color)]">{item.name}</h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                          item.approval_status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : item.approval_status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {item.approval_status === 'pending'
                          ? 'قيد المراجعة'
                          : item.approval_status === 'approved'
                            ? 'مقبول ومفعل'
                            : 'مرفوض'}
                      </span>
                      {item.teaching_mode && (
                        <span className="px-2 py-0.5 rounded-lg bg-[var(--card-bg)] border border-[var(--border-color)] text-[11px] font-bold text-[var(--text-secondary)]">
                          {TEACHING_MODE_LABELS[item.teaching_mode] || item.teaching_mode}
                        </span>
                      )}
                    </div>

                    {/* Core Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs text-[var(--text-secondary)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="font-bold text-[var(--text-muted)] shrink-0">الهاتف:</span>
                        <span dir="ltr" className="font-bold text-[var(--text-color)] truncate">
                          {item.phone || '—'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                        <span className="font-bold text-[var(--text-muted)] shrink-0">البريد:</span>
                        <span dir="ltr" className="font-bold text-[var(--text-color)] truncate">
                          {item.email}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <BookOpen className="w-4 h-4 text-[var(--primary-color)] shrink-0" />
                        <span className="font-bold text-[var(--text-muted)] shrink-0">المادة:</span>
                        <span className="font-bold text-[var(--text-color)] truncate">
                          {item.subject || 'غير محدد'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="font-bold text-[var(--text-muted)] shrink-0">التاريخ:</span>
                        <span className="font-semibold text-[var(--text-color)] truncate">
                          {formatDate(item.created_at)}
                        </span>
                      </div>
                    </div>

                    {/* Message / Bio */}
                    {item.bio && (
                      <div className="p-3 rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)] flex items-start gap-2 leading-relaxed">
                        <MessageSquare className="w-4 h-4 text-[var(--accent-color)] shrink-0 mt-0.5" />
                        <span className="break-words">{item.bio}</span>
                      </div>
                    )}

                    {/* Rejection Reason if rejected */}
                    {item.approval_status === 'rejected' && item.rejection_reason && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>
                          <strong>سبب الرفض:</strong> {item.rejection_reason}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons for pending (or allow approving a previously rejected teacher) */}
                  {item.approval_status !== 'approved' && (
                    <div className="flex items-center gap-2.5 w-full lg:w-auto justify-end pt-3 lg:pt-0 border-t border-[var(--border-color)] lg:border-none shrink-0">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleApprove(item)}
                        className="flex-1 lg:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                        <span>موافقة</span>
                      </button>

                      {item.approval_status === 'pending' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            setRejectTarget(item)
                            setRejectReason('')
                          }}
                          className="flex-1 lg:flex-none px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all"
                        >
                          <X className="w-4 h-4" />
                          <span>رفض</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !submitting && setRejectTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] p-6 shadow-2xl space-y-4 text-right"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[var(--text-color)] flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-400" />
                <span>رفض طلب المعلم</span>
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setRejectTarget(null)}
                className="w-8 h-8 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              أنت على وشك رفض طلب <strong className="text-[var(--text-color)]">{rejectTarget.name}</strong>.
              سيتم تسجيل سبب الرفض في سجل المراجعة وعرضه للمعلم عند محاولة تسجيل الدخول.
            </p>

            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)] block">
                  سبب الرفض <span className="text-rose-400">*</span>
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="مثال: يرجى استكمال بيانات التخصص والتواصل مع الإدارة للتحقق."
                  className="w-full px-4 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] focus:outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting || rejectReason.trim().length < 3}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>تأكيد الرفض</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
