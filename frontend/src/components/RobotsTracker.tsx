import React from 'react'
import { useLocation } from 'react-router-dom'
import SEO from './SEO'

const PRIVATE_TEACHER_PREFIXES = [
  '/teacher/dashboard',
  '/teacher/subscription',
  '/teacher/courses',
  '/teacher/bundles',
  '/teacher/students',
  '/teacher/exams',
  '/teacher/revenue',
  '/teacher/monthly-exams',
  '/teacher/videos',
]

const PRIVATE_EXACT_OR_PREFIX_PATHS = [
  '/admin',
  '/student',
  '/change-password',
  '/connect-telegram',
  '/pending-approval',
  '/rejected-account',
  '/forgot-password',
  '/reset-password',
  '/maintenance',
  '/500',
]

export default function RobotsTracker() {
  const location = useLocation()

  const isPrivateRoute = React.useMemo(() => {
    const path = location.pathname.toLowerCase()
    const isPrivateTeacher = PRIVATE_TEACHER_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    )
    const isPrivateScope = PRIVATE_EXACT_OR_PREFIX_PATHS.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    )
    const isExamAttemptRoute = /^\/monthly-exams\/[^/]+\/(player|results)(\/|$)/.test(path)

    return isPrivateTeacher || isPrivateScope || isExamAttemptRoute
  }, [location.pathname])

  if (isPrivateRoute) {
    return (
      <SEO 
        title="منصة خطوتك" 
        description="صفحة خاصة بحسابك على منصة خطوتك التعليمية." 
        noindex={true} 
      />
    )
  }

  return null
}
