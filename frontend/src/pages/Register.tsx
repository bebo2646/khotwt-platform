import React from 'react'
import { useNavigate, Link } from 'react-router-dom'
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
import { useModalStore } from '../store/modalStore'
import { useTaxonomyStore } from '../store/taxonomyStore'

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
  const loginUser = useAuthStore((state) => state.login)
  const { stages, grades, fetchTaxonomy } = useTaxonomyStore()
  const [apiError, setApiError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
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
    setApiError(null)
    setSubmitting(true)
    try {
      const res = await API.post('/register', {
        name: data.name,
        email: data.email,
        phone: data.phone,
        parent_phone: data.parent_phone,
        grade: data.grade,
        password: data.password,
        student_type: data.student_type,
      })
      const { user: registeredUser, token, session_token, status } = res.data
      
      if (status === 'pending') {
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
      navigate('/connect-telegram?new_account=true', { replace: true })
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
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full text-[#eef0ff] relative py-6 sm:py-10" dir="rtl">
      <SEO 
        title="إنشاء حساب جديد | منصة خطوتك"
        description="سجل حساب طالب جديد في منصة خطوتك التعليمية لتتمكن من الاشتراك في الكورسات وحل الاختبارات ومتابعة دراستك مباشرة."
        keywords="إنشاء حساب, تسجيل حساب طالب, منصة خطوتك تسجيل, حساب جديد خطوتك"
      />

      {/* Main 1180px Container Aligned with Floating Navbar */}
      <div className="max-w-[1180px] w-full mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.25fr] gap-[26px] items-stretch">
          
          {/* RIGHT COLUMN (Illustration Panel): on mobile stacks after form */}
          <div 
            className="order-2 lg:order-1 rounded-[30px] border border-white/[0.07] p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.4)] min-h-[500px]"
            style={{
              background: 'linear-gradient(160deg, #241463 0%, #2a1a80 55%, #161a3d 100%)'
            }}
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
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0e1122]/70 border border-white/12 text-xs text-[#eef0ff] font-bold backdrop-blur-md">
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

            {/* Bottom 2 Feature Cards (Restyled as Glass Cards) */}
            <div className="relative z-10 space-y-3">
              <div className="flex items-center gap-3.5 p-3.5 rounded-[18px] bg-[#0b0d1a]/55 border border-white/12 backdrop-blur-md">
                <div className="w-[42px] h-[42px] rounded-xl bg-[#6D5DFC]/20 border border-[#6D5DFC]/30 flex items-center justify-center text-[#40c9ff] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="text-right">
                  <h4 className="font-bold text-xs text-[#eef0ff]">حماية الخصوصية والأمان</h4>
                  <p className="text-[11px] text-[#8b90b8] font-medium leading-normal mt-0.5">تشفير تام للبيانات، وسرية معلومات التواصل الشخصية ومعلومات أولياء الأمور.</p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 p-3.5 rounded-[18px] bg-[#0b0d1a]/55 border border-white/12 backdrop-blur-md">
                <div className="w-[42px] h-[42px] rounded-xl bg-[#6D5DFC]/20 border border-[#6D5DFC]/30 flex items-center justify-center text-[#40c9ff] shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="text-right">
                  <h4 className="font-bold text-xs text-[#eef0ff]">بيئة علمية خالية من الإعلانات</h4>
                  <p className="text-[11px] text-[#8b90b8] font-medium leading-normal mt-0.5">تركيز كامل بنسبة 100% على الدروس والامتحانات والمناهج بدون أي مشتتات.</p>
                </div>
              </div>
            </div>

          </div>

          {/* LEFT COLUMN (Form Card): on mobile stacks first */}
          <div className="order-1 lg:order-2 bg-[#141832] border border-white/[0.07] rounded-[30px] p-6 sm:p-9 shadow-[0_20px_50px_rgba(0,0,0,0.4)] flex flex-col justify-center">
            
            {/* Header: Title & Subtitle without duplicate logo */}
            <div className="space-y-1 text-right mb-6">
              <h2 className="text-2xl sm:text-[26px] font-black text-[#eef0ff]">حساب طالب جديد</h2>
              <p className="text-xs sm:text-[13px] text-[#8b90b8]">سجل حسابك كطالب الآن وابدأ رحلة التفوق مع أكبر المدرسين.</p>
            </div>

            {/* Error Alert */}
            {apiError && (
              <div className="mb-6 p-3.5 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-xl text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="font-semibold">{apiError}</span>
              </div>
            )}

            {/* Registration Form with 2-Column Grid Underline Inputs */}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 text-right">
              
              {/* Row 1: Name & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">الاسم بالكامل</label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="مثال: أحمد علي..."
                      {...register('name', { required: 'الاسم بالكامل مطلوب لإنشاء الحساب.' })}
                      className={`w-full bg-transparent border-b-2 ${
                        errors.name ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                      } py-2.5 pl-9 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                    />
                    <User className="absolute left-1.5 bottom-3 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>
                  {errors.name && (
                    <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.name.message}</p>
                  )}
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">البريد الإلكتروني</label>
                  <div className="relative">
                    <input
                      type="email"
                      placeholder="student@example.com"
                      {...register('email', { 
                        required: 'البريد الإلكتروني مطلوب للتوثيق.', 
                        pattern: {
                          value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                          message: 'البريد الإلكتروني المدخل غير صالح.'
                        }
                      })}
                      className={`w-full bg-transparent border-b-2 ${
                        errors.email ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                      } py-2.5 pl-9 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                    />
                    <Mail className="absolute left-1.5 bottom-3 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.email.message}</p>
                  )}
                </div>

              </div>

              {/* Row 2: Personal Phone & Parent Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Personal Phone */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">رقم الهاتف الشخصي</label>
                  <div className="relative">
                    <input
                      type="tel"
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
                      className={`w-full bg-transparent border-b-2 ${
                        errors.phone ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                      } py-2.5 pl-9 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                    />
                    <Phone className="absolute left-1.5 bottom-3 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>
                  {errors.phone && (
                    <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.phone.message}</p>
                  )}
                </div>

                {/* Parent Phone */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">رقم هاتف ولي الأمر</label>
                  <div className="relative">
                    <input
                      type="tel"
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
                      className={`w-full bg-transparent border-b-2 ${
                        errors.parent_phone ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                      } py-2.5 pl-9 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                    />
                    <Phone className="absolute left-1.5 bottom-3 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>
                  {errors.parent_phone && (
                    <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.parent_phone.message}</p>
                  )}
                </div>

              </div>

              {/* Row 3: Selects for Stage & Grade (Dark Boxed Style) */}
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">المرحلة الدراسية والصف</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-3.5">
                  
                  {/* Stage */}
                  <div className="relative">
                    <select
                      {...register('stage', { required: 'يرجى تحديد المرحلة الدراسية.' })}
                      className="w-full appearance-none bg-[#0e1122] border border-white/12 rounded-[14px] px-4 py-3 text-sm text-[#eef0ff] focus:outline-none focus:border-[#6D5DFC] transition-colors cursor-pointer"
                      style={{ colorScheme: 'dark' }}
                    >
                      {activeStages.map((stage) => (
                        <option key={stage.id || stage.slug} value={stage.slug} className="bg-[#0e1122] text-[#eef0ff]">
                          {stage.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>

                  {/* Grade */}
                  <div className="relative">
                    <select
                      {...register('grade', { required: 'الصف الدراسي مطلوب.' })}
                      className="w-full appearance-none bg-[#0e1122] border border-white/12 rounded-[14px] px-4 py-3 text-sm text-[#eef0ff] focus:outline-none focus:border-[#6D5DFC] transition-colors cursor-pointer"
                      style={{ colorScheme: 'dark' }}
                    >
                      {availableGrades.map((grade) => (
                        <option key={grade.id || grade.slug} value={grade.slug} className="bg-[#0e1122] text-[#eef0ff]">
                          {grade.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b90b8] pointer-events-none" />
                  </div>

                </div>
              </div>

              {/* Row 4: Student Type Selectable Cards */}
              <div className="space-y-1.5">
                <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">نوع الطالب (طريقة الدراسة المفضلة)</label>
                <div className="grid grid-cols-2 gap-3.5">
                  
                  {/* Online Student Card */}
                  <label 
                    className={`flex items-center justify-between p-3.5 sm:p-4 rounded-[16px] cursor-pointer transition-all duration-200 select-none border ${
                      studentType === 'online'
                        ? 'border-[#6D5DFC] bg-[#6D5DFC]/12 shadow-[0_0_15px_rgba(109,93,252,0.15)]'
                        : 'border-white/10 bg-[#0e1122]/50 hover:bg-[#0e1122]/80 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-[19px] h-[19px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        studentType === 'online' ? 'border-[#6D5DFC]' : 'border-[#5a5f8c]'
                      }`}>
                        {studentType === 'online' && (
                          <div className="w-[9px] h-[9px] rounded-full bg-[#6D5DFC]" />
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs sm:text-sm font-bold text-[#eef0ff] block">طالب أونلاين</span>
                        <span className="text-[10px] text-[#8b90b8] block mt-0.5">Online Student</span>
                      </div>
                    </div>
                    <input
                      type="radio"
                      value="online"
                      {...register('student_type', { required: 'يرجى تحديد نوع الطالب.' })}
                      className="sr-only"
                    />
                    <Globe className="w-4 h-4 text-[#40c9ff] shrink-0" />
                  </label>

                  {/* Center Student Card */}
                  <label 
                    className={`flex items-center justify-between p-3.5 sm:p-4 rounded-[16px] cursor-pointer transition-all duration-200 select-none border ${
                      studentType === 'center'
                        ? 'border-[#6D5DFC] bg-[#6D5DFC]/12 shadow-[0_0_15px_rgba(109,93,252,0.15)]'
                        : 'border-white/10 bg-[#0e1122]/50 hover:bg-[#0e1122]/80 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-[19px] h-[19px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        studentType === 'center' ? 'border-[#6D5DFC]' : 'border-[#5a5f8c]'
                      }`}>
                        {studentType === 'center' && (
                          <div className="w-[9px] h-[9px] rounded-full bg-[#6D5DFC]" />
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-xs sm:text-sm font-bold text-[#eef0ff] block">طالب سنتر</span>
                        <span className="text-[10px] text-[#8b90b8] block mt-0.5">Center Student</span>
                      </div>
                    </div>
                    <input
                      type="radio"
                      value="center"
                      {...register('student_type', { required: 'يرجى تحديد نوع الطالب.' })}
                      className="sr-only"
                    />
                    <Building2 className="w-4 h-4 text-[#8b90b8] shrink-0" />
                  </label>

                </div>
                {errors.student_type && (
                  <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.student_type.message}</p>
                )}
              </div>

              {/* Row 5: Password & Password Confirmation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-[22px] gap-y-4">
                
                {/* Password */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">كلمة المرور</label>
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

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <label className="text-[13.5px] font-semibold text-[#c6c9ea] block">تأكيد كلمة المرور</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      {...register('password_confirmation', { 
                        required: 'تأكيد كلمة المرور مطلوب.',
                        validate: (value) => value === password || 'كلمات المرور غير متطابقة.'
                      })}
                      className={`w-full bg-transparent border-b-2 ${
                        errors.password_confirmation ? 'border-rose-500' : 'border-white/[0.14] focus:border-[#6D5DFC]'
                      } py-2.5 pl-14 pr-1 text-sm text-[#eef0ff] placeholder-[#6d7194] focus:outline-none transition-colors`}
                    />
                    <div className="absolute left-1.5 bottom-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="p-1 text-[#8b90b8] hover:text-[#eef0ff] transition-colors cursor-pointer"
                        aria-label="إظهار أو إخفاء كلمة المرور"
                      >
                        {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <Lock className="w-4 h-4 text-[#8b90b8] pointer-events-none" />
                    </div>
                  </div>
                  {errors.password_confirmation && (
                    <p className="text-[11px] text-rose-400 font-medium pt-1">{errors.password_confirmation.message}</p>
                  )}
                </div>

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
                    <span>جاري تسجيل بياناتك...</span>
                  </>
                ) : (
                  <span>إنشاء حساب وابدأ فوراً</span>
                )}
              </button>

            </form>

            {/* Bottom Switch to Login with Divider */}
            <div className="border-t border-white/[0.08] mt-7 pt-5 text-center text-xs sm:text-[13px] text-[#8b90b8]">
              <span>لديك حساب بالفعل على المنصة؟ </span>
              <Link to="/login" className="text-[#a99bff] font-black hover:text-[#40c9ff] hover:underline transition-colors mr-1">
                سجل دخولك من هنا
              </Link>
            </div>

          </div>

        </div>
      </div>
    </div>
  )
}
