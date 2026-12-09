import React from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Clock, ArrowLeft, MessageCircle, Mail, Phone } from 'lucide-react'
import SEO from '../components/SEO'
import BrandLogo from '../components/BrandLogo'

const SUPPORT_WHATSAPP_NUMBER = '201009469745'
const SUPPORT_EMAIL = 'btaha7760@gmail.com'
const SUPPORT_PHONE_DISPLAY = '+20 100 946 9745'

export default function PendingApproval() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isTeacher = searchParams.get('role') === 'teacher'

  const whatsappText = encodeURIComponent(
    isTeacher
      ? 'مرحباً، قمت بتسجيل حساب معلم جديد على منصة خطوتك وحسابي قيد المراجعة. أرجو المساعدة.'
      : 'مرحباً، حسابي على منصة خطوتك قيد المراجعة وأرجو الاستفسار عن حالة التفعيل.'
  )
  const whatsappUrl = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${whatsappText}`

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden flex items-center justify-center bg-[var(--bg-color)] text-[var(--text-color)] relative font-sans px-4 py-10 text-right"
      dir="rtl"
    >
      <SEO
        title="الحساب قيد المراجعة | منصة خطوتك"
        description="حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة."
        noindex={true}
      />

      {/* Ambient Glow */}
      <div
        className="pointer-events-none fixed -top-24 -right-24 w-96 h-96 bg-[var(--primary-color)]/15 rounded-full blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -bottom-24 -left-24 w-96 h-96 bg-[var(--accent-color)]/10 rounded-full blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg">
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-6 sm:p-9 shadow-2xl flex flex-col items-center text-center space-y-6">
          {/* Shared Brand Logo */}
          <BrandLogo size="lg" />

          {/* Status Icon */}
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-inner">
            <Clock className="w-8 h-8" />
          </div>

          {/* Main Heading & Required Message */}
          <div className="space-y-3 w-full">
            <h1 className="text-xl sm:text-2xl font-black text-[var(--text-color)]">
              الحساب قيد المراجعة
            </h1>

            <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-2xl p-5 space-y-2.5">
              <p className="text-sm sm:text-base font-black text-[var(--text-color)] leading-relaxed">
                حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.
              </p>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {isTeacher
                  ? 'فور موافقة الإدارة على طلبك، يمكنك تسجيل الدخول واختيار الباقة المناسبة لبدء التدريس على منصة خطوتك.'
                  : 'تم استلام بياناتك وجارٍ مراجعتها من قِبل فريق الإدارة في أقرب وقت.'}
              </p>
            </div>
          </div>

          {/* Contact Support Section */}
          <div className="w-full space-y-3 pt-2 border-t border-[var(--border-color)]">
            <p className="text-xs font-bold text-[var(--text-muted)]">
              هل لديك استفسار أو ترغب في تسريع المراجعة؟ تواصل مع الدعم الفني:
            </p>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>تواصل مع الدعم عبر واتساب</span>
            </a>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="py-2.5 px-3.5 rounded-xl bg-[var(--card-inner-bg)] hover:border-[var(--primary-color)]/50 border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-color)] font-bold flex items-center justify-center gap-2 transition-colors min-w-0"
              >
                <Mail className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
                <span dir="ltr" className="truncate">
                  {SUPPORT_EMAIL}
                </span>
              </a>
              <a
                href={`tel:+${SUPPORT_WHATSAPP_NUMBER}`}
                className="py-2.5 px-3.5 rounded-xl bg-[var(--card-inner-bg)] hover:border-[var(--primary-color)]/50 border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-color)] font-bold flex items-center justify-center gap-2 transition-colors min-w-0"
              >
                <Phone className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
                <span dir="ltr" className="truncate">
                  {SUPPORT_PHONE_DISPLAY}
                </span>
              </a>
            </div>
          </div>

          {/* Back to Login */}
          <button
            type="button"
            onClick={() => navigate('/login', { replace: true })}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg cursor-pointer"
          >
            <span>العودة لصفحة تسجيل الدخول</span>
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  )
}
