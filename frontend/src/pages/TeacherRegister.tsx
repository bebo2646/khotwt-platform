import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  User,
  Mail,
  Phone,
  Lock,
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  GraduationCap,
  ArrowLeft,
  CheckCircle2,
  Globe,
  Building2,
  Layers,
} from 'lucide-react'
import API from '../services/api'
import SEO from '../components/SEO'
import { useAuthStore } from '../store/authStore'
import { useModalStore } from '../store/modalStore'
import { useTaxonomyStore } from '../store/taxonomyStore'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { postApprovalPath } from '../utils/teacherRouting'

const FALLBACK_SUBJECTS = [
  'اللغة العربية',
  'اللغة الإنجليزية',
  'الرياضيات',
  'الفيزياء',
  'الكيمياء',
  'الأحياء',
  'علوم متكاملة',
  'التاريخ',
  'الجغرافيا',
  'الفلسفة والمنطق',
  'البرمجة والتكنولوجيا',
]

export default function TeacherRegister() {
  const navigate = useNavigate()
  const { isLoggedIn, user } = useAuthStore()
  const { subjects, fetchTaxonomy } = useTaxonomyStore()
  const { submitting, run: runSubmit } = useSubmitGuard({ keyPrefix: 'teacher_register' })

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [subject, setSubject] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [teachingMode, setTeachingMode] = useState<'online' | 'center' | 'both'>('online')
  const [bio, setBio] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})

  useEffect(() => {
    fetchTaxonomy()
  }, [fetchTaxonomy])

  // If already logged in as an approved teacher, go straight to post-approval path
  useEffect(() => {
    if (isLoggedIn && user?.role === 'teacher') {
      if (user.approval_status === 'pending') {
        navigate('/pending-approval?role=teacher', { replace: true })
      } else {
        navigate(postApprovalPath(user), { replace: true })
      }
    }
  }, [isLoggedIn, user, navigate])

  const subjectOptions = React.useMemo(() => {
    const active = (subjects || []).filter((s) => s.is_active).map((s) => s.name)
    const unique = Array.from(new Set(active.length > 0 ? active : FALLBACK_SUBJECTS))
    return unique
  }, [subjects])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldErrors({})

    const resolvedSubject = subject === '__other__' ? customSubject.trim() : subject.trim()
    if (!name.trim() || name.trim().length < 2) {
      setError('يرجى إدخال اسمك الكامل.')
      return
    }
    if (!email.trim()) {
      setError('يرجى إدخال البريد الإلكتروني.')
      return
    }
    if (!phone.trim()) {
      setError('يرجى إدخال رقم هاتف مصري صحيح.')
      return
    }
    if (!resolvedSubject) {
      setError('يرجى اختيار المادة أو التخصص الذي تدرّسه.')
      return
    }
    if (password.length < 6) {
      setError('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.')
      return
    }
    if (password !== passwordConfirmation) {
      setError('كلمة المرور وتأكيد كلمة المرور غير متطابقين.')
      return
    }

    await runSubmit(async (idempotencyKey) => {
      try {
        const res = await API.post(
          '/teacher/register',
          {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            subject: resolvedSubject,
            teaching_mode: teachingMode,
            bio: bio.trim() || undefined,
            password,
            password_confirmation: passwordConfirmation,
          },
          {
            headers: { 'Idempotency-Key': idempotencyKey },
          }
        )

        useModalStore
          .getState()
          .showToast(
            res.data?.message || 'حسابك قيد المراجعة، وسيتم تفعيله بعد موافقة الإدارة.',
            'success'
          )

        navigate('/pending-approval?role=teacher', { replace: true })
      } catch (err: any) {
        console.error('Teacher registration failed:', err)
        const data = err.response?.data
        if (data?.errors && typeof data.errors === 'object') {
          setFieldErrors(data.errors)
          const firstField = Object.values(data.errors)[0]
          const firstMsg = Array.isArray(firstField) ? String(firstField[0]) : null
          setError(firstMsg || data?.message || 'يرجى مراجعة البيانات المدخلة.')
        } else {
          setError(data?.message || 'حدث خطأ أثناء إنشاء الحساب. يرجى المحاولة مرة أخرى.')
        }
      }
    })
  }

  return (
    <div
      className="w-full max-w-full overflow-x-hidden py-8 sm:py-12 px-4 sm:px-6 text-right font-sans"
      dir="rtl"
    >
      <SEO
        title="تسجيل حساب معلم جديد | منصة خطوتك"
        description="أنشئ حسابك كمعلم على منصة خطوتك وابدأ بنشر كورساتك وإدارة طلابك وأرباحك."
      />

      <div className="max-w-xl mx-auto space-y-6 min-w-0">
        {/* Top Back Link */}
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/teacher"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--primary-color)] transition-colors"
          >
            <span>العودة لصفحة المعلمين</span>
          </Link>
          <Link
            to={postApprovalPath(user)}
            className="text-xs font-bold text-[var(--primary-color)] hover:underline"
          >
            استعراض الباقات
          </Link>
        </div>

        {/* Registration Card */}
        <div className="rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] p-6 sm:p-8 shadow-2xl space-y-6">
          {/* Header */}
          <div className="text-center space-y-2.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--primary-color)] to-[var(--primary-dark)] text-white mx-auto flex items-center justify-center shadow-lg">
              <GraduationCap className="w-7 h-7" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
              إنشاء حساب معلم جديد
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              قدّم بياناتك للانضمام كمعلم على خطوتك، وسيتم مراجعة طلبك من الإدارة وتفعيله لتختار باقتك وتبدأ التدريس.
            </p>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Full Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)] block">
                الاسم الكامل <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: أ. أحمد محمود"
                  className="w-full pr-10 pl-4 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors"
                />
              </div>
              {fieldErrors.name?.[0] && (
                <p className="text-[11px] text-rose-400 font-bold">{fieldErrors.name[0]}</p>
              )}
            </div>

            {/* Email & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  البريد الإلكتروني <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@example.com"
                    className="w-full pr-10 pl-4 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors text-left"
                  />
                </div>
                {fieldErrors.email?.[0] && (
                  <p className="text-[11px] text-rose-400 font-bold">{fieldErrors.email[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  رقم الهاتف (واتساب) <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01012345678"
                    className="w-full pr-10 pl-4 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors text-left"
                  />
                </div>
                {fieldErrors.phone?.[0] && (
                  <p className="text-[11px] text-rose-400 font-bold">{fieldErrors.phone[0]}</p>
                )}
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)] block">
                المادة أو التخصص <span className="text-rose-400">*</span>
              </label>
              <div className="relative">
                <BookOpen className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] focus:outline-none transition-colors cursor-pointer"
                >
                  <option value="">اختر المادة أو التخصص...</option>
                  {subjectOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                  <option value="__other__">تخصص آخر (أدخل يدوياً)</option>
                </select>
              </div>
              {subject === '__other__' && (
                <input
                  type="text"
                  required
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="اكتب اسم المادة أو التخصص..."
                  className="w-full px-4 py-3 mt-2 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors"
                />
              )}
              {fieldErrors.subject?.[0] && (
                <p className="text-[11px] text-rose-400 font-bold">{fieldErrors.subject[0]}</p>
              )}
            </div>

            {/* Teaching Mode */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)] block">
                نظام التدريس
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { key: 'online' as const, label: 'أونلاين', icon: Globe },
                  { key: 'center' as const, label: 'سنتر', icon: Building2 },
                  { key: 'both' as const, label: 'الاثنان معاً', icon: Layers },
                ].map((opt) => {
                  const Icon = opt.icon
                  const active = teachingMode === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTeachingMode(opt.key)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        active
                          ? 'bg-[var(--primary-color)] text-white border-transparent shadow-md'
                          : 'bg-[var(--card-inner-bg)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--primary-color)]/40'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Optional Bio */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[var(--text-secondary)] block">
                نبذة مختصرة عنك <span className="text-[var(--text-muted)] font-normal">(اختياري)</span>
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="مثال: خبرة في تدريس الفيزياء للمرحلة الثانوية..."
                className="w-full px-4 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors resize-none"
              />
            </div>

            {/* Password & Confirmation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  كلمة المرور <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full pr-10 pl-10 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-color)] cursor-pointer"
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password?.[0] && (
                  <p className="text-[11px] text-rose-400 font-bold">{fieldErrors.password[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-secondary)] block">
                  تأكيد كلمة المرور <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={passwordConfirmation}
                    onChange={(e) => setPasswordConfirmation(e.target.value)}
                    placeholder="••••••"
                    className="w-full pr-10 pl-10 py-3 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] focus:border-[var(--primary-color)] text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-color)] cursor-pointer"
                    aria-label={showConfirmPassword ? 'إخفاء تأكيد كلمة المرور' : 'إظهار تأكيد كلمة المرور'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-2xl font-black text-sm text-white bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 shadow-[0_10px_25px_var(--glow-color)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري إرسال طلب الانضمام...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>إرسال طلب الانضمام كمعلم</span>
                  <ArrowLeft className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer Links */}
          <div className="pt-4 border-t border-[var(--border-color)] text-center space-y-2 text-xs text-[var(--text-secondary)]">
            <p>
              لديك حساب بالفعل؟{' '}
              <Link to="/login" className="font-black text-[var(--primary-color)] hover:underline">
                تسجيل الدخول
              </Link>
            </p>
            <p>
              هل أنت طالب؟{' '}
              <Link to="/register" className="font-bold text-[var(--accent-color)] hover:underline">
                أنشئ حساب طالب من هنا
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
