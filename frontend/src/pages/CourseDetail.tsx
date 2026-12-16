import React from 'react'
import { useParams, useNavigate, Link, useSearchParams, useLocation } from 'react-router-dom'
import API from '../services/api'
import { useAuthStore } from '../store/authStore'
import { useModalStore } from '../store/modalStore'
import { ChevronDown, Play, FileText, CheckCircle, Lock, Wallet, Calendar, ArrowRight, ArrowLeft, Video, BookOpen, HelpCircle, ClipboardList, Clock, Eye, Award, X } from 'lucide-react'
import SEO from '../components/SEO'
import { checkExamAvailability } from '../utils/exam'
import PurchaseModal from '../components/PurchaseModal'
import { getCourseDisplayPrice } from '../utils/pricing'
import LessonViewer from './student/LessonViewer'
import ExamPlayer from './student/ExamPlayer'
import ExamResults from './student/ExamResults'
import { formatDurationArabic, formatWatchedTimeArabic } from '../utils/video'
import { useTaxonomyStore } from '../store/taxonomyStore'
import {
  toArabicNumerals,
  formatCurrencyEGP,
  formatSubjectName,
  formatGradeName,
  isIncompleteOrTestCourse,
} from '../utils/formatters'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { SafeAvatar, SafeCourseCover } from '../components/ui/MediaPlaceholders'
import { SITE_URL, BRAND_FULL_AR, toAbsoluteUrl } from '../config/site'

interface CourseItem {
  id: number
  title: string
  slug?: string
  description: string
  cover_image: string
  price: string
  grade: string
  subject: string
  availability?: 'online' | 'center' | 'both'
  is_bundle?: boolean
  enable_discount?: boolean
  discount_type?: 'percentage' | 'fixed' | null
  discount_value?: number | null
  final_price?: number | null
  bundle_original_price?: number | string | null
  bundle_savings?: number | string | null
  teacher: {
    id: number
    name: string
    avatar?: string
    subject: string
    slug?: string
  }
  created_at?: string
  updated_at?: string
  last_content_updated_at?: string
}

export function formatArabicDateTime(dateString?: string | null): string {
  if (!dateString) return ''
  try {
    const date = new Date(dateString)
    if (isNaN(date.getTime())) return ''

    const dateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      timeZone: 'Africa/Cairo',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

    const timeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })

    return `${dateFormatter.format(date)} - ${timeFormatter.format(date)}`
  } catch (e) {
    return ''
  }
}

interface VideoDetail {
  id: number
  title: string
  duration_seconds?: number
  duration_text?: string
  is_locked: boolean
  video_url?: string | null
  bunny_id?: string | null
  progress?: {
    views_used: number
    watched_seconds: number
    watched_percentage: number
    completed: boolean
    last_position_seconds: number
    last_watched_at: string | null
    views_allowed: number
    views_remaining: number
    status: string
  }
}

interface PdfDetail {
  id: number
  title: string
  is_locked: boolean
  file_path?: string | null
  page_count?: number | null
  file_size?: string | null
  progress?: {
    open_count: number
    last_opened_at: string | null
    status: string
  }
}

interface ExamDetail {
  id: number
  title: string
  type: 'quiz' | 'homework' | 'monthly_exam'
  is_locked: boolean
  time_limit_minutes?: number | null
  homework_type?: string
  questions_count?: number
  max_score?: number
  passing_score?: number
  max_attempts?: number
  open_date?: string | null
  close_date?: string | null
  progress?: {
    attempts_used: number
    attempts_remaining: number
    last_attempt_status: string | null
    score: number | null
    status: string
  }
}

interface LessonItem {
  id: number
  title: string
  description: string
  order: number
  videos_count: number
  pdfs_count: number
  exams_count: number
  is_locked: boolean
  videos?: VideoDetail[]
  pdfs?: PdfDetail[]
  exams?: ExamDetail[]
  course_id?: number | null
  package_id?: number | null
  matching_package_id?: number | null
}

interface UnitItem {
  id: number
  title: string
  order: number
  lessons: LessonItem[]
  child_course_id?: number | null
  child_course_title?: string | null
}

interface PackageItem {
  id: number
  title: string
  price: string
  description?: string
  cover_image?: string
  package_thumbnail?: string
  lessons_count?: number
  original_lessons_total?: number
  discount?: number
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

const GRADES_TRANSLATION: Record<string, string> = {
  first_preparatory: 'الصف الأول الإعدادي',
  second_preparatory: 'الصف الثاني الإعدادي',
  third_preparatory: 'الصف الثالث الإعدادي',
  first_secondary: 'الصف الأول الثانوي',
  second_secondary: 'الصف الثاني الثانوي',
  third_secondary: 'الصف الثالث الثانوي',
}

interface LastWatched {
  video_id: number
  video_title: string
  lesson_title: string
  last_position_seconds: number
  formatted_time: string
}

export default function CourseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { isLoggedIn, user, updateUser } = useAuthStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const packageId = searchParams.get('package_id')
  const lessonId = searchParams.get('lesson_id')
  const videoId = searchParams.get('video_id')
  const pdfId = searchParams.get('pdf_id')
  const examId = searchParams.get('exam_id')
  const showResult = searchParams.get('show_result') === 'true'

  // States
  const [course, setCourse] = React.useState<CourseItem | null>(null)
  const [units, setUnits] = React.useState<UnitItem[]>([])
  const [childCourses, setChildCourses] = React.useState<any[]>([])
  const [packages, setPackages] = React.useState<PackageItem[]>([])
  const [isEnrolled, setIsEnrolled] = React.useState(false)
  const [lastWatched, setLastWatched] = React.useState<LastWatched | null>(null)
  const [availabilityMessage, setAvailabilityMessage] = React.useState<string | null>(null)
  const [viewLimitExceeded, setViewLimitExceeded] = React.useState(false)
  const [viewLimitMessage, setViewLimitMessage] = React.useState<string | null>(null)
  const [viewLimitDetails, setViewLimitDetails] = React.useState<any>(null)
  const [rechargeCode, setRechargeCode] = React.useState('')
  const { submitting: redeemingCode, run: runRedeemCode } = useSubmitGuard({ keyPrefix: 'course_redeem' })
  
  const [loading, setLoading] = React.useState(true)
  const [purchasing, setPurchasing] = React.useState(false)
  const [purchaseError, setPurchaseError] = React.useState<string | null>(null)
  const [purchaseSuccess, setPurchaseSuccess] = React.useState<string | null>(null)
  
  const [purchaseModalOpen, setPurchaseModalOpen] = React.useState(false)
  const [purchaseTarget, setPurchaseTarget] = React.useState<{ type: 'course' | 'package', itemId: number | string, title: string, price: string | number } | null>(null)
  const [activeCourseTab, setActiveCourseTab] = React.useState<'about' | 'forum' | 'exams'>('about')

  const { getSubjectName, getGradeName, stages, grades, fetchTaxonomy } = useTaxonomyStore()

  React.useEffect(() => {
    fetchTaxonomy()
  }, [fetchTaxonomy])

  const coursePath = React.useMemo(() => {
    if (!course) return null
    const gradeName = getGradeName(course.grade) || GRADES_TRANSLATION[course.grade] || course.grade
    const subjectName = getSubjectName(course.subject) || SUBJECTS_TRANSLATION[course.subject] || course.subject
    const gradeObj = (grades || []).find(g => g.slug === course.grade)
    const stageObj = (stages || []).find(s => s.id === gradeObj?.stage_id)
    const isUni = gradeObj?.level_type === 'university_year' || stageObj?.sector === 'university'
    const sectorName = isUni ? '🎓 التعليم الجامعي' : '🏫 التعليم المدرسي'
    const stageName = stageObj?.name || (isUni ? 'المرحلة الجامعية' : 'المرحلة الدراسية')

    return {
      sectorName,
      stageName,
      gradeName,
      subjectName,
      isUni
    }
  }, [course, getSubjectName, getGradeName, stages, grades])
  
  // Accordion state (maps unit_id to boolean)
  const [expandedUnits, setExpandedUnits] = React.useState<Record<number, boolean>>({})
  const videoViewerRef = React.useRef<HTMLDivElement | null>(null)
  const [videoScrollTrigger, setVideoScrollTrigger] = React.useState(0)

  // Expanded content items (maps 'video-id', 'pdf-id', or 'exam-id' to boolean)
  const [expandedContentItems, setExpandedContentItems] = React.useState<Record<string, boolean>>({})

  const toggleContentItem = (key: string) => {
    setExpandedContentItems((prev) => ({
      ...prev,
      [key]: !prev[key]
    }))
  }

  // Authoritative Single Source of Truth for Selected Video and Active Lesson
  const [activeLessonId, setActiveLessonId] = React.useState<number | null>(
    lessonId ? Number(lessonId) : null
  );
  const [activeVideoId, setActiveVideoId] = React.useState<number | null>(
    videoId ? Number(videoId) : null
  );
  const [selectedVideo, setSelectedVideo] = React.useState<any | null>(null);

  const findVideoInUnits = React.useCallback((targetId: number) => {
    for (const unit of units) {
      if (unit.lessons) {
        for (const lesson of unit.lessons) {
          const found = lesson.videos?.find((v: any) => v.id === targetId);
          if (found) return { video: found, lesson };
        }
      }
    }
    return null;
  }, [units]);

  const effectiveVideoId = activeVideoId ?? (videoId ? Number(videoId) : null);
  const effectiveLessonId = activeLessonId ?? (lessonId ? Number(lessonId) : (effectiveVideoId ? findVideoInUnits(effectiveVideoId)?.lesson.id ?? null : null));

  // Sync state when URL searchParams change externally (back/forward navigation or direct links)
  React.useEffect(() => {
    const paramVideoId = videoId ? Number(videoId) : null;
    const paramLessonId = lessonId ? Number(lessonId) : null;

    if (paramVideoId !== null && paramVideoId !== activeVideoId) {
      setActiveVideoId(paramVideoId);
    } else if (paramVideoId === null && activeVideoId !== null && !selectedVideo) {
      setActiveVideoId(null);
    }

    if (paramLessonId !== null && paramLessonId !== activeLessonId) {
      setActiveLessonId(paramLessonId);
    } else if (paramLessonId === null && activeLessonId !== null && !paramVideoId) {
      setActiveLessonId(null);
    }
  }, [videoId, lessonId]);

  // Synchronize selectedVideo and auto-resolve lesson if only videoId was present
  React.useEffect(() => {
    if (effectiveVideoId && units.length > 0) {
      const match = findVideoInUnits(effectiveVideoId);
      if (match) {
        if (!selectedVideo || selectedVideo.id !== match.video.id) {
          setSelectedVideo(match.video);
        }
        if (!activeLessonId) {
          setActiveLessonId(match.lesson.id);
        }
      }
    } else if (!effectiveVideoId) {
      if (selectedVideo) setSelectedVideo(null);
    }
  }, [effectiveVideoId, units, findVideoInUnits, activeLessonId, selectedVideo]);

  const handlePlayVideo = (vid: any, targetLessonId?: number, e?: React.SyntheticEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (vid.is_locked) {
      useModalStore.getState().showToast("هذا الكورس مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى.", "warning");
      return;
    }

    const resolvedLessonId = Number(targetLessonId) || (vid.id ? findVideoInUnits(vid.id)?.lesson.id : null);
    if (!resolvedLessonId) {
      console.warn('[CourseDetail] Could not resolve lesson ID for video:', vid.id);
      return;
    }

    // 1. Immediately and synchronously update local state (Single Source of Truth)
    setActiveLessonId(resolvedLessonId);
    setActiveVideoId(vid.id);
    setSelectedVideo(vid);
    setVideoScrollTrigger((prev) => prev + 1);

    // 2. Synchronize URL searchParams
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('video_id', vid.id.toString());
      next.set('lesson_id', resolvedLessonId.toString());
      next.delete('pdf_id');
      next.delete('exam_id');
      next.delete('show_result');
      return next;
    }, { replace: true });
  };

  const renderStatusBadge = (status: string, type: 'video' | 'pdf' | 'exam' | 'homework') => {
    let label = '';
    let colorClass = '';

    switch (status) {
      case 'completed':
      case 'submitted':
        label = type === 'video' ? 'مكتمل' : (type === 'pdf' ? 'تم فتحه' : 'تم التسليم');
        colorClass = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25';
        break;
      case 'in_progress':
        label = type === 'video' ? 'قيد المشاهدة' : 'جاري الحل';
        colorClass = 'bg-amber-500/10 text-amber-400 border-amber-500/25';
        break;
      case 'graded':
        label = type === 'homework' ? 'تم التصحيح' : 'تمت المراجعة';
        colorClass = 'bg-blue-500/10 text-blue-400 border-blue-500/25';
        break;
      case 'terminated_for_cheating':
        label = 'حرمان (مخالفة)';
        colorClass = 'bg-rose-500/10 text-rose-400 border-rose-500/25';
        break;
      case 'expired':
        label = type === 'video' ? 'منتهي المشاهدات' : 'انتهى الموعد';
        colorClass = 'bg-slate-500/10 text-slate-400 border-slate-500/25';
        break;
      case 'not_started':
      default:
        label = 'لم يبدأ';
        colorClass = 'bg-rose-500/10 text-rose-400 border-rose-500/25';
        break;
    }

    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${colorClass} shrink-0 whitespace-nowrap`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        <span>{label}</span>
      </span>
    );
  }

  const hasValidFinalResult = (ex: any) => {
    const status = ex.progress?.status;
    const attemptsUsed = ex.progress?.attempts_used ?? ex.attempts_count ?? 0;
    const attemptsRemaining = ex.progress?.attempts_remaining;

    if (status === 'in_progress') return false;

    if (status === 'completed' || status === 'graded' || status === 'submitted' || status === 'terminated_for_cheating') {
      return true;
    }

    if (status === 'expired' && attemptsUsed > 0) {
      return true;
    }

    if (attemptsUsed > 0 && attemptsRemaining !== undefined && attemptsRemaining <= 0) {
      return true;
    }

    return false;
  };

  const getExamAttemptQuota = (ex: any) => {
    const maxAttempts = Math.max(1, Number(ex.max_attempts || 1));
    const attemptsUsed = Number(ex.progress?.attempts_used ?? ex.attempts_count ?? 0);
    const calculatedRemaining = Math.max(0, maxAttempts - attemptsUsed);
    
    // Authoritative rule: if consumed attempts < max attempts, remaining attempts MUST be at least (maxAttempts - attemptsUsed)
    const isUnderLimit = attemptsUsed < maxAttempts;
    const reportedRemaining = ex.progress?.attempts_remaining !== undefined ? Number(ex.progress.attempts_remaining) : undefined;
    
    const attemptsRemaining = isUnderLimit
      ? Math.max(calculatedRemaining, reportedRemaining !== undefined && reportedRemaining > 0 ? reportedRemaining : 1)
      : 0;

    const hasRemainingAttempts = isUnderLimit || attemptsRemaining > 0;

    return {
      maxAttempts,
      attemptsUsed,
      attemptsRemaining,
      hasRemainingAttempts,
      isAllCompleted: !hasRemainingAttempts && attemptsUsed >= maxAttempts,
    };
  };

  const isExamNotStarted = (ex: any): boolean => {
    if (ex.progress?.schedule_status === 'not_started' || ex.progress?.not_started) {
      return true;
    }
    if (ex.availability?.status === 'not_started') {
      return true;
    }
    const startD = ex.open_date || ex.start_date;
    if (!startD) return false;
    const startT = ex.open_time || ex.start_time || '00:00:00';
    const startDateTime = new Date(`${startD}T${startT}`);
    if (isNaN(startDateTime.getTime())) return false;
    return new Date().getTime() < startDateTime.getTime();
  };

  const isExamExpired = (ex: any): boolean => {
    if (ex.progress?.status === 'expired' || ex.progress?.is_expired) {
      return true;
    }
    if (ex.availability?.status === 'expired') {
      return true;
    }
    const endD = ex.close_date || ex.end_date;
    if (!endD) return false;
    const endT = ex.close_time || ex.end_time || '23:59:59';
    const endDateTime = new Date(`${endD}T${endT}`);
    if (isNaN(endDateTime.getTime())) return false;
    return new Date().getTime() > endDateTime.getTime();
  };

  const getAttemptOrdinalArabic = (attemptNum: number): string => {
    switch (attemptNum) {
      case 1: return 'الأولى';
      case 2: return 'الثانية';
      case 3: return 'الثالثة';
      case 4: return 'الرابعة';
      case 5: return 'الخامسة';
      case 6: return 'السادسة';
      default: return `${attemptNum}`;
    }
  };

  const renderLessonsList = (unitLessons: any[]) => {
    if (!unitLessons || unitLessons.length === 0) {
      return (
        <div className="p-4 sm:p-5 text-xs text-slate-500 font-light text-center">لا توجد محاضرات في هذه الوحدة حالياً.</div>
      )
    }

    return unitLessons.map((lesson: any) => {
      const hasContent = (lesson.videos && lesson.videos.length > 0) ||
                         (lesson.pdfs && lesson.pdfs.length > 0) ||
                         (lesson.exams && lesson.exams.length > 0);
      
      return (
        <div key={lesson.id} className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 transition-all hover:bg-slate-900/10">
          {/* Lesson Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <h4 className="font-bold text-xs sm:text-sm text-slate-200 text-right leading-snug break-words">{lesson.title}</h4>
              {lesson.description && (
                <p className="text-[10px] sm:text-xs text-slate-400 font-light leading-relaxed text-right break-words">
                  {lesson.description}
                </p>
              )}
            </div>
            
            <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 w-full sm:w-auto pt-1 sm:pt-0">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isEnrolled) {
                    useModalStore.getState().showToast("هذا الكورس مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى.", "warning");
                  } else {
                    if (lesson.videos && lesson.videos.length > 0) {
                      handlePlayVideo(lesson.videos[0], lesson.id, e);
                    } else if (lesson.pdfs && lesson.pdfs.length > 0) {
                      setActiveVideoId(null);
                      setActiveLessonId(lesson.id);
                      setVideoScrollTrigger((prev) => prev + 1);
                      setSearchParams((prev) => {
                        const next = new URLSearchParams(prev);
                        next.set('pdf_id', lesson.pdfs[0].id.toString());
                        next.set('lesson_id', lesson.id.toString());
                        next.delete('video_id');
                        next.delete('exam_id');
                        next.delete('show_result');
                        return next;
                      }, { replace: true });
                    } else if (lesson.exams && lesson.exams.length > 0) {
                      const ex = lesson.exams[0];
                      const quota = getExamAttemptQuota(ex);
                      if (quota.hasRemainingAttempts) {
                        checkExamAvailability(ex.id).then((allowed) => {
                          if (allowed) {
                            navigate(`/student/exams/${ex.id}?course_id=${course?.id}`);
                          }
                        });
                      } else if (hasValidFinalResult(ex)) {
                        navigate(`/student/exams/${ex.id}/result?course_id=${course?.id}`);
                      } else {
                        checkExamAvailability(ex.id).then((allowed) => {
                          if (allowed) {
                            navigate(`/student/exams/${ex.id}?course_id=${course?.id}`);
                          }
                        });
                      }
                    }
                  }
                }}
                className={`px-3 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer flex items-center gap-1 shrink-0 border whitespace-nowrap ${
                  !isEnrolled 
                    ? "bg-slate-800/40 text-slate-500 border-slate-700/50 hover:bg-slate-800/60"
                    : "bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white border border-brand-primary/20 hover:border-brand-primary/45"
                }`}
              >
                <span>{!isEnrolled ? "بدء الدراسة 🔒" : "بدء الدراسة"}</span>
                <ArrowLeft className="h-3 w-3" />
              </button>
              {isEnrolled && (
                !lesson.is_locked ? (
                  <CheckCircle className="h-5 w-5 text-brand-success shrink-0" />
                ) : (
                  <Lock className="h-4 w-4 text-slate-500 shrink-0" />
                )
              )}
            </div>
          </div>

          {/* Lesson Contents Nested List */}
          {hasContent && (
            <div className="mr-1 sm:mr-4 pr-1.5 sm:pr-4 border-r border-[var(--border-color)] space-y-3 sm:space-y-4 pt-2 text-right">
              {/* Videos */}
              {lesson.videos && lesson.videos.map((vid: any) => {
                const isCurrentActive = (effectiveVideoId === vid.id) || (selectedVideo?.id === vid.id);
                return (
                  <div key={vid.id} className="border border-slate-900 bg-slate-950/20 hover:bg-slate-900/10 rounded-2xl p-3 sm:p-4.5 space-y-2.5 sm:space-y-3.5 transition-all duration-300">
                    
                    {/* Video Header / Trigger */}
                    <div 
                      onClick={(e) => handlePlayVideo(vid, lesson.id, e)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-slate-300 hover:text-slate-100 transition-colors cursor-pointer select-none font-sans"
                    >
                      {/* Video Title Row */}
                      <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1 w-full sm:w-auto">
                        <Play className={`h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0 ${isCurrentActive ? 'text-brand-success' : 'text-brand-primary'}`} />
                        <span className={`font-semibold min-w-0 break-words leading-snug sm:truncate ${isCurrentActive ? 'text-brand-success font-bold' : 'text-slate-200'}`}>
                          ▶ مشاهدة الفيديو: {vid.title}
                        </span>
                        {/* Desktop Meta Badges (Inline) */}
                        <div className="hidden sm:flex items-center gap-2 shrink-0">
                          {(vid.duration_seconds || vid.duration_text) && (
                            <span className="text-[10px] text-slate-500 whitespace-nowrap">({formatDurationArabic(vid.duration_seconds || 0)})</span>
                          )}
                          {!vid.is_locked && vid.progress && renderStatusBadge(vid.progress.status, 'video')}
                        </div>
                      </div>
                      
                      {/* Actions & Mobile Meta Row */}
                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-2.5 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-slate-900/50 sm:border-t-0">
                        {/* Mobile Meta (Badge + Duration) */}
                        <div className="flex sm:hidden items-center gap-1.5 shrink-0 flex-wrap">
                          {(vid.duration_seconds || vid.duration_text) && (
                            <span className="text-[10px] text-slate-500 whitespace-nowrap">({formatDurationArabic(vid.duration_seconds || 0)})</span>
                          )}
                          {!vid.is_locked && vid.progress && renderStatusBadge(vid.progress.status, 'video')}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ms-auto sm:ms-0">
                          <button
                            type="button"
                            onClick={(e) => handlePlayVideo(vid, lesson.id, e)}
                            className={`px-2.5 sm:px-3 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer border whitespace-nowrap ${
                              vid.is_locked
                                ? "bg-slate-800/40 text-slate-500 border-slate-700/50 hover:bg-slate-800/60"
                                : isCurrentActive
                                ? "bg-brand-primary text-white border-brand-primary shadow-sm"
                                : "bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white border border-brand-primary/20 hover:border-brand-primary/45"
                            }`}
                          >
                            {vid.is_locked ? "تشغيل 🔒" : isCurrentActive ? "يعمل الآن ▶" : "تشغيل"}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleContentItem(`video-${vid.id}`);
                            }}
                            className="p-1 hover:text-slate-300 text-slate-500 transition-colors cursor-pointer shrink-0"
                            title="تفاصيل إضافية"
                          >
                            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${expandedContentItems[`video-${vid.id}`] ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Video Info Panel */}
                    {expandedContentItems[`video-${vid.id}`] && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5 p-3 sm:p-4 bg-slate-950/60 border border-[var(--border-color)] rounded-xl text-[11px] sm:text-xs text-slate-300 animate-slide-down">
                        <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                          <span className="text-slate-500 shrink-0">⏳ مدة الفيديو:</span>
                          <span className="font-bold text-slate-100">{formatDurationArabic(vid.duration_seconds || 0)}</span>
                        </div>
                        <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                          <span className="text-slate-500 shrink-0">{(!vid.progress || vid.progress.views_allowed === -1) ? '👁️ عدد المشاهدات:' : '👁️ المشاهدات المسموح بها:'}</span>
                          <span className="font-bold text-slate-100 text-left sm:text-right">
                            {(!vid.progress || vid.progress.views_allowed === -1) ? 'غير محدود' : vid.progress.views_allowed}
                          </span>
                        </div>
                        <div className={`flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0 ${(!vid.progress || vid.progress.views_allowed === -1) ? 'hidden' : ''}`}>
                          <span className="text-slate-500 shrink-0">📈 المشاهدات المستخدمة:</span>
                          <span className="font-bold text-slate-100">{vid.progress?.views_used || 0}</span>
                        </div>
                        <div className={`flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0 ${(!vid.progress || vid.progress.views_allowed === -1) ? 'hidden' : ''}`}>
                          <span className="text-slate-500 shrink-0">🔐 المشاهدات المتبقية:</span>
                          <span className="font-bold text-slate-100 text-left sm:text-right">
                            {(!vid.progress || vid.progress.views_allowed === -1) ? 'غير محدود' : vid.progress?.views_remaining || 0}
                          </span>
                        </div>
                        <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                          <span className="text-slate-500 shrink-0">⏱️ إجمالي وقت المشاهدة:</span>
                          <span className="font-bold text-slate-100">{formatWatchedTimeArabic(vid.progress?.watched_seconds || 0)}</span>
                        </div>
                        {vid.progress?.last_watched_at && (
                          <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0">
                            <span className="text-slate-500 shrink-0">📅 آخر مشاهدة:</span>
                            <span className="font-bold text-slate-100 truncate" title={new Date(vid.progress.last_watched_at).toLocaleString('ar-EG')}>
                              {new Date(vid.progress.last_watched_at).toLocaleDateString('ar-EG')}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    {expandedContentItems[`video-${vid.id}`] && vid.is_locked && (
                      <div className="p-3 sm:p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-start sm:items-center gap-2 animate-slide-down text-right" dir="rtl">
                        <Lock className="h-4 w-4 shrink-0 text-rose-500 mt-0.5 sm:mt-0" />
                        <span className="font-semibold leading-relaxed break-words">هذا المحتوى مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى. / This course is currently restricted. Purchase or enroll to unlock the content.</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* PDFs */}
              {lesson.pdfs && lesson.pdfs.map((pdf: any) => (
                <div key={pdf.id} className="border border-slate-900 bg-slate-950/20 hover:bg-slate-900/10 rounded-2xl p-3 sm:p-4.5 space-y-2.5 sm:space-y-3.5 transition-all duration-300">
                  
                  {/* PDF Header / Trigger */}
                  <div 
                    onClick={() => toggleContentItem(`pdf-${pdf.id}`)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-slate-300 hover:text-slate-100 transition-colors cursor-pointer select-none"
                  >
                    {/* PDF Title Row */}
                    <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1 w-full sm:w-auto">
                      <FileText className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="font-semibold text-slate-200 min-w-0 break-words leading-snug sm:truncate">
                        📄 فتح الملف: {pdf.title}
                      </span>
                      {/* Desktop Meta Badges (Inline) */}
                      <div className="hidden sm:flex items-center gap-2 shrink-0">
                        {!pdf.is_locked && pdf.progress && pdf.progress.status !== 'not_started' && renderStatusBadge(pdf.progress.status, 'pdf')}
                      </div>
                    </div>
                    
                    {/* Actions & Mobile Meta Row */}
                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-2.5 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-slate-900/50 sm:border-t-0">
                      {/* Mobile Meta (Badge) */}
                      <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                        {!pdf.is_locked && pdf.progress && pdf.progress.status !== 'not_started' && renderStatusBadge(pdf.progress.status, 'pdf')}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ms-auto sm:ms-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (pdf.is_locked) {
                              useModalStore.getState().showToast("هذا الكورس مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى.", "warning");
                            } else {
                              setActiveVideoId(null);
                              setActiveLessonId(lesson.id);
                              setVideoScrollTrigger((prev) => prev + 1);
                              setSearchParams((prev) => {
                                const next = new URLSearchParams(prev);
                                next.set('pdf_id', pdf.id.toString());
                                next.set('lesson_id', lesson.id.toString());
                                next.delete('video_id');
                                next.delete('exam_id');
                                next.delete('show_result');
                                return next;
                              }, { replace: true });
                            }
                          }}
                          className={`px-2.5 sm:px-3 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer border whitespace-nowrap ${
                            pdf.is_locked
                              ? "bg-slate-800/40 text-slate-500 border-slate-700/50 hover:bg-slate-800/60"
                              : "bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/20 hover:border-emerald-500/45"
                          }`}
                        >
                          {pdf.is_locked ? "عرض الملف 🔒" : "عرض الملف"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleContentItem(`pdf-${pdf.id}`);
                          }}
                          className="p-1 hover:text-slate-300 text-slate-500 transition-colors cursor-pointer shrink-0"
                          title="تفاصيل إضافية"
                        >
                          <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${expandedContentItems[`pdf-${pdf.id}`] ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* PDF Info Panel */}
                  {expandedContentItems[`pdf-${pdf.id}`] && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3.5 p-3 sm:p-4 bg-slate-950/60 border border-[var(--border-color)] rounded-xl text-[11px] sm:text-xs text-slate-300 animate-slide-down">
                      <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                        <span className="text-slate-500 shrink-0">📖 عدد الصفحات:</span>
                        <span className="font-bold text-slate-100">{pdf.page_count || '-'}</span>
                      </div>
                      <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                        <span className="text-slate-500 shrink-0">💾 حجم الملف:</span>
                        <span className="font-bold text-slate-100">{pdf.file_size || '-'}</span>
                      </div>
                      <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                        <span className="text-slate-500 shrink-0">👁️ عدد مرات الفتح:</span>
                        <span className="font-bold text-slate-100">{pdf.progress?.open_count || 0}</span>
                      </div>
                      {pdf.progress?.last_opened_at && (
                        <div className="flex items-center justify-between sm:justify-start gap-2 col-span-1 sm:col-span-2 lg:col-span-1 py-1 sm:py-0">
                          <span className="text-slate-500 shrink-0">📅 آخر مرة تم فتحه:</span>
                          <span className="font-bold text-slate-100 truncate" title={new Date(pdf.progress.last_opened_at).toLocaleString('ar-EG')}>
                            {new Date(pdf.progress.last_opened_at).toLocaleDateString('ar-EG')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {expandedContentItems[`pdf-${pdf.id}`] && pdf.is_locked && (
                    <div className="p-3 sm:p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-start sm:items-center gap-2 animate-slide-down text-right" dir="rtl">
                      <Lock className="h-4 w-4 shrink-0 text-rose-500 mt-0.5 sm:mt-0" />
                      <span className="font-semibold leading-relaxed break-words">هذا المحتوى مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى. / This course is currently restricted. Purchase or enroll to unlock the content.</span>
                    </div>
                  )}
                </div>
              ))}

              {/* Exams */}
              {lesson.exams && lesson.exams.map((ex: any) => {
                const isHomework = ex.type === 'homework';
                return (
                  <div key={ex.id} className="border border-slate-900 bg-slate-950/20 hover:bg-slate-900/10 rounded-2xl p-3 sm:p-4.5 space-y-2.5 sm:space-y-3.5 transition-all duration-300">
                    
                    {/* Exam Header / Trigger */}
                    <div 
                      onClick={() => toggleContentItem(`exam-${ex.id}`)}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-[11px] sm:text-xs text-slate-300 hover:text-slate-100 transition-colors cursor-pointer select-none"
                    >
                      {/* Exam Title Row */}
                      <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0 flex-1 w-full sm:w-auto">
                        {isHomework ? (
                          <ClipboardList className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
                        ) : (
                          <HelpCircle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                        )}
                        <span className="font-semibold text-slate-200 min-w-0 break-words leading-snug sm:truncate">
                          {isHomework ? "📝 الواجب: " : "🧪 الامتحان: "} {ex.title}
                        </span>
                        {/* Desktop Meta Badges (Inline) */}
                        <div className="hidden sm:flex items-center gap-2 shrink-0">
                          {!ex.is_locked && ex.progress && renderStatusBadge(ex.progress.status, isHomework ? 'homework' : 'exam')}
                        </div>
                      </div>
                      
                      {/* Actions & Mobile Meta Row */}
                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-2.5 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-slate-900/50 sm:border-t-0">
                        {/* Mobile Meta (Badge) */}
                        <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                          {!ex.is_locked && ex.progress && renderStatusBadge(ex.progress.status, isHomework ? 'homework' : 'exam')}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 ms-auto sm:ms-0">
                          {/* If student already has a finished attempt, show secondary "عرض النتيجة" */}
                          {!ex.is_locked && hasValidFinalResult(ex) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/student/exams/${ex.id}/result?course_id=${course?.id}`);
                              }}
                              className="px-2 sm:px-2.5 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer border whitespace-nowrap bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white border-emerald-500/25 hover:border-emerald-500/50"
                            >
                              عرض النتيجة
                            </button>
                          )}

                          {/* Primary Start / Resume / Retry Button */}
                          {(() => {
                            const quota = getExamAttemptQuota(ex);
                            const isInProgress = ex.progress?.status === 'in_progress';
                            const expired = isExamExpired(ex);
                            const notStarted = isExamNotStarted(ex);
                            const canStartNext = !ex.is_locked && !expired && !notStarted && (quota.hasRemainingAttempts || isInProgress);

                            // If cannot start next and we already show "عرض النتيجة", don't duplicate
                            if (!canStartNext && hasValidFinalResult(ex)) {
                              return null;
                            }

                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (ex.is_locked) {
                                    useModalStore.getState().showToast("هذا الكورس مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى.", "warning");
                                  } else if (expired) {
                                    useModalStore.getState().showToast("انتهت فترة إتاحة هذا الامتحان.", "warning");
                                  } else if (notStarted) {
                                    useModalStore.getState().showToast("لم يبدأ موعد الامتحان بعد.", "info");
                                  } else {
                                    checkExamAvailability(ex.id).then((allowed) => {
                                      if (allowed) {
                                        navigate(`/student/exams/${ex.id}?course_id=${course?.id}`);
                                      }
                                    });
                                  }
                                }}
                                className={`px-2.5 sm:px-3 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer border whitespace-nowrap ${
                                  ex.is_locked
                                    ? "bg-slate-800/40 text-slate-500 border-slate-700/50 hover:bg-slate-800/60"
                                    : isInProgress
                                    ? "bg-amber-500/10 hover:bg-amber-500 text-amber-400 hover:text-white border-amber-500/20 hover:border-amber-500/45"
                                    : expired || notStarted
                                    ? "bg-slate-800/50 text-slate-400 border-slate-700/60 cursor-not-allowed"
                                    : quota.hasRemainingAttempts && quota.attemptsUsed > 0
                                    ? "bg-indigo-500/10 hover:bg-indigo-500 text-indigo-400 hover:text-white border-indigo-500/25 hover:border-indigo-500/50"
                                    : "bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white border-brand-primary/20 hover:border-brand-primary/45"
                                }`}
                              >
                                {(() => {
                                  if (ex.is_locked) return "ابدأ الآن 🔒";
                                  if (isInProgress) return "استكمال";
                                  if (notStarted) return "لم يبدأ بعد";
                                  if (expired) return "انتهى الموعد";
                                  if (quota.hasRemainingAttempts && quota.attemptsUsed > 0) {
                                    return `بدء المحاولة ${getAttemptOrdinalArabic(quota.attemptsUsed + 1)}`;
                                  }
                                  return "ابدأ الآن";
                                })()}
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleContentItem(`exam-${ex.id}`);
                            }}
                            className="p-1 hover:text-slate-300 text-slate-500 transition-colors cursor-pointer shrink-0"
                            title="تفاصيل إضافية"
                          >
                            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform duration-300 ${expandedContentItems[`exam-${ex.id}`] ? 'rotate-180' : ''}`} />
                          </button>
                        </div>
                    </div>
                  </div>

                    {expandedContentItems[`exam-${ex.id}`] && (
                      <div className="p-3 sm:p-4 bg-slate-950/60 border border-[var(--border-color)] rounded-2xl text-[11px] sm:text-xs text-slate-300 animate-slide-down space-y-3 sm:space-y-3.5">
                        
                        {/* Section 1: General Exam Metadata */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
                          <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                            <span className="text-slate-500 shrink-0">⏱️ مدة الامتحان:</span>
                            <span className="font-bold text-slate-100">
                              {ex.time_limit_minutes || ex.duration_minutes ? `${ex.time_limit_minutes || ex.duration_minutes} دقيقة` : 'Unlimited'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                            <span className="text-slate-500 shrink-0">❓ عدد الأسئلة:</span>
                            <span className="font-bold text-slate-100">
                              {ex.questions_count !== undefined ? `${ex.questions_count} سؤال` : '-'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                            <span className="text-slate-500 shrink-0">🏆 الدرجة الكلية:</span>
                            <span className="font-bold text-slate-100">
                              {ex.max_score !== undefined ? `${ex.max_score} درجة` : '-'}
                            </span>
                          </div>

                          {/* Start / End Schedule Times */}
                          {(() => {
                            const startD = ex.open_date || ex.start_date;
                            const startT = ex.open_time || ex.start_time || '00:00';
                            const endD = ex.close_date || ex.end_date;
                            const endT = ex.close_time || ex.end_time || '23:59';

                            return (
                              <>
                                {startD && (
                                  <div className="flex items-center justify-between sm:justify-start gap-2 col-span-1 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                    <span className="text-slate-500 shrink-0">📅 يبدأ في:</span>
                                    <span className="font-bold text-slate-100" dir="ltr">
                                      {startD} {startT.substring(0, 5)}
                                    </span>
                                  </div>
                                )}
                                {endD && (
                                  <div className="flex items-center justify-between sm:justify-start gap-2 col-span-1 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                    <span className="text-slate-500 shrink-0">📅 ينتهي في:</span>
                                    <span className="font-bold text-slate-100" dir="ltr">
                                      {endD} {endT.substring(0, 5)}
                                    </span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>

                        {/* Section 2: Student Attempt Details */}
                        {(() => {
                          const quota = getExamAttemptQuota(ex);
                          if (quota.attemptsUsed <= 0 && !ex.last_attempt) return null;

                          return (
                            <div className="pt-2.5 sm:pt-3 border-t border-slate-900/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
                              <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                <span className="text-slate-500 shrink-0">🔄 المحاولات المستخدمة:</span>
                                <span className="font-bold text-slate-100" dir="ltr">
                                  {quota.attemptsUsed} / {quota.maxAttempts}
                                </span>
                              </div>

                              {ex.last_attempt && (
                                <div className="flex items-center justify-between sm:justify-start gap-2 col-span-1 sm:col-span-2 lg:col-span-1 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                  <span className="text-slate-500 shrink-0">🕒 آخر محاولة:</span>
                                  <span className="font-bold text-slate-100 text-left sm:text-right">
                                    {new Date(ex.last_attempt.submitted_at || ex.last_attempt.created_at).toLocaleString('ar-EG', {
                                      year: 'numeric',
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                </div>
                              )}

                              {quota.maxAttempts > 1 && ex.best_attempt && ex.best_attempt.score !== null && (
                                <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                  <span className="text-slate-500 shrink-0">🎯 أفضل درجة:</span>
                                  <span className="font-bold text-slate-100" dir="ltr">
                                    {ex.best_attempt.score} / {ex.max_score}
                                  </span>
                                </div>
                              )}

                              {/* Exam Lifecycle Status */}
                              <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0 border-b border-slate-900/40 sm:border-b-0">
                                <span className="text-slate-500 shrink-0">📊 حالة الامتحان:</span>
                                <span className="font-bold text-left sm:text-right">
                                  {(() => {
                                    if (ex.is_locked) {
                                      return <span className="text-slate-500">مغلق (يتطلب اشتراك)</span>;
                                    }
                                    if (ex.progress?.status === 'in_progress') {
                                      return <span className="text-amber-400 font-bold">جاري الحل حالياً</span>;
                                    }

                                    // Priority 1: Exam not started
                                    if (isExamNotStarted(ex)) {
                                      return <span className="text-blue-400 font-bold">لم يبدأ الامتحان بعد</span>;
                                    }

                                    // Priority 2: Exam expired
                                    if (isExamExpired(ex)) {
                                      if (quota.attemptsUsed >= quota.maxAttempts) {
                                        return <span className="text-slate-400 font-bold">اكتملت جميع المحاولات</span>;
                                      }
                                      return <span className="text-rose-400 font-bold">انتهى موعد الامتحان</span>;
                                    }

                                    // Priority 3: Attempts exhausted
                                    if (quota.attemptsUsed >= quota.maxAttempts) {
                                      return <span className="text-slate-400 font-bold">اكتملت جميع المحاولات</span>;
                                    }

                                    // Priority 4: Attempts available
                                    if (quota.hasRemainingAttempts) {
                                      const rem = quota.attemptsRemaining;
                                      const remainingText = rem === 1 ? 'محاولة واحدة' : rem === 2 ? 'محاولتان' : `${rem} محاولات`;
                                      return (
                                        <span className="text-emerald-400 font-bold">
                                          متاح للبدء — متبقي {remainingText}
                                        </span>
                                      );
                                    }

                                    return <span className="text-slate-400 font-bold">اكتملت جميع المحاولات</span>;
                                  })()}
                                </span>
                              </div>

                              {/* Previous Attempt Summary */}
                              {ex.last_attempt && (
                                <div className="flex items-center justify-between sm:justify-start gap-2 py-1 sm:py-0">
                                  <span className="text-slate-500 shrink-0">📋 نتيجة آخر محاولة:</span>
                                  <span className="font-bold text-left sm:text-right">
                                    {(() => {
                                      if (ex.last_attempt.is_suspicious) {
                                        return <span className="text-rose-400 font-bold">رُصدت مخالفات (مراجعة الإجابات محجوبة مؤقتاً)</span>;
                                      }
                                      
                                      const status = ex.last_attempt.status;
                                      if (status === 'graded') {
                                        const score = ex.last_attempt.score ?? 0;
                                        const passScore = ex.passing_score ?? (ex.max_score * 0.5);
                                        return score >= passScore 
                                          ? <span className="text-emerald-400 font-bold">ناجح <span dir="ltr" className="inline-block font-sans">({score} / {ex.max_score})</span></span>
                                          : <span className="text-rose-400 font-bold">راسب <span dir="ltr" className="inline-block font-sans">({score} / {ex.max_score})</span></span>;
                                      }
                                      if (status === 'submitted') {
                                        return <span className="text-amber-400 font-bold">بانتظار تدقيق المعلم</span>;
                                      }
                                      return <span className="text-slate-350">{status}</span>;
                                    })()}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {expandedContentItems[`exam-${ex.id}`] && ex.is_locked && (
                          <div className="p-3 sm:p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl text-xs flex items-start sm:items-center gap-2 animate-slide-down text-right" dir="rtl">
                            <Lock className="h-4 w-4 shrink-0 text-rose-500 mt-0.5 sm:mt-0" />
                            <span className="font-semibold leading-relaxed break-words">هذا المحتوى مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى. / This course is currently restricted. Purchase or enroll to unlock the content.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    });
  }

  const fetchDetails = React.useCallback(() => {
    const params = new URLSearchParams()
    if (packageId) params.append('package_id', packageId)

    console.log({
        pathname: location.pathname,
        paramsId: id,
        search: searchParams.toString(),
        currentCourse: course?.id
    });

    API.get(`/courses/${id}?${params.toString()}`)
      .then((res) => {
        setCourse(res.data.course)
        console.log("Course after update:", res.data.course.id);
        setUnits(res.data.units || [])
        setChildCourses(res.data.child_courses || [])
        setPackages(res.data.packages || [])
        setIsEnrolled(res.data.is_enrolled || false)
        setLastWatched(res.data.last_watched || null)
        setAvailabilityMessage(res.data.availability_message || null)
        setViewLimitExceeded(res.data.view_limit_exceeded || false)
        setViewLimitMessage(res.data.view_limit_message || null)
        setViewLimitDetails(res.data.view_limit_details || null)

        // Closed by default (do not auto-expand the first unit)
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false))
  }, [id, packageId])

  const handleRedeemRechargeCode = async () => {
    if (!rechargeCode.trim()) return
    await runRedeemCode(async (idempotencyKey) => {
      try {
        const res = await API.post('/wallet/redeem', { code: rechargeCode }, {
          headers: { 'Idempotency-Key': idempotencyKey },
        })
        useModalStore.getState().showToast(res.data.message || 'تم شحن الكود بنجاح!', 'success')
        setRechargeCode('')
        fetchDetails()
      } catch (err: any) {
        const errorMsg = err.response?.data?.message || 'كود غير صالح أو منتهي الصلاحية.'
        useModalStore.getState().showAlert({
          title: 'فشل التفعيل',
          description: errorMsg,
          type: 'error'
        })
      }
    })
  }

  React.useEffect(() => {
    fetchDetails()
  }, [fetchDetails, isLoggedIn])

  // Authoritative Single Source of Truth for Video Viewer Scrolling
  React.useEffect(() => {
    const hasActiveContent = Boolean(effectiveVideoId || pdfId);
    if (!hasActiveContent || videoScrollTrigger === 0) return;

    let cancelled = false;

    const performScroll = () => {
      if (cancelled) return;
      if (videoViewerRef.current) {
        videoViewerRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    };

    // Wait until new viewer state is committed to DOM, then scroll smoothly
    const rafId = requestAnimationFrame(() => {
      performScroll();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [videoScrollTrigger]);

  const toggleUnit = (unitId: number) => {
    setExpandedUnits((prev) => ({
      ...prev,
      [unitId]: !prev[unitId]
    }))
  }

  // Buy Full Course Flow
  const handleBuyCourse = async () => {
    if (!isLoggedIn) {
      // Direct redirect to login page (carrying state to return)
      navigate('/login', { state: { from: { pathname: `/course/${id}` } } })
      return
    }

    if (!course) return

    const pricing = getCourseDisplayPrice(course)
    setPurchaseTarget({
      type: 'course',
      itemId: course.id,
      title: course.title,
      price: pricing.finalPrice,
    })
    setPurchaseModalOpen(true)
  }

  // Buy Package Flow
  const handleBuyPackage = async (packageId: number) => {
    if (!isLoggedIn) {
      navigate('/login', { state: { from: { pathname: `/course/${id}` } } })
      return
    }

    const pkg = packages.find(p => p.id === packageId)
    if (!pkg) return

    setPurchaseTarget({
      type: 'package',
      itemId: pkg.id,
      title: pkg.title,
      price: pkg.price,
    })
    setPurchaseModalOpen(true)
  }

  const handlePurchaseSuccess = (newBalance: number) => {
    setIsEnrolled(true)
    if (user) {
      updateUser({
        wallet: {
          ...user.wallet,
          id: user.wallet?.id || 0,
          balance: newBalance.toFixed(2)
        }
      })
    }
    fetchDetails()
  }

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-primary"></div>
      </div>
    )
  }

  if (!course) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h2 className="text-xl font-bold">عذراً، هذا الكورس غير متوفر حالياً.</h2>
      </div>
    )
  }

  const displayUnitsCount = units.length;

  const displayLessonsCount = units.reduce((acc: number, u: any) => acc + (u.lessons ? u.lessons.length : 0), 0);

  const displayVideosCount = units.reduce((acc: number, u: any) => 
    acc + (u.lessons ? u.lessons.reduce((lAcc: number, l: any) => lAcc + (l.videos ? l.videos.length : (l.videos_count || 0)), 0) : 0), 0
  );

  const displayPdfsCount = units.reduce((acc: number, u: any) => 
    acc + (u.lessons ? u.lessons.reduce((lAcc: number, l: any) => lAcc + (l.pdfs ? l.pdfs.length : (l.pdfs_count || 0)), 0) : 0), 0
  );

  const displayExamsCount = units.reduce((acc: number, u: any) => 
    acc + (u.lessons ? u.lessons.reduce((lAcc: number, l: any) => lAcc + (l.exams ? l.exams.length : (l.exams_count || 0)), 0) : 0), 0
  );


  const getActiveVideoTitle = () => {
    if (selectedVideo?.title) return selectedVideo.title;
    if (effectiveVideoId) {
      for (const unit of units) {
        if (unit.lessons) {
          for (const lesson of unit.lessons) {
            const foundVid = lesson.videos?.find((v: any) => v.id === effectiveVideoId);
            if (foundVid) return foundVid.title;
          }
        }
      }
    }
    return 'عارض المحاضرة النشطة';
  };

  const courseDisplaySubject = formatSubjectName(course.subject, { fallback: 'المادة الدراسية' })
  const courseDisplayGrade = formatGradeName(course.grade) || useTaxonomyStore.getState().getGradeName(course.grade) || course.grade
  const courseSlugOrId = encodeURIComponent(String(course.slug || course.id))
  const courseCanonical = `${SITE_URL}/course/${courseSlugOrId}`
  const teacherCanonical = `${SITE_URL}/teacher/${encodeURIComponent(String(course.teacher.slug || course.teacher.id))}`
  const isNoindexCourse = isIncompleteOrTestCourse(course)
  const courseMetaDesc = (course.description && course.description.trim().length >= 25)
    ? `${course.description.trim().slice(0, 120)} — كورس ${courseDisplaySubject} مع ${course.teacher.name} على ${BRAND_FULL_AR}.`
    : `كورس ${course.title} لمادة ${courseDisplaySubject}${courseDisplayGrade ? ` (${courseDisplayGrade})` : ''} مع ${course.teacher.name} على ${BRAND_FULL_AR} التعليمية.`

  const previewLessons = units.flatMap((u) => (u.lessons || []).map((l) => l.title)).filter(Boolean).slice(0, 3)

  return (
    <div className="w-full max-w-7xl mx-auto px-3.5 sm:px-4 pt-4 pb-10 sm:pt-8 sm:pb-12 space-y-6 sm:space-y-10 overflow-x-clip">
      <SEO 
        title={`${course.title} – ${course.teacher.name} | ${BRAND_FULL_AR}`}
        description={courseMetaDesc}
        ogType="article"
        ogImage={course.cover_image}
        canonicalUrl={courseCanonical}
        noindex={isNoindexCourse}
        schema={isNoindexCourse ? undefined : {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Course",
              "@id": `${courseCanonical}#course`,
              "name": course.title,
              "description": courseMetaDesc,
              "url": courseCanonical,
              "provider": {
                "@type": "EducationalOrganization",
                "@id": `${SITE_URL}/#organization`,
                "name": BRAND_FULL_AR,
                "url": SITE_URL
              },
              "hasCourseInstance": {
                "@type": "CourseInstance",
                "courseMode": "online",
                "instructor": {
                  "@type": "Person",
                  "name": course.teacher.name,
                  "url": teacherCanonical,
                  ...(course.teacher.avatar ? { "image": toAbsoluteUrl(course.teacher.avatar) } : {})
                }
              },
              "offers": {
                "@type": "Offer",
                "price": String(getCourseDisplayPrice(course).finalPrice || 0),
                "priceCurrency": "EGP",
                "availability": "https://schema.org/InStock",
                "url": courseCanonical
              }
            },
            {
              "@type": "BreadcrumbList",
              "itemListElement": [
                {
                  "@type": "ListItem",
                  "position": 1,
                  "name": "الرئيسية",
                  "item": `${SITE_URL}/`
                },
                {
                  "@type": "ListItem",
                  "position": 2,
                  "name": "الكورسات",
                  "item": `${SITE_URL}/courses`
                },
                {
                  "@type": "ListItem",
                  "position": 3,
                  "name": course.title,
                  "item": courseCanonical
                }
              ]
            }
          ]
        }}
      />
      
      {/* Visual Breadcrumbs */}
      <nav className="flex items-center gap-2.5 sm:gap-3 text-xs text-[var(--text-muted)] font-medium pb-1 select-none w-full max-w-full min-w-0 overflow-hidden" aria-label="مسار التصفح">
        <button
          type="button"
          onClick={() => navigate('/courses')}
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full bg-[var(--card-bg)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-color)] hover:border-[var(--primary-color)]/40 transition-all cursor-pointer font-bold shadow-sm shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent-color)] shrink-0" />
          <span>العودة</span>
        </button>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden">
          <Link to="/" className="hover:text-[var(--accent-color)] transition-colors shrink-0 hidden sm:inline">الرئيسية</Link>
          <span className="shrink-0 hidden sm:inline">/</span>
          <Link to="/courses" className="hover:text-[var(--accent-color)] transition-colors shrink-0">الكورسات</Link>
          <span className="shrink-0">/</span>
          <span className="text-[var(--text-muted)] shrink-0">{courseDisplaySubject}</span>
          <span className="shrink-0">/</span>
          <span className="text-[var(--text-color)] font-bold truncate min-w-0 flex-1" title={course.title}>{course.title}</span>
        </div>
      </nav>

      {/* Dynamic Content Viewer Area */}
      {isEnrolled && (effectiveVideoId || pdfId) && (
        <div 
          ref={videoViewerRef} 
          className="space-y-4 text-right my-8 scroll-mt-28 min-h-[500px]" 
          style={{ scrollMarginTop: '110px' }}
          dir="rtl"
        >
          
          {/* Viewer Header */}
          <div className="flex justify-between items-center bg-brand-card border border-[var(--border-color)] p-4.5 rounded-3xl shadow-lg">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-primary"></span>
              </span>
              <span className="font-black text-sm text-slate-100">{getActiveVideoTitle()}</span>
            </div>
            <button
              onClick={() => {
                setSelectedVideo(null);
                setActiveVideoId(null);
                setActiveLessonId(null);
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.delete('video_id');
                  next.delete('pdf_id');
                  next.delete('exam_id');
                  next.delete('lesson_id');
                  next.delete('show_result');
                  return next;
                }, { replace: true });
              }}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <X className="h-4 w-4" />
              <span>إغلاق العارض</span>
            </button>
          </div>

          {/* Embedded Viewer Element */}
          <div className="w-full bg-brand-card border border-[var(--border-color)] rounded-3xl overflow-hidden shadow-2xl p-4 sm:p-6">
            {effectiveVideoId && effectiveLessonId && (
              <LessonViewer
                key={`course-viewer-${effectiveLessonId}`}
                overrideLessonId={effectiveLessonId}
                overrideCourseId={course?.id}
                isEmbedded={true}
                initialVideoId={effectiveVideoId}
                activeVideoProp={selectedVideo || findVideoInUnits(effectiveVideoId)?.video}
                onVideoChange={(newVid) => {
                  setSelectedVideo(newVid);
                  setActiveVideoId(newVid.id);
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.set('video_id', newVid.id.toString());
                    if (effectiveLessonId) {
                      next.set('lesson_id', effectiveLessonId.toString());
                    }
                    return next;
                  }, { replace: true });
                }}
                onClose={() => {
                  setSelectedVideo(null);
                  setActiveVideoId(null);
                  setActiveLessonId(null);
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.delete('video_id');
                    next.delete('pdf_id');
                    next.delete('exam_id');
                    next.delete('lesson_id');
                    next.delete('show_result');
                    return next;
                  }, { replace: true });
                }}
              />
            )}

            {pdfId && (
              <LessonViewer
                key={`lesson-${effectiveLessonId || lessonId}`}
                overrideLessonId={Number(effectiveLessonId || lessonId)}
                overrideCourseId={course?.id}
                isEmbedded={true}
                initialPdfId={Number(pdfId)}
                onClose={() => {
                  setActiveVideoId(null);
                  setActiveLessonId(null);
                  setSearchParams((prev) => {
                    const next = new URLSearchParams(prev);
                    next.delete('video_id');
                    next.delete('pdf_id');
                    next.delete('exam_id');
                    next.delete('lesson_id');
                    next.delete('show_result');
                    return next;
                  }, { replace: true });
                }}
              />
            )}

            {/* Exam Player and Results are now rendered in dedicated pages, so they are not rendered inline here */}
            {/* Checked and redirected to full page */}
          </div>
        </div>
      )}


      
      {/* 1. Two-Column Layout (Right: Info / Left: Sticky Purchase Box) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-right min-w-0 max-w-full" dir="rtl">
        
        {/* RIGHT COLUMN: Course Info & Details (7-8 cols on desktop) */}
        <div className="lg:col-span-7 xl:col-span-8 min-w-0 max-w-full bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[26px] p-4 sm:p-8 space-y-6 shadow-xl overflow-hidden">
          
          {/* Tabs Selector: عن الكورس / المنتدى / الامتحانات */}
          <div className="flex items-center gap-5 sm:gap-8 border-b border-[var(--border-color)] pb-3 text-sm font-bold min-w-0 max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCourseTab('about')}
              className={`relative pb-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                activeCourseTab === 'about' ? 'text-[var(--text-color)]' : 'text-[var(--text-muted)] hover:text-[var(--text-color)]'
              }`}
            >
              <span>عن الكورس</span>
              {activeCourseTab === 'about' && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] rounded-full shadow-[0_0_8px_var(--glow-color)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveCourseTab('forum')}
              className={`relative pb-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                activeCourseTab === 'forum' ? 'text-[var(--text-color)]' : 'text-[var(--text-muted)] hover:text-[var(--text-color)]'
              }`}
            >
              <span>المنتدى</span>
              {activeCourseTab === 'forum' && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] rounded-full shadow-[0_0_8px_var(--glow-color)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveCourseTab('exams')}
              className={`relative pb-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                activeCourseTab === 'exams' ? 'text-[var(--text-color)]' : 'text-[var(--text-muted)] hover:text-[var(--text-color)]'
              }`}
            >
              <span>الامتحانات</span>
              {activeCourseTab === 'exams' && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--primary-color)] to-[var(--accent-color)] rounded-full shadow-[0_0_8px_var(--glow-color)]" />
              )}
            </button>
          </div>

          {activeCourseTab === 'about' && (
            <div className="space-y-6 min-w-0">
              {/* Title & Description */}
              <div className="space-y-3 min-w-0">
                <h1 className="text-xl sm:text-3xl font-black text-[var(--text-color)] leading-tight min-w-0 break-words">
                  {course.title}
                </h1>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] font-light leading-relaxed break-words">
                  {course.description || 'كورس تعليمي شامل مصمم ليأخذك خطوة بخطوة من البداية وحتى الإتقان، مع تدريبات ومشاريع عملية مستمرة ومتابعة مباشرة.'}
                </p>
              </div>

              {/* Feature List 1: الكورس يشمل */}
              <div className="space-y-3 pt-2">
                <h3 className="font-extrabold text-base text-[var(--text-color)] flex items-center gap-2">
                  <span className="text-[var(--accent-color)]">★</span>
                  <span>الكورس يشمل:</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>فيديوهات شرح تفصيلية بجودة عالية HD</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>اختبارات دورية وتصحيح فوري</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>ملخصات وملفات PDF ومذكرات</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>مشروع نهائي وتطبيق عملي شامل</span>
                  </div>
                </div>
              </div>

              {/* Feature List 2: في كل محاضرة هتلاقي */}
              <div className="space-y-3 pt-2 border-t border-[var(--border-color)]">
                <h3 className="font-extrabold text-base text-[var(--text-color)] flex items-center gap-2">
                  <span className="text-[#ffd166]">⚡</span>
                  <span>في كل محاضرة هتلاقي:</span>
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>شرح كامل بالتطبيق المباشر خطوة بخطوة</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>واجب وتكليف بعد كل محاضرة لمتابعة فهمك</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] font-medium">
                    <span className="w-5 h-5 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span>كويز لتقييم مستواك وتثبيت المعلومة فوراً</span>
                  </div>
                </div>
              </div>

              {/* Bundle Child Courses if Applicable */}
              {course.is_bundle && childCourses.length > 0 && (
                <div className="p-4 bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-2xl space-y-2">
                  <div className="text-xs font-black text-[var(--primary-color)] flex items-center gap-1.5">
                    <span>📦</span>
                    <span>الكورسات المتضمنة في هذه الباقة ({childCourses.length}):</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {childCourses.map((c) => (
                      <div key={c.id} className="flex items-center justify-between p-2.5 bg-[var(--card-bg)] rounded-xl border border-[var(--border-color)] text-xs">
                        <span className="font-bold text-[var(--text-color)]">{c.title}</span>
                        <span className="text-[var(--accent-color)] font-semibold tabular-money">{formatCurrencyEGP(c.final_price || c.price)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mini Teacher Card */}
              <div className="bg-[var(--card-inner-bg)] border border-[var(--border-color)] rounded-2xl p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 sm:gap-4 mt-4">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[var(--accent-color)] to-[var(--primary-color)] p-[2px] shrink-0 overflow-hidden shadow-md">
                    <SafeAvatar
                      src={course.teacher.avatar}
                      name={course.teacher.name}
                      id={course.teacher.id}
                      width={48}
                      height={48}
                      className="w-full h-full rounded-full"
                      imgClassName="w-full h-full rounded-full object-cover object-top"
                      textClassName="text-sm"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-sm text-[var(--text-color)] truncate">{course.teacher.name}</h4>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {courseDisplaySubject ? `مدرس ${courseDisplaySubject}` : 'معلم معتمد'}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/teacher/${course.teacher.slug || course.teacher.id}`}
                  className="px-4 py-2 rounded-xl border border-[var(--primary-color)] text-[var(--primary-color)] text-xs font-bold hover:bg-gradient-to-r hover:from-[var(--primary-color)] hover:to-[var(--primary-dark)] hover:text-white hover:border-transparent transition-all shrink-0 cursor-pointer"
                >
                  الملف الشخصي
                </Link>
              </div>
            </div>
          )}

          {activeCourseTab === 'forum' && (
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-[#6D5DFC]/10 border border-[#6D5DFC]/20 flex items-center justify-center mx-auto text-[#40c9ff] text-2xl">
                💬
              </div>
              <h3 className="font-black text-base text-[var(--text-color)]">منتدى ونقاشات الكورس</h3>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                يمكن لجميع الطلاب المشتركين طرح استفساراتهم والتواصل مع المعلم وزملائهم في الكورس عبر جروب التيليجرام الرسمي.
              </p>
            </div>
          )}

          {activeCourseTab === 'exams' && (
            <div className="space-y-4">
              <h3 className="font-black text-base text-[var(--text-color)]">امتحانات وتدريبات الكورس</h3>
              {displayExamsCount === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">لا توجد اختبارات إضافية منشورة في هذا التاب.</p>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">جميع الاختبارات والكويزات متاحة داخل وحدات الكورس بالأسفل.</p>
              )}
            </div>
          )}

        </div>

        {/* LEFT COLUMN: Sticky Purchase Box on desktop only */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 min-w-0 max-w-full bg-[var(--card-bg)] border border-[var(--border-color)] rounded-[26px] overflow-hidden p-5 sm:p-6 space-y-5 shadow-2xl">
          
          {/* Course Poster */}
          <div className="relative w-full h-[170px] rounded-2xl overflow-hidden bg-gradient-to-br from-[#4a2ee0] to-[#1a1440] flex items-center justify-center p-4 text-center border border-white/10">
            <SafeCourseCover
              src={course.cover_image}
              title={course.title}
              id={course.id}
              width={640}
              height={340}
              loading="eager"
              fetchPriority="high"
              className="absolute inset-0 w-full h-full opacity-40"
              imgClassName="absolute inset-0 w-full h-full object-cover opacity-35"
            />
            
            {/* Category Badge top right */}
            <div className="absolute top-3 right-3 px-3 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-black text-[#40c9ff] z-10">
              {courseDisplaySubject}
            </div>

            {/* Discount Tag top left */}
            {(() => {
              const standardPricing = getCourseDisplayPrice(course);
              if (standardPricing.hasDiscount || course.enable_discount) {
                return (
                  <div className="absolute top-3 left-3 px-3 py-0.5 rounded-full bg-[#ff6b81]/20 border border-[#ff6b81]/40 text-[#ff6b81] text-[10px] font-black shadow-sm">
                    {course.discount_value ? `خصم ${toArabicNumerals(course.discount_value)}%` : 'خصم خاص'}
                  </div>
                );
              }
              return null;
            })()}

            <h3 className="text-lg font-black text-white relative z-10 leading-snug drop-shadow-md">
              {course.title}
            </h3>
          </div>

          {/* Pricing Row */}
          {(() => {
            const standardPricing = getCourseDisplayPrice(course);
            const numFinalPrice = Number(course.final_price || course.price || 0);
            const numOriginalPrice = Number(course.price || 0);
            const hasDiscount = numOriginalPrice > numFinalPrice && numFinalPrice > 0;

            return (
              <div className="space-y-1">
                <div className="flex items-baseline flex-wrap gap-3">
                  <span className="text-3xl font-black text-[var(--accent-color)] tabular-money">
                    {formatCurrencyEGP(numFinalPrice, { freeLabel: 'مجاني' })}
                  </span>
                  {hasDiscount && (
                    <span className="text-sm font-bold text-[var(--danger-color)] line-through">
                      بدلًا من <span className="tabular-money">{formatCurrencyEGP(numOriginalPrice)}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Lessons Feature Preview (Real course lessons/highlights) */}
          <div className="space-y-2 pt-2 border-t border-[var(--border-color)]">
            <span className="text-xs font-black text-[var(--text-color)] block">محتوى الكورس:</span>
            <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {previewLessons.length > 0 ? (
                previewLessons.map((lessonTitle, idx) => (
                  <div key={idx} className="flex items-center gap-2 min-w-0">
                    <span className="w-4 h-4 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span className="truncate">{lessonTitle}</span>
                  </div>
                ))
              ) : (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-4 h-4 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span className="truncate">محاضرات فيديو مسجلة بجودة عالية</span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-4 h-4 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span className="truncate">اختبارات دورية وتقييم فوري للدرجات</span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-4 h-4 rounded-full bg-[var(--card-inner-bg)] border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] text-[10px] shrink-0 font-bold">✓</span>
                    <span className="truncate">متابعة مستمرة وملخصات PDF</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Purchase Error & Success notices */}
          {purchaseError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs rounded-xl">
              {purchaseError}
            </div>
          )}
          {purchaseSuccess && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-xl">
              {purchaseSuccess}
            </div>
          )}

          {/* Main Action Button */}
          {isEnrolled ? (
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('curriculum-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white font-black text-sm sm:text-base shadow-[0_8px_25px_var(--glow-color)] hover:brightness-110 active:scale-98 transition-all cursor-pointer text-center"
            >
              متابعة المذاكرة والدروس
            </button>
          ) : (
            <button
              type="button"
              onClick={handleBuyCourse}
              disabled={purchasing}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white font-black text-sm sm:text-base shadow-[0_8px_25px_var(--glow-color)] hover:brightness-110 active:scale-98 transition-all cursor-pointer text-center disabled:opacity-50"
            >
              {purchasing ? 'جاري التحويل...' : 'اشترك الآن !'}
            </button>
          )}

          {/* Mini Stats Bar (Truthful real counts from course content) */}
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[var(--border-color)] text-center pt-3 border-t border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)]">
            <div>
              <span className="text-[var(--accent-color)] font-black">{toArabicNumerals(displayUnitsCount)}</span> وحدة
            </div>
            <div>
              <span className="text-[var(--accent-color)] font-black">{toArabicNumerals(displayVideosCount || displayLessonsCount)}</span> محاضرة
            </div>
            <div>
              <span className="text-[#40c9ff] font-black">{toArabicNumerals(displayExamsCount)}</span> امتحان
            </div>
          </div>

        </div>

      </div>

      {/* 2. Resume Watching Panel (آخر مشاهدة) */}
      {isEnrolled && lastWatched && !viewLimitExceeded && (
        <div className="p-6 bg-brand-primary/5 border border-brand-primary/20 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1.5 text-center sm:text-right">
            <span className="px-2.5 py-0.5 bg-brand-primary/10 border border-brand-primary/20 rounded-full text-[10px] font-bold text-brand-primary">
              آخر مشاهدة
            </span>
            <h3 className="font-bold text-sm sm:text-base pt-1">
              {lastWatched.lesson_title} - {lastWatched.video_title}
            </h3>
            <p className="text-xs text-slate-400 font-light">توقفت عند الدقيقة {lastWatched.formatted_time}</p>
          </div>
          <button
            onClick={() => {
              const matched = findVideoInUnits(lastWatched.video_id);
              if (matched) {
                handlePlayVideo(matched.video, matched.lesson.id);
              } else if (course.is_bundle) {
                let foundLessonId = units[0]?.lessons[0]?.id || 0;
                for (const unit of units) {
                  for (const lesson of unit.lessons) {
                    if (lesson.videos && lesson.videos.some((v: any) => v.id === lastWatched.video_id)) {
                      foundLessonId = lesson.id;
                      break;
                    }
                  }
                }
                if (foundLessonId) setActiveLessonId(foundLessonId);
                setActiveVideoId(lastWatched.video_id);
                setVideoScrollTrigger((prev) => prev + 1);
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  if (foundLessonId) next.set('lesson_id', foundLessonId.toString());
                  next.set('video_id', lastWatched.video_id.toString());
                  next.delete('pdf_id');
                  next.delete('exam_id');
                  next.delete('show_result');
                  return next;
                }, { replace: true });
              } else {
                navigate(`/student/lessons/${units[0]?.lessons[0]?.id}?course_id=${course.id}&play=${lastWatched.video_id}`)
              }
            }}
            className="px-6 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            [ متابعة المشاهدة ]
          </button>
        </div>
      )}

      {/* 3. Monthly Packages Section */}
      {!isEnrolled && packages.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">أو اشترك في باقة شهرية محددة:</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {packages.map((pkg) => {
              const thumbnailToUse = pkg.package_thumbnail || pkg.cover_image || course?.cover_image || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=500';
              return (
                <div key={pkg.id} className="relative group bg-brand-card border border-border-color rounded-3xl overflow-hidden shadow-md hover:shadow-lg dark:hover:shadow-[0_0_30px_rgba(34,197,94,0.15)] hover:border-brand-primary/40 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between h-full text-right">
                  
                  {/* Thumbnail area */}
                  <div className="aspect-video w-full bg-brand-surface relative overflow-hidden">
                    <SafeCourseCover
                      src={pkg.package_thumbnail || pkg.cover_image || course?.cover_image}
                      title={pkg.title}
                      id={pkg.id}
                      subjectLabel={courseDisplaySubject}
                      width={640}
                      height={360}
                      className="w-full h-full"
                      imgClassName="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                    
                    {/* Subject Overlay Badge */}
                    <div className="absolute top-3 right-3 px-3 py-1 bg-black/80 text-white rounded-full text-[10px] font-black tracking-wide border border-white/10">
                      {courseDisplaySubject}
                    </div>

                    {/* Package Label Overlay */}
                    <div className="absolute top-3 left-3 px-3 py-1 bg-amber-500/90 text-black rounded-full text-[10px] font-black shadow-md">
                      باقة مجمعة
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className="p-6 flex-grow flex flex-col justify-between space-y-4">
                    <div className="space-y-3 text-right">
                      {/* Teacher Details */}
                      <Link 
                        to={`/teacher/${course?.teacher?.slug || course?.teacher?.id}`}
                        title={`عرض الملف الشخصي للأستاذ ${course?.teacher?.name}`}
                        className="flex items-center gap-2.5 justify-start group/pkgteacher"
                      >
                        <SafeAvatar
                          src={course?.teacher?.avatar}
                          name={course?.teacher?.name}
                          id={course?.teacher?.id}
                          width={28}
                          height={28}
                          className="h-7 w-7 rounded-full border border-brand-primary/20"
                          textClassName="text-xs"
                        />
                        <span className="text-xs text-text-secondary font-bold group-hover/pkgteacher:text-brand-primary transition-colors">{course?.teacher?.name}</span>
                      </Link>

                      {/* Title and description */}
                      <div className="space-y-1">
                        <h3 className="font-black text-base text-foreground group-hover:text-brand-primary transition-colors duration-200 line-clamp-1 leading-normal text-right">
                          {pkg.title}
                        </h3>
                        <p className="text-xs text-text-secondary font-semibold line-clamp-2 leading-relaxed min-h-[2rem] text-right">
                          {pkg.description || "اشتراك شهري مخصص لمجموعة من الدروس بسعر مخفض."}
                        </p>
                      </div>
                    </div>

                    {/* Lessons count */}
                    <div className="w-full space-y-2 pt-2 border-t border-border-color/60 text-xs text-text-secondary font-semibold text-right">
                      <div className="flex items-center gap-1.5 justify-start">
                        <BookOpen className="h-3.5 w-3.5 text-text-secondary/70" />
                        <span>عدد المحاضرات المشمولة: {pkg.lessons_count || 0} محاضرة</span>
                      </div>
                    </div>
                  </div>

                  {/* Pricing and Action Footer */}
                  <div className="p-6 pt-0 border-t border-border-color/50 bg-brand-surface/20 flex items-center justify-between gap-4">
                    <span className="text-base font-black text-brand-primary">
                      {pkg.price === '0.00' || pkg.price === '0' || Number(pkg.price) === 0 ? 'مجاني' : `${pkg.price} ج.م`}
                    </span>
                    <button
                      onClick={() => handleBuyPackage(pkg.id)}
                      disabled={purchasing}
                      className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-xl text-xs font-black shadow-lg hover:shadow-[0_0_15px_rgba(34,197,94,0.3)] transition-all duration-200"
                    >
                      شراء الباقة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Curriculum Accordion Structure */}
      <div id="curriculum-section" className="space-y-5 text-right scroll-mt-6" dir="rtl">
        <div className="flex items-center gap-3 pt-4 pb-2">
          <h2 className="text-2xl sm:text-3xl font-black text-[var(--text-color)]">
            <span>الدروس</span>
          </h2>
          <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent via-[#6D5DFC]/60 to-[#6D5DFC]/10" />
        </div>

        {viewLimitExceeded ? (
          <div className="bg-rose-500/10 border border-rose-500/30 p-8 rounded-3xl flex flex-col items-center text-center gap-3 max-w-xl mx-auto shadow-md">
            <span className="text-3xl">⚠️</span>
            <h3 className="font-black text-sm sm:text-base text-rose-500">تم نفاد مشاهدات الكورس</h3>
            <p className="text-xs text-slate-300 font-light leading-relaxed">
              {viewLimitMessage || 'لقد انتهى عدد مرات مشاهدة هذا الكورس. يرجى شراء كود جديد لاستعادة الوصول.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {!isEnrolled && (
              <div className="bg-amber-500/10 border border-amber-500/30 p-6 rounded-3xl flex flex-col items-center text-center gap-2 max-w-xl mx-auto shadow-md">
                <span className="text-2xl">🔒</span>
                <h3 className="font-black text-sm sm:text-base text-amber-500">
                  {course.availability === 'center' ? 'الكورس مخصص لطلاب السنتر ومقيد حالياً' : 'محتوى مقيد'}
                </h3>
                <p className="text-xs text-slate-300 font-semibold leading-relaxed">
                  هذا الكورس مقيد حالياً. يرجى الشراء أو الاشتراك لفتح المحتوى.
                </p>
                <p className="text-[11px] text-slate-400 font-light">
                  This course is currently restricted. Purchase or enroll to unlock the content.
                </p>
              </div>
            )}

            {units.length === 0 ? (
              <div className="text-center p-12 border border-[var(--border-color)] bg-[var(--card-bg)] rounded-2xl text-[var(--text-muted)] text-sm font-light">
                لم يقم المدرس بنشر أي وحدات دراسية لهذا الكورس حتى الآن.
              </div>
            ) : (
              <div className="space-y-4">
                {(() => {
                  let lastChildCourseId: number | null = null;
                  return units.map((unit) => {
                    const showCourseHeader = unit.child_course_id && unit.child_course_id !== lastChildCourseId;
                    if (unit.child_course_id) {
                      lastChildCourseId = unit.child_course_id;
                    }
                    const isExpanded = course.is_bundle ? (expandedUnits[unit.id] !== false) : !!expandedUnits[unit.id]

                    return (
                      <div key={unit.id} className="space-y-3">
                        {showCourseHeader && (
                          <div className="pt-6 pb-2 border-b border-[var(--border-color)] flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">📚</span>
                              <h3 className="text-base font-black text-[var(--text-color)]">
                                كورس: <span className="text-[var(--accent-color)]">{unit.child_course_title}</span>
                              </h3>
                            </div>
                          </div>
                        )}
                        
                        <div className={`rounded-2xl sm:rounded-3xl overflow-hidden transition-all duration-300 border ${
                          isExpanded ? 'border-[var(--primary-color)]/40 shadow-xl' : 'border-[var(--border-color)] bg-[var(--card-bg)]'
                        }`}>
                          {/* Unit Title Header */}
                          <button
                            type="button"
                            onClick={() => toggleUnit(unit.id)}
                            className={`w-full flex items-center justify-between p-4 sm:p-5 text-right cursor-pointer transition-all gap-3 ${
                              isExpanded
                                ? 'bg-gradient-to-r from-[var(--primary-color)] to-[var(--primary-dark)] text-white shadow-md'
                                : 'bg-[var(--card-bg)] text-[var(--text-color)] hover:bg-[var(--card-inner-bg)]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="min-w-0">
                                <h4 className={`font-black text-sm sm:text-base truncate ${isExpanded ? 'text-white' : 'text-[var(--text-color)]'}`}>
                                  {unit.title}
                                </h4>
                                <p className={`text-xs truncate font-medium ${isExpanded ? 'text-white/80' : 'text-[var(--text-muted)]'}`}>
                                  {unit.lessons ? `${toArabicNumerals(unit.lessons.length)} محاضرات وتدريبات` : `الأسبوع ${toArabicNumerals(unit.order)}`}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                isExpanded ? 'bg-white/20 text-white' : 'bg-[var(--card-inner-bg)] text-[var(--accent-color)] border border-[var(--border-color)]'
                              }`}>
                                ({toArabicNumerals(unit.lessons?.filter((l: any) => !l.is_locked).length || 0)}/{toArabicNumerals(unit.lessons?.length || 0)})
                              </span>
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform duration-300 ${
                                isExpanded ? 'bg-white/20 text-white rotate-180' : 'bg-[var(--card-inner-bg)] text-[var(--text-muted)]'
                              }`}>
                                <ChevronDown className="h-4 w-4" />
                              </div>
                            </div>
                          </button>

                          {/* Lessons list details */}
                          {isExpanded && (
                            <div className="border-t border-[var(--border-color)] bg-[var(--card-inner-bg)] p-2 sm:p-4 divide-y divide-[var(--border-color)]">
                              {renderLessonsList(unit.lessons)}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      {purchaseTarget && (
        <PurchaseModal
          isOpen={purchaseModalOpen}
          onClose={() => {
            setPurchaseModalOpen(false)
            setPurchaseTarget(null)
          }}
          onSuccess={handlePurchaseSuccess}
          title={purchaseTarget.title}
          price={purchaseTarget.price}
          type={purchaseTarget.type}
          itemId={purchaseTarget.itemId}
          walletBalance={parseFloat(user?.wallet?.balance || '0.00')}
        />
      )}
    </div>
  )
}