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
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react'
import SEO from '../components/SEO'

type LoginFormInputs = {
  identifier: string
  password: string
}

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const loginUser = useAuthStore((state) => state.login)
  const [apiError, setApiError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [showPassword, setShowPassword] = React.useState(false)
  const [rememberMe, setRememberMe] = React.useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormInputs>()

  const onSubmit = async (data: LoginFormInputs) => {
    setApiError(null)
    setSubmitting(true)
    try {
      const payload = {
        identifier: (data.identifier || '').trim(),
        password: data.password,
      }
      const res = await API.post('/login', payload)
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
          navigate('/teacher/dashboard', { replace: true })
        } else {
          navigate('/student/dashboard', { replace: true })
        }
      }
    } catch (err: any) {
      console.error(err)
      if (err.response && err.response.data && err.response.data.status === 'pending') {
        navigate('/pending-approval', { replace: true })
        return
      }
      if (err.response && err.response.data && err.response.data.status === 'rejected') {
        const reason = err.response.data.rejection_reason || 'لا يوجد سبب محدد'
        const identifier = data.identifier
        navigate(`/rejected-account?reason=${encodeURIComponent(reason)}&email=${encodeURIComponent(identifier)}`, { replace: true })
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
    } finally {
      setSubmitting(false)
    }
  }

  React.useEffect(() => {
    const savedIdentifier = localStorage.getItem('elm_remembered_identifier') || localStorage.getItem('elm_remembered_email')
    if (savedIdentifier) {
      setRememberMe(true)
    }

    const params = new URLSearchParams(location.search)
    if (params.get('session_invalid') === 'true') {
      setApiError('تم تسجيل الدخول من جهاز آخر.')
    }
  }, [location.search])

  return (
    <div className="min-h-screen bg-[var(--bg-color)] text-[var(--text-color)] flex flex-col justify-between relative overflow-hidden transition-colors duration-200" dir="rtl">
      <SEO 
        title="تسجيل الدخول | منصة خطوتك"
        description="سجل الدخول إلى حسابك في منصة خطوتك التعليمية لمتابعة كورساتك، ومحاضراتك، واختباراتك التفاعلية."
        keywords="تسجيل الدخول, خطوتك دخول, حساب الطالب, منصة خطوتك تسجيل الدخول"
      />

      {/* Ambient background glow orbs */}
      <div 
        className="pointer-events-none fixed top-[-100px] right-[-100px] w-[500px] h-[500px] rounded-full blur-[140px] opacity-20 z-0"
        style={{ background: 'radial-gradient(circle, var(--primary-color) 0%, transparent 70%)' }}
      />
      <div 
        className="pointer-events-none fixed bottom-[-100px] left-[-100px] w-[500px] h-[500px] rounded-full blur-[140px] opacity-15 z-0"
        style={{ background: 'radial-gradient(circle, var(--accent-color) 0%, transparent 70%)' }}
      />

      {/* Header bar */}
      <header className="relative z-10 w-full max-w-[1180px] mx-auto px-6 py-6 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3 group">
          <img 
            src="/logo.png" 
            alt="شعار خطوتك" 
            className="w-10 h-10 object-contain group-hover:scale-105 transition-transform shrink-0" 
          />
          <div className="flex flex-col">
            <span className="text-lg font-black tracking-wide text-[var(--text-color)]">منصة <span className="text-[var(--primary-color)]">خطو</span>تك</span>
            <span className="text-[11px] text-[var(--text-muted)]">بوابتك لمستقبل تعليمي ذكي</span>
          </div>
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--border-color)] bg-[var(--card-bg)] hover:bg-[var(--card-inner-bg)] text-[var(--text-secondary)] hover:text-[var(--text-color)] text-xs font-bold transition-all shadow-sm"
        >
          <span>العودة للرئيسية</span>
          <ArrowLeft className="w-4 h-4" />
        </Link>
      </header>

      {/* Main Container - Split Panel Card */}
      <main className="relative z-10 w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center justify-center flex-1">
        <div className="w-full bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[28px] sm:rounded-[32px] shadow-2xl shadow-black/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 transition-all">
          
          {/* Right Column: Hero Illustration & Welcome Banner */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#241463] via-[#351e82] to-[#4a2ee0] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden text-right border-b lg:border-b-0 lg:border-l border-white/10">
            {/* Background SVG grid pattern overlay */}
            <div 
              className="absolute inset-0 opacity-15 pointer-events-none"
              style={{
                backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.4) 1px, transparent 1px)`,
                backgroundSize: '20px 20px'
              }}
            />

            {/* Glowing orb within banner */}
            <div className="absolute -top-20 -left-20 w-60 h-60 rounded-full bg-[#40c9ff]/20 blur-3xl pointer-events-none" />

            {/* Top Badge */}
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs text-white font-bold">
                <Sparkles className="w-3.5 h-3.5 text-[#40c9ff]" />
                <span>مستقبل تعليمي ذكي ومرن</span>
              </div>
            </div>

            {/* Center Visual & Headline */}
            <div className="relative z-10 my-8 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-xl">
                <GraduationCap className="w-9 h-9 text-[#40c9ff]" />
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                أهلًا بعودتك <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-l from-white via-[#c6c9ea] to-[#40c9ff]">
                  يا بطل المستقبل! 
                </span>
              </h2>

              <p className="text-xs sm:text-sm text-[#e0e3ff] leading-relaxed">
                ادخل حسابك وكمّل رحلتك التعليمية.. محاضراتك التفاعلية، امتحاناتك الأسبوعية، وتقاريرك بانتظارك.
              </p>
            </div>

            {/* Bottom Highlights */}
            <div className="relative z-10 space-y-2.5 pt-4 border-t border-white/15 text-xs text-white/90">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#40c9ff] shrink-0" />
                <span>مشاهدة مشفرة بدون تقطيع</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#40c9ff] shrink-0" />
                <span>تصحيح فوري للاختبارات والمتابعة</span>
              </div>
            </div>
          </div>

          {/* Left Column: Form Section */}
          <div className="lg:col-span-7 p-6 sm:p-10 md:p-12 flex flex-col justify-center bg-[var(--card-bg)]">
            <div className="max-w-md w-full mx-auto space-y-6">
              
              {/* Form Title & Subtitle */}
              <div className="space-y-1.5 text-right">
                <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">تسجيل الدخول</h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">أدخل بريدك أو رقم الطالب للوصول لكورساتك</p>
              </div>

              {/* Error Alert */}
              {apiError && (
                <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-xl text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-semibold">{apiError}</span>
                </div>
              )}

              {/* Form Fields */}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-right">
                
                {/* Identifier Field */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--text-secondary)] block">البريد الإلكتروني أو رقم الطالب</label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="name@example.com أو 01xxxxxxxxx"
                      defaultValue={localStorage.getItem('elm_remembered_identifier') || localStorage.getItem('elm_remembered_email') || ''}
                      {...register('identifier', { 
                        required: 'يرجى إدخال البريد الإلكتروني أو رقم الطالب.', 
                      })}
                      className={`w-full bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/20 focus:bg-[var(--card-inner-bg)] border ${
                        errors.identifier ? 'border-rose-500' : 'border-[var(--border-color)] focus:border-[var(--primary-color)]'
                      } rounded-xl pr-10 pl-4 py-3 text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition-all`}
                    />
                    <Mail className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                  </div>
                  {errors.identifier && (
                    <p className="text-[11px] text-rose-400 font-medium">{errors.identifier.message}</p>
                  )}
                </div>

                {/* Password Field */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-[var(--text-secondary)]">كلمة المرور</label>
                    <Link to="/forgot-password" className="text-xs text-[var(--accent-color)] hover:text-[var(--primary-color)] font-bold hover:underline transition-colors">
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
                      className={`w-full bg-[var(--card-inner-bg)] hover:bg-[var(--border-color)]/20 focus:bg-[var(--card-inner-bg)] border ${
                        errors.password ? 'border-rose-500' : 'border-[var(--border-color)] focus:border-[var(--primary-color)]'
                      } rounded-xl pr-10 pl-11 py-3 text-sm text-[var(--text-color)] placeholder-[var(--placeholder-color)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/20 transition-all`}
                    />
                    <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-color)] transition-colors"
                      aria-label="إظهار أو إخفاء كلمة المرور"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-[11px] text-rose-400 font-medium">{errors.password.message}</p>
                  )}
                </div>

                {/* Remember Me */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="remember_me"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[var(--border-color)] bg-[var(--card-inner-bg)] text-[var(--primary-color)] focus:ring-[var(--primary-color)] accent-[var(--primary-color)] cursor-pointer"
                  />
                  <label htmlFor="remember_me" className="text-xs text-[var(--text-secondary)] font-medium cursor-pointer select-none">
                    تذكر بياناتي على هذا الجهاز
                  </label>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-2 py-3.5 px-6 rounded-xl font-black text-sm text-white bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] hover:brightness-110 shadow-lg shadow-[var(--glow-color)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري تسجيل الدخول...</span>
                    </>
                  ) : (
                    <span>تسجيل الدخول</span>
                  )}
                </button>
              </form>

              {/* Bottom Switch to Register */}
              <div className="border-t border-[var(--border-color)] pt-5 text-center text-xs text-[var(--text-muted)]">
                <span>معندكش حساب على خطوتك؟ </span>
                <Link to="/register" className="text-[var(--accent-color)] font-black hover:text-[var(--primary-color)] hover:underline transition-colors mr-1">
                  اعمل حساب جديد
                </Link>
              </div>

            </div>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full py-4 text-center text-xs text-[var(--text-dim)] border-t border-[var(--border-color)]">
        <p>منصة خطوتك © ٢٠٢٦ - كل الحقوق محفوظة</p>
      </footer>
    </div>
  )
}
