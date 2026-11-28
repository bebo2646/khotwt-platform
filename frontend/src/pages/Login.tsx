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
  Rocket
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
    <div className="w-full text-[#eef0ff] relative py-6 sm:py-10" dir="rtl">
      <SEO 
        title="تسجيل الدخول | منصة خطوتك"
        description="سجل الدخول إلى حسابك في منصة خطوتك التعليمية لمتابعة كورساتك، ومحاضراتك، واختباراتك التفاعلية."
        keywords="تسجيل الدخول, خطوتك دخول, حساب الطالب, منصة خطوتك تسجيل الدخول"
      />

      {/* Main 1180px Container Aligned with Floating Navbar */}
      <div className="max-w-[1180px] w-full mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] gap-[26px] items-stretch">
          
          {/* RIGHT COLUMN (Illustration Panel): on mobile stacks after form */}
          <div 
            className="order-2 md:order-1 rounded-[30px] border border-white/[0.07] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.4)] min-h-[460px] md:min-h-[520px]"
            style={{
              background: 'linear-gradient(160deg, #241463 0%, #2a1a80 55%, #161a3d 100%)'
            }}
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
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0e1122]/70 border border-white/12 text-xs text-[#eef0ff] font-bold backdrop-blur-md">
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
            <div className="relative z-10 p-4 rounded-[18px] bg-[#0b0d1a]/55 border border-white/12 backdrop-blur-md space-y-2.5 text-xs text-[#eef0ff]">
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
          <div className="order-1 md:order-2 bg-[#141832] border border-white/[0.07] rounded-[30px] p-7 sm:p-11 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-center">
            
            {/* Subtle Inline Link above heading */}
            <div className="mb-4">
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-[13px] text-[#8b90b8] hover:text-[#eef0ff] font-medium transition-colors group"
              >
                <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                <span>العودة للرئيسية</span>
              </Link>
            </div>

            {/* Form Title & Subtitle */}
            <div className="space-y-1.5 text-right mb-6">
              <h1 className="text-2xl sm:text-[28px] font-black text-[#eef0ff]">تسجيل الدخول</h1>
              <p className="text-xs sm:text-[13px] text-[#8b90b8]">أدخل بريدك أو رقم الطالب للوصول لكورساتك</p>
            </div>

            {/* Error Alert */}
            {apiError && (
              <div className="mb-6 p-3.5 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-xl text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="font-semibold">{apiError}</span>
              </div>
            )}

            {/* Form Fields with Underline Style & 24px vertical rhythm */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 text-right">
              
              {/* Identifier Field (Underline Style) */}
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">البريد الإلكتروني أو رقم الطالب</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="name@example.com أو 01xxxxxxxxx"
                    defaultValue={localStorage.getItem('elm_remembered_identifier') || localStorage.getItem('elm_remembered_email') || ''}
                    {...register('identifier', { 
                      required: 'يرجى إدخال البريد الإلكتروني أو رقم الطالب.', 
                    })}
                    className={`w-full bg-transparent border-b-2 ${
                      errors.identifier ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                    } py-2.5 pl-9 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                  />
                  <Mail className="absolute left-1.5 bottom-3 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                </div>
                {errors.identifier && (
                  <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.identifier.message}</p>
                )}
              </div>

              {/* Password Field (Underline Style) */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea]">كلمة المرور</label>
                  <Link to="/forgot-password" className="text-xs text-[#40c9ff] hover:text-[#6D5DFC] font-bold transition-colors">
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
                    className={`w-full bg-transparent border-b-2 ${
                      errors.password ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                    } py-2.5 pl-14 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                  />
                  <div className="absolute left-1.5 bottom-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-1 text-[#8b90b8] hover:text-[#eef0ff] transition-colors cursor-pointer"
                      aria-label="إظهار أو إخفاء كلمة المرور"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <Lock className="w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>
                </div>
                {errors.password && (
                  <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.password.message}</p>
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
                      ? 'bg-gradient-to-r from-[#6D5DFC] to-[#4a2ee0] shadow-[0_0_14px_rgba(109,93,252,0.5)]' 
                      : 'bg-[#1e2447] border border-white/10'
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
                  className="text-[13.5px] text-[#c6c9ea] hover:text-[#eef0ff] font-medium cursor-pointer transition-colors"
                >
                  تذكر بياناتي على هذا الجهاز
                </span>
              </div>

              {/* Submit CTA Button */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-4 py-3.5 px-6 rounded-[16px] font-black text-[16.5px] text-white bg-gradient-to-r from-[#6D5DFC] to-[#4a2ee0] hover:brightness-110 shadow-[0_12px_26px_rgba(109,93,252,0.45)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
            <div className="border-t border-white/[0.08] mt-7 pt-5 text-center text-xs sm:text-[13px] text-[#8b90b8]">
              <span>معندكش حساب؟ </span>
              <Link to="/register" className="text-[#a99bff] font-black hover:text-[#40c9ff] hover:underline transition-colors mr-1">
                اعمل حساب جديد
              </Link>
            </div>

          </div>

        </div>
      </div>
    </div>
  )
}
