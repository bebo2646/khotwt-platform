import React from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import API from '../services/api'
import { useAuthStore } from '../store/authStore'
import { useConfigStore } from '../store/configStore'
import { 
  Mail, 
  Lock, 
  AlertCircle, 
  Loader2, 
  Eye, 
  EyeOff, 
  GraduationCap, 
  BookOpen, 
  Sparkles,
  CheckCircle2,
  ChevronLeft,
  Rocket,
  X
} from 'lucide-react'
import SEO from '../components/SEO'
import { SITE_URL } from '../config/site'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { postApprovalPath } from '../utils/teacherRouting'

type LoginFormInputs = {
  identifier: string
  password: string
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const loginUser = useAuthStore((state) => state.login)
  const [apiError, setApiError] = React.useState<string | null>(null)
  const { submitting, run: runSubmit } = useSubmitGuard({ keyPrefix: 'login' })
  const [showPassword, setShowPassword] = React.useState(false)
  const [rememberMe, setRememberMe] = React.useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormInputs>()

  const onSubmit = async (data: LoginFormInputs) => {
    await runSubmit(async (idempotencyKey) => {
      setApiError(null)
      try {
        const payload = {
          identifier: (data.identifier || '').trim(),
          password: data.password,
        }
        const res = await API.post('/login', payload, {
          headers: { 'Idempotency-Key': idempotencyKey },
        })
        if (import.meta.env.DEV) {
          console.log('[Login Response]:', res.data)
        }
        const { token, session_token } = res.data
        
        // Store token immediately so Axios interceptor uses it for the next call
        localStorage.setItem('auth_token', token)
        localStorage.setItem('elm_token', token)
        if (session_token) {
          localStorage.setItem('session_token', session_token)
          localStorage.setItem('elm_session_token', session_token)
        }

        // Verify/refetch fresh user profile from GET /api/me
        const profileRes = await API.get('/me')
        if (import.meta.env.DEV) {
          console.log('[Me Response on Login]:', profileRes.data)
        }
        const freshUser = profileRes.data.user || profileRes.data.data || profileRes.data

        // Check maintenance status after successful authentication
        const configData = await useConfigStore.getState().fetchConfig(true)
        if (configData && configData.maintenance) {
          if (freshUser.role !== 'admin' && !freshUser.is_super_admin && !freshUser.is_super) {
            try {
              await API.post('/logout')
            } catch (logoutErr) {
              console.error('Logout failed during login maintenance redirect', logoutErr)
            }

            const authStore = useAuthStore.getState()
            authStore.logout()

            sessionStorage.setItem('maintenance_message', configData.maintenance_message || '')
            sessionStorage.setItem('maintenance_eta', configData.maintenance_eta || '')

            window.location.href = '/maintenance'
            return
          }
        }

        loginUser(freshUser, token, session_token)
        
        if (rememberMe) {
          localStorage.setItem('elm_remembered_identifier', data.identifier)
          localStorage.setItem('elm_remembered_email', data.identifier)
        } else {
          localStorage.removeItem('elm_remembered_identifier')
          localStorage.removeItem('elm_remembered_email')
        }

        // If user must change password, redirect to change password
        if (freshUser.must_change_password) {
          navigate('/change-password', { replace: true })
        } else {
          if (freshUser.role === 'admin') {
            const hasPerm = (perm: string) => freshUser.permissions && freshUser.permissions.includes(perm)
            const target = freshUser.is_super_admin || freshUser.is_super
              ? '/admin/dashboard'
              : (hasPerm('teachers.manage') ? '/admin/teachers'
              : hasPerm('students.manage') ? '/admin/students'
              : hasPerm('courses.manage') ? '/admin/courses'
              : hasPerm('coupons.manage') ? '/admin/codes'
              : hasPerm('reports.view') ? '/admin/reports'
              : hasPerm('admins.manage') ? '/admin/manage'
              : '/admin/dashboard')
            navigate(target, { replace: true })
          } else if (freshUser.role === 'teacher') {
            if (freshUser.approval_status === 'pending') {
              useAuthStore.getState().logout()
              navigate('/pending-approval?role=teacher', { replace: true })
            } else if (freshUser.approval_status === 'rejected') {
              const reason = freshUser.rejection_reason || 'لا يوجد سبب محدد'
              useAuthStore.getState().logout()
              navigate(`/rejected-account?role=teacher&reason=${encodeURIComponent(reason)}`, { replace: true })
            } else if (freshUser.has_active_subscription === false) {
              navigate(postApprovalPath(freshUser), { replace: true })
            } else {
              navigate('/teacher/dashboard', { replace: true })
            }
          } else {
            const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
            const isSafeFrom = Boolean(
              fromPath &&
              fromPath.startsWith('/') &&
              !['/login', '/register', '/connect-telegram', '/maintenance'].includes(fromPath)
            )
            navigate(isSafeFrom && fromPath ? fromPath : '/student/dashboard', { replace: true })
          }
        }
      } catch (err: any) {
        console.error(err)
        if (err.response && err.response.data && err.response.data.approval_status === 'pending') {
          const roleParam = err.response.data.role === 'teacher' ? '?role=teacher' : ''
          navigate(`/pending-approval${roleParam}`, { replace: true })
          return
        }
        if (err.response && err.response.data && err.response.data.approval_status === 'rejected') {
          const reason = err.response.data.rejection_reason || 'لا يوجد سبب محدد'
          const identifier = data.identifier
          const roleVal = err.response.data.role || 'student'
          navigate(`/rejected-account?reason=${encodeURIComponent(reason)}&email=${encodeURIComponent(identifier)}&role=${encodeURIComponent(roleVal)}`, { replace: true })
          return
        }
        if (err.response?.data?.errors) {
          const errorList = Object.values(err.response.data.errors).flat() as string[]
          if (errorList.length > 0 && errorList[0]) {
            setApiError(errorList[0])
          } else if (err.response.data.message) {
            setApiError(err.response.data.message)
          } else {
            setApiError('حدث خطأ أثناء محاولة تسجيل الدخول.')
          }
        } else if (err.response?.data?.message) {
          setApiError(err.response.data.message)
        } else if (err.message) {
          setApiError(err.message)
        } else {
          setApiError('حدث خطأ في الاتصال بالخادم. يرجى المحاولة لاحقاً.')
        }
      }
    })
  }

  React.useEffect(() => {
    const savedIdentifier = localStorage.getItem('elm_remembered_identifier') || localStorage.getItem('elm_remembered_email')
    if (savedIdentifier) {
      setRememberMe(true)
    }

    // Consume one-time forced-logout flag (never persists across reloads)
    try {
      const kickedReason = sessionStorage.getItem('elm_session_kicked_once')
      if (kickedReason === 'other_device') {
        sessionStorage.removeItem('elm_session_kicked_once')
        setApiError('تم تسجيل الدخول من جهاز آخر.')
      }
    } catch {}

    // Backward compatibility: strip legacy ?session_invalid=true query param so it never sticks
    const params = new URLSearchParams(location.search)
    if (params.get('session_invalid') === 'true') {
      setApiError('تم تسجيل الدخول من جهاز آخر.')
      params.delete('session_invalid')
      const cleaned = params.toString()
      navigate(cleaned ? `/login?${cleaned}` : '/login', { replace: true })
    }
  }, [location.search, navigate])

  return (
    <div className="w-full text-[var(--text-color)] relative py-4 sm:py-8 transition-colors duration-200" dir="rtl">
      <SEO 
        title="تسجيل الدخول | منصة خطوتك"
        description="سجل الدخول إلى حسابك في منصة خطوتك التعليمية لمتابعة الكورسات المسجلة والمحاضرات والامتحانات الشهرية ومحفظة الأكواد."
        canonicalUrl={`${SITE_URL}/login`}
        robots="noindex, follow"
      />

      {/* Main 1180px Container Aligned with Floating Navbar */}
      <div className="max-w-[1180px] w-full mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] gap-[26px] items-stretch">
          
          {/* RIGHT COLUMN (Illustration Panel): on mobile stacks after form */}
          <div 
            className="order-2 md:order-1 auth-illustration-panel rounded-[30px] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden min-h-[460px] md:min-h-[520px]"
          >
            {/* Subtle Dot Pattern Overlay */}
            <div 
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(circle, #ffffff 1.5px, transparent 1.5px)',
                backgroundSize: '26px 26px',
                opacity: 0.13
              }}
            />

            {/* Ambient Purple/Cyan Glow Spheres */}
            <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-[#6D5DFC]/25 blur-[90px] pointer-events-none" />
            <div className="absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-[#40c9ff]/20 blur-[90px] pointer-events-none" />

            {/* Floating SVG Doodles with Purple/Cyan/Yellow Strokes */}
            <div className="absolute top-8 left-8 pointer-events-none opacity-40 rotate-[14deg]">
              <Rocket className="w-7 h-7 text-[#40c9ff] stroke-[1.8]" />
            </div>
            <div className="absolute top-36 left-12 pointer-events-none opacity-30 -rotate-[12deg]">
              <BookOpen className="w-6 h-6 text-[#ffd166] stroke-[1.8]" />
            </div>
            <div className="absolute bottom-28 left-8 pointer-events-none opacity-35 rotate-[8deg]">
              <GraduationCap className="w-7 h-7 text-[#a99bff] stroke-[1.8]" />
            </div>

            {/* Top Chip */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs text-white font-bold backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-[#40c9ff]" />
                <span>مستقبل تعليمي ذكي ومرن</span>
              </div>
            </div>

            {/* Center Content & Headline */}
            <div className="relative z-10 my-auto py-8 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-center text-white shadow-xl shadow-black/20">
                <GraduationCap className="w-8 h-8 text-[#40c9ff]" />
              </div>

              <h2 className="text-2xl sm:text-3xl lg:text-[32px] font-black text-white leading-tight">
                أهلًا بعودتك <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-l from-[#a99bff] to-[#40c9ff]">
                  يا بطل المستقبل!
                </span>
              </h2>

              <p className="text-xs sm:text-[13.5px] text-[#c6c9ea] leading-relaxed max-w-md">
                ادخل حسابك وكمّل رحلتك التعليمية.. محاضراتك التفاعلية، امتحاناتك الأسبوعية، وتقاريرك بانتظارك.
              </p>
            </div>

            {/* Bottom Glass Caption */}
            <div className="relative z-10 p-4 rounded-[18px] bg-black/25 border border-white/15 backdrop-blur-md space-y-2.5 text-xs text-white">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#40c9ff] shrink-0" />
                <span className="font-semibold">مشاهدة مشفرة بدون تقطيع</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#40c9ff] shrink-0" />
                <span className="font-semibold">تصحيح فوري للاختبارات والمتابعة</span>
              </div>
            </div>
          </div>

          {/* LEFT COLUMN (Form Panel): on mobile stacks first */}
          <div className="order-1 md:order-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-[30px] p-7 sm:p-11 shadow-[var(--card-shadow)] flex flex-col justify-center transition-colors duration-200">
            
            {/* Subtle Inline Link above heading */}
            <div className="mb-4">
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-color)] font-medium transition-colors group"
              >
                <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                <span>العودة للرئيسية</span>
              </Link>
            </div>

            {/* Form Title & Subtitle */}
            <div className="space-y-1.5 text-right mb-6">
              <h1 className="text-2xl sm:text-[28px] font-black text-[var(--text-color)]">تسجيل الدخول</h1>
              <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">أدخل بريدك أو رقم الطالب للوصول لكورساتك</p>
            </div>

            {/* Error Alert (dismissible) */}
            {apiError && (
              <div role="alert" className="mb-6 p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 rounded-xl text-xs flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                  <span className="font-semibold break-words">{apiError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setApiError(null)}
                  aria-label="إغلاق التنبيه"
                  className="p-1 rounded-lg hover:bg-rose-500/15 text-rose-500 dark:text-rose-400 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Form Fields */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 text-right">
              
              {/* Identifier Field */}
              <div className="space-y-1.5">
                <label htmlFor="login-identifier" className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">البريد الإلكتروني أو رقم الطالب</label>
                <div className="relative">
                  <input
                    id="login-identifier"
                    type="text"
                    dir="auto"
                    autoComplete="username"
                    placeholder="أدخل البريد الإلكتروني أو رقم الهاتف"
                    defaultValue={localStorage.getItem('elm_remembered_identifier') || localStorage.getItem('elm_remembered_email') || ''}
                    {...register('identifier', { 
                      required: 'يرجى إدخال البريد الإلكتروني أو رقم الطالب.', 
                    })}
                    className={`auth-input w-full py-3 ps-3.5 pe-10 text-sm text-right ${
                      errors.identifier ? 'is-error' : ''
                    }`}
                  />
                  <Mail className="absolute inset-y-0 end-3.5 my-auto w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                </div>
                {errors.identifier && (
                  <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.identifier.message}</p>
                )}
              </div>

              {/* Password Field */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)]">كلمة المرور</label>
                  <Link to="/forgot-password" className="text-xs text-[var(--primary-color)] hover:text-[var(--accent-color)] font-bold transition-colors">
                    نسيت كلمة السر؟
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    {...register('password', { 
                      required: 'كلمة المرور مطلوبة.', 
                      minLength: {
                        value: 6,
                        message: 'كلمة المرور يجب ألا تقل عن 6 أحرف.'
                      }
                    })}
                    className={`auth-input w-full py-3 pl-16 pr-3.5 text-sm ${
                      errors.password ? 'is-error' : ''
                    }`}
                  />
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-color)] transition-colors cursor-pointer"
                      aria-label="إظهار أو إخفاء كلمة المرور"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <Lock className="w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>
                </div>
                {errors.password && (
                  <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.password.message}</p>
                )}
              </div>

              {/* Remember Me: 52x30px Pill Switch Control */}
              <div className="pt-2 flex items-center gap-3 select-none">
                <button
                  type="button"
                  role="switch"
                  aria-checked={rememberMe}
                  onClick={() => setRememberMe(!rememberMe)}
                  className={`w-[52px] h-[30px] rounded-full p-1 transition-all duration-300 relative shrink-0 cursor-pointer ${
                    rememberMe 
                      ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] shadow-[0_0_14px_var(--glow-color)]' 
                      : 'bg-[var(--card-inner-bg)] border border-[var(--border-color)]'
                  }`}
                >
                  <span
                    className={`block w-[22px] h-[22px] rounded-full bg-white shadow-md transition-transform duration-300 ${
                      rememberMe ? '-translate-x-[22px]' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span 
                  onClick={() => setRememberMe(!rememberMe)}
                  className="text-[13.5px] text-[var(--text-secondary)] hover:text-[var(--text-color)] font-medium cursor-pointer transition-colors"
                >
                  تذكر بياناتي على هذا الجهاز
                </span>
              </div>

              {/* Submit CTA Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-4 py-3.5 px-6 rounded-[16px] font-black text-[16.5px] text-white bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 shadow-[0_12px_26px_var(--glow-color)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جاري تسجيل الدخول...</span>
                  </>
                ) : (
                  <span>تسجيل الدخول</span>
                )}
              </button>
            </form>

            {/* Bottom Switch to Register with Divider */}
            <div className="border-t border-[var(--border-color)] mt-7 pt-5 text-center text-xs sm:text-[13px] text-[var(--text-muted)]">
              <span>معندكش حساب؟ </span>
              <Link to="/register" className="text-[var(--primary-color)] font-black hover:text-[var(--accent-color)] hover:underline transition-colors mr-1">
                اعمل حساب جديد
              </Link>
            </div>

          </div>

        </div>
      </div>
    </div>
  )
}
