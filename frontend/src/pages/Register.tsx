import React from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import API from '../services/api'
import { useAuthStore } from '../store/authStore'
import { useConfigStore } from '../store/configStore'
import { 
  Mail, 
  Lock, 
  User, 
  Phone, 
  ShieldCheck, 
  AlertCircle, 
  Loader2, 
  Sparkles, 
  BookOpen, 
  GraduationCap, 
  Globe, 
  CodeXml, 
  Building2, 
  ChevronDown, 
  Eye, 
  EyeOff 
} from 'lucide-react'
import SEO from '../components/SEO'
import { SITE_URL } from '../config/site'
import { useModalStore } from '../store/modalStore'
import { useTaxonomyStore } from '../store/taxonomyStore'
import { useSubmitGuard } from '../hooks/useSubmitGuard'

type RegisterFormInputs = {
  name: string
  email: string
  phone: string
  parent_phone: string
  stage: string
  grade: string
  password: string
  password_confirmation: string
  student_type: 'online' | 'center'
}

const normalizePhone = (num: string): string => {
  if (!num) return ''
  let clean = num.replace(/\D/g, '')
  if (clean.startsWith('00201') && clean.length === 14) {
    clean = clean.substring(4)
  } else if (clean.startsWith('201') && clean.length === 12) {
    clean = clean.substring(2)
  } else if (clean.startsWith('01') && clean.length === 11) {
    clean = clean.substring(1)
  } else if (clean.startsWith('0')) {
    clean = clean.substring(1)
  }
  return clean
}

export default function Register() {
  const navigate = useNavigate()
  const location = useLocation()
  const loginUser = useAuthStore((state) => state.login)
  const { stages, grades, fetchTaxonomy } = useTaxonomyStore()
  const [apiError, setApiError] = React.useState<string | null>(null)
  const { submitting, run: runSubmit } = useSubmitGuard({ keyPrefix: 'register' })
  const [showPassword, setShowPassword] = React.useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false)

  React.useEffect(() => {
    fetchTaxonomy()
  }, [fetchTaxonomy])

  const activeStages = stages.filter(s => s.is_active)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<RegisterFormInputs>({
    defaultValues: {
      stage: 'secondary',
      grade: 'first_secondary',
      student_type: 'online'
    }
  })

  const selectedStage = watch('stage')
  const studentType = watch('student_type')
  const password = watch('password')

  const currentStage = stages.find(s => s.slug === selectedStage || String(s.id) === selectedStage)
  const availableGrades = grades.filter(g => 
    g.is_active && (
      currentStage ? g.stage_id === currentStage.id : true
    )
  )

  // Auto select first grade option when stage changes
  React.useEffect(() => {
    if (availableGrades.length > 0) {
      const currentGradeVal = getValues('grade')
      const existsInAvailable = availableGrades.some(g => g.slug === currentGradeVal)
      if (!existsInAvailable) {
        setValue('grade', availableGrades[0].slug)
      }
    }
  }, [selectedStage, availableGrades, setValue, getValues])

  const onSubmit = async (data: RegisterFormInputs) => {
    await runSubmit(async (idempotencyKey) => {
      setApiError(null)
      try {
        const res = await API.post('/register', {
          name: data.name,
          email: data.email,
          phone: data.phone,
          parent_phone: data.parent_phone,
          grade: data.grade,
          password: data.password,
          student_type: data.student_type,
        }, {
          headers: { 'Idempotency-Key': idempotencyKey },
        })
        const { user: registeredUser, token, session_token, approval_status } = res.data
        
        if (approval_status === 'pending') {
          useModalStore.getState().showToast('تم تسجيل حسابك بنجاح. حسابك قيد المراجعة حالياً.', 'success')
          navigate('/login', { replace: true })
          return
        }

        const configData = await useConfigStore.getState().fetchConfig(true)
        if (configData && configData.maintenance) {
          localStorage.setItem('auth_token', token)
          localStorage.setItem('elm_token', token)
          if (session_token) {
            localStorage.setItem('session_token', session_token)
            localStorage.setItem('elm_session_token', session_token)
          }

          try {
            await API.post('/logout')
          } catch (logoutErr) {
            console.error('Logout failed during register maintenance redirect', logoutErr)
          }

          const authStore = useAuthStore.getState()
          authStore.logout()

          sessionStorage.setItem('maintenance_message', configData.maintenance_message || '')
          sessionStorage.setItem('maintenance_eta', configData.maintenance_eta || '')

          window.location.href = '/maintenance'
          return
        }

        loginUser(registeredUser, token, session_token)
        useModalStore.getState().showToast('تم إنشاء حسابك بنجاح! مرحباً بك في منصة خطوتك.', 'success')
        const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
        const isSafeFrom = Boolean(
          fromPath &&
          fromPath.startsWith('/') &&
          !['/login', '/register', '/connect-telegram', '/maintenance'].includes(fromPath)
        )
        navigate(isSafeFrom && fromPath ? fromPath : '/student/dashboard', { replace: true })
      } catch (err: any) {
        console.error(err)
        if (err.response && err.response.data && err.response.data.message) {
          setApiError(err.response.data.message)
        } else if (err.response && err.response.data && err.response.data.errors) {
          const errorMsg = Object.values(err.response.data.errors)[0] as string[]
          setApiError(errorMsg[0])
        } else {
          setApiError('حدث خطأ أثناء إنشاء الحساب. يرجى التأكد من أن البريد الإلكتروني غير مسجل مسبقاً.')
        }
      }
    })
  }

  return (
    <div className="w-full text-[var(--text-color)] relative py-4 sm:py-8 transition-colors duration-200" dir="rtl">
      <SEO 
        title="إنشاء حساب جديد | منصة خطوتك"
        description="أنشئ حساب طالب جديد في منصة خطوتك التعليمية للوصول إلى الكورسات المسجلة والامتحانات الشهرية ومتابعة دروسك بسهولة."
        canonicalUrl={`${SITE_URL}/register`}
        robots="noindex, follow"
      />

      {/* Main 1180px Container Aligned with Floating Navbar */}
      <div className="max-w-[1180px] w-full mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.25fr] gap-[26px] items-stretch">
          
          {/* RIGHT COLUMN (Illustration Panel): on mobile stacks after form */}
          <div 
            className="order-2 lg:order-1 auth-illustration-panel rounded-[30px] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden min-h-[500px]"
          >
            {/* Dot Pattern Overlay */}
            <div 
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(circle, #ffffff 1.5px, transparent 1.5px)',
                backgroundSize: '26px 26px',
                opacity: 0.13
              }}
            />

            {/* Ambient Glows */}
            <div className="absolute -top-16 -left-16 w-60 h-60 rounded-full bg-[#6D5DFC]/25 blur-[95px] pointer-events-none" />
            <div className="absolute -bottom-16 -right-16 w-60 h-60 rounded-full bg-[#40c9ff]/20 blur-[95px] pointer-events-none" />

            {/* Top Area: Floating Icon Tiles & Pill Chip */}
            <div className="relative z-10 space-y-6">
              
              {/* 4 Floating Rounded Icon Tiles */}
              <div className="flex items-center gap-3.5 pt-1">
                <div className="w-[46px] h-[46px] rounded-[18px] bg-[#40c9ff]/10 border border-[#40c9ff]/35 flex items-center justify-center -rotate-[8deg] shadow-lg shadow-black/20">
                  <Globe className="w-5 h-5 text-[#40c9ff]" />
                </div>
                <div className="w-[46px] h-[46px] rounded-[18px] bg-[#6D5DFC]/15 border border-[#a99bff]/40 flex items-center justify-center rotate-[8deg] shadow-lg shadow-black/20">
                  <CodeXml className="w-5 h-5 text-[#a99bff]" />
                </div>
                <div className="w-[46px] h-[46px] rounded-[18px] bg-[#ff6b81]/15 border border-[#ff6b81]/35 flex items-center justify-center -rotate-[5deg] shadow-lg shadow-black/20">
                  <BookOpen className="w-5 h-5 text-[#ff6b81]" />
                </div>
                <div className="w-[46px] h-[46px] rounded-[18px] bg-[#ffd166]/15 border border-[#ffd166]/35 flex items-center justify-center rotate-[6deg] shadow-lg shadow-black/20">
                  <GraduationCap className="w-5 h-5 text-[#ffd166]" />
                </div>
              </div>

              {/* Floating Glass Chip */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs text-white font-bold backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-[#40c9ff]" />
                <span>بوابة الطلاب المتفوقين</span>
              </div>
            </div>

            {/* Center Content: Headline & Intro */}
            <div className="relative z-10 my-6 space-y-4">
              <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-white leading-tight">
                ابدأ رحلتك التعليمية الذكية <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-l from-[#a99bff] to-[#40c9ff]">
                  اليوم مع خطوتك
                </span>
              </h1>
              <p className="text-xs sm:text-[13px] text-[#c6c9ea] leading-relaxed max-w-lg">
                قم بإنشاء حسابك لتبدأ في اختيار المواد، حضور المحاضرات، حل الامتحانات التفاعلية، وتنزيل ملخصاتك الدراسية، وحل واجباتك ومناقشتها مع مدرسي المواد المفضلين لديك.
              </p>
            </div>

            {/* Bottom 2 Feature Cards */}
            <div className="relative z-10 space-y-3">
              <div className="flex items-center gap-3.5 p-3.5 rounded-[18px] bg-black/25 border border-white/15 backdrop-blur-md">
                <div className="w-[42px] h-[42px] rounded-xl bg-[#6D5DFC]/20 border border-[#6D5DFC]/30 flex items-center justify-center text-[#40c9ff] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="text-right">
                  <h4 className="font-bold text-xs text-white">حماية الخصوصية والأمان</h4>
                  <p className="text-[11px] text-[#c6c9ea] font-medium leading-normal mt-0.5">تشفير تام للبيانات، وسرية معلومات التواصل الشخصية ومعلومات أولياء الأمور.</p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 p-3.5 rounded-[18px] bg-black/25 border border-white/15 backdrop-blur-md">
                <div className="w-[42px] h-[42px] rounded-xl bg-[#6D5DFC]/20 border border-[#6D5DFC]/30 flex items-center justify-center text-[#40c9ff] shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="text-right">
                  <h4 className="font-bold text-xs text-white">بيئة علمية خالية من الإعلانات</h4>
                  <p className="text-[11px] text-[#c6c9ea] font-medium leading-normal mt-0.5">تركيز كامل بنسبة 100% على الدروس والامتحانات والمناهج بدون أي مشتتات.</p>
                </div>
              </div>
            </div>

          </div>

          {/* LEFT COLUMN (Form Card): on mobile stacks first */}
          <div className="order-1 lg:order-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-[30px] p-6 sm:p-9 shadow-[var(--card-shadow)] flex flex-col justify-center transition-colors duration-200">
            
            {/* Header: Title & Subtitle without duplicate logo */}
            <div className="space-y-1 text-right mb-6">
              <h2 className="text-2xl sm:text-[26px] font-black text-[var(--text-color)]">حساب طالب جديد</h2>
              <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">سجل حسابك كطالب الآن وابدأ رحلة التفوق مع أكبر المدرسين.</p>
            </div>

            {/* Error Alert */}
            {apiError && (
              <div className="mb-6 p-3.5 bg-rose-500/10 border border-rose-500/30 text-rose-500 dark:text-rose-400 rounded-xl text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                <span className="font-semibold">{apiError}</span>
              </div>
            )}

            {/* Registration Form with 2-Column Grid */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 text-right">
              
              {/* Row 1: Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">الاسم بالكامل</label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="مثال: أحمد علي"
                      {...register('name', { required: 'الاسم بالكامل مطلوب لإنشاء الحساب.' })}
                      className={`auth-input w-full py-3 ps-3.5 pe-10 text-sm ${
                        errors.name ? 'is-error' : ''
                      }`}
                    />
                    <User className="absolute end-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>
                  {errors.name && (
                    <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.name.message}</p>
                  )}
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">البريد الإلكتروني</label>
                  <div className="relative">
                    <input
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      placeholder="student@example.com"
                      {...register('email', { 
                        required: 'البريد الإلكتروني مطلوب للتوثيق.', 
                        pattern: {
                          value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                          message: 'البريد الإلكتروني المدخل غير صالح.'
                        }
                      })}
                      className={`auth-input w-full py-3 pl-10 pr-3.5 text-sm text-right placeholder:text-right ${
                        errors.email ? 'is-error' : ''
                      }`}
                    />
                    <Mail className="absolute end-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.email.message}</p>
                  )}
                </div>

              </div>

              {/* Row 2: Personal Phone & Parent Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Personal Phone */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">رقم الهاتف الشخصي</label>
                  <div className="relative">
                    <input
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="010XXXXXXXX"
                      {...register('phone', { 
                        required: 'رقم هاتف الطالب مطلوب.',
                        pattern: {
                          value: /^01[0125][0-9]{8}$/,
                          message: 'رقم الهاتف المصري غير صحيح.'
                        },
                        validate: (val) => {
                          const parentPhone = getValues('parent_phone')
                          if (!parentPhone) return true
                          if (normalizePhone(val) === normalizePhone(parentPhone)) {
                            return 'لا يمكن أن يتطابق رقم هاتف الطالب مع رقم ولي الأمر.'
                          }
                          return true
                        }
                      })}
                      className={`auth-input w-full py-3 pl-10 pr-3.5 text-sm text-right placeholder:text-right ${
                        errors.phone ? 'is-error' : ''
                      }`}
                    />
                    <Phone className="absolute end-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>
                  {errors.phone && (
                    <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.phone.message}</p>
                  )}
                </div>

                {/* Parent Phone */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">رقم هاتف ولي الأمر</label>
                  <div className="relative">
                    <input
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      placeholder="011XXXXXXXX"
                      {...register('parent_phone', { 
                        required: 'رقم هاتف ولي الأمر مطلوب للمتابعة الأكاديمية.',
                        pattern: {
                          value: /^01[0125][0-9]{8}$/,
                          message: 'رقم الهاتف المصري غير صحيح.'
                        },
                        validate: (val) => {
                          const studentPhone = getValues('phone')
                          if (!studentPhone) return true
                          if (normalizePhone(val) === normalizePhone(studentPhone)) {
                            return 'لا يمكن أن يتطابق رقم هاتف الطالب مع رقم ولي الأمر.'
                          }
                          return true
                        }
                      })}
                      className={`auth-input w-full py-3 pl-10 pr-3.5 text-sm text-right placeholder:text-right ${
                        errors.parent_phone ? 'is-error' : ''
                      }`}
                    />
                    <Phone className="absolute end-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>
                  {errors.parent_phone && (
                    <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.parent_phone.message}</p>
                  )}
                </div>

              </div>

              {/* Row 3: Selects for Stage & Grade */}
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">المرحلة الدراسية والصف</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-3.5">
                  
                  {/* Stage */}
                  <div className="relative">
                    <select
                      {...register('stage', { required: 'يرجى تحديد المرحلة الدراسية.' })}
                      className="auth-input w-full appearance-none px-4 py-3 text-sm cursor-pointer"
                    >
                      {activeStages.map((stage) => (
                        <option key={stage.id || stage.slug} value={stage.slug} className="bg-[var(--card-bg)] text-[var(--text-color)]">
                          {stage.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>

                  {/* Grade */}
                  <div className="relative">
                    <select
                      {...register('grade', { required: 'الصف الدراسي مطلوب.' })}
                      className="auth-input w-full appearance-none px-4 py-3 text-sm cursor-pointer"
                    >
                      {availableGrades.map((grade) => (
                        <option key={grade.id || grade.slug} value={grade.slug} className="bg-[var(--card-bg)] text-[var(--text-color)]">
                          {grade.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                  </div>

                </div>
              </div>

              {/* Row 4: Student Type Selectable Cards */}
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">نوع الطالب (طريقة الدراسة المفضلة)</label>
                <div className="grid grid-cols-2 gap-3.5">
                  
                  {/* Online Student Card */}
                  <label 
                    className={`flex items-center justify-between p-3.5 sm:p-4 rounded-[16px] cursor-pointer transition-all duration-200 select-none border ${
                      studentType === 'online'
                        ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 shadow-[0_0_15px_var(--glow-color)]'
                        : 'border-[var(--border-color)] bg-[var(--card-inner-bg)]/50 hover:bg-[var(--card-inner-bg)] hover:border-[var(--border-color)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-[19px] h-[19px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        studentType === 'online' ? 'border-[var(--primary-color)]' : 'border-[var(--text-muted)]'
                      }`}>
                        {studentType === 'online' && (
                          <div className="w-[9px] h-[9px] rounded-full bg-[var(--primary-color)]" />
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs sm:text-sm font-bold text-[var(--text-color)] block">طالب أونلاين</span>
                        <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">Online Student</span>
                      </div>
                    </div>
                    <input
                      type="radio"
                      value="online"
                      {...register('student_type', { required: 'يرجى تحديد نوع الطالب.' })}
                      className="sr-only"
                    />
                    <Globe className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
                  </label>

                  {/* Center Student Card */}
                  <label 
                    className={`flex items-center justify-between p-3.5 sm:p-4 rounded-[16px] cursor-pointer transition-all duration-200 select-none border ${
                      studentType === 'center'
                        ? 'border-[var(--primary-color)] bg-[var(--primary-color)]/10 shadow-[0_0_15px_var(--glow-color)]'
                        : 'border-[var(--border-color)] bg-[var(--card-inner-bg)]/50 hover:bg-[var(--card-inner-bg)] hover:border-[var(--border-color)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-[19px] h-[19px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        studentType === 'center' ? 'border-[var(--primary-color)]' : 'border-[var(--text-muted)]'
                      }`}>
                        {studentType === 'center' && (
                          <div className="w-[9px] h-[9px] rounded-full bg-[var(--primary-color)]" />
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs sm:text-sm font-bold text-[var(--text-color)] block">طالب سنتر</span>
                        <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">Center Student</span>
                      </div>
                    </div>
                    <input
                      type="radio"
                      value="center"
                      {...register('student_type', { required: 'يرجى تحديد نوع الطالب.' })}
                      className="sr-only"
                    />
                    <Building2 className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  </label>

                </div>
                {errors.student_type && (
                  <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.student_type.message}</p>
                )}
              </div>

              {/* Row 5: Password & Password Confirmation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Password */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      {...register('password', { 
                        required: 'كلمة المرور مطلوبة للأمان.', 
                        minLength: {
                          value: 6,
                          message: 'يجب ألا تقل عن 6 أحرف.'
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

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[var(--text-secondary)] block">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      {...register('password_confirmation', { 
                        required: 'تأكيد كلمة المرور مطلوب.',
                        validate: (value) => value === password || 'كلمات المرور غير متطابقة.'
                      })}
                      className={`auth-input w-full py-3 pl-16 pr-3.5 text-sm ${
                        errors.password_confirmation ? 'is-error' : ''
                      }`}
                    />
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-color)] transition-colors cursor-pointer"
                        aria-label="إظهار أو إخفاء كلمة المرور"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <Lock className="w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                    </div>
                  </div>
                  {errors.password_confirmation && (
                    <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium pt-1">{errors.password_confirmation.message}</p>
                  )}
                </div>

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
                    <span>جاري تسجيل بياناتك...</span>
                  </>
                ) : (
                  <span>إنشاء حساب وابدأ فوراً</span>
                )}
              </button>

            </form>

            {/* Bottom Switch to Login with Divider */}
            <div className="border-t border-[var(--border-color)] mt-7 pt-5 text-center text-xs sm:text-[13px] text-[var(--text-muted)]">
              <span>لديك حساب بالفعل على المنصة؟ </span>
              <Link to="/login" className="text-[var(--primary-color)] font-black hover:text-[var(--accent-color)] hover:underline transition-colors mr-1">
                سجل دخولك من هنا
              </Link>
            </div>

          </div>

        </div>
      </div>
    </div>
  )
}
