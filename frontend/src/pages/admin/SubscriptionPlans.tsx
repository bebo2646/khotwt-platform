import React, { useEffect, useState } from 'react'
import {
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Layers,
  Database,
  Code,
  AlertCircle,
  RefreshCw,
  Users,
  Video,
  HardDrive,
  UserPlus,
  Sparkles,
  Power,
  Loader2,
} from 'lucide-react'
import API from '../../services/api'
import { useAuthStore } from '../../store/authStore'
import { useModalStore } from '../../store/modalStore'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { formatCurrencyEGP } from '../../utils/formatters'
import ActivationCodePackagesManager from '../../components/admin/ActivationCodePackagesManager'
import StoragePackagesManager from '../../components/admin/StoragePackagesManager'

interface AdminPlan {
  id: number
  name: string
  slug: string
  description?: string | null
  billing_type?: 'monthly' | 'revenue_sharing'
  billing_model_label?: string
  commission_percentage?: number | null
  max_courses?: number
  price: number | string
  price_monthly: number
  price_monthly_formatted: string
  price_annual: number
  price_annual_formatted: string
  annual_discount_percent: number
  student_cap: number
  extra_student_price: number
  extra_student_price_piasters: number
  extra_student_price_formatted: string
  video_gb: number
  storage_gb: number
  features: string[]
  is_recommended: boolean
  sort_order: number
  active: boolean
  subscribers_count?: number
}

export default function SubscriptionPlans() {
  const { user } = useAuthStore()
  const { showToast, showConfirm } = useModalStore()
  const { submitting: saving, run: runSave } = useSubmitGuard({ keyPrefix: 'admin_plan_save' })

  const isSuperAdmin = !!user?.is_super_admin || !!user?.is_super
  const hasEditPermission =
    isSuperAdmin || (!!user?.permissions && user.permissions.includes('subscription_plans.edit'))

  const [activeTab, setActiveTab] = useState<'plans' | 'codes' | 'storage'>('plans')
  const [plans, setPlans] = useState<AdminPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal Form State
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<AdminPlan | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [previewCycle, setPreviewCycle] = useState<'monthly' | 'annual'>('monthly')

  // Form Fields
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [billingType, setBillingType] = useState<'monthly' | 'revenue_sharing'>('monthly')
  const [commissionPercentage, setCommissionPercentage] = useState<string>('0')
  const [maxCourses, setMaxCourses] = useState<string>('0')
  const [price, setPrice] = useState<string>('0')
  const [studentCap, setStudentCap] = useState<string>('20')
  const [extraStudentPrice, setExtraStudentPrice] = useState<string>('10')
  const [annualDiscountPercent, setAnnualDiscountPercent] = useState<string>('20')
  const [videoGbLimit, setVideoGbLimit] = useState<string>('20')
  const [storageGbLimit, setStorageGbLimit] = useState<string>('20')
  const [sortOrder, setSortOrder] = useState<string>('0')
  const [isRecommended, setIsRecommended] = useState(false)
  const [active, setActive] = useState(true)
  const [features, setFeatures] = useState<string[]>([])
  const [newFeature, setNewFeature] = useState('')

  const loadPlans = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await API.get('/admin/subscription-plans')
      const list = Array.isArray(res.data?.plans) ? res.data.plans : []
      setPlans(list)
    } catch (err: any) {
      console.error('Failed to load admin plans:', err)
      setError(err.response?.data?.message || 'فشل تحميل خطط الاشتراك.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlans()
  }, [])

  const openCreateModal = () => {
    setEditingPlan(null)
    setFormError(null)
    setName('')
    setSlug('')
    setDescription('')
    setBillingType('monthly')
    setCommissionPercentage('0')
    setMaxCourses('0')
    setPrice('0')
    setStudentCap('20')
    setExtraStudentPrice('10')
    setAnnualDiscountPercent('20')
    setVideoGbLimit('20')
    setStorageGbLimit('20')
    setSortOrder(String(plans.length))
    setIsRecommended(false)
    setActive(true)
    setFeatures(['لوحة تحكم كاملة لإدارة الكورسات', 'حماية متقدمة للفيديوهات'])
    setNewFeature('')
    setPreviewCycle('monthly')
    setIsFormOpen(true)
  }

  const openEditModal = (plan: AdminPlan) => {
    setEditingPlan(plan)
    setFormError(null)
    setName(plan.name || '')
    setSlug(plan.slug || '')
    setDescription(plan.description || '')
    const bType = plan.billing_type === 'revenue_sharing' ? 'revenue_sharing' : 'monthly'
    setBillingType(bType)
    setCommissionPercentage(String(plan.commission_percentage ?? (bType === 'revenue_sharing' ? 20 : 0)))
    setMaxCourses(String(plan.max_courses ?? 0))
    setPrice(String(plan.price_monthly ?? plan.price ?? 0))
    setStudentCap(String(plan.student_cap ?? 20))
    setExtraStudentPrice(String(plan.extra_student_price ?? 0))
    setAnnualDiscountPercent(String(plan.annual_discount_percent ?? 0))
    setVideoGbLimit(String(plan.video_gb ?? 0))
    setStorageGbLimit(String(plan.storage_gb ?? 0))
    setSortOrder(String(plan.sort_order ?? 0))
    setIsRecommended(Boolean(plan.is_recommended))
    setActive(Boolean(plan.active))
    setFeatures(Array.isArray(plan.features) ? [...plan.features] : [])
    setNewFeature('')
    setPreviewCycle('monthly')
    setIsFormOpen(true)
  }

  const handleAddFeature = () => {
    const trimmed = newFeature.trim()
    if (!trimmed) return
    setFeatures((prev) => [...prev, trimmed])
    setNewFeature('')
  }

  const handleRemoveFeature = (index: number) => {
    setFeatures((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleUpdateFeature = (index: number, value: string) => {
    setFeatures((prev) => prev.map((item, idx) => (idx === index ? value : item)))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    const numPrice = Number(price)
    const numCap = parseInt(studentCap, 10) || 0
    const numExtra = Number(extraStudentPrice)
    const numDiscount = parseInt(annualDiscountPercent, 10)
    const numVideoGb = Number(videoGbLimit)
    const numStorageGb = Number(storageGbLimit)
    const numSortOrder = parseInt(sortOrder, 10) || 0
    const numCommission = Number(commissionPercentage || 0)
    const numMaxCourses = parseInt(maxCourses, 10) || 0

    if (!name.trim()) {
      setFormError('اسم الباقة مطلوب.')
      return
    }
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      setFormError('السعر الشهري لا يمكن أن يكون سالباً.')
      return
    }
    if (billingType === 'monthly' && (!Number.isFinite(numCap) || numCap <= 0)) {
      setFormError('الحد الأقصى للطلاب يجب أن يكون أكبر من صفر في نظام الباقة الشهرية الثابتة.')
      return
    }
    if (billingType === 'revenue_sharing' && (!Number.isFinite(numCommission) || numCommission <= 0 || numCommission > 100)) {
      setFormError('نسبة عمولة المنصة مطلوبة (بين 1% و 100%) في نظام النسبة.')
      return
    }
    if (!Number.isFinite(numCommission) || numCommission < 0 || numCommission > 100) {
      setFormError('نسبة العمولة يجب أن تكون بين 0 و 100.')
      return
    }
    if (!Number.isFinite(numExtra) || numExtra < 0) {
      setFormError('سعر الطالب الإضافي لا يمكن أن يكون سالباً.')
      return
    }
    if (!Number.isFinite(numDiscount) || numDiscount < 0 || numDiscount > 100) {
      setFormError('نسبة الخصم السنوي يجب أن تكون بين 0 و 100.')
      return
    }
    if (!Number.isFinite(numVideoGb) || numVideoGb < 0 || !Number.isFinite(numStorageGb) || numStorageGb < 0) {
      setFormError('حدود الفيديو والتخزين لا يمكن أن تكون سالبة.')
      return
    }

    const payload = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      description: description.trim() || null,
      billing_type: billingType,
      commission_percentage: billingType === 'revenue_sharing' ? numCommission : numCommission,
      max_courses: Math.max(0, numMaxCourses),
      price: numPrice,
      student_cap: billingType === 'revenue_sharing' ? Math.max(0, numCap) : numCap,
      extra_student_price: numExtra,
      annual_discount_percent: numDiscount,
      video_gb_limit: numVideoGb,
      storage_gb_limit: numStorageGb,
      features: features.map((f) => f.trim()).filter(Boolean),
      is_recommended: isRecommended,
      recommended: isRecommended,
      sort_order: numSortOrder,
      active,
      isActive: active,
      duration_in_days: 30,
      max_storage_gb: numStorageGb,
      included_codes: billingType === 'revenue_sharing' ? Math.max(0, numCap) : numCap,
      featured: isRecommended,
      durationType: 'monthly',
      discountPercentage: 0,
      finalPrice: numPrice,
    }

    await runSave(async () => {
      try {
        if (editingPlan) {
          const res = await API.put(`/admin/subscription-plans/${editingPlan.id}`, payload)
          showToast(res.data?.message || 'تم تحديث الباقة بنجاح.', 'success')
        } else {
          const res = await API.post('/admin/subscription-plans', payload)
          showToast(res.data?.message || 'تم إنشاء الباقة بنجاح.', 'success')
        }
        setIsFormOpen(false)
        await loadPlans()
      } catch (err: any) {
        const msg = err.response?.data?.message || err.message || 'تعذر حفظ الباقة.'
        setFormError(msg)
      }
    })
  }

  const handleToggleActive = async (plan: AdminPlan) => {
    try {
      const res = await API.post(`/admin/subscription-plans/${plan.id}/toggle`, { field: 'active' })
      showToast(res.data?.message || 'تم تحديث حالة الباقة.', 'success')
      await loadPlans()
    } catch (err: any) {
      showToast(err.response?.data?.message || 'تعذر تحديث حالة الباقة.', 'error')
    }
  }

  const handleDeleteOrDeactivate = (plan: AdminPlan) => {
    const hasSubscribers = (plan.subscribers_count ?? 0) > 0
    showConfirm({
      title: hasSubscribers ? 'تعطيل الباقة بدلاً من حذفها' : 'حذف الباقة نهائياً',
      description: hasSubscribers
        ? `يوجد ${plan.subscribers_count} معلم مشترك حالياً في باقة "${plan.name}". سيتم تعطيل الباقة بدلاً من حذفها للحفاظ على اشتراكاتهم.`
        : `هل أنت متأكد من حذف باقة "${plan.name}"؟ لا يوجد معلمون مشتركون بها حالياً.`,
      type: hasSubscribers ? 'warning' : 'delete',
      confirmText: hasSubscribers ? 'تعطيل الباقة' : 'حذف الباقة',
      cancelText: 'إلغاء',
      onConfirm: async () => {
        try {
          const res = await API.delete(`/admin/subscription-plans/${plan.id}`)
          showToast(res.data?.message || 'تم تنفيذ العملية بنجاح.', 'success')
          await loadPlans()
        } catch (err: any) {
          showToast(err.response?.data?.message || 'تعذر حذف/تعطيل الباقة.', 'error')
        }
      },
    })
  }

  // Live Preview derived values (preview only — server computes authoritative values on save)
  const previewMonthly = Math.max(0, Number(price) || 0)
  const previewDiscount = Math.max(0, Math.min(100, parseInt(annualDiscountPercent, 10) || 0))
  const previewAnnual = Math.round(previewMonthly * 12 * (100 - previewDiscount)) / 100
  const previewExtra = Math.max(0, Number(extraStudentPrice) || 0)
  const previewCap = Math.max(1, parseInt(studentCap, 10) || 1)
  const previewVideo = Math.max(0, Number(videoGbLimit) || 0)
  const previewStorage = Math.max(0, Number(storageGbLimit) || 0)

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-6 text-right font-sans overflow-x-hidden" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--border-color)] pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
            إدارة خطط وباقات الاشتراك
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            المصدر الموحد للتحكم في أسعار الباقات، حدود الطلاب، استهلاك الفيديو، التخزين والمميزات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadPlans}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--card-bg)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-color)] cursor-pointer hover:border-[var(--primary-color)]/50 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>

          {activeTab === 'plans' && hasEditPermission && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-xs font-black shadow-[0_8px_20px_var(--glow-color)] hover:brightness-110 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء باقة جديدة</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('plans')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shrink-0 transition cursor-pointer ${
            activeTab === 'plans'
              ? 'bg-[var(--primary-color)] text-white shadow'
              : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border border-[var(--border-color)]'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>باقات المعلمين ({plans.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('codes')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shrink-0 transition cursor-pointer ${
            activeTab === 'codes'
              ? 'bg-[var(--primary-color)] text-white shadow'
              : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border border-[var(--border-color)]'
          }`}
        >
          <Code className="w-4 h-4" />
          <span>حزم أكواد التفعيل</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('storage')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 shrink-0 transition cursor-pointer ${
            activeTab === 'storage'
              ? 'bg-[var(--primary-color)] text-white shadow'
              : 'bg-[var(--card-bg)] text-[var(--text-secondary)] border border-[var(--border-color)]'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>حزم المساحة الإضافية</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'codes' && <ActivationCodePackagesManager />}
      {activeTab === 'storage' && <StoragePackagesManager />}

      {activeTab === 'plans' && (
        <>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-64 rounded-3xl bg-[var(--card-bg)] border border-[var(--border-color)] animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="bg-[var(--card-bg)] border border-rose-500/30 rounded-3xl p-8 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
              <p className="text-sm font-bold text-[var(--text-color)]">{error}</p>
            </div>
          ) : plans.length === 0 ? (
            <div className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-bold text-[var(--text-secondary)]">لا توجد باقات حالياً.</p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr>
                        <th>الترتيب</th>
                        <th>الباقة</th>
                        <th>الشهري</th>
                        <th>السنوي</th>
                        <th>الطلاب / الإضافي</th>
                        <th>فيديو / تخزين</th>
                        <th>المشتركون</th>
                        <th>الحالة</th>
                        <th className="text-center">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plans.map((plan) => (
                        <tr key={plan.id}>
                          <td className="font-mono font-bold text-[var(--text-muted)]" dir="ltr">
                            #{plan.sort_order}
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-[var(--text-color)]">{plan.name}</span>
                              {plan.is_recommended && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-[10px] font-black">
                                  موصى بها
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="font-black tabular-money">{plan.price_monthly_formatted}</td>
                          <td>
                            <div className="font-black text-[var(--accent-color)] tabular-money">
                              {plan.price_annual_formatted}
                            </div>
                            <div className="text-[10px] text-emerald-400 font-bold">
                              خصم {plan.annual_discount_percent}%
                            </div>
                          </td>
                          <td>
                            <div className="font-bold">
                              <span dir="ltr" className="inline-block">{plan.student_cap}</span> طالب
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              إضافي: <span className="tabular-money">{plan.extra_student_price_formatted}</span>
                            </div>
                          </td>
                          <td className="font-bold" dir="ltr">
                            {plan.video_gb} GB / {plan.storage_gb} GB
                          </td>
                          <td className="font-black" dir="ltr">
                            {plan.subscribers_count ?? 0}
                          </td>
                          <td>
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                                plan.active
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {plan.active ? 'مفعّلة' : 'معطّلة'}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center justify-center gap-1.5">
                              {hasEditPermission && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(plan)}
                                    title="تعديل"
                                    className="p-2 rounded-xl bg-[var(--card-inner-bg)] hover:bg-[var(--primary-color)]/20 text-[var(--primary-color)] cursor-pointer transition"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(plan)}
                                    title={plan.active ? 'تعطيل' : 'تفعيل'}
                                    className="p-2 rounded-xl bg-[var(--card-inner-bg)] hover:bg-amber-500/20 text-amber-400 cursor-pointer transition"
                                  >
                                    <Power className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteOrDeactivate(plan)}
                                    title={(plan.subscribers_count ?? 0) > 0 ? 'تعطيل (يوجد مشتركون)' : 'حذف'}
                                    className="p-2 rounded-xl bg-[var(--card-inner-bg)] hover:bg-rose-500/20 text-rose-400 cursor-pointer transition"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile / Tablet Cards */}
              <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
                {plans.map((plan) => (
                  <div
                    key={`m-plan-${plan.id}`}
                    className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-black text-[var(--text-color)]">{plan.name}</h3>
                          {plan.is_recommended && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-[10px] font-black">
                              موصى بها
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          الترتيب #{plan.sort_order} • المشتركون: {plan.subscribers_count ?? 0}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          plan.active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {plan.active ? 'مفعّلة' : 'معطّلة'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">شهرياً</span>
                        <span className="font-black tabular-money">{plan.price_monthly_formatted}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          سنوياً (-{plan.annual_discount_percent}%)
                        </span>
                        <span className="font-black text-[var(--accent-color)] tabular-money">
                          {plan.price_annual_formatted}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">حد الطلاب</span>
                        <span className="font-black">
                          <span dir="ltr" className="inline-block">{plan.student_cap}</span> ({plan.extra_student_price_formatted})
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-[var(--card-inner-bg)]">
                        <span className="block text-[10px] text-[var(--text-muted)]">فيديو / تخزين</span>
                        <span className="font-black" dir="ltr">
                          {plan.video_gb} / {plan.storage_gb} GB
                        </span>
                      </div>
                    </div>

                    {hasEditPermission && (
                      <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-color)]">
                        <button
                          type="button"
                          onClick={() => openEditModal(plan)}
                          className="flex-1 py-2 rounded-xl bg-[var(--primary-color)]/15 text-[var(--primary-color)] text-xs font-black cursor-pointer"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(plan)}
                          className="px-3 py-2 rounded-xl bg-[var(--card-inner-bg)] text-amber-400 text-xs font-black cursor-pointer"
                        >
                          {plan.active ? 'تعطيل' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrDeactivate(plan)}
                          className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-400 text-xs font-black cursor-pointer"
                        >
                          {(plan.subscribers_count ?? 0) > 0 ? 'إيقاف' : 'حذف'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* Create / Edit Plan Modal with Live Card Preview */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-5xl bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl shadow-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-8 text-right">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border-color)] pb-4 mb-6">
              <div>
                <h2 className="text-xl font-black text-[var(--text-color)]">
                  {editingPlan ? `تعديل باقة: ${editingPlan.name}` : 'إنشاء باقة اشتراك جديدة'}
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  تظهر التعديلات فور الحفظ في صفحة الباقات العامة وصفحة اشتراك المعلم.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-2 rounded-xl bg-[var(--card-inner-bg)] text-[var(--text-secondary)] hover:text-[var(--text-color)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form Column */}
              <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">اسم الباقة *</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="مثال: Pro"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">المعرّف (Slug)</label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="pro"
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold block">وصف مختصر</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="وصف يظهر أسفل اسم الباقة..."
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm resize-none"
                  />
                </div>

                {/* Billing Model Selector (Model A vs Model B) */}
                <div className="p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] space-y-3">
                  <label className="text-xs font-black block">نظام المحاسبة للباقة (نموذج أ / نموذج ب) *</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBillingType('monthly')
                        setCommissionPercentage('0')
                        if (Number(studentCap) < 1) setStudentCap('20')
                      }}
                      className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                        billingType === 'monthly'
                          ? 'bg-brand-primary/15 border-brand-primary text-[var(--text-color)]'
                          : 'border-[var(--border-color)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="text-xs font-black">نموذج أ: باقة شهرية ثابتة</div>
                      <div className="text-[10px] opacity-80 mt-0.5">رسوم ثابتة + عدد طلاب محدد + عمولة 0% افتراضياً</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBillingType('revenue_sharing')
                        if (Number(commissionPercentage) <= 0) setCommissionPercentage('20')
                      }}
                      className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                        billingType === 'revenue_sharing'
                          ? 'bg-emerald-500/15 border-emerald-500 text-[var(--text-color)]'
                          : 'border-[var(--border-color)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="text-xs font-black">نموذج ب: نظام النسبة (مشاركة الأرباح)</div>
                      <div className="text-[10px] opacity-80 mt-0.5">نسبة عمولة من كل عملية بيع + بدون رسوم ثابتة (أو رمزية)</div>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-xs font-bold block">
                        نسبة عمولة المنصة (%) {billingType === 'revenue_sharing' ? '*' : '(0% افتراضياً لنموذج أ)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        required={billingType === 'revenue_sharing'}
                        value={commissionPercentage}
                        onChange={(e) => setCommissionPercentage(e.target.value)}
                        dir="ltr"
                        className="w-full px-3.5 py-2 rounded-xl text-sm text-left"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold block">الحد الأقصى للكورسات (0 = غير محدود)</label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={maxCourses}
                        onChange={(e) => setMaxCourses(e.target.value)}
                        dir="ltr"
                        className="w-full px-3.5 py-2 rounded-xl text-sm text-left"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">السعر الشهري (ج.م) *</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">الخصم السنوي (%) *</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      required
                      value={annualDiscountPercent}
                      onChange={(e) => setAnnualDiscountPercent(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">ترتيب العرض</label>
                    <input
                      type="number"
                      min={0}
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">الحد الأقصى للطلاب النشطين *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={studentCap}
                      onChange={(e) => setStudentCap(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">سعر الطالب الإضافي / شهرياً (ج.م) *</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={extraStudentPrice}
                      onChange={(e) => setExtraStudentPrice(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">حد استهلاك الفيديو (GB) *</label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      required
                      value={videoGbLimit}
                      onChange={(e) => setVideoGbLimit(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold block">حد مساحة التخزين (GB) *</label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      required
                      value={storageGbLimit}
                      onChange={(e) => setStorageGbLimit(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm text-left"
                    />
                  </div>
                </div>

                {/* Toggles */}
                <div className="flex flex-wrap items-center gap-6 p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)]">
                  <label className="inline-flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRecommended}
                      onChange={(e) => setIsRecommended(e.target.checked)}
                    />
                    <span>تمييز كـ «الأكثر ترشيحاً» (is_recommended)</span>
                  </label>
                  <label className="inline-flex items-center gap-2.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                    />
                    <span>الباقة مفعّلة وظاهرة للمعلمين</span>
                  </label>
                </div>

                {/* Features List Editor */}
                <div className="space-y-3 p-4 rounded-2xl bg-[var(--card-inner-bg)] border border-[var(--border-color)]">
                  <label className="text-xs font-black block">قائمة مميزات الباقة</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFeature}
                      onChange={(e) => setNewFeature(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddFeature()
                        }
                      }}
                      placeholder="أضف ميزة جديدة واضغط إضافة..."
                      className="flex-1 px-3 py-2 rounded-xl text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddFeature}
                      className="px-4 py-2 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black cursor-pointer shrink-0"
                    >
                      إضافة
                    </button>
                  </div>

                  {features.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {features.map((feat, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={feat}
                            onChange={(e) => handleUpdateFeature(idx, e.target.value)}
                            className="flex-1 px-3 py-1.5 rounded-xl text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveFeature(idx)}
                            className="p-2 rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                            aria-label="حذف الميزة"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit / Cancel */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-5 py-2.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white text-xs font-black flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{editingPlan ? 'حفظ التعديلات' : 'إنشاء الباقة'}</span>
                  </button>
                </div>
              </form>

              {/* Live Preview Column */}
              <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[var(--accent-color)]" />
                    <span>معاينة حية لبطاقة الباقة</span>
                  </span>
                  <div className="inline-flex p-0.5 rounded-xl bg-[var(--card-inner-bg)] border border-[var(--border-color)] text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setPreviewCycle('monthly')}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        previewCycle === 'monthly' ? 'bg-[var(--primary-color)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      شهري
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewCycle('annual')}
                      className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                        previewCycle === 'annual' ? 'bg-[var(--primary-color)] text-white' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      سنوي
                    </button>
                  </div>
                </div>

                <div
                  className={`relative rounded-3xl p-6 space-y-5 ${
                    isRecommended
                      ? 'bg-gradient-to-b from-[var(--primary-color)]/15 via-[var(--card-bg)] to-[var(--card-bg)] border-2 border-[var(--primary-color)] shadow-xl'
                      : 'bg-[var(--card-inner-bg)] border border-[var(--border-color)]'
                  }`}
                >
                  {isRecommended && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3.5 py-0.5 rounded-full bg-[var(--primary-color)] text-white text-[10px] font-black whitespace-nowrap">
                      الأكثر ترشيحاً ★
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-black text-[var(--text-color)]">
                        {name.trim() || 'اسم الباقة'}
                      </h3>
                      {!active && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 text-[10px] font-black">
                          معطّلة
                        </span>
                      )}
                    </div>
                    {description.trim() && (
                      <p className="text-xs text-[var(--text-muted)]">{description}</p>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] space-y-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-[var(--accent-color)] tabular-money">
                        {formatCurrencyEGP(previewCycle === 'annual' ? previewAnnual : previewMonthly)}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] font-bold">
                        {previewCycle === 'annual' ? '/ سنوياً' : '/ شهرياً'}
                      </span>
                    </div>
                    {previewDiscount > 0 && (
                      <div className="text-[11px] text-emerald-400 font-bold">
                        توفير سنوي <span dir="ltr" className="inline-block">{previewDiscount}%</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-[var(--border-color)]">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Users className="w-3.5 h-3.5 text-[var(--primary-color)]" />
                        <span>حد الطلاب النشطين</span>
                      </span>
                      <span className="font-black" dir="ltr">{previewCap}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[var(--border-color)]">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <UserPlus className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                        <span>الطالب الإضافي</span>
                      </span>
                      <span className="font-black tabular-money">{formatCurrencyEGP(previewExtra)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[var(--border-color)]">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Video className="w-3.5 h-3.5 text-purple-400" />
                        <span>استهلاك الفيديو</span>
                      </span>
                      <span className="font-black" dir="ltr">{previewVideo} GB</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[var(--border-color)]">
                      <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
                        <span>مساحة التخزين</span>
                      </span>
                      <span className="font-black" dir="ltr">{previewStorage} GB</span>
                    </div>
                  </div>

                  {features.filter((f) => f.trim()).length > 0 && (
                    <ul className="space-y-1.5">
                      {features
                        .filter((f) => f.trim())
                        .map((feat, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                    </ul>
                  )}

                  <div className="w-full py-2.5 rounded-xl bg-[var(--primary-color)] text-white text-xs font-black text-center opacity-90">
                    اشترك الآن
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
