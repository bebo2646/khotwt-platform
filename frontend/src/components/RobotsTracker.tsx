import React from 'react'
import { useLocation } from 'react-router-dom'
import SEO from './SEO'
import { postApprovalPath } from '../utils/teacherRouting'

export default function RobotsTracker() {
  const location = useLocation()

  const isDashboardRoute = React.useMemo(() => {
    const path = location.pathname.toLowerCase()
    const publicTeacherPaths = ['/teacher', '/teacher/register', postApprovalPath()]
    const isTeacherDashboard =
      path.startsWith('/teacher/') && !publicTeacherPaths.includes(path)

    return (
      path.startsWith('/admin') ||
      path.startsWith('/student') ||
      isTeacherDashboard ||
      path === '/change-password'
    );
  }, [location.pathname])

  if (isDashboardRoute) {
    return (
      <SEO 
        title="لوحة التحكم" 
        description="لوحة التحكم الخاصة بمنصة خطوتك التعليمية." 
        noindex={true} 
      />
    )
  }

  return null
}
