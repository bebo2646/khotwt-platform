import React from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import API from '../../services/api'
import { useModalStore } from '../../store/modalStore'
import { useAuthStore } from '../../store/authStore'
import { 
  Plus, 
  Check, 
  Edit3, 
  ShieldAlert, 
  ShieldCheck, 
  KeyRound, 
  CheckSquare, 
  X, 
  Copy, 
  CheckCircle2, 
  Trash2, 
  Eye, 
  Loader2, 
  AlertTriangle,
  BookOpen,
  Award,
  Search,
  Filter,
  MoreVertical,
  DollarSign,
  HardDrive,
  Users,
  Activity,
  Camera,
  User
} from 'lucide-react'
import EmptyState from '../../components/EmptyState'
import { useTaxonomyStore } from '../../store/taxonomyStore'
import { formatCurrencyEGP } from '../../utils/formatters'

interface TeacherItem {
  id: number
  name: string
  email: string
  phone: string
  subject: string
  experience: string
  bio: string
  approval_status: 'pending' | 'approved' | 'rejected' | 'disabled'
  courses_count: number
  grades: string[]
  avatar?: string
  students_count: number
  discounted_courses_count: number
  teaching_mode?: string
  category?: string
  teacher_subscription?: {
    id: number
    plan?: {
      id: number
      name: string
      video_storage_gb: number
      student_codes: number
    }
    billing_period: 'monthly' | 'quarterly' | 'semi_annual' | 'annual'
    start_date: string
    end_date: string
    status: string
    used_storage_bytes: number
    total_storage_gb: number
    remaining_storage_gb: number
    total_codes: number
    remaining_codes: number
    remaining_days: number
    storage_percentage: number
    payment_status: string
    final_price?: number | string
  }
}

const SUBJECTS_TRANSLATION: Record<string, string> = {
  chemistry: 'الكيمياء',
  physics: 'الفيزياء',
  integrated_science: 'علوم متكاملة',
  biology: 'الأحياء',
  math: 'الرياضيات',
  science: 'العلوم',
  arabic: 'اللغة العربية',
  english: 'اللغة الإنجليزية',
}

const SUBJECTS = [
  { key: 'chemistry', val: 'الكيمياء' },
  { key: 'physics', val: 'الفيزياء' },
  { key: 'integrated_science', val: 'علوم متكاملة' },
  { key: 'biology', val: 'الأحياء' },
  { key: 'math', val: 'الرياضيات' },
  { key: 'science', val: 'العلوم' },
  { key: 'arabic', val: 'اللغة العربية' },
  { key: 'english', val: 'اللغة الإنجليزية' },
]

const GRADES = [
  { key: 'first_preparatory', val: 'الأول الإعدادي' },
  { key: 'second_preparatory', val: 'الثاني الإعدادي' },
  { key: 'third_preparatory', val: 'الثالث الإعدادي' },
  { key: 'first_secondary', val: 'الأول الثانوي' },
  { key: 'second_secondary', val: 'الثاني الثانوي' },
  { key: 'third_secondary', val: 'الثالث الثانوي' },
]

const FIELD_TRANSLATIONS: Record<string, string> = {
  name: 'الاسم الكامل',
  phone: 'رقم الهاتف',
  subject: 'المادة العلمية',
  experience: 'الخبرة المهنية',
  grades: 'المراحل الدراسية',
  avatar: 'الصورة الشخصية',
  bio: 'النبذة التعريفية',
  status: 'حالة الحساب',
}

export default function TeachersList() {
  const { user } = useAuthStore()
  const [teachers, setTeachers] = React.useState<TeacherItem[]>([])
  const [loading, setLoading] = React.useState(true)
  
  // Filters & Dropdowns State
  const [searchTerm, setSearchTerm] = React.useState('')
  const [selectedSubject, setSelectedSubject] = React.useState('')
  const [selectedPlan, setSelectedPlan] = React.useState('')
  const [selectedPaymentStatus, setSelectedPaymentStatus] = React.useState('')
  const [selectedSubStatus, setSelectedSubStatus] = React.useState('')
  const [activeDropdownTeacherId, setActiveDropdownTeacherId] = React.useState<number | null>(null)
  const [dropdownPosition, setDropdownPosition] = React.useState<{ top: number; left: number; maxHeight: number; isAbove: boolean; ready: boolean } | null>(null)
  const [activeTeacher, setActiveTeacher] = React.useState<any>(null)
  const [dropdownSource, setDropdownSource] = React.useState<'desktop' | 'mobile'>('desktop')
  const dropdownTriggerRef = React.useRef<HTMLButtonElement | null>(null)
  const dropdownMenuRef = React.useRef<HTMLDivElement | null>(null)

  const closeDropdown = React.useCallback((restoreFocus = false) => {
    const trigger = dropdownTriggerRef.current
    setActiveDropdownTeacherId(null)
    setDropdownPosition(null)
    setActiveTeacher(null)
    if (restoreFocus && trigger && document.contains(trigger)) {
      trigger.focus()
    }
  }, [])

  const computeDropdownPosition = React.useCallback((trigger: HTMLButtonElement, menuEl: HTMLDivElement | null) => {
    const rect = trigger.getBoundingClientRect()
    const margin = 12
    const gap = 6
    const menuWidth = menuEl ? Math.ceil(menuEl.getBoundingClientRect().width) : 232
    const naturalHeight = menuEl ? Math.ceil(menuEl.scrollHeight) : 330
    const maxViewportHeight = Math.max(180, window.innerHeight - margin * 2)
    const menuHeight = Math.min(naturalHeight, maxViewportHeight)

    const spaceBelow = window.innerHeight - rect.bottom - margin
    const spaceAbove = rect.top - margin

    let topVal = rect.bottom + gap
    let isAbove = false

    if (spaceBelow < menuHeight && spaceAbove >= spaceBelow) {
      topVal = rect.top - menuHeight - gap
      isAbove = true
    }

    if (topVal + menuHeight > window.innerHeight - margin) {
      topVal = window.innerHeight - menuHeight - margin
    }
    if (topVal < margin) {
      topVal = margin
    }

    // RTL-friendly horizontal anchoring:
    // Anchor directly to the trigger button's left edge when opening inward toward the right has room
    // (critical when the sticky actions column sits on the left edge in RTL); otherwise align right edges.
    let leftVal: number
    if (rect.left >= margin && rect.left + menuWidth <= window.innerWidth - margin) {
      leftVal = rect.left
    } else if (rect.right - menuWidth >= margin && rect.right <= window.innerWidth - margin) {
      leftVal = rect.right - menuWidth
    } else {
      leftVal = Math.max(margin, Math.min(rect.left, window.innerWidth - menuWidth - margin))
    }

    return {
      top: Math.round(topVal),
      left: Math.round(leftVal),
      maxHeight: maxViewportHeight,
      isAbove,
      ready: !!menuEl,
    }
  }, [])

  const handleDropdownToggle = (e: React.MouseEvent<HTMLButtonElement>, teacher: any, source: 'desktop' | 'mobile') => {
    e.stopPropagation()
    if (activeDropdownTeacherId === teacher.id) {
      closeDropdown(false)
      return
    }
    dropdownTriggerRef.current = e.currentTarget
    setDropdownSource(source)
    setActiveTeacher(teacher)
    setActiveDropdownTeacherId(teacher.id)
    setDropdownPosition(computeDropdownPosition(e.currentTarget, null))
  }

  // Re-measure actual portal menu dimensions after mount so flip/clamp uses real height & width
  React.useLayoutEffect(() => {
    if (!activeDropdownTeacherId || !dropdownTriggerRef.current || !dropdownMenuRef.current) return
    const pos = computeDropdownPosition(dropdownTriggerRef.current, dropdownMenuRef.current)
    setDropdownPosition(pos)
    // Focus menu for keyboard accessibility
    dropdownMenuRef.current.focus({ preventScroll: true })
  }, [activeDropdownTeacherId, dropdownSource, computeDropdownPosition])

  // Close on Escape, outside click, scroll, or resize
  React.useEffect(() => {
    if (!activeDropdownTeacherId) return

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        closeDropdown(true)
        return
      }
      if (!dropdownMenuRef.current) return
      const items = Array.from(
        dropdownMenuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]')
      )
      if (items.length === 0) return
      const currentIdx = items.indexOf(document.activeElement as HTMLElement)
      if (ev.key === 'ArrowDown') {
        ev.preventDefault()
        const next = currentIdx < 0 || currentIdx >= items.length - 1 ? 0 : currentIdx + 1
        items[next].focus()
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault()
        const prev = currentIdx <= 0 ? items.length - 1 : currentIdx - 1
        items[prev].focus()
      } else if (ev.key === 'Home') {
        ev.preventDefault()
        items[0].focus()
      } else if (ev.key === 'End') {
        ev.preventDefault()
        items[items.length - 1].focus()
      } else if (ev.key === 'Tab') {
        closeDropdown(false)
      }
    }

    const handleOutsideMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node
      if (
        dropdownMenuRef.current?.contains(target) ||
        dropdownTriggerRef.current?.contains(target)
      ) {
        return
      }
      closeDropdown(false)
    }

    const handleScrollOrResize = (ev: Event) => {
      if (dropdownMenuRef.current && ev.target instanceof Node && dropdownMenuRef.current.contains(ev.target)) {
        return
      }
      const trigger = dropdownTriggerRef.current
      if (!trigger || !document.contains(trigger)) {
        closeDropdown(false)
        return
      }
      const r = trigger.getBoundingClientRect()
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
        closeDropdown(false)
        return
      }
      setDropdownPosition(computeDropdownPosition(trigger, dropdownMenuRef.current))
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleOutsideMouseDown)
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleOutsideMouseDown)
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
    }
  }, [activeDropdownTeacherId, closeDropdown, computeDropdownPosition])
  
  // Bulk delete states
  const [showBulkDeleteModal, setShowBulkDeleteModal] = React.useState(false)
  const [confirmPhrase, setConfirmPhrase] = React.useState('')
  const [bulkDeleting, setBulkDeleting] = React.useState(false)
  const [errorCourses, setErrorCourses] = React.useState<any[]>([])

  // Modals & triggers
  const [showAddForm, setShowAddForm] = React.useState(false)
  const [showCredentialsPopup, setShowCredentialsPopup] = React.useState<any>(null) // { email, password }
  const [editTeacher, setEditTeacher] = React.useState<TeacherItem | null>(null)

  // New Management Modals
  const [resetPasswordTeacher, setResetPasswordTeacher] = React.useState<TeacherItem | null>(null)
  const [newPasswordVal, setNewPasswordVal] = React.useState('')
  const [resettingPassword, setResettingPassword] = React.useState(false)

  const [deleteTeacherItem, setDeleteTeacherItem] = React.useState<TeacherItem | null>(null)
  const [deleteActionType, setDeleteActionType] = React.useState<'delete_all' | 'transfer'>('delete_all')
  const [transferTeacherId, setTransferTeacherId] = React.useState<string>('')
  const [deletingTeacher, setDeletingTeacher] = React.useState(false)

  const [viewTeacherItem, setViewTeacherItem] = React.useState<TeacherItem | null>(null)
  const [teacherProfileData, setTeacherProfileData] = React.useState<any>(null)
  const [loadingProfile, setLoadingProfile] = React.useState(false)

  const { fetchTaxonomy, grades: taxonomyGrades, subjects: taxonomySubjects, getGradeName, getSubjectName } = useTaxonomyStore()

  // Add/Edit Form Inputs
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [subject, setSubject] = React.useState('')
  const [selectedSector, setSelectedSector] = React.useState<'school' | 'university'>('school')
  const [selectedSubjects, setSelectedSubjects] = React.useState<string[]>([])

  const getSubjectTranslation = (subjectStr: string) => {
    if (!subjectStr) return '';
    return subjectStr.split(',').map(s => {
      const trimmed = s.trim();
      return getSubjectName(trimmed) || SUBJECTS_TRANSLATION[trimmed] || trimmed;
    }).join(' و ');
  };
  const [experience, setExperience] = React.useState('')
  const [bio, setBio] = React.useState('')
  const [selectedGrades, setSelectedGrades] = React.useState<string[]>([])
  const [status, setStatus] = React.useState<'active' | 'disabled'>('active')
  const [teachingMode, setTeachingMode] = React.useState<string>('online')
  const [avatar, setAvatar] = React.useState('')
  const [uploading, setUploading] = React.useState(false)
  
  const [saving, setSaving] = React.useState(false)

  const fetchTeachers = () => {
    setLoading(true)
    API.get('/admin/teachers')
      .then((res) => {
        setTeachers(res.data)
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }

  React.useEffect(() => {
    fetchTeachers()
    fetchTaxonomy()
  }, [fetchTaxonomy])

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      useModalStore.getState().showToast('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP).', 'error')
      e.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      useModalStore.getState().showToast('حجم الصورة كبير جداً. الحد الأقصى 5 ميجابايت.', 'error')
      e.target.value = ''
      return
    }

    const formData = new FormData()
    formData.append('file', file)

    setUploading(true)
    try {
      const res = await API.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      })
      setAvatar(res.data.url)
      useModalStore.getState().showToast('تم رفع الصورة بنجاح.', 'success')
    } catch (err) {
      console.error(err)
      useModalStore.getState().showToast('فشل رفع الصورة. تأكد من حجم ونوع الملف.', 'error')
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleGradeToggle = (gradeKey: string) => {
    setSelectedGrades((prev) => {
      if (prev.includes(gradeKey)) {
        return prev.filter((g) => g !== gradeKey)
      } else {
        return [...prev, gradeKey]
      }
    })
  }

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedSubjects.length === 0) {
      useModalStore.getState().showToast('يجب تحديد مادة علمية واحدة على الأقل.', 'warning')
      return
    }
    if (!editTeacher && selectedGrades.length === 0) {
      useModalStore.getState().showToast('يجب تحديد مرحلة دراسية واحدة على الأقل.', 'warning')
      return
    }

    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length < 2) {
      useModalStore.getState().showToast('يرجى إدخال اسم المعلم بالكامل.', 'warning')
      return
    }

    if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(trimmedName)) {
      useModalStore.getState().showToast('اسم المعلم غير صالح: يجب أن يتكون الاسم من أحرف فقط ولا يمكن أن يحتوي على أرقام.', 'error')
      return
    }

    const cleanedPhone = phone.trim().replace(/\s+/g, '')
    if (!/^01[0125][0-9]{8}$/.test(cleanedPhone)) {
      useModalStore.getState().showToast('رقم الهاتف غير صحيح: يجب إدخال رقم هاتف مصري صالح مكون من 11 رقماً (مثال: 01012345678).', 'error')
      return
    }

    setSaving(true)
    const payload = {
      name: trimmedName,
      phone: cleanedPhone,
      subject: selectedSubjects.join(','),
      category: editTeacher?.category || selectedSector || 'school',
      experience,
      bio,
      grades: selectedGrades,
      status,
      teaching_mode: teachingMode,
      avatar,
    }

    try {
      if (editTeacher) {
        await API.put(`/admin/teachers/${editTeacher.id}`, payload)
        useModalStore.getState().showToast('تم تعديل بيانات المعلم بنجاح.', 'success')
        setEditTeacher(null)
        setShowAddForm(false)
        clearForm()
        fetchTeachers()
      } else {
        const res = await API.post('/admin/teachers', payload)
        // Show generated credentials popup
        setShowCredentialsPopup({
          email: res.data.generated_email,
          password: res.data.temporary_password,
        })
        setShowAddForm(false)
        clearForm()
        fetchTeachers()
      }
    } catch (err: any) {
      console.error("Teacher Save Validation Error Details:", err)
      if (err.response?.data?.errors) {
        const errors = err.response.data.errors
        const errorMsg = Object.entries(errors)
          .map(([field, msgs]: any) => {
            const translatedField = FIELD_TRANSLATIONS[field] || field
            return `- ${translatedField}: ${msgs.join(', ')}`
          })
          .join('\n')
        useModalStore.getState().showAlert({
          title: 'خطأ في الحقول المعبأة',
          description: `فشل حفظ المعلم بسبب أخطاء في الحقول التالية:\n${errorMsg}`,
          type: 'error'
        })
      } else if (err.response?.data?.message) {
        useModalStore.getState().showToast(`فشل الحفظ: ${err.response.data.message}`, 'error')
      } else {
        useModalStore.getState().showToast('خطأ في تعبئة البيانات. يرجى التأكد من ملء جميع الحقول المطلوبة بالشكل الصحيح.', 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleEditClick = (t: TeacherItem) => {
    setEditTeacher(t)
    setName(t.name)
    setPhone(t.phone)
    setSubject(t.subject)
    setSelectedSubjects(t.subject ? t.subject.split(',').map(s => s.trim()) : [])
    setSelectedSector(t.category === 'university' ? 'university' : 'school')
    setExperience(t.experience)
    setBio(t.bio)
    setSelectedGrades(t.grades || [])
    setStatus(t.approval_status === 'approved' ? 'active' : 'disabled')
    setTeachingMode(t.teaching_mode || 'online')
    setAvatar(t.avatar || '')
    setShowAddForm(true)
  }

  // Admin resets teacher password by inputting the new password
  const handleResetPasswordClick = (t: TeacherItem) => {
    setResetPasswordTeacher(t)
    setNewPasswordVal('')
  }

  const submitResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetPasswordTeacher) return
    if (newPasswordVal.length < 6) {
      useModalStore.getState().showToast('يجب أن تكون كلمة المرور من 6 أحرف على الأقل.', 'error')
      return
    }

    setResettingPassword(true)
    try {
      await API.post(`/admin/teachers/${resetPasswordTeacher.id}/reset-password`, {
        password: newPasswordVal
      })
      useModalStore.getState().showToast('تم إعادة تعيين كلمة مرور المعلم بنجاح.', 'success')
      setResetPasswordTeacher(null)
    } catch (err) {
      console.error(err)
      useModalStore.getState().showToast('فشل إعادة تعيين كلمة المرور.', 'error')
    } finally {
      setResettingPassword(false)
    }
  }

  // Toggle user approval status (Disable / Enable)
  const handleToggleStatus = (t: TeacherItem) => {
    const isEnabling = t.approval_status !== 'approved'
    useModalStore.getState().showConfirm({
      title: 'تغيير حالة حساب المعلم',
      description: `هل أنت متأكد من ${isEnabling ? 'تفعيل' : 'تعطيل'} حساب المعلم "${t.name}"؟`,
      confirmText: isEnabling ? 'تفعيل الحساب' : 'تعطيل الحساب',
      cancelText: 'إلغاء',
      type: 'warning',
      onConfirm: async () => {
        try {
          if (isEnabling) {
            await API.post(`/admin/users/${t.id}/enable`)
          } else {
            await API.post(`/admin/users/${t.id}/disable`)
          }
          useModalStore.getState().showToast('تم تغيير حالة حساب المعلم بنجاح.', 'success')
          fetchTeachers()
        } catch (err) {
          console.error(err)
          useModalStore.getState().showToast('فشل تغيير حالة الحساب.', 'error')
        }
      }
    })
  }

  // View teacher profile & courses details
  const handleViewTeacherClick = async (t: TeacherItem) => {
    setViewTeacherItem(t)
    setLoadingProfile(true)
    setTeacherProfileData(null)
    try {
      const res = await API.get(`/teachers/${t.id}`)
      setTeacherProfileData(res.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingProfile(false)
    }
  }

  // Handle teacher deletion
  const handleDeleteTeacherClick = (t: TeacherItem) => {
    setDeleteTeacherItem(t)
    setDeleteActionType('delete_all')
    setTransferTeacherId('')
  }

  const submitDeleteTeacher = async () => {
    if (!deleteTeacherItem) return
    setDeletingTeacher(true)
    try {
      const payload: any = {}
      if (deleteTeacherItem.courses_count > 0) {
        payload.action = deleteActionType
        if (deleteActionType === 'transfer') {
          if (!transferTeacherId) {
            useModalStore.getState().showToast('الالرجاء اختيار المعلم لنقل الكورسات إليه.', 'warning')
            setDeletingTeacher(false)
            return
          }
          payload.transfer_to_teacher_id = Number(transferTeacherId)
        }
      }

      await API.delete(`/admin/teachers/${deleteTeacherItem.id}`, { data: payload })
      useModalStore.getState().showToast('تم حذف حساب المعلم بنجاح.', 'success')
      setDeleteTeacherItem(null)
      fetchTeachers()
    } catch (err) {
      console.error(err)
      useModalStore.getState().showToast('فشل حذف حساب المعلم.', 'error')
    } finally {
      setDeletingTeacher(false)
    }
  }

  const clearForm = () => {
    setName('')
    setPhone('')
    setSubject('')
    setSelectedSubjects([])
    setSelectedSector('school')
    setExperience('')
    setBio('')
    setSelectedGrades([])
    setStatus('active')
    setTeachingMode('online')
    setAvatar('')
  }

  const availableModalSubjects = React.useMemo(() => {
    const list: Array<{ key: string; val: string }> = []
    const seen = new Set<string>()

    const filtered = (taxonomySubjects || []).filter(s => {
      if (!s.is_active) return false
      if (s.sector && s.sector !== selectedSector) return false
      return true
    })

    filtered.forEach(s => {
      seen.add(s.slug)
      list.push({ key: s.slug, val: s.name })
    })

    if (list.length === 0 && selectedSector === 'school') {
      SUBJECTS.forEach(s => {
        seen.add(s.key)
        list.push(s)
      })
    }

    selectedSubjects.forEach(sub => {
      if (sub && !seen.has(sub)) {
        seen.add(sub)
        list.push({ key: sub, val: getSubjectName(sub) || SUBJECTS_TRANSLATION[sub] || sub })
      }
    })

    return list
  }, [taxonomySubjects, selectedSector, selectedSubjects, getSubjectName])

  const availableModalGrades = React.useMemo(() => {
    const list: Array<{ key: string; val: string }> = []
    const seen = new Set<string>()

    const filtered = (taxonomyGrades || []).filter(g => {
      if (!g.is_active) return false
      if (selectedSector === 'university') {
        return g.level_type === 'university_year' || g.stage?.sector === 'university'
      }
      return g.level_type !== 'university_year'
    })

    filtered.forEach(g => {
      seen.add(g.slug)
      list.push({ key: g.slug, val: g.name })
    })

    if (list.length === 0 && selectedSector === 'school') {
      GRADES.forEach(g => {
        seen.add(g.key)
        list.push(g)
      })
    }

    selectedGrades.forEach(gKey => {
      if (gKey && !seen.has(gKey)) {
        seen.add(gKey)
        list.push({ key: gKey, val: getGradeName(gKey) || gKey })
      }
    })

    return list
  }, [taxonomyGrades, selectedSector, selectedGrades, getGradeName])

  const filteredTeachers = React.useMemo(() => {
    return teachers.filter((t) => {
      const matchName = t.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        t.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        t.phone.includes(searchTerm);
      const matchSubject = !selectedSubject || (t.subject ? t.subject.split(',').map(s => s.trim()).includes(selectedSubject) : false);
      
      const planName = t.teacher_subscription?.plan?.name || 'Starter';
      const matchPlan = !selectedPlan || planName.toLowerCase() === selectedPlan.toLowerCase();
      
      const payStatus = t.teacher_subscription?.payment_status || 'Pending';
      const matchPayment = !selectedPaymentStatus || payStatus.toLowerCase() === selectedPaymentStatus.toLowerCase();
      
      const subStatus = t.teacher_subscription?.status || 'Active';
      const matchSub = !selectedSubStatus || subStatus.toLowerCase() === selectedSubStatus.toLowerCase();
      
      return matchName && matchSubject && matchPlan && matchPayment && matchSub;
    });
  }, [teachers, searchTerm, selectedSubject, selectedPlan, selectedPaymentStatus, selectedSubStatus]);

  const [monthlySubscriptionRevenue, setMonthlySubscriptionRevenue] = React.useState<number>(0)

  React.useEffect(() => {
    API.get('/admin/financial/dashboard', { params: { range: 'this_month' } })
      .then((res) => {
        const val = Number(res.data?.summary?.saas_subscription_revenue ?? 0)
        setMonthlySubscriptionRevenue(Number.isFinite(val) ? val : 0)
      })
      .catch(() => {
        setMonthlySubscriptionRevenue(0)
      })
  }, [])

  const teachersNearExpiry = React.useMemo(() => {
    return teachers.filter((t) => {
      const sub = t.teacher_subscription;
      if (!sub) return false;
      return sub.status?.toLowerCase() === 'active' && sub.remaining_days <= 7 && sub.remaining_days > 0;
    }).length;
  }, [teachers]);

  return (
    <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 text-right" dir="rtl">
      
      {/* Title bar */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-6 border-b border-[var(--border-color)] pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold text-[var(--text-color)]">إدارة حسابات المعلمين</h1>
            {user?.role === 'admin' && (user?.is_super_admin || user?.is_super) && (
              <button
                onClick={() => {
                  setShowBulkDeleteModal(true);
                  setErrorCourses([]);
                  setConfirmPhrase('');
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 shadow-lg shadow-red-600/10 hover:shadow-red-600/20"
              >
                <span>🗑 حذف جميع المعلمين</span>
              </button>
            )}
          </div>
          <p className="text-sm text-[var(--text-secondary)] font-light mt-1">أنشئ حسابات للمعلمين، عطل صلاحياتهم، أعد تعيين كلمات مرورهم، أو احذف حساباتهم بالكامل.</p>
        </div>
        <Link
          to="/admin/teachers/create"
          className="px-6 py-3 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-lg shadow-[var(--primary-color)]/20 w-fit transition-all"
        >
          <Plus className="h-4.5 w-4.5" /> <span>إضافة معلم جديد</span>
        </Link>
      </div>

      {/* Statistics Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* Total Teachers Card */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-medium block">إجمالي المعلمين</span>
            <h3 className="text-2xl font-black text-[var(--text-color)]">{teachers.length}</h3>
          </div>
          <div className="p-3 bg-[var(--primary-color)]/10 rounded-xl shrink-0">
            <Users className="w-6 h-6 text-[var(--primary-color)]" />
          </div>
        </div>

        {/* Active Teachers Card */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-medium block">المعلمين النشطين</span>
            <h3 className="text-2xl font-black text-[var(--success-color)]">{teachers.filter(t => t.approval_status === 'approved').length}</h3>
          </div>
          <div className="p-3 bg-[var(--success-color)]/10 rounded-xl shrink-0">
            <ShieldCheck className="w-6 h-6 text-[var(--success-color)]" />
          </div>
        </div>

        {/* Expired Subscriptions Card */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-medium block">اشتراكات منتهية</span>
            <h3 className="text-2xl font-black text-[var(--danger-color)]">{teachers.filter(t => t.teacher_subscription?.status?.toLowerCase() === 'expired').length}</h3>
          </div>
          <div className="p-3 bg-[var(--danger-color)]/10 rounded-xl shrink-0">
            <ShieldAlert className="w-6 h-6 text-[var(--danger-color)]" />
          </div>
        </div>

        {/* Revenue This Month Card (from money_ledger) */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-medium block">إيرادات اشتراكات هذا الشهر</span>
            <h3 className="text-xl xl:text-2xl font-black text-[var(--success-color)] tabular-money">{formatCurrencyEGP(monthlySubscriptionRevenue)}</h3>
          </div>
          <div className="p-3 bg-[var(--success-color)]/10 rounded-xl shrink-0">
            <DollarSign className="w-6 h-6 text-[var(--success-color)]" />
          </div>
        </div>

        {/* Teachers Near Expiry Card */}
        <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
          <div className="space-y-1 min-w-0">
            <span className="text-xs text-[var(--text-secondary)] font-medium block">مدرسين أوشك اشتراكهم على الانتهاء</span>
            <h3 className="text-2xl font-black text-[var(--warning-color)]">{teachersNearExpiry}</h3>
          </div>
          <div className="p-3 bg-[var(--warning-color)]/10 rounded-xl shrink-0">
            <AlertTriangle className="w-6 h-6 text-[var(--warning-color)]" />
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-[var(--card-bg)] border border-[var(--border-color)] p-5 rounded-2xl space-y-4 shadow-sm">
        <h4 className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1.5">
          <Filter className="w-4 h-4 text-[var(--primary-color)]" />
          تصفية وفلترة قائمة المعلمين
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {/* Search Input */}
          <div className="relative">
            <input
              type="text"
              placeholder="ابحث باسم المعلم، البريد، الهاتف..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl pr-9 pl-4 py-2.5 text-xs focus:outline-none text-[var(--text-color)]"
            />
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-secondary)]" />
          </div>

          {/* Subject Filter */}
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none text-[var(--text-color)]"
          >
            <option value="">كل التخصصات والمواد</option>
            {SUBJECTS.map((s) => (
              <option key={s.key} value={s.key}>{s.val}</option>
            ))}
          </select>

          {/* Plan Filter */}
          <select
            value={selectedPlan}
            onChange={(e) => setSelectedPlan(e.target.value)}
            className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none text-[var(--text-color)]"
          >
            <option value="">كل باقات الاشتراك</option>
            <option value="starter">Starter</option>
            <option value="basic">Basic</option>
            <option value="pro">Pro</option>
            <option value="academy">Academy</option>
          </select>

          {/* Payment Status Filter */}
          <select
            value={selectedPaymentStatus}
            onChange={(e) => setSelectedPaymentStatus(e.target.value)}
            className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none text-[var(--text-color)]"
          >
            <option value="">حالة السداد الفاتورة</option>
            <option value="paid">مدفوعة (Paid)</option>
            <option value="pending">معلقة (Pending)</option>
            <option value="unpaid">غير مدفوعة (Unpaid)</option>
          </select>

          {/* Subscription Status Filter */}
          <select
            value={selectedSubStatus}
            onChange={(e) => setSelectedSubStatus(e.target.value)}
            className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs focus:outline-none text-[var(--text-color)]"
          >
            <option value="">حالة الاشتراك بالباقة</option>
            <option value="active">نشط (Active)</option>
            <option value="expiring soon">يوشك على الانتهاء</option>
            <option value="expired">منتهي (Expired)</option>
            <option value="suspended">موقف (Suspended)</option>
          </select>

          {/* Reset button */}
          <button
            onClick={() => {
              setSearchTerm('');
              setSelectedSubject('');
              setSelectedPlan('');
              setSelectedPaymentStatus('');
              setSelectedSubStatus('');
            }}
            className="px-4 py-2.5 bg-[var(--bg-color)] border border-[var(--border-color)] hover:border-[var(--text-secondary)] text-[var(--text-color)] text-xs font-bold rounded-xl cursor-pointer transition-all"
          >
            إعادة تعيين الفلاتر
          </button>
        </div>
      </div>

      {/* Teachers Catalog Content */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin h-8 w-8 text-[var(--primary-color)]" />
        </div>
      ) : filteredTeachers.length === 0 ? (
        <EmptyState
          type="teachers"
          title="لا يوجد معلمون يطابقون خيارات البحث"
          description="تأكد من خيارات الفلترة المحددة أو ابدأ بإضافة معلم جديد."
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-sm">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[var(--bg-color)]/20 border-b border-[var(--border-color)] text-[var(--text-secondary)] text-[10px] sm:text-xs">
                    <th className="p-4 font-bold whitespace-nowrap">المعلم</th>
                    <th className="p-4 font-bold whitespace-nowrap">التخصص والهاتف</th>
                    <th className="p-4 font-bold whitespace-nowrap">الباقة الحالية</th>
                    <th className="p-4 font-bold whitespace-nowrap">دورة الدفع</th>
                    <th className="p-4 font-bold whitespace-nowrap">حالة الاشتراك</th>
                    <th className="p-4 font-bold whitespace-nowrap">حالة السداد</th>
                    <th className="p-4 font-bold whitespace-nowrap">الطلاب النشطون</th>
                    <th className="p-4 font-bold whitespace-nowrap">السعة المتبقية</th>
                    <th className="p-4 font-bold whitespace-nowrap">التخزين</th>
                    <th className="p-4 font-bold whitespace-nowrap">الخصومات</th>
                    <th className="p-3 font-bold text-center whitespace-nowrap admin-table-sticky-actions border-r border-[var(--border-color)]">خيارات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {filteredTeachers.map((t: any) => {
                    const planName = t.teacher_subscription?.plan?.name || 'Starter';
                    const billing = t.teacher_subscription?.billing_period === 'annual' ? 'سنوي' : t.teacher_subscription?.billing_period === 'semi_annual' ? 'نصف سنوي' : t.teacher_subscription?.billing_period === 'quarterly' ? '3 أشهر' : 'شهري';
                    const subStatus = t.teacher_subscription?.status || 'Active';
                    const payStatus = t.teacher_subscription?.payment_status || 'Pending';
                    const remainingDays = t.teacher_subscription ? t.teacher_subscription.remaining_days : 0;
                    const totalCodes = t.teacher_subscription ? t.teacher_subscription.total_codes : 50;
                    const usedCodes = t.teacher_subscription ? t.teacher_subscription.used_codes : 0;
                    const remainingCodes = t.teacher_subscription ? t.teacher_subscription.remaining_codes : 50;
                    const totalStorage = t.teacher_subscription ? t.teacher_subscription.total_storage_gb : 10;
                    const usedStorageGb = t.teacher_subscription ? (t.teacher_subscription.used_storage_bytes / (1024 * 1024 * 1024)).toFixed(2) : '0.00';
                    const storagePct = t.teacher_subscription ? t.teacher_subscription.storage_percentage : 0;

                    return (
                      <tr key={t.id} className="hover:bg-[var(--bg-color)]/20 transition-colors text-xs">
                        {/* Avatar & Name */}
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={t.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                              alt={t.name}
                              className="h-10 w-10 object-cover rounded-full border border-[var(--border-color)] bg-slate-800"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'
                              }}
                            />
                            <div className="space-y-0.5 text-right">
                              <div className="text-[var(--text-color)] font-bold">{t.name}</div>
                              <div className="text-[10px] text-[var(--text-secondary)] font-light">{t.email}</div>
                            </div>
                          </div>
                        </td>

                        {/* Subject & Phone */}
                        <td className="p-4">
                          <div className="font-bold text-[var(--primary-color)]">{getSubjectTranslation(t.subject)}</div>
                          <div className="text-[10px] text-[var(--text-secondary)] font-light mt-0.5">{t.phone}</div>
                        </td>

                        {/* Current Plan */}
                        <td className="p-4 font-bold text-[var(--text-color)]">
                          {planName}
                        </td>

                        {/* Billing Cycle */}
                        <td className="p-4 text-[var(--text-color)] font-medium">
                          {billing}
                        </td>

                        {/* Subscription Status badge */}
                        <td className="p-4">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[9px] font-bold border ${
                            subStatus.toLowerCase() === 'active'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-[var(--success-color)]'
                              : subStatus.toLowerCase() === 'expiring soon'
                              ? 'bg-amber-500/10 border-amber-500/20 text-[var(--warning-color)]'
                              : 'bg-rose-500/10 border-rose-500/20 text-[var(--danger-color)]'
                          }`}>
                            {subStatus === 'Active' ? 'نشط' : subStatus === 'Expired' ? 'منتهي' : subStatus === 'Suspended' ? 'موقف' : subStatus}
                          </span>
                        </td>

                        {/* Payment Status badge */}
                        <td className="p-4">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[9px] font-bold border ${
                            payStatus.toLowerCase() === 'paid'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-[var(--success-color)]'
                              : payStatus.toLowerCase() === 'pending'
                              ? 'bg-amber-500/10 border-amber-500/20 text-[var(--warning-color)]'
                              : 'bg-rose-500/10 border-rose-500/20 text-[var(--danger-color)]'
                          }`}>
                            {payStatus === 'Paid' ? 'مدفوعة' : payStatus === 'Pending' ? 'معلقة' : 'غير مدفوعة'}
                          </span>
                        </td>

                        {/* Active Students */}
                        <td className="p-4 font-bold text-[var(--text-color)]">
                          {usedCodes} طالب
                        </td>

                        {/* Remaining Capacity */}
                        <td className="p-4">
                          <div>
                            <span className="font-bold text-[var(--text-color)]">{remainingCodes}</span>
                            <span className="text-[10px] text-[var(--text-secondary)] font-light"> من {totalCodes}</span>
                          </div>
                        </td>

                        {/* Storage */}
                        <td className="p-4">
                          <div className="space-y-1 w-24">
                            <div className="flex justify-between text-[9px] text-[var(--text-secondary)]">
                              <span>{usedStorageGb} GB</span>
                              <span>من {totalStorage}</span>
                            </div>
                            <div className="w-full bg-[var(--bg-color)] rounded-full h-1">
                              <div 
                                className="bg-[var(--primary-color)] h-1 rounded-full animate-pulse-glow" 
                                style={{ width: `${Math.min(100, storagePct || 0)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Discount Status */}
                        <td className="p-4">
                          {t.discounted_courses_count > 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[9px] border font-bold bg-emerald-500/10 border-emerald-500/20 text-brand-success">
                              مفعل ({t.discounted_courses_count})
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[9px] border font-bold bg-[var(--bg-color)] border-[var(--border-color)] text-[var(--text-secondary)]">
                              غير نشط
                            </span>
                          )}
                        </td>

                        {/* Actions menu dropdown (Sticky inset-inline-end — always visible and clickable) */}
                        <td className="p-2.5 whitespace-nowrap admin-table-sticky-actions border-r border-[var(--border-color)]">
                          <div className="flex justify-center items-center gap-1.5 flex-nowrap">
                            <button
                              type="button"
                              onClick={() => handleEditClick(t)}
                              title="تعديل بيانات المعلم"
                              aria-label={`تعديل بيانات ${t.name}`}
                              className="hidden 2xl:inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] hover:bg-brand-primary/10 rounded-xl text-[var(--text-secondary)] hover:text-brand-primary cursor-pointer transition-all text-xs font-bold shrink-0"
                            >
                              <Edit3 className="w-4 h-4 text-amber-500 shrink-0" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              data-teacher-actions-trigger
                              aria-haspopup="menu"
                              aria-expanded={activeDropdownTeacherId === t.id}
                              aria-label={`خيارات المعلم ${t.name}`}
                              title="المزيد من الخيارات"
                              onClick={(e) => handleDropdownToggle(e, t, 'desktop')}
                              className={`inline-flex items-center justify-center w-10 h-10 min-w-[40px] min-h-[40px] shrink-0 rounded-xl border transition-all cursor-pointer ${
                                activeDropdownTeacherId === t.id
                                  ? 'bg-brand-primary/15 border-brand-primary/40 text-brand-primary'
                                  : 'bg-[var(--bg-color)]/60 border-[var(--border-color)] text-[var(--text-color)] hover:bg-brand-primary/10 hover:border-brand-primary/30 hover:text-brand-primary'
                              }`}
                            >
                              <MoreVertical className="w-5 h-5 shrink-0" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Grid View */}
          <div data-teachers-cards className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:hidden">
            {filteredTeachers.map((t: any) => {
              const planName = t.teacher_subscription?.plan?.name || 'Starter';
              const billing = t.teacher_subscription?.billing_period === 'annual' ? 'سنوي' : t.teacher_subscription?.billing_period === 'semi_annual' ? 'نصف سنوي' : t.teacher_subscription?.billing_period === 'quarterly' ? '3 أشهر' : 'شهري';
              const subStatus = t.teacher_subscription?.status || 'Active';
              const payStatus = t.teacher_subscription?.payment_status || 'Pending';
              const remainingDays = t.teacher_subscription ? t.teacher_subscription.remaining_days : 0;
              const totalCodes = t.teacher_subscription ? t.teacher_subscription.total_codes : 50;
              const usedCodes = t.teacher_subscription ? t.teacher_subscription.used_codes : 0;
              const totalStorage = t.teacher_subscription ? t.teacher_subscription.total_storage_gb : 10;
              const usedStorageGb = t.teacher_subscription ? (t.teacher_subscription.used_storage_bytes / (1024 * 1024 * 1024)).toFixed(2) : '0.00';
              const storagePct = t.teacher_subscription ? t.teacher_subscription.storage_percentage : 0;

              return (
                <div key={t.id} className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl p-6 space-y-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center gap-4">
                    <img
                      src={t.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                      alt={t.name}
                      className="h-14 w-14 object-cover rounded-full border border-[var(--border-color)] bg-slate-800"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'
                      }}
                    />
                    <div className="space-y-1">
                      <h3 className="text-base font-extrabold text-[var(--text-color)]">{t.name}</h3>
                      <p className="text-xs text-[var(--text-secondary)]">{t.email}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] bg-[var(--primary-color)]/10 text-[var(--primary-color)] px-2 py-0.5 rounded font-bold">
                          {getSubjectTranslation(t.subject)}
                        </span>
                        <button
                          onClick={() => handleToggleStatus(t)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                            t.approval_status === 'approved'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-brand-success'
                              : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
                          }`}
                        >
                          {t.approval_status === 'approved' ? 'نشط' : t.approval_status === 'pending' ? 'قيد المراجعة' : t.approval_status === 'rejected' ? 'مرفوض' : 'معطل'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[var(--border-color)] pt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[var(--text-secondary)] block">الباقة:</span>
                      <span className="font-bold text-[var(--text-color)]">{planName} ({billing})</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">تاريخ الانتهاء:</span>
                      <span className="font-bold text-[var(--text-color)]">
                        {t.teacher_subscription?.end_date ? new Date(t.teacher_subscription.end_date).toLocaleDateString('ar-EG') : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">الحالة / السداد:</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${
                          subStatus.toLowerCase() === 'active' ? 'bg-emerald-500/10 border-emerald-500/20 text-[var(--success-color)]' : 'bg-rose-500/10 border-rose-500/20 text-[var(--danger-color)]'
                        }`}>
                          {subStatus === 'Active' ? 'نشط' : subStatus}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${
                          payStatus.toLowerCase() === 'paid' ? 'bg-emerald-500/10 border-emerald-500/20 text-[var(--success-color)]' : 'bg-amber-500/10 border-amber-500/20 text-[var(--warning-color)]'
                        }`}>
                          {payStatus === 'Paid' ? 'مدفوعة' : payStatus}
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)] block">المتبقي:</span>
                      <span className="font-bold text-[var(--warning-color)]">{remainingDays} يوم</span>
                    </div>
                  </div>

                  <div className="border-t border-[var(--border-color)] pt-3 space-y-2.5 text-xs">
                    {/* Student Capacity */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--text-secondary)]">
                        <span>الطلاب النشطون: <strong className="text-[var(--text-color)]">{usedCodes}</strong></span>
                        <span>سعة الأكواد: {totalCodes}</span>
                      </div>
                      <div className="w-full bg-[var(--bg-color)] rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="bg-[var(--primary-color)] h-1.5 rounded-full" 
                          style={{ width: `${Math.min(100, (usedCodes / totalCodes) * 100)}%` }}
                        />
                      </div>
                    </div>

                    {/* Video Storage */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--text-secondary)]">
                        <span>الفيديو المستخدم: <strong className="text-[var(--text-color)]">{usedStorageGb} GB</strong></span>
                        <span>السعة: {totalStorage} GB</span>
                      </div>
                      <div className="w-full bg-[var(--bg-color)] rounded-full h-1.5 overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-1.5 rounded-full" 
                          style={{ width: `${Math.min(100, storagePct)}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actions mobile panel dropdown */}
                  <div className="border-t border-[var(--border-color)] pt-3 flex flex-wrap gap-2 justify-end relative">
                    <button
                      onClick={() => handleViewTeacherClick(t)}
                      className="px-2.5 py-1.5 bg-[var(--bg-color)] border border-[var(--border-color)] text-[var(--text-color)] rounded-lg text-xs font-bold hover:bg-[var(--border-color)] transition-all cursor-pointer"
                    >
                      عرض الملف
                    </button>
                    <button
                      onClick={() => handleEditClick(t)}
                      className="px-2.5 py-1.5 bg-[var(--bg-color)] border border-[var(--border-color)] text-[var(--text-color)] rounded-lg text-xs font-bold hover:bg-[var(--border-color)] transition-all cursor-pointer"
                    >
                      تعديل
                    </button>
                    <button
                      onClick={(e) => handleDropdownToggle(e, t, 'mobile')}
                      className="px-2.5 py-1.5 bg-[var(--bg-color)] border border-[var(--border-color)] text-[var(--text-secondary)] rounded-lg text-xs font-bold hover:bg-[var(--border-color)] transition-all cursor-pointer flex items-center gap-1"
                    >
                      <span>المزيد</span>
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ==========================================================================
          MODALS & OVERLAYS
          ========================================================================== */}

      {/* 1. Add/Edit Teacher Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="absolute inset-0 z-40" onClick={() => setShowAddForm(false)} />
          <div className="relative bg-[var(--card-bg)] border border-[var(--border-color)] rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl z-50 text-right overflow-hidden">
            
            {/* Modal Header (Fixed) */}
            <div className="px-6 py-4 border-b border-[var(--border-color)] shrink-0 flex items-center justify-between bg-[var(--card-bg)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 flex items-center justify-center text-brand-primary shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[var(--text-color)]">
                    {editTeacher ? 'تعديل بيانات المعلم' : 'إضافة حساب معلم جديد'}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {editTeacher ? `تعديل الملف الشخصي لـ ${name || editTeacher.name}` : 'إدخال بيانات المعلم الجديد في المنصة'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-color)] hover:bg-[var(--bg-color)] transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            {/* Form Container (Wraps scrollable body and fixed footer) */}
            <form onSubmit={handleSaveTeacher} className="flex-1 flex flex-col overflow-hidden text-right">
              
              {/* Modal Body (Scrollable) */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
              
              {/* Profile Image Section */}
              <div className="bg-[var(--bg-color)]/60 border border-[var(--border-color)] p-4 rounded-2xl">
                <label className="text-xs font-bold block text-[var(--text-color)] mb-3">
                  الصورة الشخصية للمعلم
                </label>
                <div className="flex items-center gap-4">
                  {/* Avatar Preview */}
                  <div className="relative h-20 w-20 shrink-0 rounded-2xl border-2 border-brand-primary/20 overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center shadow-sm">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={name || 'Teacher Avatar'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400">
                        <User className="w-8 h-8 opacity-50" />
                        <span className="text-[9px] mt-1 font-medium">بدون صورة</span>
                      </div>
                    )}
                    {uploading && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center gap-1 text-white">
                        <Loader2 className="w-5 h-5 animate-spin text-brand-primary" />
                        <span className="text-[8px] font-bold">جاري الرفع</span>
                      </div>
                    )}
                  </div>

                  {/* Avatar Actions & Hint */}
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="teacher-avatar-input"
                        className="px-3.5 py-2 bg-brand-primary/10 hover:bg-brand-primary/20 text-brand-primary border border-brand-primary/30 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{avatar ? 'تغيير الصورة' : 'رفع صورة'}</span>
                      </label>
                      <input
                        id="teacher-avatar-input"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarChange}
                        disabled={uploading}
                        className="hidden"
                      />
                      {avatar && (
                        <button
                          type="button"
                          onClick={() => setAvatar('')}
                          className="px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 border border-rose-500/20 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>إزالة</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      الصيغ المدعومة: JPG, PNG, WEBP. الحد الأقصى 5 ميجابايت. يُفضل استخدام صورة مربعة واضحة.
                    </p>
                  </div>
                </div>
              </div>

              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                  <span>اسم المعلم بالكامل</span>
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="أ. محمد علي..."
                  className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs font-medium text-[var(--text-color)] placeholder:text-[var(--text-secondary)]/50 focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all"
                />
              </div>

              {/* Phone Number */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                  <span>رقم الهاتف / الواتساب</span>
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010XXXXXXXX"
                  className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs font-medium text-[var(--text-color)] placeholder:text-[var(--text-secondary)]/50 focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all text-right"
                />
              </div>

              {/* Teaching Mode */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                  <span>نظام التدريس</span>
                  <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'online', label: 'أونلاين فقط' },
                    { key: 'center', label: 'سنتر فقط' },
                    { key: 'both', label: 'أونلاين + سنتر' },
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.key}
                      onClick={() => setTeachingMode(mode.key)}
                      className={`py-2.5 px-3 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        teachingMode === mode.key
                          ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-xs'
                          : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-color)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sector selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)]">القطاع التعليمي</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSector('school')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      selectedSector === 'school'
                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-xs'
                        : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-color)]'
                    }`}
                  >
                    🏫 التعليم المدرسي
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSector('university')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      selectedSector === 'university'
                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-xs'
                        : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-color)]'
                    }`}
                  >
                    🎓 التعليم الجامعي
                  </button>
                </div>
              </div>

              {/* Subjects */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                    <span>{selectedSector === 'university' ? 'المواد الجامعية التي يدرسها الدكتور' : 'المواد العلمية للمعلم'}</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                    تم اختيار {selectedSubjects.length} مادة
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border border-[var(--border-color)] p-3 rounded-2xl bg-[var(--bg-color)]/40 max-h-48 overflow-y-auto">
                  {availableModalSubjects.map((s) => {
                    const isChecked = selectedSubjects.includes(s.key)
                    return (
                      <button
                        type="button"
                        key={s.key}
                        onClick={() => {
                          setSelectedSubjects(prev =>
                            prev.includes(s.key)
                              ? prev.filter(x => x !== s.key)
                              : [...prev, s.key]
                          )
                        }}
                        className={`p-2 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isChecked
                            ? 'border-brand-primary bg-brand-primary text-white shadow-xs'
                            : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-slate-400 bg-[var(--card-bg)]'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{s.val}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Grades */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                    <span>{selectedSector === 'university' ? 'الفرق الجامعية التي يدرس لها الدكتور' : 'المراحل الدراسية التي يدرسها المعلم'}</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                    تم اختيار {selectedGrades.length} {selectedSector === 'university' ? 'فرقة' : 'مرحلة'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 border border-[var(--border-color)] p-3 rounded-2xl bg-[var(--bg-color)]/40 max-h-48 overflow-y-auto">
                  {availableModalGrades.map((g) => {
                    const isChecked = selectedGrades.includes(g.key)
                    return (
                      <button
                        type="button"
                        key={g.key}
                        onClick={() => handleGradeToggle(g.key)}
                        className={`p-2 text-center text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isChecked
                            ? 'border-brand-primary bg-brand-primary text-white shadow-xs'
                            : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-slate-400 bg-[var(--card-bg)]'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{g.val}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Experience */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)] flex items-center gap-1">
                  <span>سنوات الخبرة والمسمى المهني</span>
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="مثال: خبرة 10 سنوات بوزارة التربية والتعليم..."
                  className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs font-medium text-[var(--text-color)] placeholder:text-[var(--text-secondary)]/50 focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all"
                />
              </div>

              {/* Bio */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--text-color)]">
                  النبذة التعريفية للملف الشخصي (Bio)
                </label>
                <textarea
                  rows={3}
                  value={bio || ''}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="نبذة مبسطة تظهر للطلاب وأولياء الأمور في الصفحة العامة للمدرس..."
                  className="w-full bg-[var(--bg-color)] border border-[var(--border-color)] rounded-xl p-3.5 text-xs font-medium text-[var(--text-color)] placeholder:text-[var(--text-secondary)]/50 focus:border-brand-primary focus:ring-1 focus:ring-brand-primary outline-none transition-all resize-y"
                />
              </div>

              {/* Account Status */}
              {editTeacher && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--text-color)]">
                    حالة الحساب
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatus('active')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        status === 'active'
                          ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 shadow-xs'
                          : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-color)]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>نشط ومفعل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus('disabled')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        status === 'disabled'
                          ? 'bg-rose-500/10 border-rose-500 text-rose-600 shadow-xs'
                          : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-color)]'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>معطل وموقوف</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

              {/* Modal Footer (Fixed) */}
              <div className="px-6 py-4 border-t border-[var(--border-color)] shrink-0 flex items-center justify-between bg-[var(--card-bg)]">
                <div className="text-xs text-[var(--text-secondary)]">
                  {editTeacher && (
                    <span className="font-mono text-[11px]">معرف المعلم: #{editTeacher.id}</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-5 py-2.5 bg-[var(--bg-color)] border border-[var(--border-color)] text-xs font-bold rounded-xl cursor-pointer text-[var(--text-color)] hover:bg-[var(--border-color)] transition-all"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="px-6 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 transition-all flex items-center gap-2 shadow-sm"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جاري الحفظ...</span>
                      </>
                    ) : (
                      <span>{editTeacher ? 'حفظ التعديلات' : 'إضافة المعلم'}</span>
                    )}
                  </button>
                </div>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* 2. Admin resets teacher password modal */}
      {resetPasswordTeacher && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="absolute inset-0 bg-black/10 z-40" onClick={() => setResetPasswordTeacher(null)} />
          <form onSubmit={submitResetPassword} className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-sm w-full space-y-6 shadow-2xl z-50">
            <h3 className="text-lg font-black text-slate-200 flex items-center gap-2 border-b border-[var(--border-color)] pb-3">
              <KeyRound className="h-5 w-5 text-brand-primary" />
              <span>إعادة تعيين كلمة المرور</span>
            </h3>
            <p className="text-xs text-slate-400 font-light leading-relaxed">
              اكتب كلمة المرور الجديدة للمعلم <span className="font-bold text-brand-primary">"{resetPasswordTeacher.name}"</span>. 
              سيتم فرض تغيير كلمة المرور عليه في تسجيل الدخول القادم.
            </p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">كلمة المرور الجديدة</label>
              <input
                type="text"
                required
                value={newPasswordVal}
                onChange={(e) => setNewPasswordVal(e.target.value)}
                placeholder="••••••"
                className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-brand-primary font-mono text-left"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setResetPasswordTeacher(null)}
                className="px-4 py-2 bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] text-xs rounded-xl cursor-pointer text-slate-300"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={resettingPassword}
                className="px-5 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {resettingPassword ? 'جاري الحفظ...' : 'حفظ كلمة المرور'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. Delete Teacher Modal with Warning & Options */}
      {deleteTeacherItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="absolute inset-0 bg-black/10 z-40" onClick={() => setDeleteTeacherItem(null)} />
          <div className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-md w-full space-y-6 shadow-2xl z-50 text-right">
            <h3 className="text-lg font-black text-slate-200 flex items-center gap-2 border-b border-[var(--border-color)] pb-3">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              <span>تأكيد حذف حساب المعلم</span>
            </h3>

            <p className="text-xs text-slate-300 font-light leading-relaxed">
              هل أنت متأكد من رغبتك في حذف حساب المعلم <span className="font-bold text-rose-500">"{deleteTeacherItem.name}"</span>؟ هذا الإجراء لا يمكن التراجع عنه.
            </p>

            {/* Warn if teacher has courses */}
            {deleteTeacherItem.courses_count > 0 && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/25 rounded-2xl space-y-4">
                <div className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" />
                  <span>تنبيه: هذا المعلم لديه {deleteTeacherItem.courses_count} كورسات مرتبطة!</span>
                </div>
                <p className="text-[10px] text-slate-400 font-light leading-normal">
                  يرجى تحديد الإجراء المناسب للتعامل مع هذه الكورسات قبل حذف المعلم:
                </p>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input 
                      type="radio" 
                      name="delete_action"
                      checked={deleteActionType === 'delete_all'}
                      onChange={() => setDeleteActionType('delete_all')}
                      className="accent-brand-primary"
                    />
                    <span>حذف المعلم وكافة الكورسات المرتبطة به.</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input 
                      type="radio" 
                      name="delete_action"
                      checked={deleteActionType === 'transfer'}
                      onChange={() => setDeleteActionType('transfer')}
                      className="accent-brand-primary"
                    />
                    <span>نقل الكورسات إلى معلم آخر ثم حذف الحساب.</span>
                  </label>
                </div>

                {deleteActionType === 'transfer' && (
                  <div className="space-y-1.5 pt-2">
                    <label className="text-[10px] font-bold text-slate-300 block">اختر المعلم البديل لنقل الكورسات إليه:</label>
                    <select
                      value={transferTeacherId}
                      onChange={(e) => setTransferTeacherId(e.target.value)}
                      className="w-full bg-slate-950 border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                    >
                      <option value="">اختر المعلم البديل...</option>
                      {teachers
                        .filter((t) => t.id !== deleteTeacherItem.id)
                        .map((t) => (
                          <option key={t.id} value={t.id}>{t.name} ({getSubjectTranslation(t.subject)})</option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTeacherItem(null)}
                className="px-4 py-2.5 bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] text-xs rounded-xl text-slate-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={submitDeleteTeacher}
                disabled={deletingTeacher}
                className="px-5 py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {deletingTeacher ? 'جاري الحذف...' : 'تأكيد الحذف النهائي'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. View Teacher Profile & Courses Modal */}
      {viewTeacherItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="absolute inset-0 bg-black/10 z-40" onClick={() => setViewTeacherItem(null)} />
          <div className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-2xl w-full space-y-6 shadow-2xl overflow-y-auto max-h-[90vh] z-50 text-right">
            
            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
              <h3 className="text-lg font-black text-slate-200">تفاصيل حساب المعلم ومراجعة الكورسات</h3>
              <button 
                onClick={() => setViewTeacherItem(null)} 
                className="p-1.5 hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {loadingProfile ? (
              <div className="flex justify-center py-12">
                <Loader2 className="animate-spin h-8 w-8 text-brand-primary" />
              </div>
            ) : teacherProfileData ? (
              <div className="space-y-6">
                
                {/* Profile Header */}
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-[rgba(255,255,255,0.005)] border border-[var(--border-color)] p-5 rounded-2xl">
                  <img
                    src={teacherProfileData.teacher.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                    alt={teacherProfileData.teacher.name}
                    className="h-16 w-16 object-cover rounded-full border border-brand-primary bg-slate-800"
                  />
                  <div className="space-y-1 text-center sm:text-right">
                    <h4 className="font-black text-base text-slate-200">{teacherProfileData.teacher.name}</h4>
                    <div className="text-xs text-brand-primary font-bold">مدرس {getSubjectTranslation(teacherProfileData.teacher.subject)}</div>
                    <div className="text-[10px] text-slate-400">{teacherProfileData.teacher.email} | {teacherProfileData.teacher.phone}</div>
                  </div>
                </div>

                {/* Bio & Experience */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400 font-bold block">الخبرة المهنية</span>
                    <p className="text-xs text-slate-200 leading-relaxed font-light">{teacherProfileData.teacher.experience || 'لا توجد بيانات خبرة مضافة.'}</p>
                  </div>
                  <div className="bg-slate-900/50 border border-slate-800 p-4 rounded-xl space-y-1">
                    <span className="text-[10px] text-slate-400 font-bold block">النبذة التعريفية (Bio)</span>
                    <p className="text-xs text-slate-300 leading-relaxed font-light">{teacherProfileData.teacher.bio || 'لا توجد نبذة مضافة.'}</p>
                  </div>
                </div>

                {/* Courses Listing */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1">
                    <BookOpen className="h-4 w-4 text-brand-primary" />
                    <span>الكورسات المسجلة باسم المعلم:</span>
                  </h4>

                  {teacherProfileData.courses.length === 0 ? (
                    <div className="text-center py-6 border border-slate-800 rounded-xl text-xs text-slate-400 font-light">لا توجد كورسات مضافة بعد.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {teacherProfileData.courses.map((course: any) => (
                        <div key={course.id} className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center gap-3">
                          <img 
                            src={course.cover_image || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=200'} 
                            alt={course.title} 
                            className="w-14 h-10 object-cover rounded shrink-0 bg-slate-800"
                          />
                          <div>
                            <h5 className="font-bold text-xs text-slate-200 line-clamp-1">{course.title}</h5>
                            <div className="flex gap-2 items-center text-[9px] text-slate-400 font-light mt-1">
                              <span>السعر: {course.price} ج.م</span>
                              <span>•</span>
                              <span className="text-brand-primary font-bold">
                                {course.is_published ? 'منشور' : 'مسودة'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            ) : (
              <div className="text-center py-6 text-xs text-rose-400 font-light">فشل تحميل البيانات.</div>
            )}

            <div className="flex justify-end pt-3">
              <button
                onClick={() => setViewTeacherItem(null)}
                className="px-6 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                إغلاق النافذة
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Generated Credentials Popup Modal */}
      {showCredentialsPopup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="absolute inset-0 bg-black/10 z-40" onClick={() => setShowCredentialsPopup(null)} />
          <div className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-sm w-full space-y-6 shadow-2xl text-center z-50">
            
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/25 rounded-full inline-block mb-2 text-brand-primary">
              <CheckCircle2 className="h-10 w-10 animate-bounce" />
            </div>

            <h3 className="text-lg font-black text-slate-200">تم إنشاء بيانات الدخول!</h3>
            
            <p className="text-xs text-slate-400 font-light leading-relaxed">
              انسخ البريد الإلكتروني وكلمة المرور المؤقتة التالية وأرسلها للمعلم لتسجيل دخوله وتغيير كلمته الشخصية.
            </p>

            <div className="space-y-3 bg-[rgba(0,0,0,0.2)] border border-[var(--border-color)] p-4 rounded-2xl text-xs text-right font-mono">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 select-none">البريد:</span>
                <span className="font-bold select-all text-slate-100">{showCredentialsPopup.email}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 select-none">كلمة المرور:</span>
                <span className="font-bold select-all text-brand-primary">{showCredentialsPopup.password}</span>
              </div>
            </div>

            <button
              onClick={() => setShowCredentialsPopup(null)}
              className="w-full py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              موافق (إغلاق)
            </button>

          </div>
        </div>
      )}

      {/* 5. Bulk Delete Teachers Modal */}
      {showBulkDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto">
          <div className="absolute inset-0 bg-black/10 z-40" onClick={() => { if (!bulkDeleting) setShowBulkDeleteModal(false); }} />
          <div className="relative bg-brand-card border border-[var(--border-color)] rounded-3xl p-8 max-w-md w-full space-y-6 shadow-2xl z-50 text-right">
            <h3 className="text-lg font-black text-red-500 flex items-center gap-2 border-b border-[var(--border-color)] pb-3">
              <AlertTriangle className="h-5 w-5 text-red-500 animate-pulse" />
              <span>تأكيد الإجراء الخطير: حذف جميع المعلمين</span>
            </h3>
            <div className="text-xs text-slate-300 font-bold leading-relaxed bg-red-500/10 p-4 border border-red-500/20 rounded-2xl">
              ⚠️ سيتم حذف جميع المعلمين نهائياً.
            </div>
            
            {/* Warning Box if courses exist */}
            {errorCourses.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/25 p-4 rounded-xl space-y-2 text-right">
                <div className="text-xs font-bold text-amber-500 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" />
                  <span>لا يمكن الحذف لوجود الكورسات النشطة التالية:</span>
                </div>
                <ul className="text-[10px] text-slate-300 list-disc list-inside space-y-1">
                  {errorCourses.map((c) => (
                    <li key={c.id}>
                      كورس: <span className="font-bold">{c.title}</span> (المعلم: {c.teacher_name})
                    </li>
                  ))}
                </ul>
                <p className="text-[9px] text-slate-400 font-light mt-1">
                  * لحذف المعلمين، يجب نقل هذه الكورسات أو حذفها أولاً.
                </p>
              </div>
            )}

            <p className="text-xs text-slate-400 font-light leading-relaxed">
              * سيتم حذف جميع حسابات المعلمين بالكامل.<br/>
              * سيتم حذف ملفاتهم الشخصية وعروض المواد بالكامل.<br/>
              * سيتم تصفير جميع الصلاحيات المعطاة لهم.<br/>
              * <strong>لن يتم حذف</strong> حسابات الطلاب أو المديرين.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                اكتب <span className="font-mono text-red-400 font-black">"DELETE TEACHERS"</span> للتأكيد.
              </label>
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder="DELETE TEACHERS"
                disabled={bulkDeleting}
                className="w-full bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-red-500 text-center font-black placeholder:font-light"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => {
                  setShowBulkDeleteModal(false);
                  setConfirmPhrase('');
                  setErrorCourses([]);
                }}
                className="px-4 py-2.5 bg-[rgba(255,255,255,0.02)] border border-[var(--border-color)] text-xs rounded-xl cursor-pointer text-slate-300 transition-all hover:bg-slate-800"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={confirmPhrase !== 'DELETE TEACHERS' || bulkDeleting || errorCourses.length > 0}
                onClick={async () => {
                  setBulkDeleting(true);
                  try {
                    await API.post('/admin/bulk/teachers');
                    useModalStore.getState().showToast('تم حذف جميع المعلمين بنجاح وبشكل آمن.', 'success');
                    setShowBulkDeleteModal(false);
                    setConfirmPhrase('');
                    fetchTeachers();
                  } catch (err: any) {
                    console.error(err);
                    if (err.response?.data?.error_type === 'courses_exist') {
                      setErrorCourses(err.response.data.courses || []);
                      useModalStore.getState().showToast('تنبيه: لا يمكن حذف المعلمين لوجود كورسات نشطة.', 'warning');
                    } else {
                      useModalStore.getState().showToast(err.response?.data?.message || 'فشل تنفيذ عملية الحذف.', 'error');
                    }
                  } finally {
                    setBulkDeleting(false);
                  }
                }}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-30 disabled:pointer-events-none text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5 transition-all shadow-lg shadow-red-600/10 hover:shadow-red-600/20"
              >
                {bulkDeleting ? (
                  <>
                    <Loader2 className="animate-spin h-3.5 w-3.5" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <span>تأكيد الحذف النهائي</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Dropdown Menu (Portal + Collision Detection + Keyboard Accessible) */}
      {activeDropdownTeacherId && dropdownPosition && activeTeacher && createPortal(
        <>
          {/* Backdrop for click away */}
          <div
            className="fixed inset-0 z-[1190] bg-transparent"
            aria-hidden="true"
            onClick={() => closeDropdown(false)}
          />
          <div
            ref={dropdownMenuRef}
            role="menu"
            tabIndex={-1}
            dir="rtl"
            data-teacher-actions-menu
            aria-label={`خيارات ${activeTeacher.name}`}
            style={{
              position: 'fixed',
              top: `${dropdownPosition.top}px`,
              left: `${dropdownPosition.left}px`,
              width: '232px',
              maxHeight: `${dropdownPosition.maxHeight}px`,
            }}
            className="bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl py-2 shadow-[0_20px_50px_rgba(0,0,0,0.45)] z-[1200] text-right overflow-y-auto focus:outline-none"
          >
            <div className="px-3.5 py-2 border-b border-[var(--border-color)] mb-1">
              <div className="text-[11px] font-black text-[var(--text-color)] truncate">{activeTeacher.name}</div>
              <div className="text-[10px] text-[var(--text-secondary)] truncate">{activeTeacher.email}</div>
            </div>
            <Link
              role="menuitem"
              to={`/admin/teachers/${activeTeacher.id}/subscription`}
              onClick={() => closeDropdown(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all"
            >
              <Award className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>عرض وإدارة الاشتراك</span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                handleEditClick(activeTeacher)
                closeDropdown(false)
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all text-right cursor-pointer"
            >
              <Edit3 className="w-4 h-4 text-amber-500 shrink-0" />
              <span>تعديل بيانات المعلم</span>
            </button>
            <Link
              role="menuitem"
              to={`/admin/teachers/${activeTeacher.id}/subscription?tab=payments`}
              onClick={() => closeDropdown(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all"
            >
              <DollarSign className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>سجل الدفع والفواتير</span>
            </Link>
            <Link
              role="menuitem"
              to={`/admin/teachers/${activeTeacher.id}/subscription?tab=usage`}
              onClick={() => closeDropdown(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all"
            >
              <HardDrive className="w-4 h-4 text-blue-500 shrink-0" />
              <span>تفاصيل الاستهلاك</span>
            </Link>
            <Link
              role="menuitem"
              to={`/admin/teacher-activity?teacher_id=${activeTeacher.id}`}
              onClick={() => closeDropdown(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all"
            >
              <Activity className="w-4 h-4 text-brand-primary shrink-0" />
              <span>سجل ومراقبة النشاط</span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                handleResetPasswordClick(activeTeacher)
                closeDropdown(false)
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--text-color)] hover:bg-[var(--bg-color)] focus:bg-[var(--bg-color)] focus:outline-none transition-all text-right cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-purple-500 shrink-0" />
              <span>إعادة تعيين كلمة المرور</span>
            </button>
            <div className="border-t border-[var(--border-color)] my-1.5" role="separator" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                handleDeleteTeacherClick(activeTeacher)
                closeDropdown(false)
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[var(--danger-color)] hover:bg-rose-500/10 focus:bg-rose-500/10 focus:outline-none transition-all text-right cursor-pointer"
            >
              <Trash2 className="w-4 h-4 text-[var(--danger-color)] shrink-0" />
              <span>حذف حساب المعلم</span>
            </button>
          </div>
        </>,
        document.body
      )}

    </div>
  )
}
