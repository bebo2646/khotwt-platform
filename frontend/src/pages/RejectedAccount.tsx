import React from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { XCircle, UserPlus, AlertCircle, MessageCircle, ArrowLeft } from 'lucide-react'
import API from '../services/api'
import SEO from '../components/SEO'
import BrandLogo from '../components/BrandLogo'

const SUPPORT_WHATSAPP_NUMBER = '201009469745'

export default function RejectedAccount() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const reason = searchParams.get('reason') || 'لا يوجد سبب محدد'
  const email = searchParams.get('email')
  const role = searchParams.get('role') || 'student'
  const isTeacher = role === 'teacher'

  React.useEffect(() => {
    // Only auto-delete rejected student accounts; preserve rejected teacher records & audit trail
    if (email && !isTeacher) {
      API.post('/auth/delete-rejected-account', { email }).catch((err) => {
        console.error('Failed to auto-delete rejected student account', err)
      })
    }
  }, [email, isTeacher])

  const whatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'مرحباً، تم رفض طلب حسابي على منصة خطوتك وأرغب في الاستفسار مع الدعم الفني.'
  )}`

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden flex items-center justify-center bg-[var(--bg-color)] text-[var(--text-color)] relative font-sans px-4 py-10 text-right"
      dir="rtl"
    >
      <SEO
        title="تم رفض الطلب | منصة خطوتك"
        description="تم رفض طلب إنشاء حسابك من قبل إدارة المنصة."
        noindex={true}
      />

      <div
        className="pointer-events-none fixed -top-24 -right-24 w-96 h-96 bg-rose-500/15 rounded-full blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -bottom-24 -left-24 w-96 h-96 bg-[var(--primary-color)]/10 rounded-full blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg">
        <div className="bg-[var(--card-bg)] border border-rose-500/30 rounded-3xl p-6 sm:p-9 shadow-2xl flex flex-col items-center text-center space-y-6">
          <BrandLogo size="lg" />

          <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
            <XCircle className="w-8 h-8" />
          </div>

          <div className="space-y-4 w-full">
            <h1 className="text-xl sm:text-2xl font-black text-rose-400">
              {isTeacher ? 'تم رفض طلب الانضمام كمعلم' : 'تم رفض الحساب'}
            </h1>

            <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-2xl p-5 text-right space-y-2.5">
              <h2 className="text-xs font-bold text-[var(--text-muted)]">سبب الرفض:</h2>
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-sm font-bold text-[var(--text-color)] flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                <span className="break-words">{reason}</span>
              </div>
            </div>
          </div>

          <div className="w-full space-y-3 pt-1">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>التواصل مع الدعم الفني</span>
            </a>

            {isTeacher ? (
              <button
                type="button"
                onClick={() => navigate('/login', { replace: true })}
                className="w-full py-3.5 px-5 rounded-2xl bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/30 border border-[var(--border-color)] text-[var(--text-color)] font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>العودة لصفحة تسجيل الدخول</span>
                <ArrowLeft className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/register', { replace: true })}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-rose-600 to-[var(--primary-color)] hover:brightness-110 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>إنشاء حساب جديد</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
